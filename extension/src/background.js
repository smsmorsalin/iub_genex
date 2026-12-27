import {
  buildBridgeBundle,
  sanitizeCatalogue,
  sanitizeOfferedCourses,
  sanitizeRegisteredCourses,
} from "./sanitize.mjs";

const STORAGE_KEY = "irasBridgeStateV1";

function emptyState() {
  return {
    offeredSections: [],
    registeredCourses: [],
    catalogue: [],
    updatedAt: {},
    skipped: {},
  };
}

async function getState() {
  const result = await chrome.storage.session.get(STORAGE_KEY);
  const state = result[STORAGE_KEY];
  if (!state || typeof state !== "object") return emptyState();
  return {
    ...emptyState(),
    ...state,
    updatedAt: state.updatedAt && typeof state.updatedAt === "object" ? state.updatedAt : {},
    skipped: state.skipped && typeof state.skipped === "object" ? state.skipped : {},
  };
}

async function handleCapture(message) {
  const state = await getState();
  let count = 0;
  let skipped = 0;

  if (message.kind === "offeredCourses") {
    const result = sanitizeOfferedCourses(message.payload);
    state.offeredSections = result.sections;
    count = result.sections.length;
    skipped = result.skipped;
  } else if (message.kind === "registeredCourses") {
    const result = sanitizeRegisteredCourses(message.payload);
    state.registeredCourses = result.records;
    count = result.records.length;
    skipped = result.skipped;
  } else if (message.kind === "catalogue") {
    const result = sanitizeCatalogue(message.payload);
    state.catalogue = result.rows;
    count = result.rows.length;
    skipped = result.skipped;
  } else {
    return { ok: false, error: "Unknown capture type." };
  }

  state.updatedAt = {
    ...state.updatedAt,
    [message.kind]:
      typeof message.capturedAt === "string"
        ? message.capturedAt
        : new Date().toISOString(),
  };
  state.skipped = { ...state.skipped, [message.kind]: skipped };

  await chrome.storage.session.set({ [STORAGE_KEY]: state });
  return { ok: true, count, skipped };
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  (async () => {
    try {
      if (message && message.type === "capture") {
        sendResponse(await handleCapture(message));
        return;
      }
      if (message && message.type === "getState") {
        sendResponse({ ok: true, state: await getState() });
        return;
      }
      if (message && message.type === "buildBundle") {
        const state = await getState();
        sendResponse({
          ok: true,
          bundle: buildBridgeBundle({
            offeredSections: state.offeredSections,
            registeredCourses: state.registeredCourses,
            catalogue: state.catalogue,
            capturedAt: new Date().toISOString(),
          }),
        });
        return;
      }
      if (message && message.type === "clear") {
        await chrome.storage.session.remove(STORAGE_KEY);
        sendResponse({ ok: true });
        return;
      }
      sendResponse({ ok: false, error: "Unknown request." });
    } catch (error) {
      sendResponse({
        ok: false,
        error: error instanceof Error ? error.message : "Bridge error.",
      });
    }
  })();
  return true;
});
