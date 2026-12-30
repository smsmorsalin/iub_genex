"use client";

import { Suspense } from "react";
import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
} from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowUpRight,
  CheckCircle2,
  Clock,
  FileText,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { PreviewExtensionDownload } from "@/components/preview-extension-download";
import { cn } from "@/lib/cn";
import { formatDateTime } from "@/lib/datetime";
import { detectEnvironment } from "@/lib/detect-environment";
import {
  IRAS_BRIDGE_CHROME_STORE_URL,
  IRAS_BRIDGE_EDGE_STORE_URL,
} from "@/lib/site";
import {
  buildIrasGradeCandidates,
  parseIrasBridgeBundle,
  replaceIrasGrades,
  summarizeIrasBundle,
  type IrasBridgeBundle,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

type BridgeStatus = "checking" | "connected" | "unavailable";

function createRequestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function getImportErrorMessage(errors: string[]): string {
  if (
    errors.some((error) =>
      error.includes("not an IUB Genex Bridge export"),
    )
  ) {
    return "That is not a Genex data export. If you selected manifest.json, it is only an extension setup file. In the extension popup, choose Export bridge JSON and select the downloaded file.";
  }
  if (
    errors.some((error) =>
      error.startsWith("Unsupported bridge export version."),
    )
  ) {
    return "This export was made by an incompatible version. Update the IUB Genex Bridge extension, then export the file again.";
  }
  return "This bridge file is incomplete or invalid. Export a fresh bridge JSON file from the extension and try again.";
}

function StatTile({
  label,
  value,
  hint,
}: {
  label: string;
  value: string | number;
  hint?: string;
}) {
  return (
    <div className="card-soft px-3.5 py-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-ink">
        {value}
      </p>
      {hint && <p className="mt-0.5 text-[10px] text-muted">{hint}</p>}
    </div>
  );
}

export default function IrasImportPage() {
  return (
    <Suspense
      fallback={
        <div className="py-12 text-center text-sm text-muted">
          Loading IRAS import...
        </div>
      }
    >
      <IrasImportContent />
    </Suspense>
  );
}

function IrasImportContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const environment = useMemo(() => detectEnvironment(), []);
  const extensionSettingsUrl =
    environment.browser === "edge"
      ? "edge://extensions/"
      : "chrome://extensions/";
  const importStarted = searchParams.get("start") === "1";
  const [storedBundle, setStoredBundle, ready] = useStoredState<
    IrasBridgeBundle | null
  >(STORAGE_KEYS.irasBundle, null);
  const [importedAt, setImportedAt] = useStoredState<string | null>(
    STORAGE_KEYS.irasImportedAt,
    null,
  );
  const [pending, setPending] = useState<IrasBridgeBundle | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState(false);
  const [failureMessage, setFailureMessage] = useState("");
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>("checking");
  const [bridgeMessage, setBridgeMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const savedCapturedAtRef = useRef<string | null>(null);

  useEffect(() => {
    const parsed = storedBundle ? parseIrasBridgeBundle(storedBundle) : null;
    savedCapturedAtRef.current = parsed?.ok ? parsed.bundle.capturedAt : null;
  }, [storedBundle]);

  const showImportFailure = useCallback((message: string) => {
    setErrors([message]);
    setFailureMessage(message);
  }, []);

  const persistBundle = useCallback(
    (bundle: IrasBridgeBundle) => {
      const importedTime = new Date().toISOString();
      try {
        window.localStorage.setItem(
          STORAGE_KEYS.irasBundle,
          JSON.stringify(bundle),
        );
        window.localStorage.setItem(
          STORAGE_KEYS.irasImportedAt,
          JSON.stringify(importedTime),
        );
        // Replace saved grades deterministically with the latest IRAS
        // snapshot so old or stale rows never linger after a fresh import.
        const gradeBuild = buildIrasGradeCandidates(bundle);
        const replaced = replaceIrasGrades(gradeBuild.candidates);
        window.localStorage.setItem(
          STORAGE_KEYS.grades,
          JSON.stringify(replaced),
        );
      } catch {
        showImportFailure(
          "Your browser could not save this IRAS data. Check that site storage is enabled, then try again.",
        );
        return false;
      }
      setStoredBundle(bundle);
      setImportedAt(importedTime);
      return true;
    },
    [setImportedAt, setStoredBundle, showImportFailure],
  );

  useEffect(() => {
    if (!ready) return;

    let settled = false;
    let disposed = false;
    let unavailableTimer = 0;
    let probeTimer = 0;
    let activeRequestId = createRequestId();

    function stopTimers() {
      window.clearTimeout(unavailableTimer);
      window.clearInterval(probeTimer);
    }

    function applyBridgeBundle(bundle: unknown, automatic: boolean) {
      const result = parseIrasBridgeBundle(bundle);
      if (!result.ok) {
        const message = getImportErrorMessage(result.errors);
        if (importStarted) showImportFailure(message);
        else setBridgeMessage(message);
        return;
      }

      const summaryResult = summarizeIrasBundle(result.bundle);
      if (
        summaryResult.offeredSections +
          summaryResult.registeredCourses +
          summaryResult.catalogueRows +
          summaryResult.courseGroupCreditRows +
          summaryResult.prerequisiteRows +
          summaryResult.catalogCourses ===
        0
      ) {
        const message =
          "No IRAS data was found. Sign in through the extension popup and run Sync from IRAS, then return here.";
        setBridgeMessage(message);
        if (importStarted) showImportFailure(message);
        return;
      }

      const isSameAsSaved =
        automatic &&
        savedCapturedAtRef.current !== null &&
        savedCapturedAtRef.current === result.bundle.capturedAt;

      if (isSameAsSaved) {
        setBridgeMessage(
          "Connected to IUB Genex Bridge. Your saved snapshot is up to date.",
        );
        return;
      }

      if (!persistBundle(result.bundle)) return;
      savedCapturedAtRef.current = result.bundle.capturedAt;
      setPending(null);
      setErrors([]);
      setFailureMessage("");
      setWarnings(result.warnings);
      setFileName(
        automatic
          ? "IUB Genex Bridge (automatic)"
          : "IUB Genex Bridge (live update)",
      );
      setBridgeMessage("");
      setNotice(
        `${automatic ? "Imported" : "Updated"} automatically from IUB Genex Bridge (captured ${formatDateTime(
          result.bundle.capturedAt,
        )}). Course Planning, Grades, CGPA, Attendance, and Advisor now use this snapshot.`,
      );
      if (importStarted) {
        router.push("/");
      }
    }

    function probe() {
      if (disposed || settled) return;
      activeRequestId = createRequestId();
      window.postMessage(
        {
          source: "iub-genex-app",
          type: "iras-bridge-request",
          requestId: activeRequestId,
        },
        window.location.origin,
      );
    }

    function handleBridgeMessage(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) {
        return;
      }
      const data = event.data as
        | {
            source?: string;
            type?: string;
            requestId?: string;
            ok?: boolean;
            empty?: boolean;
            unavailable?: boolean;
            bundle?: unknown;
            error?: string;
          }
        | null;
      if (!data || data.source !== "iub-genex-bridge") return;

      if (data.type === "iras-bridge-update") {
        if (!data.ok || !data.bundle) return;
        settled = true;
        stopTimers();
        setBridgeStatus("connected");
        applyBridgeBundle(data.bundle, false);
        return;
      }

      if (
        data.type !== "iras-bridge-response" ||
        data.requestId !== activeRequestId
      ) {
        return;
      }

      settled = true;
      stopTimers();

      // A stale content script left behind after an extension reload answers
      // with a generic "not available" error. Tell the user to refresh once.
      const unavailable =
        data.unavailable === true ||
        (data.ok === false && /not available/i.test(data.error ?? ""));
      if (unavailable) {
        const message =
          data.error ??
          "The IUB Genex Bridge extension is not available. Refresh this page to reconnect.";
        setBridgeStatus("unavailable");
        setBridgeMessage(message);
        if (importStarted) showImportFailure(message);
        return;
      }

      setBridgeStatus("connected");

      if (!data.ok || !data.bundle) {
        const message =
          data.error ??
          (data.empty
            ? "The bridge is connected, but no IRAS pages have been captured yet."
            : "The bridge could not hand over captured data.");
        setBridgeMessage(message);
        if (importStarted) showImportFailure(message);
        return;
      }

      applyBridgeBundle(data.bundle, true);
    }

    window.addEventListener("message", handleBridgeMessage);
    window.addEventListener("focus", probe);
    probe();
    probeTimer = window.setInterval(probe, 1000);
    // The extension's service worker can be cold when the first request is
    // made, so allow a longer initial wait before showing the not-detected
    // message. Probing keeps running and will recover if a reply arrives late.
    unavailableTimer = window.setTimeout(() => {
      if (!settled && !disposed) setBridgeStatus("unavailable");
    }, 6000);

    return () => {
      disposed = true;
      stopTimers();
      window.removeEventListener("message", handleBridgeMessage);
      window.removeEventListener("focus", probe);
    };
  }, [importStarted, persistBundle, ready, router, showImportFailure]);

  const savedResult = useMemo(() => {
    if (!storedBundle) return null;
    return parseIrasBridgeBundle(storedBundle);
  }, [storedBundle]);
  const savedBundle = savedResult?.ok ? savedResult.bundle : null;
  const savedImportedAt = importedAt ?? savedBundle?.capturedAt ?? null;

  const shown = pending ?? savedBundle;
  const summary = useMemo(
    () => (shown ? summarizeIrasBundle(shown) : null),
    [shown],
  );

  async function handleFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setNotice("");
    setErrors([]);
    setFailureMessage("");
    setWarnings([]);
    setPending(null);
    setFileName(file.name);
    setReading(true);

    try {
      if (file.size > MAX_FILE_BYTES) {
        showImportFailure(
          "That file is over 10 MB. Export a fresh bridge file and try again.",
        );
        return;
      }
      const text = await file.text();
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        showImportFailure(
          "That file is not a valid bridge export. Choose the file downloaded from Export bridge JSON in the extension popup.",
        );
        return;
      }
      const result = parseIrasBridgeBundle(data);
      if (!result.ok) {
        showImportFailure(getImportErrorMessage(result.errors));
        return;
      }
      setPending(result.bundle);
      setWarnings(result.warnings);
    } catch {
      showImportFailure("Could not read that bridge file. Please export it again.");
    } finally {
      setReading(false);
    }
  }

  function saveImport() {
    if (!pending) return;
    if (!persistBundle(pending)) return;
    setPending(null);
    setErrors([]);
    setFailureMessage("");
    setWarnings([]);
    setFileName("");
    setNotice(
      "Saved to this browser. Old grade records were replaced with the graded IRAS rows; Course Planning, Attendance, and Advisor can use the snapshot too.",
    );
    router.push("/");
  }

  function discardPreview() {
    setPending(null);
    setWarnings([]);
    setErrors([]);
    setFailureMessage("");
    setFileName("");
  }

  function removeImport() {
    if (
      !window.confirm(
        "Remove the saved IRAS import from this browser? Course Planning returns to the fictional demo catalog. Saved grade records stay in My Grades.",
      )
    ) {
      return;
    }
    setStoredBundle(null);
    setImportedAt(null);
    setPending(null);
    setWarnings([]);
    setErrors([]);
    setFailureMessage("");
    setFileName("");
    setNotice("Import removed. Course Planning is back to the fictional demo catalog; saved grade records were kept.");
  }

  return (
    <div>
      <PageHeader
        eyebrow="One-time setup"
        title="Connect IRAS"
        description="Install the Bridge extension, sign in from its popup, and your data will return here automatically. Genex never receives your IRAS password."
        actions={
          <span className="badge badge-brand">
            <ShieldCheck className="h-3 w-3" /> Read-only bridge
          </span>
        }
      />

      <div className="card-soft mb-5 flex items-start gap-3 border-[color-mix(in_srgb,var(--warning)_26%,transparent)] p-4">
        <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        <p className="text-[11px] leading-5 text-ink-2">
          <span className="font-semibold text-ink">
            Unofficial student project; not affiliated with IUB.
          </span>{" "}
          Use only your own IRAS account. Your credentials go directly to IRAS
          from the extension and are not sent to IUB Genex.
        </p>
      </div>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)]">
        <div className="space-y-5">
          <section className="card animate-in p-5 sm:p-6">
            <div className="flex items-center gap-2.5">
              <span className="grid h-10 w-10 place-items-center rounded-xl bg-brand-soft text-brand">
                <Upload className="h-[18px] w-[18px]" />
              </span>
              <div>
                <p className="eyebrow">IRAS connection</p>
                <h2 className="text-base font-semibold tracking-tight text-ink">
                  Connect IRAS
                </h2>
              </div>
            </div>

            <ol className="mt-4 space-y-2 text-xs leading-5 text-ink-2">
              {[
                "Install the extension from your browser store. If the listing is not ready, download the preview package above and follow the setup guide.",
                "Open the extension popup, enter your own IRAS ID and password, then click Sync from IRAS.",
                "Keep this page open. When sync succeeds, Genex saves your data and returns you Home.",
              ].map((step, index) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface-2 text-[10px] font-semibold text-muted">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

            {bridgeStatus === "unavailable" && (
              <>
                <div className="mt-4 flex flex-wrap gap-2">
                  {IRAS_BRIDGE_CHROME_STORE_URL && (
                    <a
                      href={IRAS_BRIDGE_CHROME_STORE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary"
                    >
                      Install for Chrome
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  )}
                  {IRAS_BRIDGE_EDGE_STORE_URL && (
                    <a
                      href={IRAS_BRIDGE_EDGE_STORE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary"
                    >
                      Install for Edge
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  )}
                  {!IRAS_BRIDGE_CHROME_STORE_URL &&
                    !IRAS_BRIDGE_EDGE_STORE_URL && (
                      <PreviewExtensionDownload
                        settingsUrl={extensionSettingsUrl}
                      />
                    )}
                </div>
                {!IRAS_BRIDGE_CHROME_STORE_URL &&
                  !IRAS_BRIDGE_EDGE_STORE_URL && (
                    <p className="mt-2 text-[11px] leading-5 text-muted">
                      The preview download still needs manual browser setup.
                      Store install links appear here after publication.
                    </p>
                  )}

                <details className="mt-4 rounded-xl border border-line bg-surface-2/40 px-3.5 py-3">
                  <summary className="cursor-pointer text-xs font-medium text-ink">
                    Preview setup guide
                  </summary>
                  <ol className="mt-3 list-decimal space-y-2 pl-4 text-[11px] leading-5 text-muted">
                    <li>Download and extract the preview ZIP.</li>
                    <li>
                      Open <code>chrome://extensions</code> or{" "}
                      <code>edge://extensions</code>, enable Developer mode,
                      choose Load unpacked, and select the extracted folder
                      containing <code>manifest.json</code>.
                    </li>
                    <li>
                      Pin the extension, return here, open its popup, and click
                      Sync from IRAS. Keep the popup open until it finishes.
                    </li>
                  </ol>
                  {(IRAS_BRIDGE_CHROME_STORE_URL ||
                    IRAS_BRIDGE_EDGE_STORE_URL) && (
                    <div className="mt-3">
                      <PreviewExtensionDownload
                        settingsUrl={extensionSettingsUrl}
                      />
                    </div>
                  )}
                </details>
              </>
            )}

            <p
              role="status"
              className={cn(
                "mt-4 rounded-xl border px-3.5 py-2.5 text-[11px] leading-5",
                bridgeStatus === "connected"
                  ? "border-[color-mix(in_srgb,var(--success)_25%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] text-ink-2"
                  : "border-line bg-surface-2/60 text-muted",
              )}
            >
              {bridgeStatus === "checking" &&
                "Checking for the IUB Genex Bridge extension…"}
              {bridgeStatus === "connected" &&
                (bridgeMessage ||
                  "Connected to IUB Genex Bridge. Captured data was received automatically.")}
              {bridgeStatus === "unavailable" &&
                (bridgeMessage ||
                  "Extension not detected in this tab. If you just installed or reloaded it, refresh this page. Otherwise download the extension above and install it once.")}
            </p>

            {savedBundle && (
              <p className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                <Clock className="h-3.5 w-3.5" />
                Last IRAS import:{" "}
                <span className="font-semibold text-ink-2">
                  {formatDateTime(savedImportedAt)}
                </span>
                {!importedAt && <span>(estimated from capture time)</span>}
              </p>
            )}

            <details className="mt-4 rounded-xl border border-line bg-surface-2/40 px-3.5 py-3">
              <summary className="cursor-pointer text-xs font-medium text-ink">
                Optional: import an exported bridge file
              </summary>
              <div className="mt-3">
                <p className="text-[11px] leading-5 text-muted">
                  Choose the file downloaded from <strong>Export bridge JSON</strong>{" "}
                  in the extension popup. <code>manifest.json</code> is not a
                  student data export.
                </p>
                <div className="mt-3 flex flex-wrap items-center gap-3">
                  <input
                    ref={inputRef}
                    id="iras-bridge-file"
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    onChange={handleFile}
                    disabled={reading || !ready}
                  />
                  <button
                    type="button"
                    onClick={() => inputRef.current?.click()}
                    disabled={reading || !ready}
                    className="btn btn-secondary"
                  >
                    <Upload className="h-4 w-4" />
                    {reading ? "Reading…" : "Choose export file"}
                  </button>
                  {fileName && (
                    <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                      <FileText className="h-3.5 w-3.5" /> {fileName}
                    </span>
                  )}
                </div>
              </div>
            </details>

            {errors.length > 0 && (
              <ul
                role="alert"
                className="mt-4 space-y-1.5 rounded-xl border border-[color-mix(in_srgb,var(--danger)_28%,transparent)] bg-[color-mix(in_srgb,var(--danger)_8%,transparent)] px-3.5 py-3 text-[11px] leading-5 text-danger"
              >
                {errors.map((error) => (
                  <li key={error} className="flex items-start gap-2">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    {error}
                  </li>
                ))}
              </ul>
            )}

            {warnings.length > 0 && (
              <ul className="mt-4 space-y-1.5 rounded-xl border border-[color-mix(in_srgb,var(--warning)_25%,transparent)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)] px-3.5 py-3 text-[11px] leading-5 text-ink-2">
                {warnings.map((warning) => (
                  <li key={warning} className="flex items-start gap-2">
                    <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
                    {warning}
                  </li>
                ))}
              </ul>
            )}

            {notice && (
              <p
                role="status"
                className="mt-4 flex items-start gap-2 rounded-xl border border-[color-mix(in_srgb,var(--success)_25%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] px-3.5 py-3 text-[11px] leading-5 text-ink-2"
              >
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-success" />
                {notice}
              </p>
            )}
          </section>

          {shown && summary && (
            <section className="card animate-in p-5 sm:p-6">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="eyebrow">
                    {pending ? "Preview" : "Saved in this browser"}
                  </p>
                  <h2 className="mt-0.5 text-base font-semibold tracking-tight text-ink">
                    Bridge snapshot
                  </h2>
                  <p className="mt-1 text-xs text-muted">
                    {pending ? (
                      <>Captured {formatDateTime(shown.capturedAt)}</>
                    ) : (
                      <>
                        Last imported{" "}
                        <span className="font-medium text-ink-2">
                          {formatDateTime(savedImportedAt)}
                        </span>
                        {!importedAt && " (estimated from capture time)"} · IRAS
                        captured {formatDateTime(shown.capturedAt)}
                      </>
                    )}{" "}
                    · only whitelisted fields were kept
                  </p>
                </div>
                <span
                  className={cn(
                    "badge",
                    pending ? "badge-brand" : "badge-success",
                  )}
                >
                  {pending ? "Not saved yet" : "Active import"}
                </span>
              </div>

              {(shown.profile?.studentName ||
                shown.profile?.studentId) && (
                <div className="card-soft mt-4 flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
                  <div className="min-w-0">
                    <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                      IRAS profile fetched
                    </p>
                    <p className="mt-1 text-sm font-semibold text-ink">
                      {shown.profile.studentName || "Name not provided"}
                    </p>
                  </div>
                  <p className="text-xs text-muted">
                    Student ID:{" "}
                    <span className="font-mono font-semibold text-ink-2">
                      {shown.profile.studentId || "Not provided"}
                    </span>
                  </p>
                </div>
              )}

              <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
                <StatTile
                  label="Offered sections"
                  value={summary.offeredSections}
                  hint={`${summary.uniqueCourses} course${summary.uniqueCourses === 1 ? "" : "s"}`}
                />
                <StatTile
                  label="Open sections"
                  value={summary.openSections}
                  hint="Seats above 0"
                />
                <StatTile
                  label="Registered courses"
                  value={summary.registeredCourses}
                  hint={`${summary.gradedRegisteredCourses} graded · attendance`}
                />
                <StatTile
                  label="Catalogue rows"
                  value={summary.catalogueRows}
                  hint="Advisor + requirements"
                />
                <StatTile
                  label="Credits by group"
                  value={summary.courseGroupCreditRows}
                  hint={
                    summary.totalCreditEarned !== null
                      ? `${summary.totalCreditEarned} total earned cr (from IRAS)`
                      : "Earned credit totals"
                  }
                />
                <StatTile
                  label="Prerequisites"
                  value={summary.prerequisiteRows}
                  hint="Required course links"
                />
                <StatTile
                  label="Catalog courses"
                  value={summary.catalogCourses}
                  hint="Titles, credits, groups"
                />
                <StatTile
                  label="Graded snapshot rows"
                  value={summary.gradedRegisteredCourses}
                  hint="Saved to My Grades"
                />
              </div>

              {summary.unknownTimeSections > 0 && (
                <p className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--warning)_26%,transparent)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)] px-3.5 py-2.5 text-[11px] leading-5 text-ink-2">
                  {summary.unknownTimeSections} offered section
                  {summary.unknownTimeSections === 1 ? "" : "s"} have an empty
                  or unreadable time. Course Planning keeps them but flags
                  them as Time TBA instead of treating them as clash-free.
                </p>
              )}

              {shown.offeredSections.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Offered sections preview
                  </h3>
                  <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {shown.offeredSections.slice(0, 6).map((section, index) => (
                      <li
                        key={`${section.courseId}-${section.section}-${index}`}
                        className="card-soft px-3.5 py-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-brand">
                            {section.courseId}
                          </span>
                          <span className="text-[10px] text-muted">
                            Sec {section.section || "—"} · {section.seats} seat
                            {section.seats === 1 ? "" : "s"}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-ink">
                          {section.courseName || "Untitled course"}
                        </p>
                        <p className="mt-0.5 truncate text-[11px] text-muted">
                          {section.time || "Time TBA"} ·{" "}
                          {section.faculty || "Faculty TBA"} ·{" "}
                          {section.credits} cr
                        </p>
                      </li>
                    ))}
                  </ul>
                  {shown.offeredSections.length > 6 && (
                    <p className="mt-2 text-[11px] text-muted">
                      Showing 6 of {shown.offeredSections.length} offered
                      sections. All are included when you save.
                    </p>
                  )}
                </div>
              )}

              {shown.registeredCourses.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Registered courses preview
                  </h3>
                  <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {shown.registeredCourses.slice(0, 6).map((course, index) => (
                      <li
                        key={`${course.courseId}-${course.semester}-${index}`}
                        className="card-soft px-3.5 py-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-brand">
                            {course.courseId}
                          </span>
                          <span className="text-[10px] text-muted">
                            {course.grade ? `Grade ${course.grade}` : "In progress"}
                          </span>
                        </div>
                        {course.courseName && (
                          <p className="mt-1 truncate text-xs font-medium text-ink">
                            {course.courseName}
                          </p>
                        )}
                        <p className="mt-1 text-xs font-medium text-ink">
                          {course.semester || "Semester unknown"}
                          {course.section !== null ? ` · Sec ${course.section}` : ""}
                          {course.credits ? ` · ${course.credits} cr` : ""}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {course.held !== null && course.attended !== null
                            ? `${course.attended} / ${course.held} classes`
                            : "No attendance counts"}
                          {course.classTime ? ` · ${course.classTime}` : ""}
                          {course.groupName ? ` · ${course.groupName}` : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                  {shown.registeredCourses.length > 6 && (
                    <p className="mt-2 text-[11px] text-muted">
                      Showing 6 of {shown.registeredCourses.length} registered
                      courses. All are included when you save.
                    </p>
                  )}
                </div>
              )}

              {shown.catalogue.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Catalogue preview
                  </h3>
                  <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {shown.catalogue.slice(0, 6).map((row, index) => (
                      <li
                        key={`${row.groupName}-${row.courseType}-${index}`}
                        className="card-soft px-3.5 py-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-ink">
                            {row.groupName || "Unnamed group"}
                          </span>
                          <span className="shrink-0 text-[10px] text-muted">
                            {row.courseType || "Type unknown"}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          Advisor: {row.advisorName || "Not listed"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          Attempted {row.creditsAttempted || "—"} · Earned{" "}
                          {row.creditsEarned || "—"} · Done{" "}
                          {row.doneCredit || "—"} · Range{" "}
                          {row.minRequirement || "—"}–{row.maxRequirement || "—"}
                        </p>
                      </li>
                    ))}
                  </ul>
                  {shown.catalogue.length > 6 && (
                    <p className="mt-2 text-[11px] text-muted">
                      Showing 6 of {shown.catalogue.length} catalogue rows. All
                      are included when you save.
                    </p>
                  )}
                </div>
              )}

              {shown.courseGroupCredits.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Credits by course group
                  </h3>
                  <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {shown.courseGroupCredits.slice(0, 6).map((row, index) => (
                      <li
                        key={`${row.courseGroupId}-${row.courseGroupName}-${index}`}
                        className="card-soft px-3.5 py-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="truncate text-xs font-semibold text-ink">
                            {row.courseGroupName || "Unnamed group"}
                          </span>
                          <span className="shrink-0 text-[10px] text-muted">
                            Group {row.courseGroupId || "—"}
                          </span>
                        </div>
                        <p className="mt-1 text-[11px] text-muted">
                          Group earned {row.groupCreditEarned ?? "—"} · Waived{" "}
                          {row.waivedCredit ?? "—"} · Total earned{" "}
                          {row.totalCreditEarned ?? "—"}
                        </p>
                      </li>
                    ))}
                  </ul>
                  {shown.courseGroupCredits.length > 6 && (
                    <p className="mt-2 text-[11px] text-muted">
                      Showing 6 of {shown.courseGroupCredits.length} credit-group
                      rows. All are included when you save.
                    </p>
                  )}
                </div>
              )}

              {shown.prerequisites.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Prerequisites preview
                  </h3>
                  <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {shown.prerequisites.slice(0, 6).map((row, index) => (
                      <li
                        key={`${row.courseId}-${row.preReqCourseId}-${index}`}
                        className="card-soft px-3.5 py-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-brand">
                            {row.courseId}
                          </span>
                          <span className="text-[10px] text-muted">
                            needs {row.preReqCourseId}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-ink">
                          {row.courseName || "Prerequisite course name not listed"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          Grade {row.grade || "—"}
                          {row.gradePoint !== null
                            ? ` · ${row.gradePoint.toFixed(1)} pt`
                            : ""}
                        </p>
                      </li>
                    ))}
                  </ul>
                  {shown.prerequisites.length > 6 && (
                    <p className="mt-2 text-[11px] text-muted">
                      Showing 6 of {shown.prerequisites.length} prerequisite
                      rows. All are included when you save.
                    </p>
                  )}
                </div>
              )}

              {shown.catalogCourses.length > 0 && (
                <div className="mt-5">
                  <h3 className="text-xs font-semibold uppercase tracking-wide text-muted">
                    Program course catalog preview
                  </h3>
                  <ul className="mt-2.5 grid gap-2 sm:grid-cols-2">
                    {shown.catalogCourses.slice(0, 6).map((course, index) => (
                      <li
                        key={`${course.courseId}-${index}`}
                        className="card-soft px-3.5 py-3"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-mono text-[11px] font-bold text-brand">
                            {course.courseId}
                          </span>
                          <span className="text-[10px] text-muted">
                            {course.credits > 0
                              ? `${course.credits} cr`
                              : "Credits not listed"}
                          </span>
                        </div>
                        <p className="mt-1 truncate text-xs font-medium text-ink">
                          {course.courseName || "Untitled catalog course"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {course.groupName || "Group not listed"}
                        </p>
                      </li>
                    ))}
                  </ul>
                  {shown.catalogCourses.length > 6 && (
                    <p className="mt-2 text-[11px] text-muted">
                      Showing 6 of {shown.catalogCourses.length} catalog courses.
                      All are included when you save.
                    </p>
                  )}
                </div>
              )}

              {(summary.groups.length > 0 || summary.advisors.length > 0) && (
                <div className="mt-5 grid gap-3 sm:grid-cols-2">
                  {summary.groups.length > 0 && (
                    <div className="card-soft px-3.5 py-3">
                      <p className="text-[11px] font-semibold text-ink">
                        Requirement groups
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {summary.groups.map((group) => (
                          <span key={group} className="badge px-2 py-0.5">
                            {group}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                  {summary.advisors.length > 0 && (
                    <div className="card-soft px-3.5 py-3">
                      <p className="text-[11px] font-semibold text-ink">
                        Advisor name{summary.advisors.length === 1 ? "" : "s"}{" "}
                        in catalogue
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-1.5">
                        {summary.advisors.map((advisor) => (
                          <span key={advisor} className="badge px-2 py-0.5">
                            {advisor}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2.5">
                {pending ? (
                  <>
                    <button
                      type="button"
                      onClick={saveImport}
                      className="btn btn-primary"
                    >
                      <CheckCircle2 className="h-4 w-4" /> Save import to this
                      browser
                    </button>
                    <button
                      type="button"
                      onClick={discardPreview}
                      className="btn btn-secondary"
                    >
                      Discard preview
                    </button>
                  </>
                ) : (
                  <>
                    <Link href="/routine" className="btn btn-primary">
                      Open Course Planning{" "}
                      <ArrowUpRight className="h-4 w-4" />
                    </Link>
                    <button
                      type="button"
                      onClick={removeImport}
                      className="btn btn-danger"
                    >
                      <Trash2 className="h-4 w-4" /> Remove saved import
                    </button>
                  </>
                )}
              </div>

              {!pending && (
                <p className="mt-3 text-[11px] leading-5 text-muted">
                  Offered sections feed Course Planning; the latest registered
                  semester with class counts can replace Attendance; graded
                  rows replace My Grades and drive the local CGPA calculation.
                  Titles, credits, and groups come from the registered row,
                  program course catalog, or offered snapshot — anything missing
                  stays flagged for you to complete. Catalogue rows,
                  credit-by-group totals, and prerequisites appear on the
                  Advisor page.
                </p>
              )}
            </section>
          )}
        </div>

        <details className="card h-fit p-4">
          <summary className="cursor-pointer text-sm font-semibold text-ink">
            Privacy and storage
          </summary>
          <p className="mt-3 text-xs leading-5 text-muted">
            Your password and IRAS token stay in extension memory and are sent
            only to IRAS. The sanitized course snapshot — including your IRAS
            display name and student ID so you can confirm whose data is
            loaded — is saved on this device under{" "}
            <code>{STORAGE_KEYS.irasBundle}</code>; it is not uploaded to an IUB
            Genex server.
          </p>
          <p className="mt-3 text-xs leading-5 text-muted">
            Read the full{" "}
            <Link href="/privacy" className="text-brand underline">
              privacy policy
            </Link>
            .
          </p>
        </details>
      </div>

      {failureMessage && (
        <div
          className="fixed inset-0 z-[110] grid place-items-center bg-black/65 p-4 backdrop-blur-sm"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="iras-import-failed-title"
        >
          <section className="card w-full max-w-md animate-in p-6 shadow-2xl">
            <div className="flex items-start gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-[color-mix(in_srgb,var(--danger)_12%,transparent)] text-danger">
                <TriangleAlert className="h-5 w-5" />
              </span>
              <div>
                <h2
                  id="iras-import-failed-title"
                  className="text-base font-semibold text-ink"
                >
                  IRAS import didn&apos;t finish
                </h2>
                <p className="mt-2 text-sm leading-6 text-muted">
                  {failureMessage}
                </p>
              </div>
            </div>
            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => router.push("/")}
                className="btn btn-secondary"
              >
                Continue without IRAS
              </button>
              <button
                type="button"
                onClick={() => setFailureMessage("")}
                className="btn btn-primary ml-2"
              >
                Got it
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
