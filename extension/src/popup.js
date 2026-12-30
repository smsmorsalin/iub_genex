const syncForm = document.getElementById("sync-form");
const usernameInput = document.getElementById("username");
const passwordInput = document.getElementById("password");
const syncButton = document.getElementById("sync");
const syncStatus = document.getElementById("sync-status");

function setStatus(message, success = false) {
  syncStatus.textContent = message;
  syncStatus.classList.toggle("success", success);
}

function setSyncing(running) {
  syncButton.disabled = running;
  usernameInput.disabled = running;
  passwordInput.disabled = running;
  syncButton.textContent = running ? "Syncing…" : "Sync with IRAS";
}

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === "syncProgress" && typeof message.stage === "string") {
    setStatus(message.stage);
  }
});

syncForm.addEventListener("submit", async (event) => {
  event.preventDefault();
  if (syncButton.disabled) return;

  const username = usernameInput.value.trim();
  let password = passwordInput.value;
  passwordInput.value = "";
  if (!username) {
    setStatus("Enter your IRAS Student ID or username.");
    usernameInput.focus();
    return;
  }
  if (!password) {
    setStatus("Enter your IRAS password.");
    passwordInput.focus();
    return;
  }

  setSyncing(true);
  setStatus("Signing in to IRAS…");
  try {
    const request = chrome.runtime.sendMessage({
      type: "directSync",
      username,
      password,
    });
    password = "";
    const response = await request;
    if (!response?.ok) {
      setStatus(response?.error ?? "IRAS sync failed.");
      return;
    }
    const errors = Array.isArray(response.errors) ? response.errors : [];
    if (errors.length) {
      setStatus(`Sync finished with a warning: ${errors.join(" ")}`);
    } else {
      setStatus("Sync complete. The snapshot is ready for IUB Genex.", true);
    }
  } catch {
    setStatus("Could not reach the extension. Reopen it and try again.");
  } finally {
    password = "";
    passwordInput.value = "";
    setSyncing(false);
  }
});
