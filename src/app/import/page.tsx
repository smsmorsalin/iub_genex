"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import Link from "next/link";
import {
  ArrowUpRight,
  Check,
  Circle,
  Clock,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { formatDateTime } from "@/lib/datetime";
import { detectEnvironment } from "@/lib/detect-environment";
import {
  buildIrasGradeCandidates,
  parseIrasBridgeBundle,
  replaceIrasGrades,
  summarizeIrasBundle,
  type IrasBridgeBundle,
} from "@/lib/iras";
import { getIrasSetupCompletedStepCount } from "@/lib/iras-setup";
import {
  notifyStoredStateUpdated,
  STORAGE_KEYS,
  useStoredState,
} from "@/lib/storage";

type BridgeStatus = "checking" | "connected" | "unavailable";

const EXTENSION_ZIP = "/downloads/iub-genex-bridge-0.4.4.zip";

const OS_LABELS = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  android: "Android",
  ios: "iPhone or iPad",
  other: "this device",
} as const;

const BROWSER_LABELS = {
  chrome: "Chrome",
  edge: "Edge",
  brave: "Brave",
  opera: "Opera",
  firefox: "Firefox",
  safari: "Safari",
  kiwi: "Kiwi Browser",
  mises: "Mises Browser",
  other: "this browser",
} as const;

function createRequestId(): string {
  return typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : `req-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function SetupStep({
  number,
  title,
  complete,
  active,
  children,
}: {
  number: number;
  title: string;
  complete: boolean;
  active: boolean;
  children: ReactNode;
}) {
  return (
    <li
      className={`flex items-start gap-3 rounded-xl border p-3 ${
        complete
          ? "border-[color-mix(in_srgb,var(--success)_28%,transparent)] bg-[color-mix(in_srgb,var(--success)_7%,transparent)]"
          : active
            ? "border-[color-mix(in_srgb,var(--brand)_35%,transparent)] bg-brand-soft/40"
            : "border-line bg-surface-2/40"
      }`}
      aria-label={`Step ${number}: ${title}${complete ? ", complete" : ""}`}
    >
      <span
        className={`mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-full text-[11px] font-semibold ${
          complete
            ? "bg-success text-white"
            : active
              ? "bg-brand text-white"
              : "bg-surface-2 text-muted"
        }`}
        aria-hidden="true"
      >
        {complete ? <Check className="h-3.5 w-3.5" /> : number}
      </span>
      <div className="min-w-0">
        <h3 className="text-xs font-semibold text-ink">{title}</h3>
        <div className="mt-1 text-[11px] leading-5 text-muted">{children}</div>
      </div>
    </li>
  );
}

function StatTile({ label, value }: { label: string; value: number }) {
  return (
    <div className="card-soft px-3.5 py-3">
      <p className="text-[11px] text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tracking-tight text-ink">
        {value}
      </p>
    </div>
  );
}

export default function IrasImportPage() {
  const [environment, setEnvironment] = useState<
    ReturnType<typeof detectEnvironment> | null
  >(null);
  const [storedBundle, setStoredBundle, ready] = useStoredState<
    IrasBridgeBundle | null
  >(STORAGE_KEYS.irasBundle, null);
  const [importedAt, setImportedAt] = useStoredState<string | null>(
    STORAGE_KEYS.irasImportedAt,
    null,
  );
  const [bridgeStatus, setBridgeStatus] = useState<BridgeStatus>("checking");
  const [bridgeMessage, setBridgeMessage] = useState("");
  const [probeVersion, setProbeVersion] = useState(0);
  const savedCapturedAtRef = useRef<string | null>(null);

  const savedResult = useMemo(
    () => (storedBundle ? parseIrasBridgeBundle(storedBundle) : null),
    [storedBundle],
  );
  const savedBundle = savedResult?.ok ? savedResult.bundle : null;
  const summary = useMemo(
    () => (savedBundle ? summarizeIrasBundle(savedBundle) : null),
    [savedBundle],
  );
  const rowCount = summary
    ? summary.offeredSections +
      summary.registeredCourses +
      summary.catalogueRows +
      summary.courseGroupCreditRows +
      summary.prerequisiteRows +
      summary.catalogCourses
    : 0;
  const hasSnapshot = rowCount > 0;
  const extensionDetected = bridgeStatus === "connected";
  const completedSteps = getIrasSetupCompletedStepCount(
    extensionDetected,
    hasSnapshot,
  );
  const extensionSettingsUrl =
    environment?.browser === "edge"
      ? "edge://extensions/"
      : "chrome://extensions/";

  useEffect(() => {
    const timer = window.setTimeout(
      () => setEnvironment(detectEnvironment()),
      0,
    );
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    savedCapturedAtRef.current = savedBundle?.capturedAt ?? null;
  }, [savedBundle]);

  const applyBridgeBundle = useCallback(
    (input: unknown) => {
      const result = parseIrasBridgeBundle(input);
      if (!result.ok) {
        setBridgeMessage(
          "The extension returned data that did not pass validation. Try syncing again.",
        );
        return;
      }

      const nextSummary = summarizeIrasBundle(result.bundle);
      const nextRowCount =
        nextSummary.offeredSections +
        nextSummary.registeredCourses +
        nextSummary.catalogueRows +
        nextSummary.courseGroupCreditRows +
        nextSummary.prerequisiteRows +
        nextSummary.catalogCourses;
      if (nextRowCount === 0) {
        setBridgeMessage(
          "The extension is connected. Open its popup, enter your own IRAS ID and password, and choose Sync from IRAS.",
        );
        return;
      }

      if (savedCapturedAtRef.current === result.bundle.capturedAt) {
        setBridgeMessage("Your latest IRAS snapshot is already up to date.");
        return;
      }

      const importedTime = new Date().toISOString();
      try {
        window.localStorage.setItem(
          STORAGE_KEYS.irasBundle,
          JSON.stringify(result.bundle),
        );
        window.localStorage.setItem(
          STORAGE_KEYS.irasImportedAt,
          JSON.stringify(importedTime),
        );
        const gradeBuild = buildIrasGradeCandidates(result.bundle);
        window.localStorage.setItem(
          STORAGE_KEYS.grades,
          JSON.stringify(replaceIrasGrades(gradeBuild.candidates)),
        );
        notifyStoredStateUpdated(STORAGE_KEYS.irasBundle);
      } catch {
        setBridgeMessage(
          "This browser could not save the IRAS snapshot. Check that site storage is enabled, then sync again.",
        );
        return;
      }

      savedCapturedAtRef.current = result.bundle.capturedAt;
      setStoredBundle(result.bundle);
      setImportedAt(importedTime);
      setBridgeMessage(
        result.warnings.length > 0
          ? "Sync finished. Some optional IRAS fields were unavailable; the available snapshot is saved."
          : "Sync complete. Your IRAS snapshot is saved in this browser.",
      );
    },
    [setImportedAt, setStoredBundle],
  );

  useEffect(() => {
    if (!ready) return;

    let settled = false;
    let disposed = false;
    let activeRequestId = "";
    let probes = 0;

    function stopTimers() {
      window.clearTimeout(unavailableTimer);
      window.clearInterval(probeTimer);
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
        if (data.ok && data.bundle) {
          setBridgeStatus("connected");
          applyBridgeBundle(data.bundle);
        }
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
      if (data.unavailable) {
        setBridgeStatus("unavailable");
        setBridgeMessage(
          data.error ??
            "The extension was reloaded. Refresh this page to reconnect.",
        );
        return;
      }

      setBridgeStatus("connected");
      if (!data.ok || !data.bundle) {
        setBridgeMessage(
          data.error ??
            "Extension detected. Sync from the extension popup to receive your snapshot.",
        );
        return;
      }
      applyBridgeBundle(data.bundle);
    }

    let probeTimer = 0;
    const unavailableTimer = window.setTimeout(() => {
      if (settled || disposed) return;
      setBridgeStatus("unavailable");
      setBridgeMessage(
        "Extension not detected yet. Finish step 5, then return here or refresh this page.",
      );
    }, 6000);

    window.addEventListener("message", handleBridgeMessage);
    window.addEventListener("focus", probe);
    probe();
    probeTimer = window.setInterval(() => {
      probes += 1;
      if (probes >= 5) {
        window.clearInterval(probeTimer);
        return;
      }
      probe();
    }, 900);

    return () => {
      disposed = true;
      stopTimers();
      window.removeEventListener("message", handleBridgeMessage);
      window.removeEventListener("focus", probe);
    };
  }, [applyBridgeBundle, probeVersion, ready]);

  const setupComplete = completedSteps === 6;

  return (
    <div>
      <PageHeader
        eyebrow="Automatic IRAS sync"
        title="Connect your IRAS account"
        description="Install the Bridge once, then sync from its popup. Your sanitized data transfers here automatically; there is no file upload."
        actions={
          <span className="badge badge-brand">
            <ShieldCheck className="h-3 w-3" /> Your own account only
          </span>
        }
      />

      <section
        className={`mb-5 flex items-start gap-3 rounded-2xl border p-4 ${
          environment === null
            ? "border-line bg-surface-2/40"
            : environment.isSupported
              ? "border-[color-mix(in_srgb,var(--success)_26%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)]"
              : "border-[color-mix(in_srgb,var(--warning)_30%,transparent)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)]"
        }`}
      >
        {environment === null ? (
          <RefreshCw className="mt-0.5 h-4 w-4 shrink-0 animate-spin text-muted" />
        ) : environment.isSupported ? (
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-success" />
        ) : (
          <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-warning" />
        )}
        <div className="text-xs leading-5 text-ink-2">
          <p className="font-semibold text-ink">
            {environment === null
              ? "Detecting this device and browser…"
              : `Detected: ${OS_LABELS[environment.os]} · ${
                  BROWSER_LABELS[environment.browser]
                }`}
          </p>
          <p className="mt-0.5">
            {environment === null
              ? "The setup steps will update automatically."
              : environment.isSupported
                ? "This browser supports the extension sync."
                : "For IRAS sync, use desktop Chrome, Edge, or Brave. Mobile Chrome and iPhone/iPad browsers cannot load this extension."}
          </p>
        </div>
      </section>

      <section className="card p-5 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <p className="eyebrow">Setup checklist</p>
            <h2 className="mt-0.5 text-base font-semibold text-ink">
              Follow these six steps
            </h2>
            <p className="mt-1 text-xs text-muted">
              Steps 1–5 complete automatically when this page detects the
              extension. Step 6 completes when your snapshot arrives.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setBridgeStatus("checking");
              setBridgeMessage("Checking for the extension…");
              setProbeVersion((version) => version + 1);
            }}
            className="btn btn-secondary"
          >
            <RefreshCw className="h-4 w-4" /> Check extension
          </button>
        </div>

        <ol className="mt-4 grid gap-2.5">
          <SetupStep
            number={1}
            title="Download the extension ZIP"
            complete={completedSteps >= 1}
            active={completedSteps === 0}
          >
            <a
              href={EXTENSION_ZIP}
              download
              className="inline-flex items-center gap-1 font-semibold text-brand underline underline-offset-2"
            >
              Click here to download IUB Genex Bridge
              <Download className="h-3.5 w-3.5" />
            </a>
          </SetupStep>
          <SetupStep
            number={2}
            title="Unzip the downloaded folder"
            complete={completedSteps >= 2}
            active={completedSteps === 1}
          >
            Extract the ZIP in Downloads or another folder you can find.
          </SetupStep>
          <SetupStep
            number={3}
            title="Open your browser extensions"
            complete={completedSteps >= 3}
            active={completedSteps === 2}
          >
            {environment?.os === "android" ? (
              "In Kiwi or Mises, open the browser menu and go to Extensions."
            ) : environment?.os === "ios" ? (
              "Use a desktop Chrome, Edge, or Brave browser; extension setup is not available here."
            ) : environment === null ? (
              "Detecting browser extension settings…"
            ) : (
              <a
                href={extensionSettingsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 font-semibold text-brand underline underline-offset-2"
              >
                Open {environment.browser === "edge" ? "Edge" : "Chrome"} extensions
                <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </SetupStep>
          <SetupStep
            number={4}
            title="Enable Developer mode"
            complete={completedSteps >= 4}
            active={completedSteps === 3}
          >
            Turn on the Developer mode switch on the extensions page.
          </SetupStep>
          <SetupStep
            number={5}
            title="Load the unzipped folder"
            complete={completedSteps >= 5}
            active={completedSteps === 4}
          >
            Choose <strong>Load unpacked</strong> and select the extracted
            <code className="mx-1 rounded bg-surface-2 px-1 py-0.5">
              iub-genex-bridge-0.4.4
            </code>
            folder containing <code>manifest.json</code>. When detected, steps
            1–5 turn green.
          </SetupStep>
          <SetupStep
            number={6}
            title="Sign in to IRAS and sync"
            complete={completedSteps >= 6}
            active={completedSteps === 5}
          >
            Open the IUB Genex Bridge popup, enter your own IRAS ID and
            password, then choose <strong>Sync from IRAS</strong>. Keep the
            popup open for about 1–2 minutes. Your data transfers here
            automatically.
          </SetupStep>
        </ol>

        <p
          role="status"
          className={`mt-4 rounded-xl border px-3.5 py-3 text-xs leading-5 ${
            extensionDetected
              ? "border-[color-mix(in_srgb,var(--success)_25%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)] text-ink-2"
              : "border-line bg-surface-2/60 text-muted"
          }`}
        >
          {bridgeStatus === "checking" && "Checking for IUB Genex Bridge…"}
          {bridgeStatus === "connected" &&
            (bridgeMessage || "Extension detected. Ready to sync.")}
          {bridgeStatus === "unavailable" &&
            (bridgeMessage || "Extension not detected in this browser tab.")}
        </p>
      </section>

      {savedBundle && summary && hasSnapshot && (
        <section className="card mt-5 p-5 sm:p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="eyebrow">Latest sync</p>
              <h2 className="mt-0.5 text-base font-semibold text-ink">
                Bridge snapshot
              </h2>
              <p className="mt-1 flex items-center gap-1.5 text-xs text-muted">
                <Clock className="h-3.5 w-3.5" />
                Fetched {formatDateTime(savedBundle.capturedAt)}
              </p>
            </div>
            <span className="badge badge-success">
              {setupComplete ? "Sync complete" : "Snapshot saved"}
            </span>
          </div>

          <div className="card-soft mt-4 flex flex-wrap items-center justify-between gap-3 px-3.5 py-3">
            <div className="min-w-0">
              <p className="text-[10px] font-semibold uppercase tracking-wide text-muted">
                IRAS profile
              </p>
              <p className="mt-1 text-sm font-semibold text-ink">
                {savedBundle.profile?.studentName || "Guest"}
              </p>
            </div>
            <p className="text-xs text-muted">
              Student ID:{" "}
              <span className="font-mono font-semibold text-ink-2">
                {savedBundle.profile?.studentId || "Not provided"}
              </span>
            </p>
            <p className="text-xs text-muted">
              Received by Genex:{" "}
              <span className="font-medium text-ink-2">
                {formatDateTime(importedAt)}
              </span>
            </p>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3">
            <StatTile label="Offered sections" value={summary.offeredSections} />
            <StatTile label="Registered courses" value={summary.registeredCourses} />
            <StatTile label="Catalogue rows" value={summary.catalogueRows} />
            <StatTile
              label="Credits by group"
              value={summary.courseGroupCreditRows}
            />
            <StatTile label="Prerequisites" value={summary.prerequisiteRows} />
            <StatTile label="Catalog courses" value={summary.catalogCourses} />
          </div>

          <Link href="/routine" className="btn btn-primary mt-4">
            Open Course Planning <ArrowUpRight className="h-4 w-4" />
          </Link>
        </section>
      )}

      {!hasSnapshot && (
        <p className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-muted">
          <Circle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          No IRAS snapshot is saved in this browser yet.
        </p>
      )}

      <p className="mt-5 text-[11px] leading-5 text-muted">
        Your IRAS password and token stay in the extension and go only to IRAS.
        The sanitized snapshot is stored in this browser&apos;s local storage;
        there is no Genex account or server upload. Use only your own IRAS
        account.
      </p>
    </div>
  );
}
