"use client";

import { useEffect, useMemo, useState } from "react";
import { usePathname } from "next/navigation";
import { CheckCircle2, Monitor, Smartphone, TabletSmartphone, TriangleAlert, X } from "lucide-react";
import { PreviewExtensionDownload } from "@/components/preview-extension-download";
import { detectDeviceFamily, detectEnvironment, type DeviceFamily } from "@/lib/detect-environment";
import { IRAS_BRIDGE_CHROME_STORE_URL, IRAS_BRIDGE_EDGE_STORE_URL } from "@/lib/site";
import { STORAGE_KEYS, useStoredState } from "@/lib/storage";

const LABELS: Record<DeviceFamily, string> = {
  desktop: "Desktop",
  android: "Android",
  ios: "iPhone / iPad",
};

const OS_LABELS = {
  windows: "Windows",
  macos: "macOS",
  linux: "Linux",
  android: "Android",
  ios: "iOS",
  other: "your device",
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
  other: "your browser",
} as const;

const DEVICE_ICONS = {
  desktop: Monitor,
  android: Smartphone,
  ios: TabletSmartphone,
};

const PLAY_STORE_SEARCH = "https://play.google.com/store/search?c=apps&q=";

function hasProfile(bundle: unknown): boolean {
  if (!bundle || typeof bundle !== "object") return false;
  const profile = (bundle as { profile?: { studentName?: unknown; studentId?: unknown } }).profile;
  return Boolean(
    (typeof profile?.studentName === "string" && profile.studentName.trim()) ||
      (typeof profile?.studentId === "string" && profile.studentId.trim()),
  );
}

export function IrasOnboarding() {
  const pathname = usePathname();
  const environment = useMemo(() => detectEnvironment(), []);
  const detectedDevice = detectDeviceFamily(environment.os);
  const [storedBundle] = useStoredState(STORAGE_KEYS.irasBundle, null);
  const [dismissed, setDismissed, ready] = useStoredState(
    STORAGE_KEYS.irasOnboarding,
    false,
  );
  const [checkComplete, setCheckComplete] = useState(false);
  const [extensionDetected, setExtensionDetected] = useState(false);

  useEffect(() => {
    if (!ready || pathname === "/import" || hasProfile(storedBundle) || dismissed) return;
    const requestId = `detect-${Date.now()}-${Math.random().toString(36).slice(2)}`;
    let active = true;
    let probes = 0;

    function sendProbe() {
      window.postMessage(
        { source: "iub-genex-app", type: "iras-bridge-detect", requestId },
        window.location.origin,
      );
    }
    function onMessage(event: MessageEvent) {
      if (event.source !== window || event.origin !== window.location.origin) return;
      const message = event.data;
      if (
        message?.source !== "iub-genex-bridge" ||
        message.type !== "iras-bridge-detected" ||
        message.requestId !== requestId ||
        message.installed !== true
      ) return;
      setExtensionDetected(true);
    }

    window.addEventListener("message", onMessage);
    sendProbe();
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
      setCheckComplete(true);
      window.clearInterval(probeTimer);
    }, 2000);

    return () => {
      active = false;
      window.clearInterval(probeTimer);
      window.clearTimeout(timeout);
      window.removeEventListener("message", onMessage);
    };
  }, [dismissed, pathname, ready, storedBundle]);

  if (!ready || pathname === "/import" || hasProfile(storedBundle) || dismissed || !checkComplete) return null;

  const useEdgeStore = environment.browser === "edge" && Boolean(IRAS_BRIDGE_EDGE_STORE_URL);
  const storeUrl = useEdgeStore ? IRAS_BRIDGE_EDGE_STORE_URL : IRAS_BRIDGE_CHROME_STORE_URL;
  const settingsUrl = environment.browser === "edge" ? "edge://extensions/" : "chrome://extensions/";
  const DeviceIcon = DEVICE_ICONS[detectedDevice];

  return (
    <div
      className="fixed inset-0 z-[100] grid place-items-center overflow-y-auto bg-black/65 p-3 backdrop-blur-sm sm:p-5"
      role="dialog"
      aria-modal="true"
      aria-labelledby="iras-welcome-title"
    >
      <section className="card my-auto w-full max-w-lg animate-in overflow-hidden shadow-2xl">
        <div className="p-5 sm:p-6">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="eyebrow">IRAS sync setup</p>
              <h2 id="iras-welcome-title" className="mt-1 text-xl font-semibold tracking-tight text-ink">
                Connect your IRAS data
              </h2>
              <p className="mt-2 text-sm leading-6 text-muted">
                Your device is detected automatically. Sync once in the IUB Genex extension and your open Genex pages update by themselves.
              </p>
            </div>
            <button
              type="button"
              onClick={() => setDismissed(true)}
              aria-label="Close sync setup"
              className="btn btn-ghost h-9 w-9 shrink-0 p-0"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className={`mt-5 rounded-2xl border p-4 ${extensionDetected ? "border-[color-mix(in_srgb,var(--success)_26%,transparent)] bg-[color-mix(in_srgb,var(--success)_8%,transparent)]" : "border-line bg-surface-2/60"}`}>
            <div className="flex items-start gap-3">
              {extensionDetected ? (
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-success" />
              ) : (
                <DeviceIcon className="mt-0.5 h-5 w-5 shrink-0 text-brand" />
              )}
              <div className="min-w-0">
                <p className="text-sm font-semibold text-ink">
                  {extensionDetected ? "IUB Genex Bridge detected" : `${LABELS[detectedDevice]} · ${OS_LABELS[environment.os]} · ${BROWSER_LABELS[environment.browser]}`}
                </p>
                <p className="mt-1 text-xs leading-5 text-ink-2">
                  {extensionDetected
                    ? "Open the extension from your browser toolbar, enter your IRAS sign-in, and choose Sync with IRAS."
                    : detectedDevice === "ios"
                      ? "The sync extension does not run on iPhone or iPad. Use IUB Genex in a desktop browser, or a supported Android browser."
                      : detectedDevice === "android"
                        ? "Use Kiwi Browser or Mises Browser, install IUB Genex Bridge there, then sync while Genex is open in that same browser."
                        : environment.isSupported
                          ? "Install IUB Genex Bridge for this browser, then open its popup and choose Sync with IRAS."
                          : "This browser does not support the bridge. Open IUB Genex in Chrome, Edge, or Brave to sync your IRAS data."}
                </p>
              </div>
            </div>
          </div>

          {!extensionDetected && detectedDevice === "desktop" && environment.isSupported && (
            <div className="mt-4">
              {storeUrl ? (
                <a href={storeUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">
                  Add extension
                </a>
              ) : (
                <PreviewExtensionDownload settingsUrl={settingsUrl} />
              )}
            </div>
          )}
          {!extensionDetected && detectedDevice === "android" && (
            <div className="mt-4 flex flex-wrap gap-2">
              <a href={`${PLAY_STORE_SEARCH}Kiwi%20Browser`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">Get Kiwi Browser</a>
              <a href={`${PLAY_STORE_SEARCH}Mises%20Browser`} target="_blank" rel="noopener noreferrer" className="btn btn-secondary">Get Mises Browser</a>
              {storeUrl && <a href={storeUrl} target="_blank" rel="noopener noreferrer" className="btn btn-primary">Get the extension</a>}
            </div>
          )}

          <p className="mt-4 flex items-start gap-2 text-[11px] leading-5 text-muted">
            <TriangleAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-warning" />
            Your data is stored only in this browser. To use another device, sync separately in its supported browser.
          </p>
          <div className="mt-5 flex justify-end border-t border-line pt-4">
            <button type="button" onClick={() => setDismissed(true)} className="btn btn-secondary">
              Got it
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
