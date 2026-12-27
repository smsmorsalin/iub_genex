const offeredCount = document.getElementById("offered-count");
const offeredTime = document.getElementById("offered-time");
const registeredCount = document.getElementById("registered-count");
const registeredTime = document.getElementById("registered-time");
const catalogueCount = document.getElementById("catalogue-count");
const catalogueTime = document.getElementById("catalogue-time");
const exportButton = document.getElementById("export");
const clearButton = document.getElementById("clear");
const status = document.getElementById("status");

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

    offeredCount.textContent = String(offered);
    registeredCount.textContent = String(registered);
    catalogueCount.textContent = String(catalogue);

    offeredTime.textContent = formatTime(state.updatedAt?.offeredCourses);
    registeredTime.textContent = formatTime(state.updatedAt?.registeredCourses);
    catalogueTime.textContent = formatTime(state.updatedAt?.catalogue);

    exportButton.disabled = offered + registered + catalogue === 0;
  } catch {
    setStatus("Open this popup from the installed extension.");
  }
}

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
