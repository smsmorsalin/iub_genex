/*
 * Runs in the IRAS page's MAIN world at document_start.
 * It observes only the responses IRAS itself loads for the logged-in student:
 * - all-offer-courses
 * - student-registered-courses/.../all
 * - student-catelogue-requirment
 *
 * It does not read passwords, cookies, tokens, or make new requests.
 */
(() => {
  if (window.__iubGenexBridgeHooked) return;
  window.__iubGenexBridgeHooked = true;

  const TAG = "iub-genex-bridge-response";

  function classify(url) {
    const lower = String(url || "").toLowerCase();
    if (lower.includes("all-offer-courses")) return "offeredCourses";
    if (
      lower.includes("student-registered-courses") &&
      lower.includes("/all")
    ) {
      return "registeredCourses";
    }
    if (lower.includes("student-catelogue-requirment")) return "catalogue";
    return null;
  }

  function emit(kind, payload) {
    try {
      window.postMessage(
        {
          source: TAG,
          kind,
          payload,
          capturedAt: new Date().toISOString(),
        },
        window.location.origin,
      );
    } catch {
      // Ignore; IRAS keeps working even if the bridge cannot post.
    }
  }

  try {
    const originalFetch = window.fetch;
    if (typeof originalFetch === "function") {
      window.fetch = function (...args) {
        const requestUrl =
          typeof args[0] === "string" ? args[0] : args[0] && args[0].url;
        const kind = classify(requestUrl);
        const promise = originalFetch.apply(this, args);

        if (kind) {
          promise
            .then((response) => {
              try {
                if (!response || !response.ok) return;
                response
                  .clone()
                  .json()
                  .then((payload) => emit(kind, payload))
                  .catch(() => {});
              } catch {
                // Ignore malformed/unreadable responses.
              }
            })
            .catch(() => {});
        }

        return promise;
      };
    }
  } catch {
    // Page may lock down fetch; XHR hook below still runs.
  }

  try {
    const XHR = window.XMLHttpRequest;
    if (XHR && XHR.prototype) {
      const originalOpen = XHR.prototype.open;
      const originalSend = XHR.prototype.send;

      XHR.prototype.open = function (method, url, ...rest) {
        try {
          this.__iubGenexBridgeKind = classify(url);
        } catch {
          // Ignore.
        }
        return originalOpen.call(this, method, url, ...rest);
      };

      XHR.prototype.send = function (...args) {
        try {
          const kind = this.__iubGenexBridgeKind;
          if (kind) {
            this.addEventListener("load", () => {
              try {
                if (this.status < 200 || this.status >= 300) return;
                if (this.responseType === "" || this.responseType === "text") {
                  const text = this.responseText;
                  if (text) {
                    try {
                      emit(kind, JSON.parse(text));
                    } catch {
                      // Ignore non-JSON responses.
                    }
                  }
                } else if (this.responseType === "json" && this.response) {
                  emit(kind, this.response);
                }
              } catch {
                // Ignore unreadable responses.
              }
            });
          }
        } catch {
          // Ignore.
        }
        return originalSend.apply(this, args);
      };
    }
  } catch {
    // Nothing else to hook.
  }
})();
