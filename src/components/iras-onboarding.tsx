"use client";

import { useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowUpRight,
  Check,
  CheckCircle2,
  ChevronRight,
  Monitor,
  Smartphone,
  TabletSmartphone,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import { IrasSetupSlideshow } from "@/components/iras-setup-slideshow";
import { PreviewExtensionDownload } from "@/components/preview-extension-download";
import {
  detectDeviceFamily,
  detectEnvironment,
  type DeviceFamily,
  type EnvironmentBrowser,
  type EnvironmentOS,
} from "@/lib/detect-environment";
import {
  IRAS_BRIDGE_CHROME_STORE_URL,
  IRAS_BRIDGE_EDGE_STORE_URL,
} from "@/lib/site";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

const DEVICE_OPTIONS: Array<{
  id: DeviceFamily;
  label: string;
  icon: typeof Monitor;
}> = [
  { id: "desktop", label: "Desktop", icon: Monitor },
  { id: "android", label: "Android", icon: Smartphone },
  { id: "ios", label: "iPhone / iPad", icon: TabletSmartphone },
];

const OS_LABELS: Record<EnvironmentOS, string> = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  android: "Android",
  ios: "iOS",
  other: "your device",
};

const BROWSER_LABELS: Record<EnvironmentBrowser, string> = {
  chrome: "Google Chrome",
  edge: "Microsoft Edge",
  brave: "Brave",
  opera: "Opera",
  firefox: "Firefox",
  safari: "Safari",
  kiwi: "Kiwi Browser",
  mises: "Mises Browser",
  other: "your browser",
};

const DEVICE_STEPS: Record<DeviceFamily, string[]> = {
  desktop: [
    "Use Chrome, Edge, or Brave for the smoothest extension setup.",
    "Install IUB Genex Bridge from the browser store. For testing, use the advanced manual setup below.",
    "Open IRAS, open the IUB Genex Bridge popup, then sync while the Genex IRAS import page is open.",
  ],
  android: [
    "Install Kiwi Browser or Mises Browser from Google Play; regular Chrome for Android does not install this extension.",
    "Open this portal in Kiwi or Mises, then install IUB Genex Bridge from its browser store.",
    "Sign in to IRAS in the same browser, sync from the extension popup, and open Genex IRAS import.",
  ],
  ios: [
    "Use Safari for IRAS. Browser extensions from the Chrome Web Store are not supported on iPhone or iPad.",
    "Get a bridge JSON export from a device where IUB Genex Bridge is installed.",
    "Return to Genex and upload that JSON file on the IRAS import page.",
  ],
};

const PLAY_STORE_SEARCH =
  "https://play.google.com/store/search?c=apps&q=";

export function IrasOnboarding() {
  const router = useRouter();
  const environment = useMemo(() => detectEnvironment(), []);
  const detectedDevice = detectDeviceFamily(environment.os);
  const [storedBundle] = useStoredState(STORAGE_KEYS.irasBundle, null);
  const [dismissed, setDismissed, ready] = useStoredState(
    STORAGE_KEYS.irasOnboarding,
    false,
  );
  const [showNoIrasWarning, setShowNoIrasWarning] = useState(false);
  const [selectedDevice, setSelectedDevice] =
    useState<DeviceFamily>(detectedDevice);
  const [showSlideshow, setShowSlideshow] = useState(false);
  const [extensionCheckComplete, setExtensionCheckComplete] = useState(false);

  useEffect(() => {
    if (!ready || storedBundle || dismissed) return;

    const requestId = `detect-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let active = true;
    let probes = 0;

    function sendProbe() {
      if (!active) return;
      window.postMessage(
        {
          source: "iub-genex-app",
          type: "iras-bridge-detect",
          requestId,
        },
        window.location.origin,
      );
    }

    // Retry briefly instead of a single 350 ms check: the content script is
    // injected at document_start, but a busy page or slow hydration can delay
    // the page listener and a single early probe can be missed.
    const probeTimer = window.setInterval(() => {
      probes += 1;
      if (probes >= 5) {
        window.clearInterval(probeTimer);
        return;
      }
      sendProbe();
    }, 350);
    const timeout = window.setTimeout(() => {
      if (!active) return;
      active = false;
      window.clearInterval(probeTimer);
      setExtensionCheckComplete(true);
    }, 2000);

    function handleExtensionDetection(event: MessageEvent) {
      if (!active) return;
      if (event.source !== window || event.origin !== window.location.origin) {
        return;
      }
      const message = event.data;
      if (
        message?.source !== "iub-genex-bridge" ||
        message.type !== "iras-bridge-detected" ||
        message.requestId !== requestId ||
        message.installed !== true
      ) {
        return;
      }

      active = false;
      window.clearInterval(probeTimer);
      window.clearTimeout(timeout);
      setDismissed(true);
    }

    window.addEventListener("message", handleExtensionDetection);
    sendProbe();

    return () => {
      active = false;
      window.clearInterval(probeTimer);
      window.clearTimeout(timeout);
      window.removeEventListener("message", handleExtensionDetection);
    };
  }, [dismissed, ready, setDismissed, storedBundle]);

  if (!ready || storedBundle || dismissed || !extensionCheckComplete) {
    return null;
  }

  const useEdgeStore =
    environment.browser === "edge" && Boolean(IRAS_BRIDGE_EDGE_STORE_URL);
  const installUrl = useEdgeStore
    ? IRAS_BRIDGE_EDGE_STORE_URL
    : IRAS_BRIDGE_CHROME_STORE_URL;
  const installLabel = useEdgeStore ? "Install for Edge" : "Add to Chrome";
  const extensionSettingsUrl =
    environment.browser === "edge"
      ? "edge://extensions/"
      : "chrome://extensions/";
  function startImport() {
    setDismissed(true);
    router.push("/import?start=1");
  }

  function continueWithoutIras() {
    setDismissed(true);
    setShowNoIrasWarning(false);
    router.push("/");
  }

  function closeOnboarding() {
    setDismissed(true);
  }

  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="iras-welcome-title"
    >
      <section className="card my-auto w-full max-w-2xl animate-in overflow-hidden shadow-2xl">
        <div className="max-h-[min(92vh,780px)] overflow-y-auto p-5 sm:p-7">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow">Welcome to IUB Genex</p>
              <h2
                id="iras-welcome-title"
                className="mt-1 text-xl font-semibold tracking-tight text-ink"
              >
                Start with your IRAS data
              </h2>
              <p className="mt-2 max-w-xl text-sm leading-6 text-muted">
                Use your own IRAS data for course planning. Your password is
                never entered on the IUB Genex website.
              </p>
            </div>
            <button
              type="button"
              onClick={closeOnboarding}
              aria-label="Close setup guide"
              className="btn btn-ghost h-9 w-9 shrink-0 p-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <section
            aria-label="Browser recommendation"
            className={`mt-5 rounded-2xl border p-4 ${
              environment.isRecommended
                ? "border-[color-mix(in_srgb,var(--success)_26%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)]"
                : "border-[color-mix(in_srgb,var(--warning)_30%,transparent)] bg-[color-mix(in_srgb,var(--warning)_8%,transparent)]"
            }`}
          >
            <div className="flex items-start gap-3">
              {environment.isRecommended ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              ) : (
                <TriangleAlert className="mt-0.5 h-5 w-5 shrink-0 text-warning" />
              )}
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-ink">
                  Best browser for {OS_LABELS[environment.os]}
                </p>
                <p className="mt-1 text-xs leading-5 text-ink-2">
                  {environment.os === "android"
                    ? "Use Kiwi Browser or Mises Browser for extension support."
                    : environment.os === "ios"
                      ? "Use Safari for the no-extension file-import option."
                      : "Use Google Chrome, Microsoft Edge, or Brave (Chromium-based)."}
                </p>
                <div className="mt-2">
                  {environment.isRecommended ? (
                    <span className="badge badge-success">
                      <Check className="h-3 w-3" />
                      {environment.isSupported
                        ? "You're using a supported browser"
                        : "Safari is recommended for manual import"}
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-warning">
                      <TriangleAlert className="h-3.5 w-3.5" />
                      You&apos;re using {BROWSER_LABELS[environment.browser]}; switch
                      for the smoothest setup.
                    </span>
                  )}
                  <p className="mt-1 text-[10px] text-muted">
                    Detected: {OS_LABELS[environment.os]} ·{" "}
                    {BROWSER_LABELS[environment.browser]}
                  </p>
                </div>
              </div>
            </div>
          </section>

          <div className="mt-5">
            <div className="flex flex-wrap gap-2" aria-label="Choose device instructions">
              {DEVICE_OPTIONS.map(({ id, label, icon: Icon }) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setSelectedDevice(id)}
                  aria-pressed={selectedDevice === id}
                  className={`btn focus-ring ${
                    selectedDevice === id ? "btn-primary" : "btn-secondary"
                  }`}
                >
                  <Icon className="h-4 w-4" />
                  {label}
                  {id === detectedDevice && (
                    <span className="sr-only">(detected device)</span>
                  )}
                </button>
              ))}
            </div>
          </div>

          {showNoIrasWarning ? (
            <div className="mt-5 rounded-2xl border border-line bg-surface-2 p-4">
              <p className="eyebrow">Continue without IRAS</p>
              <h3 className="mt-1 text-base font-semibold text-ink">
                What won&apos;t be available
              </h3>
              <p className="mt-2 text-sm leading-6 text-muted">
                You can still enter grades and attendance manually and use the
                CGPA calculator. Live offered courses, imported registered-course
                attendance, and catalogue-based advisor information need IRAS
                data.
              </p>
              <div className="mt-4 flex flex-wrap justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowNoIrasWarning(false)}
                  className="btn btn-secondary"
                >
                  Go back
                </button>
                <button
                  type="button"
                  onClick={continueWithoutIras}
                  className="btn btn-primary"
                >
                  Continue to dashboard
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="mt-5">
                <p className="eyebrow">
                  {selectedDevice === "ios"
                    ? "No extension needed"
                    : `${selectedDevice === "android" ? "Android" : "Desktop"} setup`}
                </p>
                <ol className="mt-3 space-y-3">
                  {DEVICE_STEPS[selectedDevice].map((step, index) => (
                    <li key={step} className="flex items-start gap-3">
                      <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-soft text-[11px] font-semibold text-brand">
                        {index + 1}
                      </span>
                      <span className="pt-0.5 text-sm leading-5 text-ink-2">
                        {step}
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              {selectedDevice === "desktop" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  {installUrl ? (
                    <a
                      href={installUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary"
                    >
                      {installLabel}
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  ) : (
                    <PreviewExtensionDownload settingsUrl={extensionSettingsUrl} />
                  )}
                </div>
              )}

              {selectedDevice === "android" && (
                <div className="mt-4 flex flex-wrap gap-2">
                  <a
                    href={`${PLAY_STORE_SEARCH}Kiwi%20Browser`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                  >
                    Get Kiwi Browser
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                  <a
                    href={`${PLAY_STORE_SEARCH}Mises%20Browser`}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn btn-secondary"
                  >
                    Get Mises Browser
                    <ArrowUpRight className="h-4 w-4" />
                  </a>
                  {IRAS_BRIDGE_CHROME_STORE_URL && (
                    <a
                      href={IRAS_BRIDGE_CHROME_STORE_URL}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="btn btn-primary"
                    >
                      Install Extension
                      <ArrowUpRight className="h-4 w-4" />
                    </a>
                  )}
                </div>
              )}

              {selectedDevice === "desktop" && (
                <details className="mt-4 rounded-xl border border-line bg-surface-2/50 px-3.5 py-3">
                  <summary className="cursor-pointer text-xs font-medium text-ink">
                    Advanced: Manual Load Unpacked (developers / testers)
                  </summary>
                  <ol className="mt-3 list-decimal space-y-2 pl-4 text-[11px] leading-5 text-muted">
                    <li>
                      {installUrl
                        ? "Use the preview download below, then extract the ZIP."
                        : "Download and extract the preview ZIP using the button above."}
                    </li>
                    <li>
                      Open the extension settings page, enable Developer mode,
                      choose <strong>Load unpacked</strong>, and select the
                      extracted extension folder containing <code>manifest.json</code>.
                    </li>
                    <li>Pin the extension and reload IRAS.</li>
                  </ol>
                  {installUrl && (
                    <div className="mt-3">
                      <PreviewExtensionDownload
                        settingsUrl={extensionSettingsUrl}
                      />
                    </div>
                  )}
                </details>
              )}

              <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-line pt-4">
                <button
                  type="button"
                  onClick={startImport}
                  className="btn btn-primary"
                >
                  {selectedDevice === "ios" ? (
                    <>
                      <Upload className="h-4 w-4" />
                      Open file import
                    </>
                  ) : (
                    <>
                      Open IRAS import
                      <ChevronRight className="h-4 w-4" />
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setShowSlideshow(true)}
                  className="btn btn-secondary"
                >
                  How it works (Visual Guide)
                </button>
                <button
                  type="button"
                  onClick={() => setShowNoIrasWarning(true)}
                  className="btn btn-ghost"
                >
                  Continue without IRAS
                </button>
              </div>

              {selectedDevice === "ios" && (
                <p className="mt-3 text-[11px] leading-5 text-muted">
                  The current manual importer accepts an IUB Genex Bridge JSON
                  export; it does not parse copied IRAS course tables.
                </p>
              )}
              {selectedDevice === "android" &&
                !IRAS_BRIDGE_CHROME_STORE_URL && (
                <p className="mt-3 text-[11px] leading-5 text-muted">
                  The store listing is not configured yet. Use a desktop browser
                  to install the preview build, or import an exported bridge
                  file manually.
                </p>
              )}
            </>
          )}
        </div>
      </section>
      {showSlideshow && (
        <IrasSetupSlideshow
          device={selectedDevice}
          onClose={() => setShowSlideshow(false)}
        />
      )}
    </div>
  );
}
