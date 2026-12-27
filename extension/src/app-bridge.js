(() => {
  const REQUEST_SOURCE = "iub-genex-app";
  const RESPONSE_SOURCE = "iub-genex-bridge";
  const REQUEST_TYPE = "iras-bridge-request";
  const RESPONSE_TYPE = "iras-bridge-response";

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    if (event.origin !== window.location.origin) return;

    const message = event.data;
    if (
      !message ||
      message.source !== REQUEST_SOURCE ||
      message.type !== REQUEST_TYPE ||
      typeof message.requestId !== "string" ||
      message.requestId.length > 100
    ) {
      return;
    }

    (async () => {
      let payload;
      try {
        const [bundleResponse, stateResponse] = await Promise.all([
          chrome.runtime.sendMessage({ type: "buildBundle" }),
          chrome.runtime.sendMessage({ type: "getState" }),
        ]);
        const state = stateResponse?.ok ? stateResponse.state : null;
        const total =
          (state?.offeredSections?.length ?? 0) +
          (state?.registeredCourses?.length ?? 0) +
          (state?.catalogue?.length ?? 0);

        if (bundleResponse?.ok && bundleResponse.bundle && total > 0) {
          payload = { ok: true, bundle: bundleResponse.bundle };
        } else {
          payload = {
            ok: false,
            empty: true,
            error:
              "The bridge extension is connected, but no IRAS data is captured yet. Open the relevant IRAS pages first.",
          };
        }
      } catch {
        payload = {
          ok: false,
          error: "The IUB Genex Bridge extension is not available.",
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
