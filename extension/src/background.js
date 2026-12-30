import {
  buildBridgeBundle,
  sanitizeCatalogCourses,
  sanitizeCatalogue,
  sanitizeCourseGroupCredits,
  sanitizeOfferedCourses,
  sanitizePrerequisites,
  sanitizeProfile,
  sanitizeRegisteredCourses,
} from "./sanitize.mjs";
import {
  IRAS_LOGIN_URL,
  IRAS_PROFILE_URL,
  buildIrasEndpoints,
  encryptIrasPassword,
  extractAccessToken,
  irasLoginFailureMessage,
  normalizeUsername,
} from "./sync.mjs";

const STORAGE_KEY = "irasBridgeStateV1";
const IRAS_REFERER_RULE_ID = 9001;
let syncInProgress = false;
let stateWriteQueue = Promise.resolve();

// Captures and direct sync can finish close together. Serialising the
// read-modify-write cycle prevents one update from overwriting another.
function withStateLock(task) {
  const run = stateWriteQueue.then(task);
  stateWriteQueue = run.catch(() => {});
  return run;
}

function startKeepAlive() {
  return setInterval(() => {
    try {
      chrome.runtime.getPlatformInfo().catch(() => {});
    } catch {
      // Ignore; the timer is only a service-worker lifetime hint.
    }
  }, 20000);
}

// IRAS rejects API requests that do not carry its own site as Referer.
// Browser fetch() cannot set Referer directly, so a scoped declarativeNetRequest
// rule adds it only to our extension's requests to the fixed IRAS API origin.
async function ensureIrasRequestHeaders() {
  if (!chrome.declarativeNetRequest?.updateDynamicRules) {
    throw new Error(
      "The extension is missing its network permission. Reload the updated extension in chrome://extensions and try again.",
    );
  }
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [IRAS_REFERER_RULE_ID],
    addRules: [
      {
        id: IRAS_REFERER_RULE_ID,
        priority: 1,
        action: {
          type: "modifyHeaders",
          requestHeaders: [
            {
              header: "Referer",
              operation: "set",
              value: "https://irasv1.iub.edu.bd/",
            },
          ],
        },
        condition: {
          initiatorDomains: [chrome.runtime.id],
          urlFilter: "|https://iras.iub.edu.bd:8079/",
          resourceTypes: ["xmlhttprequest", "other"],
        },
      },
    ],
  });
}

// Let our own content script observe sanitized session updates so an open
// /import page can refresh live. The page itself still cannot read extension
// storage; the content script only relays the sanitized bundle via postMessage.
try {
  const accessLevelResult = chrome.storage.session.setAccessLevel?.({
    accessLevel: "TRUSTED_AND_UNTRUSTED_CONTEXTS",
  });
  if (accessLevelResult && typeof accessLevelResult.catch === "function") {
    accessLevelResult.catch(() => {});
  }
} catch {
  // Older Chrome versions may not support session access levels; live
  // updates then wait until the /import page reconnects.
}

function emptyState() {
  return {
    profile: null,
    offeredSections: [],
    registeredCourses: [],
    catalogue: [],
    courseGroupCredits: [],
    prerequisites: [],
    catalogFoundation: [],
    catalogMajor: [],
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

// Foundation and Major catalogs can contain the same course. Keep one row per
// course code, preferring a row that actually carries a name/credit/group.
function mergeCatalogCourses(foundation = [], major = []) {
  const byCourse = new Map();
  for (const row of [...foundation, ...major]) {
    if (!row || typeof row.courseId !== "string" || !row.courseId) continue;
    const key = row.courseId.toUpperCase();
    const existing = byCourse.get(key);
    if (!existing) {
      byCourse.set(key, row);
      continue;
    }
    byCourse.set(key, {
      courseId: existing.courseId || row.courseId,
      courseName: existing.courseName || row.courseName,
      credits: existing.credits > 0 ? existing.credits : row.credits,
      groupName: existing.groupName || row.groupName,
    });
  }
  return Array.from(byCourse.values());
}

function notifyProgress(stage) {
  try {
    const result = chrome.runtime.sendMessage({ type: "syncProgress", stage });
    if (result && typeof result.catch === "function") result.catch(() => {});
  } catch {
    // Popup may be closed; progress messages are optional.
  }
}

async function applyCapture(message) {
  let result;
  if (message.kind === "offeredCourses") {
    result = sanitizeOfferedCourses(message.payload);
  } else if (message.kind === "registeredCourses") {
    result = sanitizeRegisteredCourses(message.payload);
  } else if (message.kind === "catalogue") {
    result = sanitizeCatalogue(message.payload);
  } else if (message.kind === "courseGroupCredits") {
    result = sanitizeCourseGroupCredits(message.payload);
  } else if (message.kind === "prerequisites") {
    result = sanitizePrerequisites(message.payload);
  } else if (message.kind === "catalogFoundation") {
    result = sanitizeCatalogCourses(message.payload);
  } else if (message.kind === "catalogMajor") {
    result = sanitizeCatalogCourses(message.payload);
  } else {
    return { ok: false, error: "Unknown capture type." };
  }

  if (!result.recognized) {
    return {
      ok: false,
      ignored: true,
      error: "IRAS returned an unexpected response shape; captured data was kept.",
    };
  }

  const state = await getState();
  let count = 0;
  let skipped = result.skipped;

  if (message.kind === "offeredCourses") {
    state.offeredSections = result.sections;
    count = result.sections.length;
  } else if (message.kind === "registeredCourses") {
    state.registeredCourses = result.records;
    count = result.records.length;
  } else if (message.kind === "catalogue") {
    state.catalogue = result.rows;
    count = result.rows.length;
  } else if (message.kind === "courseGroupCredits") {
    state.courseGroupCredits = result.rows;
    count = result.rows.length;
  } else if (message.kind === "prerequisites") {
    state.prerequisites = result.rows;
    count = result.rows.length;
  } else if (message.kind === "catalogFoundation") {
    state.catalogFoundation = result.rows;
    count = result.rows.length;
  } else {
    state.catalogMajor = result.rows;
    count = result.rows.length;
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

function handleCapture(message) {
  return withStateLock(() => applyCapture(message));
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
    throw new Error(irasLoginFailureMessage(response.status, body));
  }
  return token;
}

async function loadProfile(token) {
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
  const profile = response.ok
    ? sanitizeProfile(body)
    : { studentName: "", studentId: null };
  if (!profile.studentId) {
    throw new Error(
      "Signed in to IRAS, but could not read your student ID from your profile.",
    );
  }
  return {
    studentName: profile.studentName,
    studentId: profile.studentId,
  };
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
  let accountProfile = null;
  const keepAliveTimer = startKeepAlive();
  try {
    await ensureIrasRequestHeaders();
    notifyProgress("Signing in to IRAS directly from this PC…");
    token = await signInToIras(username, passwordValue);
    passwordValue = "";

    notifyProgress("Loading your own IRAS profile…");
    accountProfile = await loadProfile(token);
    const endpoints = buildIrasEndpoints(accountProfile.studentId);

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
      {
        kind: "courseGroupCredits",
        label: "Credits by course group",
        url: endpoints.courseGroupCredits,
        timeoutMs: 60000,
        sanitize: sanitizeCourseGroupCredits,
        apply(state, result) {
          state.courseGroupCredits = result.rows;
          return result.rows.length;
        },
      },
      {
        kind: "prerequisites",
        label: "Prerequisites",
        url: endpoints.prerequisites,
        timeoutMs: 60000,
        sanitize: sanitizePrerequisites,
        apply(state, result) {
          state.prerequisites = result.rows;
          return result.rows.length;
        },
      },
      {
        kind: "catalogFoundation",
        label: "Foundation course catalog",
        url: endpoints.catalogFoundation,
        timeoutMs: 60000,
        sanitize: sanitizeCatalogCourses,
        apply(state, result) {
          state.catalogFoundation = result.rows;
          return result.rows.length;
        },
      },
      {
        kind: "catalogMajor",
        label: "Major course catalog",
        url: endpoints.catalogMajor,
        timeoutMs: 60000,
        sanitize: sanitizeCatalogCourses,
        apply(state, result) {
          state.catalogMajor = result.rows;
          return result.rows.length;
        },
      },
    ];

    const settled = await Promise.allSettled(
      tasks.map(async (task) => {
        const body = await fetchIrasJson(task.url, token, task.timeoutMs);
        const result = task.sanitize(body);
        if (!result.recognized) {
          throw new Error("IRAS returned an unexpected data shape.");
        }
        return result;
      }),
    );

    const counts = {
      offeredCourses: 0,
      registeredCourses: 0,
      catalogue: 0,
      courseGroupCredits: 0,
      prerequisites: 0,
      catalogFoundation: 0,
      catalogMajor: 0,
    };
    const errors = [];
    let updatedCount = 0;

    await withStateLock(async () => {
      const state = await getState();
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

      if (updatedCount > 0) {
        if (accountProfile) {
          state.profile = {
            studentName: accountProfile.studentName,
            studentId: accountProfile.studentId,
          };
        }
        await chrome.storage.session.set({ [STORAGE_KEY]: state });
      }
    });

    if (updatedCount === 0) {
      return {
        ok: false,
        error: errors[0] ?? "No IRAS data could be loaded.",
      };
    }

    notifyProgress("Saving sanitized data on this PC…");
    return { ok: true, counts, errors, profile: accountProfile };
  } catch (error) {
    return {
      ok: false,
      error: error instanceof Error ? error.message : "IRAS sync failed.",
    };
  } finally {
    clearInterval(keepAliveTimer);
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

function isIrasPageSender(sender) {
  const url =
    typeof sender?.tab?.url === "string"
      ? sender.tab.url
      : typeof sender?.url === "string"
        ? sender.url
        : "";
  return /^https:\/\/(?:iras\.iub\.edu\.bd|irasv1\.iub\.edu\.bd)(?::\d+)?\//.test(
    url,
  );
}

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  (async () => {
    try {
      if (message && message.type === "capture") {
        if (!isIrasPageSender(sender)) {
          sendResponse({
            ok: false,
            error: "Capture is only accepted from IRAS pages.",
          });
          return;
        }
        sendResponse(await handleCapture(message));
        return;
      }
      if (message && message.type === "getState") {
        sendResponse({ ok: true, state: await getState() });
        return;
      }
      if (message && message.type === "buildBundle") {
        const state = await getState();
        const captureTimes = Object.values(state.updatedAt)
          .filter((value) => typeof value === "string" && value)
          .sort();
        sendResponse({
          ok: true,
          bundle: buildBridgeBundle({
            profile: state.profile,
            offeredSections: state.offeredSections,
            registeredCourses: state.registeredCourses,
            catalogue: state.catalogue,
            courseGroupCredits: state.courseGroupCredits,
            prerequisites: state.prerequisites,
            catalogCourses: mergeCatalogCourses(
              state.catalogFoundation,
              state.catalogMajor,
            ),
            capturedAt:
              captureTimes[captureTimes.length - 1] ?? new Date().toISOString(),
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
