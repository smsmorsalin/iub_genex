"use client";

import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  CheckCircle2,
  FileText,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  Upload,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { cn } from "@/lib/cn";
import {
  parseIrasBridgeBundle,
  summarizeIrasBundle,
  type IrasBridgeBundle,
} from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

const MAX_FILE_BYTES = 10 * 1024 * 1024;

type BridgeStatus = "checking" | "connected" | "unavailable";

function formatCaptured(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Unknown time";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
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
  const [storedBundle, setStoredBundle, ready] = useStoredState<
    IrasBridgeBundle | null
  >(STORAGE_KEYS.irasBundle, null);
  const [pending, setPending] = useState<IrasBridgeBundle | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [errors, setErrors] = useState<string[]>([]);
  const [fileName, setFileName] = useState("");
  const [notice, setNotice] = useState("");
  const [reading, setReading] = useState(false);
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>("checking");
  const [bridgeMessage, setBridgeMessage] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!ready) return;

    let settled = false;
    let timer = 0;
    const requestId =
      typeof crypto !== "undefined" && "randomUUID" in crypto
        ? crypto.randomUUID()
        : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    function applyBridgeBundle(bundle: unknown, automatic: boolean) {
      const result = parseIrasBridgeBundle(bundle);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }

      const summaryResult = summarizeIrasBundle(result.bundle);
      if (
        summaryResult.offeredSections +
          summaryResult.registeredCourses +
          summaryResult.catalogueRows ===
        0
      ) {
        setBridgeMessage(
          "The bridge is connected, but its snapshot is empty. Use Direct sync in the extension popup or open the relevant IRAS pages first.",
        );
        return;
      }

      setStoredBundle(result.bundle);
      setPending(null);
      setErrors([]);
      setWarnings(result.warnings);
      setFileName(
        automatic
          ? "IUB Genex Bridge (automatic)"
          : "IUB Genex Bridge (live update)",
      );
      setBridgeMessage("");
      setNotice(
        `${automatic ? "Imported" : "Updated"} automatically from IUB Genex Bridge (captured ${formatCaptured(
          result.bundle.capturedAt,
        )}). The Routine builder now uses these offered sections.`,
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
            bundle?: unknown;
            error?: string;
          }
        | null;
      if (!data || data.source !== "iub-genex-bridge") return;

      const isResponse =
        data.type === "iras-bridge-response" && data.requestId === requestId;
      const isUpdate = data.type === "iras-bridge-update";
      if (!isResponse && !isUpdate) return;

      setBridgeStatus("connected");

      if (isUpdate) {
        if (data.ok && data.bundle) {
          applyBridgeBundle(data.bundle, false);
        }
        return;
      }

      settled = true;
      window.clearTimeout(timer);

      if (!data.ok || !data.bundle) {
        if (data.empty) {
          setBridgeMessage(
            data.error ??
              "The bridge is connected, but no IRAS pages have been captured yet.",
          );
        } else {
          setErrors([
            data.error ?? "The bridge could not hand over captured data.",
          ]);
        }
        return;
      }

      applyBridgeBundle(data.bundle, true);
    }

    window.addEventListener("message", handleBridgeMessage);
    window.postMessage(
      {
        source: "iub-genex-app",
        type: "iras-bridge-request",
        requestId,
      },
      window.location.origin,
    );

    timer = window.setTimeout(() => {
      if (settled) return;
      setBridgeStatus("unavailable");
    }, 1200);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener("message", handleBridgeMessage);
    };
  }, [ready, setStoredBundle]);

  const savedResult = useMemo(() => {
    if (!storedBundle) return null;
    return parseIrasBridgeBundle(storedBundle);
  }, [storedBundle]);
  const savedBundle = savedResult?.ok ? savedResult.bundle : null;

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
    setWarnings([]);
    setPending(null);
    setFileName(file.name);
    setReading(true);

    try {
      if (file.size > MAX_FILE_BYTES) {
        setErrors([
          "That file is over 10 MB. Export a fresh bridge file and try again.",
        ]);
        return;
      }
      const text = await file.text();
      let data: unknown;
      try {
        data = JSON.parse(text);
      } catch {
        setErrors(["The file is not valid JSON."]);
        return;
      }
      const result = parseIrasBridgeBundle(data);
      if (!result.ok) {
        setErrors(result.errors);
        return;
      }
      setPending(result.bundle);
      setWarnings(result.warnings);
    } catch {
      setErrors(["Could not read that file."]);
    } finally {
      setReading(false);
    }
  }

  function saveImport() {
    if (!pending) return;
    setStoredBundle(pending);
    setPending(null);
    setErrors([]);
    setWarnings([]);
    setFileName("");
    setNotice(
      "Saved to this browser. The Routine builder now uses these offered sections.",
    );
  }

  function discardPreview() {
    setPending(null);
    setWarnings([]);
    setErrors([]);
    setFileName("");
  }

  function removeImport() {
    if (
      !window.confirm(
        "Remove the saved IRAS import from this browser? The Routine builder returns to the fictional demo catalog.",
      )
    ) {
      return;
    }
    setStoredBundle(null);
    setPending(null);
    setWarnings([]);
    setErrors([]);
    setFileName("");
    setNotice("Import removed. The Routine builder is back to the fictional demo catalog.");
  }

  return (
    <div>
      <PageHeader
        eyebrow="Live data bridge"
        title="IRAS import"
        description="With the optional IUB Genex Bridge extension, your own IRAS planning data can sync directly from this PC or be captured from IRAS pages you open yourself, then transfer here automatically. You can also upload an exported JSON file. The IUB Genex web app never receives your IRAS password, and snapshots stay in this browser."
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
            Unofficial, own-account helper — use at your own risk.
          </span>{" "}
          IUB Genex is not affiliated with or endorsed by IUB; confirm IUB IT
          rules before live use. Direct sync runs only from the extension popup
          on your PC: your Student ID and password go straight to
          iras.iub.edu.bd over HTTPS, stay in memory for that request, and are
          never stored, logged, or sent to any IUB Genex server. The page-hook
          mode still reads only responses IRAS already loaded for you.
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
                <p className="eyebrow">Step 1</p>
                <h2 className="text-base font-semibold tracking-tight text-ink">
                  Receive bridge data
                </h2>
              </div>
            </div>

            <ol className="mt-4 space-y-2 text-xs leading-5 text-ink-2">
              {[
                "Install the unofficial IUB Genex Bridge extension once in Chrome/Edge. Store release is still planned; for the current dev preview, load the extension/ folder once via chrome://extensions → Load unpacked.",
                "Open this IRAS import page in the same browser and keep it open — it updates itself when sync finishes.",
                "Direct sync: open the extension popup, enter your own IRAS Student ID and password, and click Sync from IRAS. Credentials stay in extension memory on this PC and are sent only to iras.iub.edu.bd. Keep the popup open; offered courses can take 1–2 minutes.",
                "Or capture pages yourself: log in to IRAS normally, then open Offered Courses, Registration, and Catalogue pages so IRAS loads them.",
                "Fallback: in the extension popup click Export bridge JSON, then upload that file below.",
                "On iPhone or iPad, the Chromium bridge extension does not run in this browser flow. Upload a bridge JSON file transferred from a supported desktop browser; import stays in this browser and does not connect to IRAS.",
              ].map((step, index) => (
                <li key={step} className="flex items-start gap-2.5">
                  <span className="grid h-5 w-5 shrink-0 place-items-center rounded-full bg-surface-2 text-[10px] font-semibold text-muted">
                    {index + 1}
                  </span>
                  <span>{step}</span>
                </li>
              ))}
            </ol>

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
                "Bridge extension not detected in this browser. Upload a bridge JSON file below, or install the extension from extension/ on a supported desktop browser."}
            </p>

            <div className="mt-5 flex flex-wrap items-center gap-3">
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
                {reading ? "Reading…" : "Upload bridge JSON"}
              </button>
              {fileName && (
                <span className="inline-flex items-center gap-1.5 text-[11px] text-muted">
                  <FileText className="h-3.5 w-3.5" /> {fileName}
                </span>
              )}
            </div>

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
                    Captured {formatCaptured(shown.capturedAt)} · only
                    whitelisted fields were kept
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
                  hint="Attendance + preview"
                />
                <StatTile
                  label="Catalogue rows"
                  value={summary.catalogueRows}
                  hint="Advisor + groups"
                />
              </div>

              {summary.unknownTimeSections > 0 && (
                <p className="mt-3 rounded-xl border border-[color-mix(in_srgb,var(--warning)_26%,transparent)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)] px-3.5 py-2.5 text-[11px] leading-5 text-ink-2">
                  {summary.unknownTimeSections} offered section
                  {summary.unknownTimeSections === 1 ? "" : "s"} have an empty
                  or unreadable time. The Routine builder keeps them but flags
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
                        <p className="mt-1 text-xs font-medium text-ink">
                          {course.semester || "Semester unknown"}
                          {course.section !== null ? ` · Sec ${course.section}` : ""}
                        </p>
                        <p className="mt-0.5 text-[11px] text-muted">
                          {course.held !== null && course.attended !== null
                            ? `${course.attended} / ${course.held} classes`
                            : "No attendance counts"}
                          {course.classTime ? ` · ${course.classTime}` : ""}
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
                          Earned {row.creditsEarned || "—"} · Done{" "}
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
                      Open routine builder{" "}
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
                  Offered sections feed the Routine builder; in-progress
                  registered courses can be imported into Attendance; catalogue
                  rows appear on the Advisor page. Grades/CGPA still rely on
                  your manual records because the snapshot has no per-course
                  title, credit, or requirement-group mapping.
                </p>
              )}
            </section>
          )}
        </div>

        <div className="space-y-5">
          <section className="card animate-in p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                <ShieldCheck className="h-[18px] w-[18px]" />
              </span>
              <div>
                <p className="eyebrow">Privacy</p>
                <h2 className="text-base font-semibold tracking-tight text-ink">
                  What the bridge keeps
                </h2>
              </div>
            </div>
            <ul className="mt-4 space-y-2.5">
              {[
                "Offered sections: course code/title, credits, section, time, seats, faculty, semester.",
                "Registered courses: course code, section, semester, grade, class/attendance counts, class time.",
                "Catalogue: requirement group, course type, advisor name, credit totals.",
                "Direct sync on this PC: Student ID and password are used in extension memory for one IRAS login request only; the IRAS token stays in extension memory and is dropped when sync ends.",
                "Not saved or sent to IUB Genex: passwords, cookies, tokens, student IDs, NID, family, address, income, CGPA, admission codes, and internal catalog IDs.",
              ].map((point) => (
                <li
                  key={point}
                  className="flex items-start gap-2.5 text-xs leading-5 text-ink-2"
                >
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-brand" />
                  {point}
                </li>
              ))}
            </ul>
          </section>

          <section className="card animate-in p-5">
            <div className="flex items-center gap-2.5">
              <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-soft text-brand">
                <FileText className="h-[18px] w-[18px]" />
              </span>
              <div>
                <p className="eyebrow">Storage</p>
                <h2 className="text-base font-semibold tracking-tight text-ink">
                  Stays on this device
                </h2>
              </div>
            </div>
            <p className="mt-3 text-xs leading-5 text-muted">
              The saved snapshot lives in this browser under{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-[10px]">
                {STORAGE_KEYS.irasBundle}
              </code>
              . Nothing is uploaded to a server. Do not import someone else&apos;s
              IRAS export, and clear imported data on shared devices.
            </p>
            <p className="mt-3 text-[11px] leading-5 text-muted">
              The extension source lives in{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-[10px]">
                extension/
              </code>{" "}
              with setup notes in{" "}
              <code className="rounded bg-surface-2 px-1 py-0.5 text-[10px]">
                IRAS_BRIDGE.md
              </code>
              .
            </p>
          </section>
        </div>
      </div>
    </div>
  );
}
