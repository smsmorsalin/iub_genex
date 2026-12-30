"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Check,
  CheckCircle2,
  Download,
  ExternalLink,
  RefreshCw,
  ShieldCheck,
  TriangleAlert,
} from "lucide-react";
import { PageHeader } from "@/components/page-header";
import { formatDateTime } from "@/lib/datetime";
import { detectDeviceFamily, detectEnvironment } from "@/lib/detect-environment";
import { parseIrasBridgeBundle, type IrasBridgeBundle } from "@/lib/iras";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

const PREVIEW_EXTENSION_URL = "/downloads/iub-genex-bridge-0.4.4.zip";
const EMPTY_PROGRESS = {
  downloaded: false,
  extracted: false,
  extensionsOpened: false,
  developerMode: false,
};

const DATA_SECTIONS = [
  { key: "offeredSections", label: "Offered course sections" },
  { key: "registeredCourses", label: "Registered and past courses" },
  { key: "catalogue", label: "Degree catalogue and requirements" },
  { key: "courseGroupCredits", label: "Credits by course group" },
  { key: "prerequisites", label: "Prerequisites" },
  { key: "catalogCourses", label: "Foundation and major course catalog" },
] as const;

function StepCard({
  number,
  title,
  detail,
  complete,
  children,
}: {
  number: number;
  title: string;
  detail: string;
  complete: boolean;
  children?: React.ReactNode;
}) {
  return (
    <li
      className={`rounded-2xl border p-4 transition ${
        complete
          ? "border-[color-mix(in_srgb,var(--success)_32%,transparent)] bg-[color-mix(in_srgb,var(--success)_7%,transparent)]"
          : "border-line bg-surface-2/45"
      }`}
    >
      <div className="flex items-start gap-3">
        <span
          className={`mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-full border text-xs font-semibold ${
            complete
              ? "border-success bg-success text-white"
              : "border-line bg-surface text-muted"
          }`}
          aria-label={complete ? `Step ${number} complete` : `Step ${number}`}
        >
          {complete ? <Check className="h-4 w-4" /> : number}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-sm font-semibold text-ink">{title}</h2>
            {complete && (
              <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-success">
                <CheckCircle2 className="h-3.5 w-3.5" /> Complete
              </span>
            )}
          </div>
          <p className="mt-1 text-xs leading-5 text-muted">{detail}</p>
          {children && <div className="mt-3">{children}</div>}
        </div>
      </div>
    </li>
  );
}

export default function IrasImportPage() {
  const environment = useMemo(() => detectEnvironment(), []);
  const device = detectDeviceFamily(environment.os);
  const settingsUrl = environment.browser === "edge" ? "edge://extensions/" : "chrome://extensions/";
  const extensionBrowserName =
    environment.browser === "edge"
      ? "Edge"
      : environment.browser === "kiwi"
        ? "Kiwi"
        : environment.browser === "mises"
          ? "Mises"
          : "Chrome";
  const [storedBundle] = useStoredState<IrasBridgeBundle | null>(STORAGE_KEYS.irasBundle, null);
  const [syncedAt] = useStoredState<string | null>(STORAGE_KEYS.irasImportedAt, null);
  const [progress, setProgress, progressReady] = useStoredState(STORAGE_KEYS.irasSetupProgress, EMPTY_PROGRESS);
  const [extensionDetected, setExtensionDetected] = useState(false);
  const [checkAgain, setCheckAgain] = useState(0);

  useEffect(() => {
    const requestId = `iras-setup-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let attempts = 0;
    function probe() {
      window.postMessage(
        { source: "iub-genex-app", type: "iras-bridge-detect", requestId },
        window.location.origin,
      );
    }
    function receive(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      if (
        event.data?.source === "iub-genex-bridge" &&
        event.data?.type === "iras-bridge-detected" &&
        event.data?.requestId === requestId &&
        event.data?.installed === true
      ) {
        setExtensionDetected(true);
      }
    }
    window.addEventListener("message", receive);
    probe();
    const timer = window.setInterval(() => {
      attempts += 1;
      if (attempts >= 5) {
        window.clearInterval(timer);
        return;
      }
      probe();
    }, 350);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("message", receive);
    };
  }, [checkAgain]);

  const parsed = storedBundle ? parseIrasBridgeBundle(storedBundle) : null;
  const bundle = parsed?.ok ? parsed.bundle : null;
  const hasSyncedData = Boolean(
    bundle &&
      DATA_SECTIONS.some((section) => bundle[section.key].length > 0),
  );
  const extensionLoaded = extensionDetected || hasSyncedData;
  const updateProgress = (key: keyof typeof EMPTY_PROGRESS, value: boolean) => {
    setProgress({ ...progress, [key]: value });
  };
  const openExtensionsPage = () => {
    const opened = window.open(settingsUrl, "_blank", "popup,width=980,height=760");
    if (opened) updateProgress("extensionsOpened", true);
  };

  const installableBrowser =
    environment.isSupported && (device === "desktop" || device === "android");
  const unsupportedMessage =
    device === "ios"
      ? "iPhone and iPad do not support this extension. Use IUB Genex in a supported desktop browser, or a compatible Android browser."
      : !installableBrowser
        ? "This browser cannot load the bridge. Use Chrome, Edge, or Brave on desktop, or Kiwi Browser or Mises Browser on Android."
        : "Download the extension below and follow the setup steps. Your IRAS password is entered only in the extension popup, never on this website.";

  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow="Automatic same-browser sync"
        title="Import IRAS data"
        description="Set up the IUB Genex Bridge once. After that, sync your IRAS data from the extension whenever you want; open Genex pages update automatically."
      />

      <section className="card p-4 sm:p-5">
        <div className="flex items-start gap-3">
          {installableBrowser ? (
            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-success" />
          ) : (
            <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
          )}
          <div>
            <p className="text-sm font-semibold text-ink">
              Detected: {environment.os === "ios" ? "iPhone / iPad" : environment.os} · {environment.browser}
            </p>
            <p className="mt-1 text-xs leading-5 text-muted">{unsupportedMessage}</p>
          </div>
        </div>
      </section>

      <section className="card p-4 sm:p-5">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <p className="eyebrow">Setup checklist</p>
            <h2 className="mt-1 text-base font-semibold tracking-tight text-ink">
              Follow these steps in order
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setCheckAgain((value) => value + 1)}
            className="btn btn-secondary px-3 py-2 text-xs"
          >
            <RefreshCw className="h-3.5 w-3.5" /> Check extension
          </button>
        </div>

        <ol className="mt-4 grid gap-3">
          <StepCard
            number={1}
            title="Download the extension ZIP"
            detail="Download the preview extension to your device. The file is named iub-genex-bridge-0.4.4.zip."
            complete={extensionLoaded || (progressReady && progress.downloaded)}
          >
            <a
              href={PREVIEW_EXTENSION_URL}
              download
              onClick={() => updateProgress("downloaded", true)}
              className="btn btn-primary px-3 py-2 text-xs"
            >
              <Download className="h-4 w-4" /> Click here to download
            </a>
          </StepCard>

          <StepCard
            number={2}
            title="Unzip the downloaded file"
            detail="Extract it from your Downloads folder. You should get one folder named iub-genex-bridge-0.4.4."
            complete={extensionLoaded || (progressReady && progress.extracted)}
          >
            <button
              type="button"
              onClick={() => updateProgress("extracted", !progress.extracted)}
              className="btn btn-secondary px-3 py-2 text-xs"
            >
              {progress.extracted ? "Mark as not done" : "I extracted the folder"}
            </button>
          </StepCard>

          <StepCard
            number={3}
            title="Open your browser’s extensions page"
            detail={
              environment.isSupported
                ? "Use the extensions page in the same browser where you use IUB Genex."
                : "First open IUB Genex in a supported browser, then continue with the extension setup there."
            }
            complete={extensionLoaded || (progressReady && progress.extensionsOpened)}
          >
            {environment.isSupported && (
              <button
                type="button"
                onClick={openExtensionsPage}
                className="btn btn-secondary px-3 py-2 text-xs"
              >
                Open {extensionBrowserName} extensions
                <ExternalLink className="h-3.5 w-3.5" />
              </button>
            )}
          </StepCard>

          <StepCard
            number={4}
            title="Turn on Developer mode"
            detail="Enable the Developer mode switch in the top-right corner of the extensions page."
            complete={extensionLoaded || (progressReady && progress.developerMode)}
          >
            <button
              type="button"
              onClick={() => updateProgress("developerMode", !progress.developerMode)}
              className="btn btn-secondary px-3 py-2 text-xs"
            >
              {progress.developerMode ? "Developer mode enabled" : "I enabled Developer mode"}
            </button>
          </StepCard>

          <StepCard
            number={5}
            title="Load the unzipped folder"
            detail="Choose Load unpacked, then select the iub-genex-bridge-0.4.4 folder itself. It must contain manifest.json, icons, and src. Reload this page after loading it."
            complete={extensionLoaded}
          >
            {extensionLoaded ? (
              <p className="text-xs font-medium text-success">IUB Genex Bridge is detected in this browser.</p>
            ) : (
              <p className="text-xs text-muted">Waiting for the extension to appear on this page.</p>
            )}
          </StepCard>

          <StepCard
            number={6}
            title="Sign in and sync with IRAS"
            detail="Open the IUB Genex Bridge popup, enter your IRAS ID and password, choose Sync with IRAS, and keep the popup open. This can take 1–2 minutes."
            complete={hasSyncedData}
          >
            {!hasSyncedData && (
              <p className="text-xs text-muted">
                After syncing, this step turns green and the summary below fills in automatically.
              </p>
            )}
          </StepCard>
        </ol>
      </section>

      {hasSyncedData && bundle && (
        <section className="card overflow-hidden">
          <div className="border-b border-line p-4 sm:p-5">
            <p className="eyebrow">Latest sync</p>
            <div className="mt-1 flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-ink">
                  {bundle.profile?.studentName || "Guest"}
                  {bundle.profile?.studentId ? ` (${bundle.profile.studentId})` : ""}
                </h2>
                <p className="mt-1 text-xs text-muted">
                  Fetched {formatDateTime(syncedAt ?? bundle.capturedAt)}
                </p>
              </div>
              <span className="badge badge-success">Data synced</span>
            </div>
          </div>
          <ul className="divide-y divide-line">
            {DATA_SECTIONS.map((section) => (
              <li key={section.key} className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
                <span className="text-xs font-medium text-ink-2">{section.label}</span>
                <span className="shrink-0 rounded-full border border-line bg-surface-2 px-2.5 py-1 text-xs font-semibold tabular-nums text-ink">
                  {bundle[section.key].length} rows
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      <p className="px-1 text-[11px] leading-5 text-muted">
        Your data stays in this browser. The extension sends your sign-in directly to IRAS; IUB Genex never receives your password or IRAS token.
      </p>
    </div>
  );
}
