# IRAS Bridge — Design and Local Credential Notes

**Status:** extension v0.4.4 provides user-initiated direct IRAS sync and automatic same-browser handoff to every open IUB Genex page. The `/import` page is a setup checklist and sync summary; it does not upload files. It stores only sanitized data in extension session storage and in the app browser local storage. Passive capture and JSON export have been removed. Written IUB IT permission has not been received. Created by S. M. S. Morsalin. Unofficial, not affiliated with or endorsed by IUB.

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
| Offered courses | `/api/v1/registration/{id}/all-offer-courses` | Automatically saved and used by Course Planning |
| Enrolled + past courses | `/api/v1/registration/student-registered-courses/{id}/all` | Automatically saved; graded rows merge into My Grades |
| Attendance counts | `classCount` / `attend` in registered courses | Captured by extension and available automatically on Attendance; planned total remains user-edited |
| IRAS profile | `/v2/persons/userprofile` | Only the sanitized display name and student ID are kept for the app header |
| Major / minor / degree groups / advisor | `/api/v1/registration/student-catelogue-requirment/{id}` | Automatically saved and shown in Advisor |
| Earned credits by course group | `/api/v1/administration/student-course-group-credit/{id}` | Captured by extension; shown on `/advisor` and `/`; row-level `studentId` and official `cgpa` are dropped |
| Prerequisites | `/api/v1/registration/{id}/pre-requisite-courses` | Captured by extension; shown on `/advisor` |
| Program course catalog | `/api/v1/common/catalouge-details/{id}/Foundation` and `/Major` | Captured by extension; enriches registered-row titles, credits, and groups in `/grades`, `/attendance`, and `/advisor` |
| CGPA / transcript | Local computation from fetched graded rows + credits | `/cgpa` computes locally from saved transcript rows; official IRAS CGPA is never stored |
| Faculty evaluation / registration status | — | Deferred for now; do not build yet |

A normal website popup **cannot** do this: the IRAS window is a different origin, so the web app cannot read its DOM, cookies, or session, and CORS blocks direct browser requests. A student-installed browser extension with host permissions can call IRAS from the student's own browser. No backend proxy is used or planned for credentials.

IUB Genex data stays in each browser. Android users can sync in a compatible browser such as Kiwi or Mises if the extension can be installed there. iPhone and iPad do not support this extension; use a supported desktop or Android browser. There is no cross-device account sync.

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
User opens the IUB Genex Bridge popup and chooses Sync with IRAS
  extension service worker signs in and fetches fixed IRAS endpoints
  strict sanitizers drop credentials, tokens, official CGPA, and extra fields
  sanitized snapshot is kept in chrome.storage.session
  app-bridge hands it to every open IUB Genex page in the same browser
  app validates again, saves localStorage, and refreshes the page data
```

No IUB Genex backend or server is involved. The extension makes no passive page capture and offers no JSON export. Browser host permissions are limited to IRAS and the listed IUB Genex origins.

## Security rules

1. The **web app, server, and repository** never ask for, store, log, or transmit IRAS credentials, cookies, or tokens. Only the optional browser extension popup accepts credentials, and only for local direct sync.
2. Credentials and tokens live in extension memory only: never `chrome.storage`, `localStorage`, `sessionStorage`, logs, error messages, analytics, or exported bundles. JavaScript strings cannot be guaranteed to be wiped from memory, so the extension minimises lifetime and drops references as soon as the request finishes.
3. Direct sync only calls fixed `https://iras.iub.edu.bd:8079` URLs for the signed-in user's own profile-derived `userId`; no user-entered URL, no other student's data, no background polling.
4. The background service worker accepts sync only from the extension popup; a separate clear request is restricted to the listed IUB Genex origins.
5. Whitelist at the extension boundary; never store raw responses. The snapshot keeps only the fields in the data contract.
6. Extension host matches are limited to `https://iras.iub.edu.bd/*` and `https://irasv1.iub.edu.bd/*`.
7. The app re-validates every extension message and ignores unknown fields.
8. Never commit real credentials, tokens, or bridge exports; use fictional data in code, tests, and Git.
9. Automatic handoff (`app-bridge.js`) loads at `document_start` on listed IUB Genex origins. It answers same-origin install probes and passes sanitized snapshots to app pages that request them; after a sync, connected pages receive same-origin updates. It makes no network requests and adds no server.
10. Direct sync requires IRAS's observed `Referer: https://irasv1.iub.edu.bd/` check on `/v3/account/token`. A `declarativeNetRequestWithHostAccess` rule scoped to the extension's own requests to `https://iras.iub.edu.bd:8079/` sets that Referer; the rule cannot add credentials and does not affect normal browsing requests.
11. Synced academic data is stored in app-origin `localStorage`. Any script executing on an allowed IUB Genex origin can read it; same-origin messaging is a transport boundary between the extension and app, not an XSS defense. Use a trusted browser profile and clear local data on shared devices.
12. Loading an unpacked extension folder is only for development. Real users should install a published store build once (Chrome Web Store / Edge Add-ons); store release is still pending.
13. Live use is unofficial and unapproved by IUB; keep the risk and no-endorsement notices visible. Clear local data on shared PCs.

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
> The extension makes no background or repeated requests. The student starts sync from the popup; the sanitized snapshot is handed to open IUB Genex pages in the same browser. Nothing is uploaded to a server. The extension is unaffiliated with IUB and shows an unofficial notice. Please let me know if this is acceptable, or whether you require changes, approved endpoints, or rate limits.
>
> Thank you,
> S. M. S. Morsalin
> [contact details]

## Current state

- The extension popup supports direct sync only. JSON export and passive page capture are removed.
- IUB Genex pages automatically receive sanitized data from the extension in the same browser and save it locally.
- Data remains local to each browser. There is no user account or cross-device sync.
- Real-account IRAS sync and the live browser handoff still need verification in the target browser before release.
