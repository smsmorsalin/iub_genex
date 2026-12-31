const syncForm = document.getElementById("sync-form");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const syncButton = document.getElementById("sync");
const syncStatus = document.getElementById("sync-status");
const profileLine = document.getElementById("profile");
const versionBadge = document.getElementById("extension-version");

function showExtensionVersion() {
  try {
    const version = chrome.runtime.getManifest().version;
    if (version && versionBadge) {
      versionBadge.textContent = `v${version}`;
      versionBadge.title = `IUB Genex Bridge v${version}`;
    }
  } catch {
    // Manifest metadata is unavailable only if the extension context is gone.
  }
}

showExtensionVersion();

function setSyncStatus(message, success = false) {
  syncStatus.textContent = message;
  syncStatus.classList.toggle("success", success);
}

function setSyncing(running) {
  syncButton.disabled = running;
  usernameInput.disabled = running;
  passwordInput.disabled = running;
  syncButton.textContent = running ? "Syncing from IRAS…" : "Sync from IRAS";
}

function formatTime(iso) {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

async function refreshProfile() {
  try {
    const response = await chrome.runtime.sendMessage({ type: "getState" });
    if (!response?.ok) {
      profileLine.textContent =
        response?.error ?? "Could not read the last IRAS sync.";
      return;
    }

    const state = response.state;
    const profile = state.profile;
    const latestSync = Object.values(state.updatedAt ?? {})
      .filter((value) => typeof value === "string" && value)
      .sort()
      .at(-1);
    if (!profile || (!profile.studentName && !profile.studentId)) {
      profileLine.textContent = "No IRAS data synced yet.";
      return;
    }

    const name = profile.studentName || "Name not provided";
    const id = profile.studentId ? ` · ${profile.studentId}` : "";
    const time = formatTime(latestSync);
    profileLine.textContent = `Last synced for ${name}${id}${
      time ? ` · ${time}` : ""
    }`;
  } catch {
    profileLine.textContent = "Could not read the last IRAS sync.";
  }
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "syncProgress" && typeof message.stage === "string") {
    setSyncStatus(message.stage);
  }
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === "session" && changes.irasBridgeStateV1) {
    refreshProfile();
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

  setSyncing(true);
  setSyncStatus("Signing in to IRAS directly from this device…");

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

    await refreshProfile();
    const errors = Array.isArray(response.errors) ? response.errors : [];
    if (errors.length > 0) {
      setSyncStatus(
        `Sync finished with warnings: ${errors.join(" ")}`,
      );
    } else {
      setSyncStatus(
        "Sync complete. Your snapshot is now available in IUB Genex.",
        true,
      );
    }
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

refreshProfile();
