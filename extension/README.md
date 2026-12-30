# IUB Genex Bridge (extension)

Unofficial, own-account browser helper for getting your own IRAS planning data into IUB Genex. **Use at your own risk.** IUB Genex is not affiliated with or endorsed by Independent University, Bangladesh. Written IUB IT permission was requested but not received; the project owner has accepted this risk and keeps all credential handling local to the user's PC. See [`../IRAS_BRIDGE.md`](../IRAS_BRIDGE.md).

Created by S. M. S. Morsalin.

## What it does

Two ways to load your own data, both ending in the same sanitized snapshot:

### 1. Direct sync from this PC (v0.4.3)

- Open the extension popup, enter your own IRAS Student ID/username and password, and click **Sync from IRAS**.
- The extension service worker signs in to `https://iras.iub.edu.bd:8079` using the same request shape as the IRAS web client, reads your profile to get your student ID and display name, then fetches your own offered courses, registered courses, catalogue, credits by course group, prerequisites, and Foundation/Major program course catalogs over HTTPS. Official IRAS CGPA is dropped by the sanitizer; the sanitized snapshot keeps only the profile display name and student ID so IUB Genex can show whose data was fetched. Row-level IDs, email, address, photo, NID, and other fields are dropped.
- **Credentials are used in memory only for that request.** They are never written to `chrome.storage`, `localStorage`, `sessionStorage`, logs, or any IUB Genex server. The password is cleared from the popup as soon as the request starts; the IRAS access token stays in service-worker memory only and is dropped when sync ends. JavaScript cannot guarantee a secure memory wipe, so keep the sync window short.
- IUB IT permission has not been received. The local-only design and project owner's risk decision do not establish that this access is authorized by IUB or permitted by applicable rules.
- Offered courses can take 1–2 minutes. Keep the popup open until it finishes.
- IRAS endpoints are internal and undocumented, so they can change or fail at any time. This project has not live-tested them with real credentials.

### 2. Capture pages yourself (passive mode, still supported)

While you are logged in to IRAS normally, the extension watches for responses the IRAS page itself receives for:

- offered courses (`/all-offer-courses`)
- registered courses (`/student-registered-courses/.../all`)
- degree catalogue (`/student-catelogue-requirment/...`)
- credits by course group (`/student-course-group-credit/...`)
- prerequisites (`/pre-requisite-courses`)
- program course catalog (`/catalouge-details/.../Foundation` and `/Major`)

It makes no requests in this mode and never reads passwords, cookies, tokens, student IDs, NID, family/financial data, addresses, or other students' data. The page hook forwards those responses to the background service worker, which immediately drops everything outside a strict whitelist and keeps only the sanitized arrays in `chrome.storage.session` (cleared when the browser closes). Captures are written one at a time so overlapping offered/registered/catalogue responses cannot erase each other, and unexpected response shapes are ignored instead of overwriting previously captured data. If you reload the extension, refresh the open IRAS tab so the page hook starts again.

### Handing data to IUB Genex

When you open **IUB Genex → IRAS import** (`/import`) in the same browser, the extension's `app-bridge.js` content script hands the newest sanitized snapshot to the page automatically through same-origin `window.postMessage` (no server). If the page is already open when a direct sync or passive capture finishes, it receives a same-origin update push via `chrome.storage.onChanged` and saves automatically without a reload. The app validates it again and saves it in that browser's `localStorage`. The popup still offers **Export bridge JSON** as a manual fallback; the uploaded file goes through the same validation.

The bridge content script loads at `document_start` on these origins, listed in `manifest.json`. On any listed IUB Genex page, it answers a same-origin presence probe without reading or returning IRAS data; the first-visit setup uses that response to skip extension-install instructions. It only reads and returns the sanitized snapshot on `/import`:

- `http://localhost/*` (any local port)
- `http://127.0.0.1/*`
- `https://iub-genex.vercel.app/*`
- `https://iub-genex.smsmorsalin.workers.dev/*`

If you just installed or reloaded the extension, refresh the IUB Genex tab once so the new content script can connect.

## Scope

Included now:

- Offered sections (course, title, credits, section, time slot, seats, faculty, semester)
- Registered courses (course code, section, semester, grade, class count / attended count, class time; optional title/credits/group only when IRAS sends them)
- Catalogue rows (requirement group, course type, advisor name, attempted/earned/GPA/done credits, min–max requirements)
- Profile (display name and student ID only, from `/v2/persons/userprofile`; used to confirm whose snapshot is loaded on Home and `/import`)
- Credits by course group (group ID/name, group earned, total earned, waived; row-level student ID and official CGPA are dropped)
- Prerequisites (course, prerequisite course, name, grade, grade point; raw `groupId` kept without interpreting it)
- Program course catalog (course code, title, credit hours from `createHour`, group name; Foundation + Major merged by course code)

Deferred / excluded:

- Faculty evaluation or registration status (deferred for now)
- Attendance totals for planned future classes (IRAS does not provide the planned total in the captured data)
- Any IUB Genex server-side fetch or credential handling
- Any IUB system other than the observed IRAS endpoints above

## Install (development, unpacked)

1. Open Chrome/Edge extensions (`chrome://extensions` or `edge://extensions`).
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this `extension/` folder.
4. Pin **IUB Genex Bridge (unofficial)** if you want quick access to the popup.
5. Open the popup and use **Direct sync** with your own IRAS account, or use passive capture by logging in to IRAS normally and visiting the relevant pages.
6. Open **IUB Genex → IRAS import** in the same browser and keep it open while syncing. The snapshot should appear and save automatically, including live updates from a sync started in the popup. Use **Export bridge JSON** only as the manual fallback.

> **Distribution note:** loading an unpacked folder is only for development. Real users should install the extension once from a browser store listing (Chrome Web Store / Edge Add-ons), which is still a planned release step. Users should never have to load the source folder themselves.

See [`STORE_PUBLISHING.md`](./STORE_PUBLISHING.md) for the store upload steps and preview package.

After updating extension files, reload the unpacked extension in `chrome://extensions`.

## Files

```
extension/
  manifest.json          Manifest V3; host access limited to IRAS and listed IUB Genex origins
  src/
    page-hook.js         MAIN-world observer for IRAS's own fetch/XHR responses (passive mode)
    content.js           isolated relay from the page to the service worker
    app-bridge.js        isolated content script: reports installation on listed app pages; only hands data to /import via same-origin window.postMessage
    background.js        direct sync + passive capture; stores only sanitized arrays in chrome.storage.session; builds bundle on request
    sync.mjs             local direct-sync helpers: IRAS client AES password encryption, token/student-ID extraction, fixed endpoint builder
    sanitize.mjs         strict whitelist functions for profile and all captured datasets and the v2 bundle builder
    popup.html/css/js    direct sync form, synced profile line, capture counts, Export JSON fallback, Clear
    sanitize.test.mjs    Vitest tests with fictional data (no network)
    sync.test.mjs        Vitest tests for local direct-sync helpers (no network)
```

## Privacy and safety rules

- Credentials and tokens are accepted only in the extension popup for local direct sync; they stay in memory for one request only and are never persisted or logged.
- `directSync` and `clear` messages are accepted only from the extension's own pages, not from content scripts or web pages.
- Direct sync calls only fixed `https://iras.iub.edu.bd:8079` URLs for the signed-in user's own profile-derived ID; no arbitrary URLs, no polling, no other student's data.
- IRAS rejects direct API requests that do not carry its own site as `Referer`. A `declarativeNetRequestWithHostAccess` rule sets `Referer: https://irasv1.iub.edu.bd/` only on this extension's `xmlhttprequest`/`other` calls to `https://iras.iub.edu.bd:8079/`; it does not add credentials, open new hosts, or touch normal browsing requests.
- No background polling or repeated calls to IRAS. Passive mode only reads responses IRAS already loaded.
- The exported/handed-over bundle contains only the whitelisted fields listed above, including the profile display name/student ID shown in the app. Keep it local and clear it on shared devices.
- `app-bridge.js` reports installation to same-origin presence probes on listed IUB Genex pages without reading IRAS data. It only hands sanitized data to `/import`, replies to requests from the page, and posts responses/updates to that page's own origin. No server or cross-origin transfer is involved. `chrome.storage.session` access is extended to extension content scripts only so this same-origin live update can fire; web pages still cannot read extension storage directly.
- Never commit real credentials, tokens, or exported bridge files; use fictional fixtures in tests.
- Remove captured data from the popup (`Clear`) when finished, and remove the saved import from `/import` or Settings on shared devices.
- The app's local storage is readable by scripts running on the app origin. A compromised app origin or browser profile can expose imported academic data; the extension handoff does not provide an XSS security boundary.

## Testing

`npm test` (or `npx vitest run extension/src` from the repo root) runs the sanitizer, direct-sync helper, and app-bridge presence-probe tests in `extension/src/*.test.mjs` with made-up data and no network. Live IRAS login/fetch and the new endpoints' live response wrappers are not tested in this repository.
