(() => {
  const REQUEST_SOURCE = "iub-genex-app";
  const RESPONSE_SOURCE = "iub-genex-bridge";
  const DETECT_REQUEST_TYPE = "iras-bridge-detect";
  const DETECT_RESPONSE_TYPE = "iras-bridge-detected";
  const REQUEST_TYPE = "iras-bridge-request";
  const RESPONSE_TYPE = "iras-bridge-response";
  const UPDATE_TYPE = "iras-bridge-update";
  // Mirrors STORAGE_KEY in background.js; session storage is shared by the
  // extension's own pages and scripts.
  const STORAGE_KEY = "irasBridgeStateV1";

  let hasConnected = false;

  function onImportPage() {
    return /^\/import(\/|$)/.test(window.location.pathname);
  }

  async function readBundle() {
    const [bundleResponse, stateResponse] = await Promise.all([
      chrome.runtime.sendMessage({ type: "buildBundle" }),
      chrome.runtime.sendMessage({ type: "getState" }),
    ]);
    const state = stateResponse?.ok ? stateResponse.state : null;
    const total =
      (state?.offeredSections?.length ?? 0) +
      (state?.registeredCourses?.length ?? 0) +
      (state?.catalogue?.length ?? 0) +
      (state?.courseGroupCredits?.length ?? 0) +
      (state?.prerequisites?.length ?? 0) +
      (state?.catalogFoundation?.length ?? 0) +
      (state?.catalogMajor?.length ?? 0);
    if (bundleResponse?.ok && bundleResponse.bundle && total > 0) {
      return bundleResponse.bundle;
    }
    return null;
  }

  // Keep an open /import tab in sync when direct sync or passive capture
  // finishes after the page loaded. No network; same-origin message only.
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (
      areaName !== "session" ||
      !changes[STORAGE_KEY] ||
      !hasConnected ||
      !onImportPage()
    ) {
      return;
    }
    (async () => {
      try {
        const bundle = await readBundle();
        if (!bundle) return;
        window.postMessage(
          {
            source: RESPONSE_SOURCE,
            type: UPDATE_TYPE,
            ok: true,
            bundle,
          },
          window.location.origin,
        );
      } catch {
        // Extension context invalidated; the app will reconnect on reload.
      }
    })();
  });

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;

    const message = event.data;
    if (
      !message ||
      message.source !== REQUEST_SOURCE ||
      (message.type !== REQUEST_TYPE &&
        message.type !== DETECT_REQUEST_TYPE) ||
      typeof message.requestId !== "string" ||
      message.requestId.length > 100
    ) {
      return;
    }

    if (message.type === DETECT_REQUEST_TYPE) {
      window.postMessage(
        {
          source: RESPONSE_SOURCE,
          type: DETECT_RESPONSE_TYPE,
          requestId: message.requestId,
          installed: true,
        },
        window.location.origin,
      );
      return;
    }

    if (!onImportPage()) return;

    (async () => {
      let payload;
      try {
        hasConnected = true;
        const bundle = await readBundle();
        if (bundle) {
          payload = { ok: true, bundle };
        } else {
          payload = {
            ok: false,
            empty: true,
            error:
              "The bridge extension is connected, but no IRAS data is captured yet. Use Direct sync in the extension popup, or open the relevant IRAS pages first.",
          };
        }
      } catch {
        payload = {
          ok: false,
          unavailable: true,
          reloadRequired: true,
          error:
            "The IUB Genex Bridge extension was reloaded or updated. Refresh this page to reconnect, then try again.",
        };
      }

      window.postMessage(
        {
          source: RESPONSE_SOURCE,
          type: RESPONSE_TYPE,
          requestId: message.requestId,
          ...payload,
        },
        window.location.origin,
      );
    })();
  });
})();
