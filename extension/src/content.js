/*
 * Isolated-world relay: forwards whitelisted response payloads from the page
 * hook to the extension service worker, where they are sanitized immediately.
 */
(() => {
  const TAG = "iub-genex-bridge-response";

  window.addEventListener("message", (event) => {
    if (event.source !== window) return;
    const data = event.data;
    if (!data || typeof data !== "object" || data.source !== TAG) return;
    if (typeof data.kind !== "string") return;

    try {
      const result = chrome.runtime.sendMessage({
        type: "capture",
        kind: data.kind,
        payload: data.payload,
        capturedAt: data.capturedAt,
      });
      if (result && typeof result.catch === "function") result.catch(() => {});
    } catch {
      // Extension reloaded or context invalidated; ignore.
    }
  });
})();
