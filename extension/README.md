# IUB Genex Bridge (extension)

Unofficial, own-account browser helper for handing whitelisted IRAS planning data to IUB Genex. **Do not use it on live IRAS until IUB IT has given written permission for this integration.** See [`../IRAS_BRIDGE.md`](../IRAS_BRIDGE.md).

Created by S. M. S. Morsalin. Not affiliated with or endorsed by Independent University, Bangladesh.

## What it does

While the student is logged in to IRAS normally, the extension watches for responses the IRAS page itself receives for:

- offered courses (`/all-offer-courses`)
- registered courses (`/student-registered-courses/.../all`)
- degree catalogue (`/student-catelogue-requirment/...`)

It does **not** make its own requests, log in, or read passwords, cookies, tokens, student IDs, NID, family/financial data, addresses, or other students' data. The page hook forwards those responses to the extension service worker, which immediately drops everything outside a strict whitelist and keeps only the sanitized arrays in `chrome.storage.session` (cleared when the browser closes).

When the student opens **IUB Genex → IRAS import** (`/import`) in the same browser, the extension's `app-bridge.js` content script hands the newest sanitized snapshot to the page automatically through `window.postMessage` (same-origin only, no server). The app validates it again and saves it in that browser's `localStorage`. The popup still offers **Export bridge JSON** as a manual fallback; the uploaded file goes through the same validation.

Automatic handoff runs only on `/import` pages of these origins, listed in `manifest.json`:

- `http://localhost/import*` (any local port)
- `http://127.0.0.1/import*`
- `https://iub-genex.vercel.app/import*` — change this if the deployed domain is different

## Scope

Included now:

- Offered sections (course, title, credits, section, time slot, seats, faculty, semester)
- Registered courses (course code, section, semester, grade, class count / attended count, class time)
- Catalogue rows (requirement group, course type, advisor name, credit totals)

Deferred / excluded:

- Faculty evaluation or registration status (deferred for now)
- Attendance totals for planned future classes (IRAS does not provide the planned total in the captured data)
- Any server-side fetch or credential handling
- Any IUB system other than the observed IRAS pages above

The offered-courses response in IRAS can take roughly 1–2 minutes. Let the IRAS page finish loading; the bridge only reads what the page already loaded.

## Install (development, unpacked)

1. Open Chrome/Edge extensions (`chrome://extensions` or `edge://extensions`).
2. Enable **Developer mode**.
3. Choose **Load unpacked** and select this `extension/` folder.
4. Pin **IUB Genex Bridge (unofficial)** if you want quick access to the popup.
5. Only after IUB permission: log in to IRAS normally, open the relevant pages so IRAS loads them, then open **IUB Genex → IRAS import** in the same browser. The snapshot should appear and save automatically. Use the popup's **Export bridge JSON** only as the manual fallback.

## Files

```
extension/
  manifest.json          Manifest V3; site access limited to iras.iub.edu.bd, irasv1.iub.edu.bd, and /import pages of the listed IUB Genex origins
  src/
    page-hook.js         MAIN-world observer for IRAS's own fetch/XHR responses
    content.js           isolated relay from the page to the service worker
    background.js        stores sanitized captures in chrome.storage.session; builds bundle on request
    app-bridge.js        isolated content script on IUB Genex /import pages: hands bundle to the page via same-origin window.postMessage
    sanitize.mjs         strict whitelist functions (shared shape with the app)
    popup.html/css/js    capture counts + Export JSON fallback / Clear
    sanitize.test.mjs    Vitest tests with fictional data (no network)
```

## Privacy rules

- Never collect IRAS passwords, cookies, or tokens.
- Never fetch another student's data or accept a student ID input.
- No background polling or repeated calls to IRAS.
- The exported/handed-over bundle contains only the whitelisted fields listed above.
- `app-bridge.js` only injects on `/import` pages of listed IUB Genex origins, replies only to a request from that page, and posts the response only to the page's own origin. No server or cross-origin transfer is involved.
- Never commit real exported bridge files; use fictional fixtures in tests.
- Remove captured data from the popup (`Clear`) when finished, and remove the saved import from `/import` or Settings on shared devices.

## Testing

`npm test` runs the sanitizer tests in `extension/src/sanitize.test.mjs` with made-up data. No live IRAS tests are run or expected in this repository.
