# IRAS Bridge — Design and Local Credential Notes

**Status:** extension v0.4.5 implements user-initiated **direct sync** from the extension popup. The old passive page-capture and manual JSON export/import paths are removed. v0.4.0 adds credits by course group, prerequisites, and the program course catalogs so grades, local CGPA, attendance titles, and advisor views can be filled from the snapshot. v0.4.1 adds same-origin extension detection on IUB Genex pages. v0.4.2 adds the fetched IRAS display name and student ID to the snapshot for display, fixes attendance to use the latest registered semester with class counts (including graded rows), and makes extension detection retry more patiently. v0.4.3 adds the classroom (`roomId`) to registered-course rows for the semester-wise Attendance table. v0.4.5 lets the Home sync button request the latest sanitized snapshot from the extension without navigating to `/import`, and resets the setup checklist when the extension is removed. Not live-tested in this repository with real credentials. Created by S. M. S. Morsalin. Unofficial, not affiliated with or endorsed by Independent University, Bangladesh (IUB).

## Policy change: local-only credential handling

Earlier project notes said the bridge would never handle IRAS credentials and would wait for written IUB IT permission. A written permission request was sent to IUB CITS; no approval or reply has been received. The project owner has since explicitly accepted the risk and directed the build to proceed with the "dream system" while keeping all credential handling **on the user's own PC**.

This changes the project rule in one narrow way:

- The **IUB Genex web app and any future server never receive, store, or proxy IRAS credentials or tokens.**
- The optional browser extension may perform an IRAS sign-in **locally on the user's PC**, only from its own popup, only for the account whose credentials the user types there, and only against `https://iras.iub.edu.bd:8079`.
- Credentials exist in extension memory for the duration of one sync request. They are never written to `chrome.storage`, `localStorage`, `sessionStorage`, logs, analytics, crash reports, feedback, or source code, and are never sent to any IUB Genex server or third party.
- This is still unofficial and unapproved by IUB. The app must keep the unofficial/no-endorsement notice visible. Users rely on it at their own risk and remain responsible for following IUB IT rules.

## Why an extension

The app needs live, own-account IRAS data for planning features:

| Feature | Live source | Status |
|---|---|---|
| Offered courses | `/api/v1/registration/{id}/all-offer-courses` | In extension scope; feeds `/import` → Routine |
| Enrolled + past courses | `/api/v1/registration/student-registered-courses/{id}/all` | Captured by extension; previewed on `/import`; graded rows merge deterministically into `/grades` (missing title/credits/group stay flagged for editing) |
| Attendance counts | `classCount` / `attend` in registered courses | Captured by extension; one extra IRAS held class count is subtracted from the total while `attend` stays as-is, and the latest registered semester with class counts (including graded rows) can be imported on `/attendance`; planned total remains user-edited |
| IRAS profile | `/v2/persons/userprofile` | Captured by extension during direct sync; only display name and student ID are kept so Home and `/import` show whose data was fetched |
| Major / minor / degree groups / advisor | `/api/v1/registration/student-catelogue-requirment/{id}` | Captured by extension; previewed on `/import` and shown on `/advisor` (with `creditsAttempted`) |
| Earned credits by course group | `/api/v1/administration/student-course-group-credit/{id}` | Captured by extension; shown on `/advisor` and `/`; row-level `studentId` and official `cgpa` are dropped |
| Prerequisites | `/api/v1/registration/{id}/pre-requisite-courses` | Captured by extension; shown on `/advisor` |
| Program course catalog | `/api/v1/common/catalouge-details/{id}/Foundation` and `/Major` | Captured by extension; enriches registered-row titles, credits, and groups in `/grades`, `/attendance`, and `/advisor` |
| CGPA / transcript | Local computation from fetched graded rows + credits | `/cgpa` computes locally from saved transcript rows; official IRAS CGPA is never stored |
| Faculty evaluation / registration status | — | Deferred for now; do not build yet |

A normal website popup **cannot** do this: the IRAS window is a different origin, so the web app cannot read its DOM, cookies, or session, and CORS blocks direct browser requests. A student-installed browser extension with host permissions can call IRAS from the student's own browser. No backend proxy is used or planned for credentials.

Phone browsers do not support extensions. A mobile-capable flow would need a local companion app, a separate local proxy on the PC, or an approved official IUB API; none is built yet.

## Observed IRAS sign-in mechanism (checked 28–29 Dec 2026)

These details come from the public JavaScript bundle served by `https://irasv1.iub.edu.bd/` and are **not official API documentation**. IRAS can change them at any time; all endpoints are internal and undocumented.

- Config in the Angular bundle: `urlPrifix = "https://iras.iub.edu.bd:8079"`, plus a static AES client `Key` and `IV`.
- Sign-in: `POST /v3/account/token` with JSON body `{ "email": "<Student ID or username>", "password": "<AES-CBC/base64 encrypted password>" }`.
  - The password is encrypted with AES-128-CBC, PKCS7 padding, using the bundle's static Key/IV. This client-side encryption is obfuscation, not transport security; HTTPS protects the request.
  - A successful response includes `data[0].access_token` (and a refresh token, which this project drops). The frontend stores the access token in `sessionStorage` under `TokenID`; our extension keeps it in service-worker memory only.
- Profile: `GET /v2/persons/userprofile` with `Authorization: Bearer <token>`. The response is an object (or a one-item array) containing `userId`, which the frontend uses as the student ID, and `fullName`, which the frontend uses as the display name.
- Then the existing GET endpoints use that `userId` in the URL with the same Bearer token. Observed endpoints in scope: `all-offer-courses`, `student-registered-courses/{id}/all`, `student-catelogue-requirment/{id}`, `student-course-group-credit/{id}`, `pre-requisite-courses`, and `catalouge-details/{id}/Foundation` and `/Major`. Some new endpoint response wrappers/shapes are inferred from the IRAS client and have not been observed live yet; unexpected shapes are ignored without overwriting prior captures.

All fields outside the sanitizer whitelist are dropped immediately. The token is never stored in the snapshot. The profile whitelist keeps only the display name and student ID so the app can show whose snapshot is loaded; email, address, photo, and other profile fields are dropped.

## Architecture

```
Direct sync (user-initiated, local PC only)
  extension popup (username + password typed by user)
    └─ chrome.runtime message → background service worker
         ├─ POST https://iras.iub.edu.bd:8079/v3/account/token  (AES-encrypted password, HTTPS)
         ├─ GET  /v2/persons/userprofile                        (Bearer token, in memory)
         ├─ GET  all-offer-courses / student-registered-courses/.../all /
         │       student-catelogue-requirment / student-course-group-credit /
         │       pre-requisite-courses / catalouge-details/.../Foundation|Major
         │                                                      (Bearer token, in memory)
         ├─ sanitize.mjs immediately drops non-whitelisted fields
         ├─ token dropped, password cleared; nothing credential-like persisted
         └─ chrome.storage.session (sanitized arrays only; cleared on browser close)
               ├─ IUB Genex Home / any listed page (same browser, listed origin)
               │     ├─ app-bridge.js answers same-origin window.postMessage
               │     │     requests for the latest snapshot and pushes live updates
               │     │     when session storage changes
               │     └─ app validates → auto-save to localStorage → grades merged
               │        → Routine / Grades / CGPA / Attendance / Advisor / Home
               └─ popup: user starts sync; no file export/upload
```

No IUB Genex backend is involved. Browser host permissions are limited to `https://iras.iub.edu.bd/*` and `https://irasv1.iub.edu.bd/*`; the direct sync code only calls the fixed `https://iras.iub.edu.bd:8079` endpoints above.

## Third-party auth gateways (checked 28 Dec 2026, not used)

`https://iras-auth.pages.dev/` ("Nest Auth", by IUB NEST / `iubnest.pages.dev`) publishes a login gateway for IUB campus projects. Its public docs and login page show:

- `/login?redirect_uri=...` shows a form that collects **Student ID and IRAS password** and posts them to its own `/api/login`.
- The server returns `data[0].access_token`; the page then calls `/api/student/{studentId}` with `Authorization: Bearer <token>` and redirects back with `token`, `studentId`, `studentName`, `departmentName`, `degreeName`, and `email` in the URL query.
- The docs page reads `token` from the URL and stores the whole payload in `localStorage` as `nest_session`.
- `redirect_uri` hosts must be on their hard-coded allowlist (including `localhost`, `iub-nest.pages.dev`, `iubnest.pages.dev`, `iub-course-planner.vercel.app`, `iub-tuitions.vercel.app`, `iubnest-course-planner.pages.dev`, `courseplanner.zaidfahad.com`); other hosts are blocked and `/request-access` asks developers to contact support.
- Public pages say it is built by IUB CSE students, not by IUB IT. No IUB IT approval is shown.

**Public API search (28 Dec 2026):** no official IUB/IRAS developer API, OAuth/SSO documentation, or API portal was found. IUB NEST's public site (`iubnest.pages.dev`) is a mobile-app landing page; its frontend calls private Next.js routes (`/api/iras/login`, `/api/iras/validate-token`, `/api/iras/registered-courses`, `/api/iras/catalogue-info`, `/api/iras/student-info`, `/api/iras/university-settings`) that take `{token, studentId}` or `{email, password}`. Those routes are undocumented, belong to an unofficial third-party app, and are not a public data API. IUB Course Planner uses the IUB NEST redirect login. The old IRAS `.asmx` services and new `iras.iub.edu.bd:8079` JSON endpoints remain internal, session-authenticated, and undocumented. An IUB thesis describes a future REST/JWT/OAuth redesign, not an available API.

**Decision:** still not used. Routing credentials through a third-party server and putting tokens in URLs/`localStorage` is unacceptable for this project. The extension now handles the sign-in locally instead, so IUB NEST is unnecessary.

## Data contract (version 2; app also accepts v1 exports)

`source: "iub-genex-bridge"`, `version: 2`, `capturedAt: ISO string`, optional `profile` (present after direct sync).

Only these whitelisted fields are exported:

- `profile?`: `studentName, studentId` (only from the signed-in user's IRAS profile; used to display whose snapshot is loaded)
- `offeredSections[]`: `courseId, courseName, credits, section, time, faculty, seats, semester`
- `registeredCourses[]`: `courseId, section, semester, grade, held, attended, classTime, room`; optional `courseName, credits, groupName` only when IRAS actually sends them
- `catalogue[]`: `groupName, courseType, advisorName, creditsAttempted, creditsEarned, creditsForGpa, doneCredit, minRequirement, maxRequirement`
- `courseGroupCredits[]`: `courseGroupId, courseGroupName, groupCreditEarned, totalCreditEarned, waivedCredit` (`studentId` and official `cgpa` are dropped)
- `prerequisites[]`: `courseId, preReqCourseId, courseName, groupId, grade, gradePoint`
- `catalogCourses[]`: `courseId, courseName, credits, groupName` (Foundation + Major merged by course code)

The app normalizes older v1 bundles to v2 with the new lists empty, so a previously saved local snapshot keeps working.

IRAS quirks handled:

- `success: false` with valid `data` is still read when the expected list exists.
- Offered courses are nested at `data.eligibleOfferCourses`.
- Registered courses, catalogue, credits by group, prerequisites, and catalogs are read from `data` arrays; unrecognized shapes are ignored without wiping earlier captures.
- Catalog credit hours use the `createHour` spelling from the IRAS client; `credits` is also accepted if a response uses it.
- Official IRAS CGPA is never stored; the app computes CGPA locally from graded rows and credits.
- Unknown or unreadable times are kept and flagged in the app as Time TBA, never treated as clash-free.
- Values are trimmed, length-capped, and numeric fields are checked/clamped.
- Login tokens are never stored. The profile response is whitelisted to `studentName` and `studentId`; the ID is used in memory for endpoint URLs and both fields are kept only so the app can show whose data was fetched. All other profile fields are dropped.

## Security rules

1. The **web app, server, and repository** never ask for, store, log, or transmit IRAS credentials, cookies, or tokens. Only the optional browser extension popup accepts credentials, and only for local direct sync.
2. Credentials and tokens live in extension memory only: never `chrome.storage`, `localStorage`, `sessionStorage`, logs, error messages, analytics, or exported bundles. JavaScript strings cannot be guaranteed to be wiped from memory, so the extension minimises lifetime and drops references as soon as the request finishes.
3. Direct sync only calls fixed `https://iras.iub.edu.bd:8079` URLs for the signed-in user's own profile-derived `userId`; no user-entered URL, no other student's data, no background polling.
4. The background service worker accepts `directSync` only from its own extension page (`chrome-extension://<id>/...`, no tab sender).
5. Whitelist at the extension boundary; never store raw responses. The snapshot keeps only the fields in the data contract.
6. Extension host matches are limited to `https://iras.iub.edu.bd/*` and `https://irasv1.iub.edu.bd/*`.
7. The app re-validates every snapshot field and ignores unknown fields.
8. Never commit real credentials, tokens, or bridge exports; use fictional data in code, tests, and Git.
9. Automatic handoff (`app-bridge.js`) loads at `document_start` on the listed IUB Genex origins (`localhost`, `127.0.0.1`, `iub-genex.vercel.app`, and `iub-genex.smsmorsalin.workers.dev`). On any listed app page it can answer a same-origin installation probe and return the sanitized snapshot when the app requests it from the Home sync button or `/import` page, and it posts responses/live updates only to the same origin. Live updates use `chrome.storage.onChanged` on sanitized session data (session storage access is extended to extension content scripts for this; web pages still cannot read extension storage). It makes no network requests and adds no server.
10. Direct sync requires IRAS's observed `Referer: https://irasv1.iub.edu.bd/` check on `/v3/account/token`. A `declarativeNetRequestWithHostAccess` rule scoped to the extension's own requests to `https://iras.iub.edu.bd:8079/` sets that Referer; the rule cannot add credentials and does not affect normal browsing requests.
11. Imported academic data is stored in app-origin `localStorage`. Any script executing on an allowed IUB Genex origin can read it; same-origin messaging is a transport boundary between the extension and app, not an XSS defense. Use a trusted browser profile and clear imports on shared devices.
12. Loading an unpacked extension folder is only for development. Edge and Firefox store packages can be prepared, but public submission is pending written IUB/IRAS authorization and a reviewer test plan.
13. Live use is unofficial and unapproved by IUB; keep the risk and no-endorsement notices visible. Clear saved app data from Settings on shared PCs, and close the browser to clear extension session data.

## Permission request draft (updated, optional)

The earlier request described passive capture only. If sending a follow-up, disclose the direct-sync change accurately:

> **Subject:** Follow-up: unofficial IUB Genex student helper — local IRAS sync disclosure
>
> Dear IUB IT team,
>
> I am S. M. S. Morsalin, an IUB student building **IUB Genex**, an unofficial student-support app. I previously wrote about an optional browser extension that reads planning responses IRAS already loads in a student's own browser. Since I did not receive a reply, I am disclosing a follow-up change and would still welcome your guidance.
>
> The optional extension now also offers a user-initiated **direct sync** from the student's own PC. When a student types their own IRAS Student ID and password into the extension popup, the extension sends them over HTTPS directly to `iras.iub.edu.bd:8079` (using the same login request the IRAS web client uses), keeps them in browser memory only for that request, and never stores, logs, or sends them to any IUB Genex server or third party. The session token is also memory-only. Only whitelisted planning fields (offered sections, own registered courses/attendance counts, degree catalogue rows, earned credits by course group, prerequisites, and program course catalogs) are kept on the device. The IRAS display name and student ID are kept only so the app can show whose snapshot is loaded. CGPA, NID, family, financial, address, email, photo, and other students' data are dropped.
>
> The extension makes no background or repeated requests. The student can transfer the sanitized snapshot only to the local IUB Genex pages (Home or `/import`) in the same browser; nothing is uploaded to a server. The extension is unaffiliated with IUB and shows an unofficial notice. Please let me know if this is acceptable, or whether you require changes, approved endpoints, or rate limits.
>
> Thank you,
> S. M. S. Morsalin
> [contact details]

## Build order

1. **Done:** extension scaffold with sanitizer + tests; `/import` page with validation, preview, save/remove, and `localStorage` storage; Routine builder uses saved offered sections; automatic same-browser handoff from extension to `/import`.
2. **Done:** extension v0.3.0–v0.3.1 direct sync from the popup (local credentials/token in memory only, fixed IRAS endpoints, sender-restricted), with sync helper tests. v0.3.1 adds the IRAS `Referer` rule, serialized capture writes that ignore unexpected response shapes, a bridge content script that survives client-side navigation, live `/import` and popup refreshes, and a persisted "last IRAS import" date/time shown on `/import` and the dashboard.
3. **Done:** partial wiring — `/attendance` can merge in-progress registered course counts (titles filled from offered sections when possible, missing titles marked, planned totals user-edited); `/advisor` shows advisor names and requirement rows from the saved catalogue; `/import` previews registered courses and catalogue rows.
4. **Done (v0.4.0):** expanded sync to credits by course group, prerequisites, and Foundation/Major catalogs; graded registered rows merge deterministically into `/grades` (registered row → catalog → offered fallback, explicit gaps, edit form), `/cgpa` and `/` compute CGPA locally from saved rows, `/attendance` resolves titles from the catalog, `/advisor` shows credit totals, prerequisites, and catalog courses, `/faculty` lists offered-section faculty names, and `/import` previews all datasets.
5. **Done (v0.4.2):** attendance selects the latest registered semester with class counts (including graded rows) and dedupes courses inside that semester; direct sync stores the whitelisted profile display name/student ID and shows it on Home, `/import`, and the extension popup; extension detection retries longer on onboarding and `/import`.
6. **Done (v0.4.3):** `/attendance` is a clean semester-wise registered-courses table (code, name, section, room, time, attendance, %, grade) matching IRAS, with year/semester pickers and Load; registered rows capture `roomId` for the Room column.
7. **Done (v0.4.5):** Home sync button requests the latest sanitized snapshot directly from the extension without navigating to `/import`; empty extension data leaves the saved snapshot and timestamp unchanged; the setup checklist resets when the extension is removed or disabled.
8. **Next:** test direct sync on the maintainer's own account in a real Chromium browser, including the new endpoints' live wrappers/shapes, check failure messages/timeouts/profile response, then reload the updated extension and refresh open IRAS/IUB Genex tabs.
9. **Deferred:** faculty evaluation / registration status; mobile/Apple IRAS sync (use a supported desktop browser); moderation bot for community features (planned/documented only).
