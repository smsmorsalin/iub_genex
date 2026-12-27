# IRAS Bridge — Design and Permission Notes

**Status:** scaffolded, not approved and not live-tested. Do not enable live capture on IRAS until IUB IT gives written permission for this integration.

Created by S. M. S. Morsalin. Unofficial, not affiliated with or endorsed by Independent University, Bangladesh (IUB).

## Why an extension

The app needs some live, own-account IRAS data for planning features:

| Feature | Live source | Status |
|---|---|---|
| Offered courses | `/api/v1/registration/{id}/all-offer-courses` | In extension scope; feeds `/import` → Routine |
| Enrolled + past courses | `/api/v1/registration/student-registered-courses/{id}/all` | Captured by extension; UI wiring pending |
| Attendance counts | `classCount` / `attend` in registered courses | Captured by extension; planned-total handling pending |
| Major / minor / degree groups / advisor | `/api/v1/registration/student-catelogue-requirment/{id}` | Captured by extension; UI wiring pending |
| CGPA / transcript | Student uploads transcript or enters grades | Existing manual/import path; no IRAS fetch |
| Faculty evaluation / registration status | — | Deferred for now; do not build yet |

A normal website popup **cannot** do this: the IRAS window is a different origin, so the app cannot read its DOM, cookies, or session. Proxying credentials or session tokens through our server would violate the project's rules. A student-installed browser extension is the only path that reads what IRAS has already loaded in the student's own browser without collecting credentials.

## Architecture

```
IRAS tab (student logged in normally)
  ├─ page-hook.js  (MAIN world): observes fetch/XHR responses IRAS already loaded
  │     endpoints: all-offer-courses, student-registered-courses/.../all,
  │                student-catelogue-requirment
  ├─ content.js    (isolated world): relays message to extension service worker
  └─ background.js (MV3 module): sanitize.mjs drops non-whitelisted fields immediately
        └─ chrome.storage.session (sanitized arrays only; cleared on browser close)
              ├─ IUB Genex /import (same browser, listed origin)
              │     ├─ app-bridge.js content script answers the page's request
              │     │     via same-origin window.postMessage (no server)
              │     └─ app validates → auto-save to localStorage → Routine builder
              └─ popup: Export bridge JSON (manual fallback)
                    └─ IUB Genex /import: validate → preview → save to localStorage
```

No backend is involved yet. No password, cookie, token, student ID, NID, family/financial data, address, or other student's data is read or kept.

## Third-party auth gateways (checked 28 Dec 2026, not used)

`https://iras-auth.pages.dev/` ("Nest Auth", by IUB NEST / `iubnest.pages.dev`) publishes a login gateway for IUB campus projects. Its public docs and login page show:

- `/login?redirect_uri=...` shows a form that collects **Student ID and IRAS password** and posts them to its own `/api/login`.
- The server returns `data[0].access_token`; the page then calls `/api/student/{studentId}` with `Authorization: Bearer <token>` and redirects back with `token`, `studentId`, `studentName`, `departmentName`, `degreeName`, and `email` in the URL query.
- The docs page reads `token` from the URL and stores the whole payload in `localStorage` as `nest_session`.
- `redirect_uri` hosts must be on their hard-coded allowlist (including `localhost`, `iub-nest.pages.dev`, `iubnest.pages.dev`, `iub-course-planner.vercel.app`, `iub-tuitions.vercel.app`, `iubnest-course-planner.pages.dev`, `courseplanner.zaidfahad.com`); other hosts are blocked and `/request-access` asks developers to contact support.
- Public pages say it is built by IUB CSE students, not by IUB IT. No IUB IT approval is shown.

**Public API search (28 Dec 2026):** no official IUB/IRAS developer API, OAuth/SSO documentation, or API portal was found. IUB NEST's public site (`iubnest.pages.dev`) is a mobile-app landing page; its frontend calls private Next.js routes (`/api/iras/login`, `/api/iras/validate-token`, `/api/iras/registered-courses`, `/api/iras/catalogue-info`, `/api/iras/student-info`, `/api/iras/university-settings`) that take `{token, studentId}` or `{email, password}`. Those routes are undocumented, belong to an unofficial third-party app, and are not a public data API. IUB Course Planner uses the IUB NEST redirect login. The old IRAS `.asmx` services and new `iras.iub.edu.bd:8079` JSON endpoints remain internal, session-authenticated, and undocumented. An IUB thesis describes a future REST/JWT/OAuth redesign, not an available API.

**Decision:** do not use it. Asking for an IRAS password through a third-party server and handling an IRAS session token (in a URL and in `localStorage`) breaks our rules against credentials/tokens, student identity collection, and unapproved live integration. Our extension approach stays as designed: no credentials, no tokens, only whitelisted planning fields from the student's own logged-in tab.

## Data contract (version 1)

`source: "iub-genex-bridge"`, `version: 1`, `capturedAt: ISO string`.

Only these whitelisted fields are exported:

- `offeredSections[]`: `courseId, courseName, credits, section, time, faculty, seats, semester`
- `registeredCourses[]`: `courseId, section, semester, grade, held, attended, classTime`
- `catalogue[]`: `groupName, courseType, advisorName, creditsEarned, creditsForGpa, doneCredit, minRequirement, maxRequirement`

IRAS quirks handled:

- `success: false` with valid `data` is still read when the expected list exists.
- Offered courses are nested at `data.eligibleOfferCourses`.
- Registered courses and catalogue use `data` arrays.
- Unknown or unreadable times are kept and flagged in the app as Time TBA, never treated as clash-free.
- Values are trimmed, length-capped, and numeric fields are checked/clamped.

## Security rules

1. Never ask for, store, or send IRAS passwords, cookies, or tokens.
2. Never read another student's data; no student-ID input field.
3. No new IRAS requests, background polling, or scraping; only observe responses from pages the student opened.
4. Whitelist at the extension boundary; never store raw responses.
5. Extension host matches limited to `https://iras.iub.edu.bd/*` and `https://irasv1.iub.edu.bd/*`.
6. App re-validates every uploaded field and ignores unknown fields.
7. Never commit real bridge exports; use fictional data in code, tests, and Git.
8. Automatic handoff (`app-bridge.js`) runs only on `/import` pages of the listed IUB Genex origins (`localhost`, `127.0.0.1`, and the configured Vercel domain), replies only to a request from that page, and posts only to the same origin. It makes no network requests and adds no server.
9. Live use requires IUB IT's written permission. Keep the unofficial notice visible.

## Permission request draft

Adjust names/contacts before sending.

> **Subject:** Permission request: unofficial student helper reading own-account planning data
>
> Dear IUB IT team,
>
> I am S. M. S. Morsalin, an IUB student building **IUB Genex**, an unofficial student-support app. It does not access IRAS today and does not collect IRAS passwords, cookies, or tokens.
>
> To support routine planning, I would like permission to release an optional browser extension that a student installs and uses only while logged in to their own IRAS account. With the student's click, it would read the responses IRAS already loads in their browser for:
> - offered course sections (course code/title, credits, section, time slot, seats, faculty)
> - their own registered courses and attendance counts
> - their degree catalogue rows (requirement group/type, advisor name, credit totals)
>
> The extension would make no independent requests to IRAS, would not read or store credentials, cookies, or tokens, and would discard all other fields (including student ID, CGPA, NID, family, financial, address, and payment data) before saving anything on the student's device. The student can hand the sanitized snapshot to the IUB Genex `/import` page in the same browser (local same-origin message) or export it as a JSON file. No data would be sent to a server. The extension would show an unofficial notice and never imply IUB endorsement.
>
> Could you confirm whether this is acceptable and whether there are any conditions, approved endpoints, or rate limits we should follow?
>
> Thank you,
> S. M. S. Morsalin
> [contact details]

## Build order

1. **Done:** extension scaffold (`extension/`) with sanitizer + tests; `/import` page with validation, preview, save/remove, and `localStorage` storage; Routine builder uses saved offered sections; automatic same-browser handoff from extension to `/import` (JSON upload kept as fallback).
2. **Next:** IUB IT permission, then a manual review/test of the extension on a permitted account (maintainer's own).
3. **Then:** wire registered courses into a real-data Grades/Attendance view (resolve planned-total and missing title/credit fields honestly), and catalogue rows into Advisor/major-minor display.
4. **Deferred:** faculty evaluation / registration status.
