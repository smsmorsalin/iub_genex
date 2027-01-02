# IUB Genex

**Your next step, made easier.**

IUB Genex is an unofficial, local-first student-support app for IUB. It helps students plan routines, understand their academic progress, track self-recorded attendance, and make sense of retakes and CGPA what-ifs. It is an independent student project and is not affiliated with or endorsed by Independent University, Bangladesh (IUB).

> **Prototype status:** this repository contains a working local-first Next.js app alongside product and technical notes. Development and tests use fictional demo data; production starts with empty academic records. User-entered and synced academic records stay in local browser storage. Optional community modules use a Supabase Auth + PostgreSQL backend with row-level security, limited to verified `@iub.edu.bd` Google accounts, except explicitly allowlisted admin emails for the owner console and owner-invited non-IUB moderator accounts with task access; when the public Supabase environment variables are unset, those modules show a setup notice while the academic tools and saved IRAS snapshot views keep working. The optional IRAS Bridge extension (v0.4.5) is unofficial and supports local direct sync; credentials and tokens stay in extension memory and go only to IRAS, never to an IUB Genex server. Written IUB IT permission was requested but not received. The owner has accepted the risk of local use; users remain responsible for following IUB IT rules. Nothing here implies IUB approval, official data access, or verified current academic policy. Confirm policies with current official IUB sources before relying on it.

## Quick start

Requires Node.js 24+ and npm.

```bash
npm install
npm run dev      # start the app at http://localhost:3000
npm test         # deterministic rules tests (Vitest)
npm run lint     # ESLint
npm run build    # production build (all routes prerender statically)
npm run cf:build # adapt the Next.js build for Cloudflare Workers
npm run cf:preview # preview the adapted worker locally
npm run start    # serve the production build
```

### Cloudflare Workers

The app uses the OpenNext Cloudflare adapter. In the Worker's **Settings → Builds**, use `npm run cf:build` as the build command and `npx wrangler deploy` as the deploy command. Set the browser-safe `NEXT_PUBLIC_*` build variables described below. Run `npx wrangler login` once before deploying from the CLI, or use `npm run cf:deploy` to build and deploy directly. See the [production publish guide](./docs/SUPABASE_SETUP.md#9-step-by-step-production-publish-guide) for the full migration, deploy, and smoke-test sequence.

### Optional community backend

Copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` (the publishable/anon key only — never a service-role or `sb_secret_*` key). Leave them blank to run in local-first mode. Database migrations and the manual owner-provisioning guide live in [`docs/SUPABASE_SETUP.md`](./docs/SUPABASE_SETUP.md).

## What is implemented

| Route | Feature |
|---|---|
| `/` | Dashboard: CGPA ring, stat cards, "next best steps" preview, transcript snapshot, quick actions |
| `/cgpa` | CGPA calculator with previous record, dynamic course rows, retake mode, live result, grade scale |
| `/grades` | Transcript grouped by degree requirement, add/edit/delete attempts, retakes, W/I handling; graded rows from the saved IRAS snapshot merge deterministically (missing credits/titles stay flagged); production starts empty |
| `/routine` | Course picker, earliest-start and days-off filters, clash-free routine options, weekly grid, TBA warnings, backup sections |
| `/attendance` | Clean IRAS-style semester-wise registered courses table (code, name, section, room, time, attendance, %, grade) with year/semester pickers and Load, student info, summary cards, printable Attendance Report, and optional collapsed manual count edits/add course |
| `/import` | Device-aware six-step IRAS sync guide; detects the extension and automatically saves its latest validated profile and data snapshot in this browser |
| `/advice` | Mandatory retakes, ranked improvement-retake gains, attendance alerts — each with its reason |
| `/feedback` | Validation form; when Supabase is configured, signed-in IUB users submit feedback to the backend. Without configuration it stays local. Legacy local notes remain visible/exportable and deletable |
| `/settings` | Light/dark/system theme, JSON export, clear local data, privacy rules |
| `/advisor` | Protected community advisor directory (from official-source entries) plus local IRAS advisor/credit/prerequisite/catalog snapshot; local snapshot still shows when backend is unconfigured |
| `/faculty` | Public searchable student star-vote faculty ranking by course (no login/IRAS needed to view); saved IRAS courses from all groups (foundation, core, major, minor, etc.) appear first with Filter/Reset controls and a “My departmental courses only” filter; star-voting and anonymous moderated reviews require verified IUB sign-in; also local IRAS offered-section faculty snapshot |
| `/faculty-posts` | Protected Temporary Posts: project-mate requests, faculty review discussion, and course suggestions; anonymous, expire after 7 days, allow only `@iub.edu.bd` contact emails, and support author edit/delete of own posts and comments |
| `/ideas` | Protected permanent Ideas board: clear posts/comments publish after automated IUB-Genex AI screening; flagged content goes to moderators; vote, comment, report, edit/delete own content; public authors display as `Anonymous` |
| `/auth/callback` | Google OAuth PKCE callback for the optional community backend |
| private operations areas | Moderator queues and owner console are hidden/noindex and reachable only by authorized signed-in accounts; links never render for public visitors |
| any unknown path | Custom 404 |

Shared UI and behaviour:

- Mobile-first layout with a desktop sidebar and a mobile navigation drawer.
- Dark mode by default, plus light and system theme options, with a stored preference and no flash on first load.
- Accessible focus states, semantic landmarks, and reduced-motion support.
- **Created by S. M. S. Morsalin. Unofficial, not affiliated with IUB.** footer, with a local-first reminder in the sidebar. Clicking the creator name links to [S. M. S. Morsalin's portfolio](https://portfolio.smsmorsalin.workers.dev/).
- Academic workspace state is stored locally in the browser; changes save automatically. Optional community data is stored in Supabase under a verified IUB account; no academic records are uploaded.

Feedback is stored locally in the current browser when the community backend is not configured; when configured, signed-in users can submit feedback to the backend while legacy local entries remain in the browser.

Still not built: live testing of the IRAS Bridge direct sync on a real account, official IUB approval or official IUB seed data, Turnstile/server-side rate limiting, Edge Function system-event ingestion, and a machine-learning moderation model. Temporary Posts are separate from Ideas and expire after 7 days. IUB-Genex AI screening uses deterministic keyword/pattern checks: clear content publishes automatically and flagged content goes to human moderation. This is a basic filter, not an ML safety system.

## IRAS Bridge (extension approach)

Live IRAS data — offered courses, enrolled/past courses, attendance counts, catalogue/advisor rows, earned credits by group, prerequisites, and the program course catalog — comes from an optional **student-installed browser extension**. The IUB Genex web app and any future server never receive or proxy IRAS credentials, and a normal website popup cannot read an IRAS window because it is a different origin.

- **Direct sync (v0.4.5):** in the extension popup on your own device, enter your own IRAS Student ID/username and password and click **Sync from IRAS**. The extension signs in to `https://iras.iub.edu.bd:8079`, reads the signed-in profile, and fetches offered courses, registered courses, catalogue, credits by course group, prerequisites, and program course catalogs. Credentials stay in extension memory only for that request and are never sent to IUB Genex. Official CGPA is dropped; CGPA is calculated locally from grades and credits. Only the current IRAS profile name and student ID are displayed; no fixed student identity is used. Keep the popup open; offered courses can take 1–2 minutes. IUB permission has not been received.
- Keep **IUB Genex → IRAS sync** open in the same browser, or use the **Sync IRAS data** button on Home to request the latest snapshot from the extension manually. The newest sanitized snapshot transfers and saves automatically, including live updates when sync finishes. If the extension is not installed or has no synced data, the saved snapshot and last-sync time are left unchanged. There is no bridge-file export or upload.
- `/import` is the device-aware IRAS sync checklist and automatic snapshot summary. The checklist resets when the extension is removed or disabled. It validates the extension handoff and saves it to `localStorage`. Offered sections power `/routine`; graded registered rows merge deterministically into `/grades` (title, credits, and group resolved from the registered row, program catalog, then offered snapshot; missing details stay flagged for editing) and drive the local CGPA calculation on `/cgpa` and `/` (official IRAS CGPA is never stored); `/attendance` shows a semester-wise registered-courses table, lets you pick year/semester and load class counts from the saved snapshot (latest semester with counts by default; titles resolved from the registered row, catalog, or offered sections), and keeps the loaded semester visible; `/advisor` shows advisor names, requirement rows, credits by group, prerequisites, and catalog courses; `/faculty` lists faculty names from offered sections. Each page shows the last IRAS sync time.
- **Faculty Review:** `/faculty` shows a public course-grouped faculty star ranking with search; signed-in verified `@iub.edu.bd` students can star-vote one vote per faculty. Registration status remains deferred.
- **Unofficial and unapproved by IUB; use at your own risk.** A written permission request was sent to IUB CITS but no approval was received; the project owner has accepted the risk, and users remain responsible for following IUB IT rules. See [IRAS_BRIDGE.md](./IRAS_BRIDGE.md) for the architecture, data contract, security rules, updated permission-request draft, and build order, and [extension/README.md](./extension/README.md) for install and sync steps.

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
- Advice text (notes, questions, or other free text) is local to the student's browser; it is not processed by the community moderation screen.

## Data and privacy in this prototype

- `localStorage` keys: `iubgenex-grades-v1` (transcript records), `iubgenex-attendance-v1` (attendance records), `iubgenex-calc-v1` (calculator rows), `iubgenex-feedback-v1` (legacy local feedback), `iubgenex-iras-import-v1` (saved IRAS bridge snapshot, including the fetched profile display name and student ID shown in the app), `iubgenex-theme` (theme choice). The optional Supabase client keeps its own session in browser storage.
- Development and tests use fictional seed data; production starts with empty grade, attendance, calculator, and routine data. Deploying a new build does not erase existing visitors' local browser storage. Settings and the portal can export local data; clearing data affects only the current browser.
- When the community backend is configured, profile display name/avatar and submitted community content (ideas, comments, faculty star votes, anonymous faculty reviews, feedback, reports, moderation/audit entries) are stored in Supabase and protected by row-level security. Academic records and IRAS snapshots are never sent to Supabase. Do not include passwords, tokens, IRAS data, or private student data in community submissions.
- Legacy local feedback remains in this browser only. New backend feedback and reports are visible only to authorized reviewers; anonymous faculty reviews hide reviewer identity from other students and ordinary moderators, with identity mapped separately for abuse handling.
- Synced bridge data is real account data only after a user starts a sync; it stays in that browser and is never uploaded to a server. Sync only your own account and clear local data on shared devices.
- Demo courses, grades, attendance, routine sections, and test fixtures are entirely fictional. No real student data, NID, family details, addresses, income, tokens, credentials, or owner email/UUID belong in this repository.
- Optional scrubbed browser error monitoring (Sentry) activates only when `NEXT_PUBLIC_SENTRY_DSN` is set; tokens, emails, review bodies, and form fields are scrubbed. No analytics or cookies are used. The web app makes no IRAS requests. The optional extension makes user-initiated direct requests to IRAS, keeps credentials/tokens in memory only, and never sends them to any IUB Genex server. The extension is unofficial and unapproved by IUB; use is at the user's own risk, and the owner has accepted this risk. See [Protect student data by default](#protect-student-data-by-default).

## Tech stack

What the current prototype actually uses:

| Layer | Choice | Notes |
|---|---|---|
| Framework | Next.js 16 (App Router) + React 19 + TypeScript (strict) | Prerendered routes deployed via OpenNext Cloudflare Worker; Cache Components and Partial Prefetching are disabled for Workers compatibility |
| Styling | Tailwind CSS 4 via `@tailwindcss/postcss` | CSS variable theme tokens, `.card`/`.btn`/`.input`/`.badge` component classes, custom `dark` variant |
| Icons | `lucide-react` | No icon fonts or images |
| Charts | Inline SVG and CSS | CGPA ring, progress bars, weekly grid |
| Local storage | Browser `localStorage` | Academic records and IRAS snapshots; hydration-safe stored state hook in `src/lib/storage.ts` |
| Community backend (optional) | Supabase Auth + PostgreSQL + RLS | Browser-only publishable/anon key; safe views + RPCs; migrations in `supabase/migrations/` |
| Validation | Zod + database checks/RPC validation | Client schemas in `src/lib/validation/community.ts`, mirrored by SQL constraints and RPC checks |
| Rules engine | Plain TypeScript + Vitest | Deterministic and framework-independent |
| IRAS Bridge | Manifest V3 browser extension, plain JS (no build step) | Unofficial; local direct sync for own account; credentials/tokens memory-only; sanitizer and sync helpers tested with Vitest |
| Monitoring (optional) | `@sentry/browser` | Enabled only with `NEXT_PUBLIC_SENTRY_DSN`; scrubs tokens, emails, and content |
| Fonts | `next/font` Geist Sans / Geist Mono | Self-hosted via Next.js |

Planned for later phases: AI-based content review, Supabase Edge Functions for server-side event ingestion/turnstile validation, and GitHub Actions CI. Current idea/comment screening is deterministic and flags content for review; it does not rewrite or clean up submissions.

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
    import/               IRAS sync setup and automatic snapshot summary
    advice/               deterministic advice
    feedback/             feedback form + local feedback list
    settings/             theme + local data controls
    advisor/              community advisor directory + local IRAS snapshot component
    faculty/              community faculty/reviews + local IRAS offered-section snapshot
    ideas/                protected ideas board
    feedback/             backend feedback when configured, local fallback + legacy notes
    auth/callback/        PKCE OAuth callback
    private operations modules (hidden/noindex)
    not-found.tsx         404
  components/             app shell, theme, headers, weekly grid, progress ring, badges
    auth/                 AuthProvider, Google sign-in button, ProtectedModule gate
    community/            ideas board, faculty/advisor community, feedback, reference managers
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
    supabase/             guarded browser client, auth helpers, safe error mapper
    auth/                 permission/access helpers
    validation/           Zod community schemas
    services/             typed Supabase views/RPC calls
    monitoring.ts         optional scrubbed Sentry browser setup
extension/                MV3 IRAS Bridge v0.4.5 (see IRAS_BRIDGE.md)
  manifest.json
  src/                    app bridge, background sync, sync helpers, sanitizer, popup, tests
supabase/
  config.toml             local Supabase CLI config
  migrations/             schema, RLS, RPCs, safe views, moderation, broadcasts, temporary posts and notifications (0001–0011)
  seed.sql                fictional demo reference data and local-only test accounts
docs/SUPABASE_SETUP.md    deployment setup, migrations, OAuth, owner provisioning, Cloudflare Access
```

## Testing and verification

- `npm test` runs **153 Vitest tests** across 21 files (18 app test files and 3 extension test files; run extension tests alone with `npx vitest run extension/src`):
  - CGPA: the guide's three worked examples (`A+B = 3.50`; retake `C→A` with 3.00/30 cr = 3.20; new `A` = 3.09), W/I ignoring, empty input, demo transcript totals, latest-attempt selection, advice.
  - Attendance: 40% absence allowance, percentages, can-still-miss, recovery count, status thresholds.
  - Routine: time parsing, overlap/back-to-back/different-day clashes, unknown-time handling, sold-out sections, earliest-start and days-off filters, backup alternatives.
  - Feedback: submission validation and limits, filtering/sorting/search, rating and status stats, status updates, deletion.
  - IRAS sync snapshot (app): v1/v2 bundle validation and normalization, whitelist stripping of unknown/sensitive fields (row-level student IDs, official CGPA), optional profile name/ID parsing, warnings for skipped rows, numeric clamping, offered→routine mapping, summary counts, latest-semester (including graded rows) course selection, attendance-candidate mapping/merge, grade-candidate resolution/gap flags, deterministic grade merge ordering, and credit-group/prerequisite/catalog parsing.
  - IRAS Bridge (extension): sanitizer whitelists for profile, offered courses, registered courses, catalogue, credits by group, prerequisites, and program catalog; sensitive-field dropping; bundle builder; direct-sync helpers for IRAS password encryption, token/student-ID extraction, and fixed endpoint building.
  - Community backend helpers: exact `@iub.edu.bd` email verification and confirmed-identity checks, safe post-login redirect paths, explicit-permission/owner access helpers, Zod validation for ideas/comments/reviews/feedback/reports/reference data, safe error-message mapping that hides SQL/internal details, monitoring-event scrubbing for emails/tokens/form content, faculty-ranking grouping/ordering, and saved-snapshot departmental/shared-course derivation.
- `npm run lint` and `npm run build` are expected to pass with no errors or warnings.
- Manual browser checks cover the core routes in light and dark themes at mobile and desktop widths, including drawer navigation, theme persistence, CGPA retake math, routine option switching, attendance counters, grade add/reset, feedback submission and local feedback history, and the 404 page.
- The `/import` page, automatic extension handoff, Routine imported-catalog integration, extension capture logic, and direct-sync helper code are verified by tests, lint, and build; live IRAS login/capture and live browser handoff have **not** been run with real credentials in this repository.

## Security review and current controls

- Next.js responses set `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, a strict referrer policy, a restrictive Permissions-Policy, and HSTS. Next.js's `X-Powered-By` header is disabled.
- Academic records stay local; there is no server-side academic data store. Records in browser `localStorage` are readable by scripts on this origin because browser storage is not an XSS boundary. Use a trusted browser profile and clear local data on shared devices.
- When configured, the community backend enforces the exact verified `@iub.edu.bd` domain at the database trigger and RLS helper layers, uses RLS on all exposed tables, restricts sensitive views/RPCs, keeps anonymous review identity in a separate private table, and gates owner access through manual SQL allowlists (`private.admin_allowlist` by user id or `private.admin_email_allowlist` by verified email for permitted non-IUB Google admins; ordinary community actions remain IUB-only). Only the publishable/anon Supabase key is present in the browser; service-role/secret keys are refused and never belong in the build.
- Optional browser error reporting is off unless `NEXT_PUBLIC_SENTRY_DSN` is set, and scrubs tokens, emails, request data, and user-written content.
- The theme bootstrap is a fixed inline script; it does not interpolate user data. A strict Content-Security-Policy still needs a nonce/hash design compatible with the deployed Next.js rendering before it can be enabled safely.
- Extension direct sync is limited in code to fixed IRAS HTTPS endpoints, with extension-popup-only credential submission and sanitizer whitelists. The undocumented integration has no written IUB approval and has not been live-tested with real credentials.

## Planned system design and hardening

Supabase community auth, RLS, safe views, audit logs, quotas, and scrubbed error monitoring are implemented in code; migrations `0001`–`0011` are defined in `supabase/migrations/`, while verification against a live project with real accounts remains a deployment task. Remaining operational work includes a machine-learning moderation model, server-side Turnstile validation via Edge Functions, trusted server-side `system_events` ingestion, alerts/dashboards, backup-restore drills, and a small moderated pilot. IUB-Genex AI screening is deterministic: clean content is published and flagged content is queued for human review; this is not an ML safety system. See [docs/SUPABASE_SETUP.md](./docs/SUPABASE_SETUP.md), [iub_genex-future.md](./iub_genex-future.md#feedback-backend-and-system-hardening-not-built-yet), and [IRAS_BRIDGE.md](./IRAS_BRIDGE.md).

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

Use one **Next.js + TypeScript** application (App Router) with **Tailwind CSS**, **Supabase** (PostgreSQL, Auth, Row-Level Security), and managed hosting. This keeps the modular monolith simple, matches the guide's starting point, and leaves room to scale or move later because the database is standard PostgreSQL. The current app implements the local-first academic core plus the optional Supabase community backend (browser-side RLS/RPC calls, no custom server API); Edge Functions remain a later option if server-side event ingestion or Turnstile verification is needed.

| Layer | Choice | Why it fits | Free to start |
|---|---|---|---|
| Web app + API | Next.js (App Router) + TypeScript (strict) | One codebase for pages, server components, and route handlers; stateless and fast; scales automatically on serverless hosting | Free on Vercel Hobby; check terms |
| UI | Tailwind CSS; accessible copy-in components | Mobile-first, small bundle, consistent light/dark themes | Free |
| Auth + database | Supabase (managed PostgreSQL + Auth + RLS) | Official-ish Postgres, built-in auth and row-level security, no server to run; relational data fits community/audit tables. Academic records remain browser-local | Supabase Free; check limits |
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
- **Community content is screened** for profanity, links/contact details, obvious spam, repeated characters, and shouting. Unflagged ideas/comments publish automatically; flagged content stays pending for the human moderation queue. Faculty reviews and feedback continue through their existing human review flows. This deterministic screen is only a first pass and can miss or incorrectly flag content; reports and moderator controls remain available.

## Suggested delivery phases

1. **Validate the problem:** talk with students, verify policies from official sources, identify data that can be used lawfully, and document privacy and moderation requirements.
2. **Build a local-first prototype:** use fictional or user-entered data for the CGPA calculator, course list, and routine builder. No account or university integration is needed for this phase. — **done** (dashboard, CGPA, grades, routine builder, attendance, advice, settings, feedback, IRAS sync page, extension scaffold).
3. **Test core correctness and usability:** add focused tests, accessibility checks, mobile testing, and clear handling of incomplete data. – **in progress** (153 tests across 21 files, lint/build clean, manual browser checks on core routes; deeper accessibility/device testing and live extension testing still to do).
4. **Add accounts and persistence only when needed:** define data ownership, authorization policies, deletion/export, backups, and two-account isolation tests before storing real student data. — community auth/RLS migrations implemented; applying to a live Supabase project and two-account isolation verification remain deployment tasks.
5. **Add verified information and community tools:** use sourced content, moderation operations, reporting, and abuse controls. — ideas/faculty/advisor/feedback/reporting and private moderation/owner tools implemented; official-source seed data, live moderation staffing, and production verification remain before launch.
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
