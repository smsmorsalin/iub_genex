# IUB Genex

**Your next step, made easier.**

IUB Genex is an unofficial, local-first student-support app for IUB. It helps students plan routines, understand their academic progress, track self-recorded attendance, and make sense of retakes and CGPA what-ifs. It is an independent student project and is not affiliated with or endorsed by Independent University, Bangladesh (IUB).

> **Prototype status:** this repository contains a working local-first Next.js prototype alongside product and technical notes. Development and tests use fictional demo data; production starts with empty records. User-entered and imported records stay in local browser storage. There is no backend or account system. The optional IRAS Bridge extension (v0.4.3) is unofficial and supports Chromium desktop browsers; direct sync handles credentials and tokens in extension memory only and sends them to IRAS, never to an IUB Genex server. Written IUB IT permission was requested but not received. The owner has accepted the risk of local use; users remain responsible for following IUB IT rules. Nothing here implies IUB approval, official data access, or verified current academic policy. Confirm policies with current official IUB sources before relying on it.

## Quick start

Requires Node.js 24+ and npm.

```bash
npm install
npm run dev      # start the app at http://localhost:3000
npm test         # deterministic rules tests (Vitest)
npm run lint     # ESLint
npm run build    # production build (all routes prerender statically)
npm run start    # serve the production build
```

## What is implemented

| Route | Feature |
|---|---|
| `/` | Dashboard: CGPA ring, stat cards, "next best steps" preview, transcript snapshot, quick actions |
| `/cgpa` | CGPA calculator with previous record, dynamic course rows, retake mode, live result, grade scale |
| `/grades` | Transcript grouped by degree requirement, add/edit/delete attempts, retakes, W/I handling; graded rows from the saved IRAS snapshot merge deterministically (missing credits/titles stay flagged); production starts empty |
| `/routine` | Course picker, earliest-start and days-off filters, clash-free routine options, weekly grid, TBA warnings, backup sections |
| `/attendance` | Clean IRAS-style semester-wise registered courses table (code, name, section, room, time, attendance, %, grade) with year/semester pickers and Load, student info, summary cards, printable Attendance Report, and optional collapsed manual count edits/add course |
| `/import` | Receive the latest IUB Genex Bridge snapshot automatically from the extension (or upload JSON as fallback), validate + preview the fetched IRAS profile name/ID plus offered sections / registered courses / catalogue / credits by group / prerequisites / program catalog, save it locally, and merge graded rows into My Grades; offered sections feed the Routine builder |
| `/advice` | Mandatory retakes, ranked improvement-retake gains, attendance alerts — each with its reason |
| `/feedback` | Feedback form (name, role, page, category, 1–5 star rating, message) with validation and a local list of submitted notes |
| `/settings` | Light/dark/system theme, JSON export, clear local data, privacy rules |
| `/advisor` | Advisor names, degree-requirement rows, credits by course group, prerequisites, and the program course catalog from the saved IRAS snapshot; official contact directory remains planned |
| `/faculty` | Faculty names from your own IRAS offered-course snapshot; moderated reviews remain planned |
| `/ideas` | Clearly marked "planned feature" placeholder with moderation and bad-word cleanup plan |
| any unknown path | Custom 404 |

Shared UI and behaviour:

- Mobile-first layout with a desktop sidebar and a mobile navigation drawer.
- Dark mode by default, plus light and system theme options, with a stored preference and no flash on first load.
- Accessible focus states, semantic landmarks, and reduced-motion support.
- **Created by S. M. S. Morsalin. Unofficial, not affiliated with IUB.** footer, with a local-first reminder in the sidebar. Clicking the creator name links to [S. M. S. Morsalin's portfolio](https://portfolio.smsmorsalin.workers.dev/).
- All state is stored locally in the browser; changes save automatically.

Feedback is stored locally in the current browser; there is no backend inbox or cross-device feedback sync.

Not built yet: live testing of the IRAS Bridge direct sync on a real account, official IUB approval, Supabase/auth, any server API, official IUB data, the advisor contact directory, faculty review/ideas posting features, the bad-word cleanup moderation bot, rate limiting, and AI. Those are intentionally deferred (see [Product direction](#product-direction) and [Suggested delivery phases](#suggested-delivery-phases)).

## IRAS Bridge (extension approach)

Live IRAS data — offered courses, enrolled/past courses, attendance counts, catalogue/advisor rows, earned credits by group, prerequisites, and the program course catalog — comes from an optional **student-installed browser extension**. The IUB Genex web app and any future server never receive or proxy IRAS credentials, and a normal website popup cannot read an IRAS window because it is a different origin.

- **Direct sync (v0.4.3):** in the extension popup on your own PC, enter your own IRAS Student ID/username and password and click **Sync from IRAS**. The extension signs in to `https://iras.iub.edu.bd:8079` using the same request shape as the IRAS web client, reads your profile to get your own student ID and display name, and fetches your offered courses, registered courses, catalogue, credits by course group, prerequisites, and program course catalogs over HTTPS. Credentials stay in extension memory only for that request and are never written to storage, logs, or any IUB Genex server. The access token is also memory-only and dropped when sync ends. Official CGPA is dropped by the sanitizer; CGPA is calculated locally from grades and credits. The sanitized snapshot keeps your IRAS display name and student ID so Home and `/import` show whose data was fetched; row-level IDs, email, address, photo, NID, and other profile fields are dropped. Keep the popup open; offered courses can take 1–2 minutes. IUB permission has not been received.
- **Passive capture (still supported):** log in to IRAS normally, open the pages you need, and the extension reads only the own-account responses IRAS already loaded for `/all-offer-courses`, `/student-registered-courses/.../all`, `/student-catelogue-requirment/...`, `/student-course-group-credit/...`, `/pre-requisite-courses`, and `/catalouge-details/.../Foundation` or `/Major`.
- Both paths run through the same strict whitelist sanitizer in the extension service worker and keep only sanitized arrays (plus the profile display name/ID captured by direct sync) in `chrome.storage.session` until handed over or exported.
- Open **IUB Genex → IRAS import** in the same browser and the newest snapshot transfers automatically (same-origin local message, no server); an already-open import page also updates itself live when a sync finishes, so no reload is needed. The popup's **Export bridge JSON** remains the manual fallback. (Store distribution is still planned; loading the unpacked folder is only the current developer preview.)
- `/import` re-validates the bundle in the browser and saves it to `localStorage`. Offered sections power `/routine`; graded registered rows merge deterministically into `/grades` (title, credits, and group resolved from the registered row, program catalog, then offered snapshot; missing details stay flagged for editing) and drive the local CGPA calculation on `/cgpa` and `/` (official IRAS CGPA is never stored); `/attendance` shows a semester-wise registered-courses table, lets you pick year/semester and Load class counts from the saved snapshot (latest semester with counts by default; titles resolved from the registered row, catalog, or offered sections), and keeps the loaded semester visible; `/advisor` shows advisor names, requirement rows, credits by group, prerequisites, and catalog courses; `/faculty` lists faculty names from offered sections. Each page shows the last IRAS import date and time.
- **Faculty evaluation and registration status are deferred for now.**
- **Unofficial and unapproved by IUB; use at your own risk.** A written permission request was sent to IUB CITS but no approval was received; the project owner has accepted the risk, and users remain responsible for following IUB IT rules. See [IRAS_BRIDGE.md](./IRAS_BRIDGE.md) for the architecture, data contract, security rules, updated permission-request draft, and build order, and [extension/README.md](./extension/README.md) for unpacked install steps.

## Rules used by the deterministic core

All academic math lives in plain TypeScript modules under `src/lib/` and is covered by tests. No AI is involved.

### CGPA (`src/lib/grades.ts`)

Grade points: `A 4.0`, `A- 3.7`, `B+ 3.3`, `B 3.0`, `B- 2.7`, `C+ 2.3`, `C 2.0`, `C- 1.7`, `D+ 1.3`, `D 1.0`, `F 0`.

- `W` and `I` carry no grade points and are ignored in CGPA.
- Previous record contributes `previous CGPA × previous credits`.
- A new course adds `grade point × credits` and its credits.
- A retake (with an old grade) **replaces** the old grade points without adding credits again; this assumes the old attempt is already included in the previous record.
- Exact CGPA is `total grade points ÷ total counted credits`; displayed to 2 decimals. Verify the grade scale against the current IUB Green Book.

### Attendance (`src/lib/attendance.ts`)

- Self-recorded present/absent counts per course against a planned class total.
- A **60% threshold** is used as a planning note. "Allowed absences" = `planned total − ceil(planned total × 60%)`.
- Shows absences used, how many classes can still be missed, and how many future classes must be attended to get back to 60%.
- Clearly labelled **unofficial and self-recorded**; never a substitute for IRAS attendance.

### Routine builder (`src/lib/routine.ts`, `src/lib/routine-data.ts`)

- Day codes follow the observed IUB convention: `A` = Saturday, `S` = Sunday, `M` = Monday, `T` = Tuesday, `W` = Wednesday, `R` = Thursday.
- Time slots are parsed as `DAYS: HH:MM-HH:MM` (or `HHMM-HHMM`). Two sections clash when they share a day and their time ranges overlap; back-to-back sections do not clash.
- Sections with unknown/unparseable times (for example `TBA`) are **not** treated as clash-free: they are kept, flagged in the UI, and excluded from the grid.
- Sections with zero seats and sections violating earliest-start/days-off preferences are skipped.
- Results are limited (12 by default, 8 from the builder UI) and sorted deterministically. Backup sections are open alternatives for one course that do not clash with the rest of that routine.
- The catalog is fictional demo data — not official IUB sections, times, seats, or faculty.

### Advice (`src/lib/advice.ts`)

- **Mandatory retake:** latest attempt is `F`.
- **Improvement retake:** latest graded attempt below `A-`; ranked by the maximum possible gain formula `(4.00 − old grade point) × credits ÷ CGPA credits`, assuming an `A`.
- **Attendance alert:** self-recorded attendance below 60%.
- Every suggestion states its reason and reminds the student to confirm with an advisor. Policy notes are planning notes from `iub_genex-guide.md`, not official IUB rules.
- Bad words are forbidden in any student-written Advice text (notes, questions, or other free text). A moderation bot automatically cleans them up before saving or showing them.

## Data and privacy in this prototype

- `localStorage` keys: `iubgenex-grades-v1` (transcript records), `iubgenex-attendance-v1` (attendance records), `iubgenex-calc-v1` (calculator rows), `iubgenex-feedback-v1` (submitted feedback), `iubgenex-iras-import-v1` (saved IRAS bridge snapshot, including the fetched profile display name and student ID shown in the app), `iubgenex-theme` (theme choice).
- Development and tests use fictional seed data; production starts with empty grade, attendance, calculator, and routine data. Deploying a new build does not erase existing visitors' local browser storage. Settings and the portal can export local data; clearing data affects only the current browser.
- Feedback submitted in this prototype stays in this browser only; nothing is sent to the owner yet. Do not include passwords, tokens, or private student data in feedback.
- Imported bridge data is real account data only if the student chooses to import it; it stays in that browser and is never uploaded to a server. Never import someone else's export, and remove it on shared devices.
- Demo courses, grades, attendance, routine sections, and test fixtures are entirely fictional. No real student data, NID, family details, addresses, income, tokens, or credentials belong in this repository.
- No account, no analytics, no cookies, and no server requests carrying student data. The web app makes no IRAS requests. The optional extension can make user-initiated requests to IRAS from the student's own PC (both direct sync and passive capture), keeps credentials/tokens in memory only, and never sends them to any IUB Genex server. The extension is unofficial and unapproved by IUB; use is at the user's own risk, and the owner has accepted this risk. See [Protect student data by default](#protect-student-data-by-default).

## Tech stack

What the current prototype actually uses:

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 (App Router) + React 19 + TypeScript (strict) | All routes are statically prerendered; Cache Components and Partial Prefetching are disabled for Cloudflare Workers compatibility |
| Styling | Tailwind CSS 4 via `@tailwindcss/turbopack` | CSS variable theme tokens, `.card`/`.btn`/`.input`/`.badge` component classes, custom `dark` variant |
| Icons | `lucide-react` | No icon fonts or images |
| Charts | Inline SVG and CSS | CGPA ring, progress bars, weekly grid |
| Storage | Browser `localStorage` | Hydration-safe stored state hook in `src/lib/storage.ts` |
| Rules engine | Plain TypeScript + Vitest | Deterministic and framework-independent |
| IRAS Bridge | Manifest V3 browser extension, plain JS (no build step) | Unofficial; local direct sync + passive capture for own account; credentials/tokens memory-only; sanitizer and sync helpers tested with Vitest |
| Fonts | `next/font` Geist Sans / Geist Mono | Self-hosted via Next.js |

Planned for later phases (not installed or wired yet): Supabase (PostgreSQL, Auth, RLS, Edge Functions), Zod validation at server boundaries, Vercel Hobby deployment on a free `*.vercel.app` subdomain, GitHub Actions CI.

### Project structure

```
src/
  app/
    layout.tsx            root layout: metadata, fonts, no-flash theme script, app shell
    globals.css           Tailwind 4 theme tokens and shared component classes
    page.tsx              dashboard
    cgpa/                 CGPA calculator (layout metadata + client page)
    grades/               transcript records
    routine/              routine builder
    attendance/           attendance tracker
    import/               IRAS bridge JSON import + preview
    advice/               deterministic advice
    feedback/             feedback form + local feedback list
    settings/             theme + local data controls
    advisor/              IRAS catalogue advisor/requirement snapshot + planned directory
    faculty/ ideas/       coming-soon placeholders
    not-found.tsx         404
  components/             app shell, theme, headers, weekly grid, progress ring, badges
  lib/
    grades.ts             grade points, CGPA math, transcript helpers (+ grades.test.ts)
    attendance.ts         attendance math (+ attendance.test.ts)
    routine.ts            time parsing, clash detection, generation, backups (+ routine.test.ts)
    advice.ts             deterministic advice rules
    feedback.ts           feedback validation, filtering, stats, status updates (+ feedback.test.ts)
    iras.ts               bridge bundle validation (v1 + v2), summary, grade/attendance candidate mapping and merging, offered→routine sections (+ iras.test.ts)
    routine-data.ts       fictional demo catalog
    sample-data.ts        fictional demo grades and attendance
    storage.ts            localStorage helpers and useStoredState hook
    site.ts               app name and owner portfolio URL
    cn.ts                 className helper
extension/                MV3 IRAS Bridge v0.4.3 (see IRAS_BRIDGE.md)
  manifest.json
  src/                    page-hook, content relay, background, sync helpers, sanitizer, popup, tests
```

## Testing and verification

- `npm test` runs **100 Vitest tests** across 10 files (plus 23 extension tests via `npx vitest run extension/src`):
  - CGPA: the guide's three worked examples (`A+B = 3.50`; retake `C→A` with 3.00/30 cr = 3.20; new `A` = 3.09), W/I ignoring, empty input, demo transcript totals, latest-attempt selection, advice.
  - Attendance: 40% absence allowance, percentages, can-still-miss, recovery count, status thresholds.
  - Routine: time parsing, overlap/back-to-back/different-day clashes, unknown-time handling, sold-out sections, earliest-start and days-off filters, backup alternatives.
  - Feedback: submission validation and limits, filtering/sorting/search, rating and status stats, status updates, deletion.
  - IRAS import (app): v1/v2 bundle validation and normalization, whitelist stripping of unknown/sensitive fields (row-level student IDs, official CGPA), optional profile name/ID parsing, warnings for skipped rows, numeric clamping, offered→routine mapping, summary counts, latest-semester (including graded rows) course selection, attendance-candidate mapping/merge, grade-candidate resolution/gap flags, deterministic grade merge ordering, and credit-group/prerequisite/catalog parsing.
  - IRAS Bridge (extension): sanitizer whitelists for profile, offered courses, registered courses, catalogue, credits by group, prerequisites, and program catalog; sensitive-field dropping; bundle builder; direct-sync helpers for IRAS password encryption, token/student-ID extraction, and fixed endpoint building.
- `npm run lint` and `npm run build` are expected to pass with no errors or warnings.
- Manual browser checks cover the core routes in light and dark themes at mobile and desktop widths, including drawer navigation, theme persistence, CGPA retake math, routine option switching, attendance counters, grade add/reset, feedback submission and local feedback history, and the 404 page.
- The `/import` page, automatic extension handoff, Routine imported-catalog integration, extension capture logic, and direct-sync helper code are verified by tests, lint, and build; live IRAS login/capture and live browser handoff have **not** been run with real credentials in this repository.

## Security review and current controls

- Next.js responses set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a strict referrer policy, a restrictive Permissions-Policy, and HSTS. Next.js's `X-Powered-By` header is disabled.
- There is no authentication, backend, or server-side student data. Academic records and feedback are accessible to scripts running on this origin because browser `localStorage` is not an XSS boundary. Use a trusted browser profile and clear local data on shared devices.
- The theme bootstrap is a fixed inline script; it does not interpolate user data. A strict Content-Security-Policy still needs a nonce/hash design compatible with the deployed Next.js rendering before it can be enabled safely.
- Extension direct sync is limited in code to fixed IRAS HTTPS endpoints, with extension-popup-only credential submission and sanitizer whitelists. The undocumented integration has no written IUB approval and has not been live-tested with real credentials.

## Planned system design and hardening

Rate limiting, abuse prevention, feedback sync, monitoring, backups, queues, and other operational safeguards are intentionally **not implemented yet**. They are recorded as a checklist in [iub_genex-future.md](./iub_genex-future.md#feedback-backend-and-system-hardening-not-built-yet). The IRAS Bridge permission gate, security rules, and next steps live in [IRAS_BRIDGE.md](./IRAS_BRIDGE.md).

## Product direction

Build a dependable student utility first, then add community and AI features only when the core is useful, safe, and maintainable.

### Core experience

- **Course and degree planner:** organize completed and planned courses, prerequisites, degree requirements, and retakes.
- **Routine builder:** find non-conflicting sections, include labs/tutorials, explain unknown schedule data, and offer alternatives.
- **Academic tools:** calculate CGPA and track self-recorded attendance with clear assumptions and unofficial labels.
- **Verified campus information:** show sourced events, deadlines, advisor details, and notices with a source and last-checked date.
- **Student settings:** mobile-friendly, accessible interface; language and theme preferences; view, export, and delete personal data.

### Possible later features

- Graduation roadmap and what-if grade planner.
- Calendar export, installable PWA, and opt-in deadline reminders.
- Moderated faculty feedback and a student ideas board.
- Opt-in study groups, club events, and course-resource links.
- AI-assisted search over approved documents, always showing sources.

Treat these as candidates, not commitments. Prioritize using student feedback, privacy impact, data quality, and ongoing moderation/support cost. See [iub_genex-future.md](./iub_genex-future.md) for additional ideas.

## System design direction

### Start simple; scale from measured needs

Use a **modular monolith** for the first release rather than microservices. Keep clear internal boundaries for identity, student-owned planning data, public campus data, community content, and optional AI jobs. This keeps deployment and operations manageable while allowing high-traffic or independently operated components to be separated later if real measurements justify it.

### Chosen stack for the first build

Use one **Next.js + TypeScript** application (App Router) with **Tailwind CSS**, **Supabase** (PostgreSQL, Auth, Row-Level Security, Edge Functions), and free managed hosting. This keeps the modular monolith simple, matches the guide's starting point, and leaves room to scale or move later because the database is standard PostgreSQL. The current prototype implements the client-side core only; Supabase, Zod, and hosting are added when accounts and real persistence become necessary (phase 4).

| Layer | Choice | Why it fits | Free to start |
|---|---|---|---|
| Web app + API | Next.js (App Router) + TypeScript (strict) | One codebase for pages, server components, and route handlers; stateless and fast; scales automatically on serverless hosting | Free on Vercel Hobby; check terms |
| UI | Tailwind CSS; accessible copy-in components | Mobile-first, small bundle, consistent light/dark themes | Free |
| Auth + database | Supabase (managed PostgreSQL + Auth + RLS) | Official-ish Postgres, built-in auth and row-level security, no server to run; relational data fits course, enrollment, and analytics tables | Supabase Free; check limits |
| Validation | Zod at every server boundary | Reject bad input before it reaches the database or rules engine | Free |
| Academic rules | Plain TypeScript modules (CGPA, clash detection, advice) + Vitest | Deterministic, testable without a server, framework-independent | Free |
| Slow/optional work (later) | Supabase Edge Functions, `pg_cron`, or Vercel Cron; optional AI adapter | Keeps slow jobs off web requests and keeps AI optional | Check free limits |
| Hosting | Vercel Hobby by default; Cloudflare Workers/Pages as alternative if Vercel terms or limits do not fit | Global CDN and automatic scaling without managing servers | Free tiers; verify current terms |
| Source + CI | GitHub + GitHub Actions | Version control, previews, tests, and issue tracking | Free |

**Why not other options:** a separate SPA + backend service doubles moving parts; Firebase/MongoDB fit relational academic data worse and make reporting queries harder; microservices and Kubernetes are overkill for a small student team. Revisit these only if real measurements justify them.

### Free domain and free-tier reality

- **No reliable provider gives a permanent free custom `.com`/`.org`.** Start with the free host subdomain (for example `iubgenex.vercel.app` or `iubgenex.pages.dev`). A free niche subdomain such as `iubgenex.is-a.dev` or `js.org` may be possible through a GitHub pull request; check availability and rules. Buy a custom domain later (roughly $10–15/year) once students use the app.
- Free tiers change and may **pause inactive projects** (Supabase), limit database size, bandwidth, function duration, or **commercial use** (Vercel Hobby is for personal/non-commercial projects). Check current limits and terms before launch; this student project fits non-commercial use, but revisit if ads, donations, or a company entity appear.
- Keep **backups/exports** and avoid depending on provider-only features. Keeping rules in plain TypeScript and using standard PostgreSQL means changing hosts later is a deployment change, not a rewrite.
- Add paid capacity only when measured latency, errors, or database saturation show a bottleneck.

### Handle concurrent users reliably

- Keep web requests short and stateless so multiple application instances can serve traffic.
- Use the database as the source of truth; design queries, indexes, pagination, and connection limits around real access patterns.
- Cache only suitable, non-sensitive reference data, with explicit freshness and invalidation rules. Never share one student's private data through a public cache.
- Move slow, retryable work (such as PDF generation, notifications, or optional AI summaries) to a bounded background queue; report failures and retry safely.
- Put timeouts, request-size limits, rate limits, and per-feature usage budgets at service boundaries.
- Measure latency, error rates, database saturation, and queue depth. Load-test expected peak registration periods in a staging environment before expanding capacity.
- Start with managed scaling and backups. Add replicas, queues, or separately deployed services only when metrics identify a bottleneck.

### Protect student data by default

- Collect the minimum data needed. Prefer manual entry and user-controlled import. The web app and any server must never collect IRAS passwords, session cookies, tokens, NID, family, address, income, or payment information. Only the unofficial local browser extension may use a user's own IRAS credentials/token in memory for a user-initiated local sync, never persisting them; the project owner has explicitly accepted the risk of relying on undocumented IRAS endpoints without IUB approval.
- The web app must never access IRAS or other university systems, scrape sites/groups, or call undocumented endpoints; only the optional local extension may call the observed own-account IRAS endpoints described in [IRAS_BRIDGE.md](./IRAS_BRIDGE.md). Never automate around access controls.
- Use an approved identity provider if available. Otherwise, make the login and email-verification policy explicit; do not imply that an email-domain check is official IUB authentication.
- Enforce authorization on the server for every private read and write. If using PostgreSQL row-level security, keep policies enabled and test them with separate student accounts; RLS complements, but does not replace, server-side authorization.
- Separate student-private records from public reference and community content. Restrict moderator/admin actions and record appropriate audit events.
- Validate and constrain all inputs; protect against common web risks including injection, cross-site scripting, cross-site request forgery, account abuse, and unsafe file uploads.
- Keep secrets server-side, encrypted in transit and at rest through properly configured services, and out of source control, browser code, logs, and AI prompts.
- Provide clear retention, export, and deletion behavior. Make deletion cover associated records and queued work where applicable.
- Use fictional data in development, tests, demos, and Git. Avoid logging grades, identifiers, tokens, or message contents.

### Correctness, AI, and trust

- Keep CGPA calculations, schedule-conflict detection, and academic rule evaluation deterministic, tested code—not model output.
- Store academic policies and campus facts with an official source and verification date. If a fact is missing, stale, or ambiguous, say so instead of guessing.
- Make AI optional. Validate its output, send only the minimum non-sensitive context, apply timeouts and rate limits, and provide a useful non-AI fallback.
- Label self-reported attendance and other unverified information clearly. Explain assumptions and show the reason behind recommendations; direct students to confirm academic decisions with an advisor.
- Moderate community content with reporting, review queues, transparent rules, and a process for corrections or appeals.
- **Bad words are forbidden** in all user-written content (Ideas posts, comments, advice notes, and faculty reviews). A moderation bot automatically cleans them up (masks or removes them) before content is saved or shown; repeated abuse goes to a human moderator. The bot is planned with the community features (Ideas, Faculty, Advice notes) and is not built in this local-first prototype.

## Suggested delivery phases

1. **Validate the problem:** talk with students, verify policies from official sources, identify data that can be used lawfully, and document privacy and moderation requirements.
2. **Build a local-first prototype:** use fictional or user-entered data for the CGPA calculator, course list, and routine builder. No account or university integration is needed for this phase. — **done** (dashboard, CGPA, grades, routine builder, attendance, advice, settings, feedback, IRAS import page, extension scaffold).
3. **Test core correctness and usability:** add focused tests, accessibility checks, mobile testing, and clear handling of incomplete data. — **in progress** (58 tests across 7 files, lint/build clean, manual browser checks on core routes; deeper accessibility/device testing and live extension testing still to do).
4. **Add accounts and persistence only when needed:** define data ownership, authorization policies, deletion/export, backups, and two-account isolation tests before storing real student data.
5. **Add verified information and community tools:** use sourced content, moderation operations, reporting, and abuse controls.
6. **Consider integrations and AI last:** require explicit permission for university integrations, and prove that deterministic fallbacks work before enabling AI.
7. **Prepare for launch:** run security and privacy review, load tests, backup-restore drills, incident procedures, and a small opt-in pilot.

For detailed feature behavior, sample calculations, and current planning notes, see [iub_genex-guide.md](./iub_genex-guide.md). For course-planner data observations and its local-first concept, see [XHR_docs.md](./iras_and_irasv1_Featch/XHR_docs.md); its observations are not official API documentation and must not be treated as permission to integrate. For the optional IRAS Bridge extension, its data contract, security rules, permission-request draft, and build order, see [IRAS_BRIDGE.md](./IRAS_BRIDGE.md).

For component boundaries, data flows, security controls, scale strategy, and operations, see [ARCHITECTURE.md](./ARCHITECTURE.md). For working agreements, decision tracking, and readiness checks, see [PROJECT_PLAYBOOK.md](./PROJECT_PLAYBOOK.md).

## Project principles

- Make student value, privacy, and correctness more important than feature count.
- Be useful on a phone, with keyboard navigation and readable contrast.
- Explain what is known, what is assumed, and what is not verified.
- Keep the useful core working when AI or an external provider is unavailable.
- Do not use IUB branding or imply endorsement without permission.

**Created by S. M. S. Morsalin. Unofficial, not affiliated with IUB.**
