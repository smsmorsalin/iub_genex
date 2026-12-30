/*
 * Runs in the IRAS page's MAIN world at document_start.
 * It observes only the responses IRAS itself loads for the logged-in student:
 * - all-offer-courses
 * - student-registered-courses/.../all
 * - student-catelogue-requirment
 * - student-course-group-credit
 * - pre-requisite-courses
 * - catalouge-details/.../Foundation and .../Major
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
    if (lower.includes("student-course-group-credit")) {
      return "courseGroupCredits";
    }
    if (lower.includes("pre-requisite-courses")) return "prerequisites";
    if (lower.includes("catalouge-details")) {
      if (lower.includes("/foundation")) return "catalogFoundation";
      if (lower.includes("/major")) return "catalogMajor";
    }
    return null;
  }

  function requestUrlOf(input) {
    if (typeof input === "string") return input;
    if (input && typeof input.url === "string") return input.url;
    if (input && typeof input.href === "string") return input.href;
    return "";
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
        const kind = classify(requestUrlOf(args[0]));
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
      const requestKinds = new WeakMap();

      XHR.prototype.open = function (method, url, ...rest) {
        try {
          requestKinds.set(this, classify(url));
        } catch {
          // Ignore.
        }
        return originalOpen.call(this, method, url, ...rest);
      };

      XHR.prototype.send = function (...args) {
        try {
          const xhr = this;
          const kind = requestKinds.get(xhr);
          if (kind) {
            xhr.addEventListener(
              "load",
              () => {
                try {
                  if (xhr.status < 200 || xhr.status >= 300) return;
                  if (
                    xhr.responseType === "" ||
                    xhr.responseType === "text"
                  ) {
                    const text = xhr.responseText;
                    if (text) {
                      try {
                        emit(kind, JSON.parse(text));
                      } catch {
                        // Ignore non-JSON responses.
                      }
                    }
                  } else if (xhr.responseType === "json" && xhr.response) {
                    emit(kind, xhr.response);
                  }
                } catch {
                  // Ignore unreadable responses.
                }
              },
              { once: true },
            );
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
