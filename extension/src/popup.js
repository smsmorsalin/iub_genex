const offeredCount = document.getElementById("offered-count");
const offeredTime = document.getElementById("offered-time");
const registeredCount = document.getElementById("registered-count");
const registeredTime = document.getElementById("registered-time");
const catalogueCount = document.getElementById("catalogue-count");
const catalogueTime = document.getElementById("catalogue-time");
const creditsCount = document.getElementById("credits-count");
const creditsTime = document.getElementById("credits-time");
const prerequisitesCount = document.getElementById("prerequisites-count");
const prerequisitesTime = document.getElementById("prerequisites-time");
const catalogCount = document.getElementById("catalog-count");
const catalogTime = document.getElementById("catalog-time");
const exportButton = document.getElementById("export");
const clearButton = document.getElementById("clear");
const status = document.getElementById("status");

const syncForm = document.getElementById("sync-form");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const syncButton = document.getElementById("sync");
const syncStatus = document.getElementById("sync-status");
const profileLine = document.getElementById("profile");

function formatTime(iso) {
  if (!iso) return "Not captured yet";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "Captured";
  return `Captured ${new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date)}`;
}

function setStatus(message, success = false) {
  status.textContent = message;
  status.classList.toggle("success", success);
}

function setSyncStatus(message, state = "idle") {
  syncStatus.textContent = message;
  syncStatus.classList.toggle("success", state === "success");
}

function setSyncing(running) {
  syncButton.disabled = running;
  usernameInput.disabled = running;
  passwordInput.disabled = running;
  syncButton.textContent = running ? "Syncing from IRAS…" : "Sync from IRAS";
}

async function refresh() {
  try {
    const response = await chrome.runtime.sendMessage({ type: "getState" });
    if (!response?.ok) {
      setStatus(response?.error ?? "Could not read captured data.");
      return;
    }
    const state = response.state;
    const offered = state.offeredSections?.length ?? 0;
    const registered = state.registeredCourses?.length ?? 0;
    const catalogue = state.catalogue?.length ?? 0;
    const credits = state.courseGroupCredits?.length ?? 0;
    const prerequisites = state.prerequisites?.length ?? 0;
    const catalog =
      (state.catalogFoundation?.length ?? 0) +
      (state.catalogMajor?.length ?? 0);

    offeredCount.textContent = String(offered);
    registeredCount.textContent = String(registered);
    catalogueCount.textContent = String(catalogue);
    creditsCount.textContent = String(credits);
    prerequisitesCount.textContent = String(prerequisites);
    catalogCount.textContent = String(catalog);

    offeredTime.textContent = formatTime(state.updatedAt?.offeredCourses);
    registeredTime.textContent = formatTime(state.updatedAt?.registeredCourses);
    catalogueTime.textContent = formatTime(state.updatedAt?.catalogue);
    creditsTime.textContent = formatTime(state.updatedAt?.courseGroupCredits);
    prerequisitesTime.textContent = formatTime(state.updatedAt?.prerequisites);
    const catalogTimes = [
      state.updatedAt?.catalogFoundation,
      state.updatedAt?.catalogMajor,
    ]
      .filter(Boolean)
      .sort();
    catalogTime.textContent = formatTime(catalogTimes[catalogTimes.length - 1]);

    const profile = state.profile;
    if (profileLine) {
      const name =
        typeof profile?.studentName === "string" && profile.studentName
          ? profile.studentName
          : "Name not provided";
      const id =
        typeof profile?.studentId === "string" && profile.studentId
          ? profile.studentId
          : "Student ID not provided";
      profileLine.textContent =
        profile && (profile.studentName || profile.studentId)
          ? `IRAS profile on this PC: ${name} · ${id}`
          : "No IRAS profile synced yet.";
    }

    exportButton.disabled =
      offered +
        registered +
        catalogue +
        credits +
        prerequisites +
        catalog ===
      0;
  } catch {
    setStatus("Open this popup from the installed extension.");
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "syncProgress" && typeof message.stage === "string") {
    setSyncStatus(message.stage);
  }
});

// Keep counts/timestamps current if passive capture finishes while the popup
// is open.
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "session" && changes.irasBridgeStateV1) {
    refresh();
  }
});

syncForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (syncButton.disabled) return;

  const username = usernameInput.value.trim();
  let password = passwordInput.value;
  passwordInput.value = "";
  if (!username) {
    setSyncStatus("Enter your IRAS Student ID or username.");
    usernameInput.focus();
    return;
  }
  if (!password) {
    setSyncStatus("Enter your IRAS password.");
    passwordInput.focus();
    return;
  }

  setStatus("");
  setSyncing(true);
  setSyncStatus("Signing in to IRAS directly from this PC…");

  try {
    const request = chrome.runtime.sendMessage({
      type: "directSync",
      username,
      password,
    });
    password = "";
    const response = await request;

    if (!response?.ok) {
      setSyncStatus(response?.error ?? "IRAS sync failed.");
      return;
    }

    const counts = response.counts ?? {};
    const errors = Array.isArray(response.errors) ? response.errors : [];
    const summary = [
      `${counts.offeredCourses ?? 0} offered sections`,
      `${counts.registeredCourses ?? 0} registered courses`,
      `${counts.catalogue ?? 0} catalogue rows`,
      `${counts.courseGroupCredits ?? 0} credit-group rows`,
      `${counts.prerequisites ?? 0} prerequisites`,
      `${(counts.catalogFoundation ?? 0) + (counts.catalogMajor ?? 0)} catalog courses`,
    ].join(" · ");

    if (errors.length > 0) {
      setSyncStatus(`Synced with warnings: ${summary}. ${errors.join(" ")}`);
    } else {
      setSyncStatus(
        `Synced: ${summary}. Open IUB Genex → IRAS import if it is not already open; an open import page updates automatically (refresh it once if you just reloaded the extension).`,
        "success",
      );
    }
    await refresh();
  } catch {
    setSyncStatus(
      "Could not reach the extension service worker. Reopen the popup and try again.",
    );
  } finally {
    password = "";
    passwordInput.value = "";
    setSyncing(false);
  }
});

exportButton.addEventListener("click", async () => {
  try {
    const response = await chrome.runtime.sendMessage({ type: "buildBundle" });
    if (!response?.ok || !response.bundle) {
      setStatus(response?.error ?? "Nothing has been captured yet.");
      return;
    }

    const blob = new Blob([JSON.stringify(response.bundle, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "iub-genex-iras-bridge.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    setStatus(
      "Bridge file downloaded. Upload it on IUB Genex → IRAS import, or open that page with the extension installed to transfer automatically.",
      true,
    );
  } catch {
    setStatus("Could not export the bridge file.");
  }
});

clearButton.addEventListener("click", async () => {
  try {
    await chrome.runtime.sendMessage({ type: "clear" });
    await refresh();
    setStatus("Captured bridge data cleared.");
  } catch {
    setStatus("Could not clear captured data.");
  }
});

refresh();
