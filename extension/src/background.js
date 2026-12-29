import {
  buildBridgeBundle,
  sanitizeCatalogue,
  sanitizeOfferedCourses,
  sanitizeRegisteredCourses,
} from "./sanitize.mjs";
import {
  IRAS_LOGIN_URL,
  IRAS_PROFILE_URL,
  buildIrasEndpoints,
  encryptIrasPassword,
  extractAccessToken,
  extractStudentId,
  normalizeUsername,
} from "./sync.mjs";

const STORAGE_KEY = "irasBridgeStateV1";
let syncInProgress = false;

// Let our own content script observe sanitized session updates so an open
// /import page can refresh live. The page itself still cannot read extension
// storage; the content script only relays the sanitized bundle via postMessage.
chrome.storage.session
  .setAccessLevel({ accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS" })
  .catch(() => {});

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

function notifyProgress(stage) {
  try {
    const result = chrome.runtime.sendMessage({ type: "syncProgress", stage });
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {
    // Popup may be closed; progress messages are optional.
  }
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

async function irasFetch(url, options, timeoutMs) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...options,
      signal: controller.signal,
      credentials: "omit",
      cache: "no-store",
    });
  } catch {
    throw new Error(
      "Could not reach IRAS. Check your internet connection and try again.",
    );
  } finally {
    clearTimeout(timer);
  }
}

async function readJson(response) {
  try {
    return await response.json();
  } catch {
    return null;
  }
}

async function signInToIras(username, password) {
  let encrypted;
  try {
    encrypted = await encryptIrasPassword(password);
  } catch {
    throw new Error("Could not prepare the IRAS sign-in request.");
  }
  const response = await irasFetch(
    IRAS_LOGIN_URL,
    {
      method: "POST",
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ email: username, password: encrypted }),
    },
    30000,
  );
  const body = await readJson(response);
  const token = response.ok ? extractAccessToken(body) : null;
  if (!token) {
    throw new Error("IRAS login failed. Check your Student ID and password.");
  }
  return token;
}

async function loadStudentId(token) {
  const response = await irasFetch(
    IRAS_PROFILE_URL,
    {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
    30000,
  );
  const body = await readJson(response);
  const studentId = response.ok ? extractStudentId(body) : null;
  if (!studentId) {
    throw new Error(
      "Signed in to IRAS, but could not read your student ID from your profile.",
    );
  }
  return studentId;
}

async function fetchIrasJson(url, token, timeoutMs) {
  const response = await irasFetch(
    url,
    {
      headers: {
        Accept: "application/json",
        Authorization: `Bearer ${token}`,
      },
    },
    timeoutMs,
  );
  if (!response.ok) {
    if (response.status === 401 || response.status === 403) {
      throw new Error("IRAS did not accept the session. Try signing in again.");
    }
    throw new Error(`IRAS returned HTTP ${response.status}.`);
  }
  const body = await readJson(response);
  if (!body) throw new Error("IRAS returned an unreadable response.");
  return body;
}

async function handleDirectSync(message) {
  if (syncInProgress) {
    return { ok: false, error: "An IRAS sync is already running." };
  }
  if (!message || typeof message !== "object") {
    return { ok: false, error: "Invalid sync request." };
  }
  const username = normalizeUsername(message.username);
  let passwordValue =
    typeof message.password === "string" ? message.password : "";
  message.password = "";
  if (!username) {
    passwordValue = "";
    return { ok: false, error: "Enter your IRAS Student ID or username." };
  }
  if (!passwordValue) {
    return { ok: false, error: "Enter your IRAS password." };
  }

  syncInProgress = true;
  let token = "";
  try {
    notifyProgress("Signing in to IRAS directly from this PC…");
    token = await signInToIras(username, passwordValue);
    passwordValue = "";

    notifyProgress("Loading your own IRAS profile…");
    const studentId = await loadStudentId(token);
    const endpoints = buildIrasEndpoints(studentId);

    notifyProgress(
      "Fetching IRAS data — offered courses can take 1–2 minutes. Keep this popup open…",
    );

    const tasks = [
      {
        kind: "offeredCourses",
        label: "Offered courses",
        url: endpoints.offeredCourses,
        timeoutMs: 240000,
        sanitize: sanitizeOfferedCourses,
        apply(state, result) {
          state.offeredSections = result.sections;
          return result.sections.length;
        },
      },
      {
        kind: "registeredCourses",
        label: "Registered courses",
        url: endpoints.registeredCourses,
        timeoutMs: 60000,
        sanitize: sanitizeRegisteredCourses,
        apply(state, result) {
          state.registeredCourses = result.records;
          return result.records.length;
        },
      },
      {
        kind: "catalogue",
        label: "Catalogue",
        url: endpoints.catalogue,
        timeoutMs: 60000,
        sanitize: sanitizeCatalogue,
        apply(state, result) {
          state.catalogue = result.rows;
          return result.rows.length;
        },
      },
    ];

    const settled = await Promise.allSettled(
      tasks.map(async (task) => {
        const body = await fetchIrasJson(task.url, token, task.timeoutMs);
        return task.sanitize(body);
      }),
    );

    const state = await getState();
    const counts = { offeredCourses: 0, registeredCourses: 0, catalogue: 0 };
    const errors = [];
    let updatedCount = 0;

    settled.forEach((outcome, index) => {
      const task = tasks[index];
      if (outcome.status === "rejected") {
        const reason =
          outcome.reason instanceof Error
            ? outcome.reason.message
            : "Could not load this data.";
        errors.push(`${task.label}: ${reason}`);
        return;
      }
      const count = task.apply(state, outcome.value);
      counts[task.kind] = count;
      state.updatedAt = {
        ...state.updatedAt,
        [task.kind]: new Date().toISOString(),
      };
      state.skipped = { ...state.skipped, [task.kind]: outcome.value.skipped };
      updatedCount += 1;
    });

    if (updatedCount === 0) {
      return {
        ok: false,
        error: errors[0] ?? "No IRAS data could be loaded.",
      };
    }

    notifyProgress("Saving sanitized data on this PC…");
    await chrome.storage.session.set({ [STORAGE_KEY]: state });
    return { ok: true, counts, errors };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "IRAS sync failed.",
    };
  } finally {
    token = "";
    passwordValue = "";
    syncInProgress = false;
  }
}

function isExtensionPage(sender) {
  const extensionOrigin = chrome.runtime.getURL("");
  return Boolean(
    sender &&
      sender.id === chrome.runtime.id &&
      !sender.tab &&
      typeof sender.url === "string" &&
      sender.url.startsWith(extensionOrigin),
  );
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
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
      if (message && message.type === "directSync") {
        if (!isExtensionPage(sender)) {
          sendResponse({ ok: false, error: "Direct sync is only allowed from the extension popup." });
          return;
        }
        sendResponse(await handleDirectSync(message));
        return;
      }
      if (message && message.type === "clear") {
        if (!isExtensionPage(sender)) {
          sendResponse({ ok: false, error: "Clear is only allowed from the extension popup." });
          return;
        }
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
