"use client";

import { useState } from "react";
import { Download, ExternalLink } from "lucide-react";

const PREVIEW_EXTENSION_URL = "/downloads/iub-genex-bridge-0.4.2.zip";

export function PreviewExtensionDownload({
  settingsUrl,
}: {
  settingsUrl: string;
}) {
  const [downloadStarted, setDownloadStarted] = useState(false);
  const [settingsPopupOpened, setSettingsPopupOpened] = useState(false);

  function openSettingsWindow() {
    const popup = window.open(
      settingsUrl,
      "_blank",
      "popup,width=980,height=760",
    );
    setSettingsPopupOpened(Boolean(popup));
  }

  function startDownload() {
    setDownloadStarted(true);
    openSettingsWindow();
  }

  return (
    <div className="space-y-2">
      <a
        href={PREVIEW_EXTENSION_URL}
        download
        onClick={startDownload}
        className="btn btn-primary"
      >
        <Download className="h-4 w-4" />
        Download preview extension
      </a>
      {downloadStarted && (
        <div
          role="status"
          className="max-w-xl rounded-xl border border-line bg-surface-2/70 p-3 text-[11px] leading-5 text-ink-2"
        >
          <p>
            {settingsPopupOpened
              ? "Extension settings were opened separately."
              : "Your browser did not open the extension settings window."}{" "}
            This page stays open in its original tab. Extract the ZIP, enable
            Developer mode, and choose <strong>Load unpacked</strong>.
          </p>
          <p className="mt-1">
            When finished, close the settings window to return here. If it did
            not open, enter <code>{settingsUrl}</code> in the address bar.
            Refresh this page after installing the extension.
          </p>
          {!settingsPopupOpened && (
            <button
              type="button"
              onClick={openSettingsWindow}
              className="mt-2 inline-flex items-center gap-1 font-semibold text-brand underline"
            >
              Try opening extension settings
              <ExternalLink className="h-3 w-3" />
            </button>
          )}
        </div>
      )}
    </div>
  );
}
