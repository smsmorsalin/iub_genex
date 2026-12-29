# IUB Genex: Future Implementation

By S. M. S. Morsalin. Build these only after the core works and students use it.

## Next
- What-if planner: "What grades do I need to reach CGPA X?"
- Graduation roadmap, semester by semester
- Calendar export (.ics) for classes and exams
- Installable phone app (PWA) with offline routine
- Deadline reminders by push notification
- Bangla and English switch

## Feedback, owner portal, and system hardening (not built yet)
The local prototype has a feedback form and a local-only owner portal. Before real users submit feedback on a deployed site, add the backend and operational safeguards below. Do not build these now — record them so they are not forgotten.

### Feedback backend and owner portal
- Store feedback in Supabase (PostgreSQL) instead of `localStorage`, with schema validation (Zod) at every server boundary and a migration path for locally saved feedback.
- Owner authentication and authorization: owner-only login (Supabase Auth + RLS/policies), separate from student accounts; never rely on a hidden URL or client-side checks. Enforce every read/write on the server.
- Owner portal features: inbox with search/filter/pagination, status workflow (new → reviewed → planned → done → archived), replies/notes, export CSV/JSON, and deletion with audit trail.
- Spam and abuse controls on the feedback form: honeypot/turnstile, minimum submit time, server-side validation, duplicate detection, and automatic bad-word cleanup via the moderation bot before saving or showing content.
- Privacy: feedback must be deletable by request; never ask for IRAS credentials, NID, tokens, or private student data in feedback. Publish a clear retention policy.

### Rate limiting and abuse prevention
- Per-IP and per-account rate limits on every write endpoint (feedback submission first), with stricter limits for anonymous traffic and burst limits for polling/read endpoints.
- Return `429 Too Many Requests` with `Retry-After`; show a clear friendly message in the UI.
- Use a shared store (for example Upstash Redis or Postgres-backed token buckets) because serverless instances do not share memory; do not use in-memory counters in production.
- Request guards at the edge/server boundary: body size limits, content-type checks, timeouts, maximum string lengths, and CORS/CSRF protection.
- Bot mitigation: CAPTCHA/Turnstile on public forms when abuse appears, blocked disposable email domains if needed, and progressive challenges for suspicious traffic.
- Spend and usage budgets per feature (Supabase queries, function invocations, AI calls later) with alerts so free-tier limits are not silently exhausted.
- Log rate-limit hits and abuse signals without logging personal feedback content.

### Reliability, scaling, and operations
- Backups and tested restore drills for Supabase; periodic data export so the app is not locked to one provider.
- Health checks and uptime/error monitoring (for example Sentry or a simple `/api/health`); alert on error spikes, latency, and quota use.
- Slow/retryable work (notifications, exports, moderation jobs, emails) goes to a bounded background queue with retries, idempotency keys, and dead-letter handling — never block a web request.
- Caching for public, non-sensitive reference data (course catalog, campus info) with explicit freshness and invalidation; never cache private student data or feedback.
- Pagination and indexes for feedback and course queries; connection pooling/limits for serverless Postgres.
- Server-side timeouts, circuit breakers for external calls, and graceful degradation when Supabase or another dependency is down (useful core still works, friendly error states).
- Load-test expected peaks (registration, results day) in staging before launch; scale only when metrics show a bottleneck.
- Secrets management: keys only in hosting environment variables, never in the repo, browser bundle, logs, or AI prompts.
- Contributor and security hygiene: dependency updates, secret scanning, basic CI checks (lint, typecheck, tests, build), preview deployments per PR, and an incident/rollback procedure.
- Keep an eye on hosting terms: Vercel Hobby is non-commercial; revisit if the project adds ads, donations, or a company entity.

## Community
- Bad words are forbidden in all community text (ideas, comments, notes, posts). A moderation bot automatically cleans them up before publishing, with repeated abuse sent to a moderator.
- Faculty reviews: one review per student/course/faculty, anonymous in public but account-linked for moderation; include reporting, correction/reply, and a moderator queue before publication.
- Ideas board: authenticated posts, one vote per student, comments, status tracking, reports, and moderation before anything is public.
- Verified advisor directory: publish designation, department, email, and office only from official IUB sources with source links and last-checked dates; never infer missing details.
- Study group and project partner finder (opt-in)
- Course resource shelf: own notes and links, no copyrighted books or leaked questions
- Club and event board
- Lost and found
- Book exchange

## Campus life
- Free classroom finder (needs complete room schedule data)
- Shared-free-time finder for friends
- Shuttle and cafeteria information from verified sources

## Smarter
- Workload warning for a heavy course mix
- Seat alerts (needs IUB permission)
- Assistant that answers from official IUB documents and links the source

## Needs IUB cooperation
- Official read-only data access
- Official sign-in
- Sending top-voted ideas to the university
- An authorized IRAS workflow that works on iPhone/iPad without the browser extension. Do not fetch IRAS directly or proxy credentials until IUB provides written permission and a supported interface; the current bridge JSON upload is the only extension-free path.

## Course and program insights (needs opt-in data and IUB approval)
Goal: help students pick courses and help IUB see where students struggle. Use only
opt-in self-reported data at first; official data only with written permission and a
supported interface.

Possible aggregate measures (calculated by deterministic code, never AI):
- Grade distribution and average grade point per course, section, semester and faculty.
- DFW rate (D, F and W) per course and section.
- Withdrawal rate: W count / total attempts per course.
- Retake rate: repeated course codes / students, plus average grade gain after a retake.
- Bottleneck courses: high-fail courses that block the most later courses via prerequisites.
- Trend over semesters and comparison across sections of the same course.

Rules before building:
- Opt-in only; show students exactly what is shared and let them delete it.
- Aggregate only: no names, student IDs, emails or individual rows in reports.
- Suppress small groups (for example, fewer than 10 attempts) so no student can be inferred.
- Do not publish individual faculty rankings or assign blame; show course-level needs first,
  allow faculty correction/reply, and note that self-reported data is biased and unofficial.
- Get IUB review before showing any report to faculty or authority; label it unofficial and
  show sources, sample size and last-updated date.
- Students also see a public "course difficulty" view from the same aggregates, with sample sizes.
