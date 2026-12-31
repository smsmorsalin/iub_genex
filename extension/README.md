# IUB Genex Bridge (extension)

Unofficial, own-account browser helper for syncing your IRAS planning data into IUB Genex. **Use at your own risk.** IUB Genex is not affiliated with or endorsed by Independent University, Bangladesh. Written IUB IT permission was requested but not received; the project owner has accepted this risk and keeps all credential handling local to the user's PC. See [`../IRAS_BRIDGE.md`](../IRAS_BRIDGE.md).

Created by S. M. S. Morsalin.

## What it does

Two ways to load your own data, both ending in the same sanitized snapshot:

### Direct sync from this PC (v0.4.5)

- Open the extension popup, enter your own IRAS Student ID/username and password, and click **Sync from IRAS**. The app snapshot updates automatically in the same browser.
- The extension service worker signs in to `https://iras.iub.edu.bd:8079` using the same request shape as the IRAS web client, reads your profile to get your student ID and display name, then fetches your own offered courses, registered courses, catalogue, credits by course group, prerequisites, and Foundation/Major program course catalogs over HTTPS. Official IRAS CGPA is dropped by the sanitizer; the sanitized snapshot keeps only the profile display name and student ID so IUB Genex can show whose data was fetched. Row-level IDs, email, address, photo, NID, and other fields are dropped.
- **Credentials are used in memory only for that request.** They are never written to `chrome.storage`, `localStorage`, `sessionStorage`, logs, or any IUB Genex server. The password is cleared from the popup as soon as the request starts; the IRAS access token stays in service-worker memory only and is dropped when sync ends. JavaScript cannot guarantee a secure memory wipe, so keep the sync window short.
- IUB IT permission has not been received. The local-only design and project owner's risk decision do not establish that this access is authorized by IUB or permitted by applicable rules.
- Offered courses can take 1–2 minutes. Keep the popup open until it finishes.
- IRAS endpoints are internal and undocumented, so they can change or fail at any time. This project has not live-tested them with real credentials.

### Handing data to IUB Genex

Keep **IUB Genex → IRAS sync** (`/import`) open in the same browser, or use the **Sync IRAS data** button on the Home page to request the latest snapshot manually. After **Sync from IRAS** finishes, `app-bridge.js` hands the sanitized snapshot to the page through same-origin `window.postMessage` and the app saves it automatically in that browser's `localStorage`. No file export or upload is used. If the extension has no synced data, the app leaves its saved snapshot and last-sync time unchanged.

The bridge content script loads at `document_start` on these origins, listed in `manifest.json`. On any listed IUB Genex page, it answers a same-origin presence probe and returns the sanitized snapshot only when that page requests it (for example, the Home sync button). It does not expose data to other origins:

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
5. Open the popup, enter your own IRAS ID and password, and choose **Sync from IRAS**. Keep the popup open for about 1–2 minutes.
6. Keep **IUB Genex → IRAS sync** open in the same browser. The snapshot appears and saves automatically.

> **Distribution note:** loading an unpacked folder is only for development. Real users should install the extension once from a browser store listing (Chrome Web Store / Edge Add-ons), which is still a planned release step. Users should never have to load the source folder themselves.

See [`STORE_PUBLISHING.md`](./STORE_PUBLISHING.md) for the store upload steps and preview package.

After updating extension files, reload the unpacked extension in `chrome://extensions`.

## Files

```
extension/
  manifest.json          Manifest V3; host access limited to IRAS and listed IUB Genex origins
  src/
    app-bridge.js        isolated content script: reports installation and responds to sanitized snapshot requests on listed app pages via same-origin window.postMessage
    background.js        direct IRAS sync; stores only sanitized arrays in chrome.storage.session; builds bundle on request
    sync.mjs             local direct-sync helpers: IRAS client AES password encryption, token/student-ID extraction, fixed endpoint builder
    sanitize.mjs         strict whitelist functions for profile and all synced datasets and the v2 bundle builder
    popup.html/css/js    direct sync form, current synced profile, and short instructions
    sanitize.test.mjs    Vitest tests with fictional data (no network)
    sync.test.mjs        Vitest tests for local direct-sync helpers (no network)
```

## Privacy and safety rules

- Credentials and tokens are accepted only in the extension popup for local direct sync; they stay in memory for one request only and are never persisted or logged.
- `directSync` messages are accepted only from the extension's own pages, not from content scripts or web pages.
- Direct sync calls only fixed `https://iras.iub.edu.bd:8079` URLs for the signed-in user's own profile-derived ID; no arbitrary URLs, no polling, no other student's data.
- IRAS rejects direct API requests that do not carry its own site as `Referer`. A `declarativeNetRequestWithHostAccess` rule sets `Referer: https://irasv1.iub.edu.bd/` only on this extension's `xmlhttprequest`/`other` calls to `https://iras.iub.edu.bd:8079/`; it does not add credentials, open new hosts, or touch normal browsing requests.
- No background polling or repeated calls to IRAS. Requests run only after the user starts a sync from the popup.
- The handed-over bundle contains only the whitelisted fields listed above, including the profile display name/student ID shown in the app. Keep it local and clear browser data on shared devices.
- `app-bridge.js` reports installation to same-origin presence probes on listed IUB Genex pages and hands the sanitized snapshot to listed IUB Genex pages when requested by the app's sync action (or live `/import` updates), replying only to the page's own origin. No server or cross-origin transfer is involved. `chrome.storage.session` access is extended to extension content scripts only so this same-origin live update can fire; web pages still cannot read extension storage directly.
- Never commit real credentials, tokens, or IRAS snapshots; use fictional fixtures in tests.
- Close the browser to clear the extension's temporary session data, and clear the app's local data on shared devices.
- The app's local storage is readable by scripts running on the app origin. A compromised app origin or browser profile can expose imported academic data; the extension handoff does not provide an XSS security boundary.

## Testing

`npm test` (or `npx vitest run extension/src` from the repo root) runs the sanitizer, direct-sync helper, and app-bridge presence-probe tests in `extension/src/*.test.mjs` with made-up data and no network. Live IRAS login/fetch and the new endpoints' live response wrappers are not tested in this repository.
