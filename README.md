# IUB Genex

**Your next step, made easier.**

IUB Genex is a planned, unofficial student-support platform for IUB. It aims to help students organize courses, understand their academic progress, and find useful campus information. It is an independent student project and is not affiliated with or endorsed by Independent University, Bangladesh (IUB).

> **Planning only:** this repository contains product and technical notes, not a working application. Nothing here implies IUB approval, official data access, or verified current academic policy. Confirm policies with current official IUB sources and ask IUB before integrating with university systems.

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

Use one **Next.js + TypeScript** application (App Router) with **Tailwind CSS**, **Supabase** (PostgreSQL, Auth, Row-Level Security, Edge Functions), and free managed hosting. This keeps the modular monolith simple, matches the guide's starting point, and leaves room to scale or move later because the database is standard PostgreSQL.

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

- Collect the minimum data needed. Prefer manual entry and user-controlled import; do not collect IRAS passwords, session cookies, tokens, NID, family, address, income, or payment information.
- Do not access IRAS or other university systems, scrape sites/groups, or rely on undocumented endpoints without explicit IUB authorization. Never automate around access controls.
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

## Suggested delivery phases

1. **Validate the problem:** talk with students, verify policies from official sources, identify data that can be used lawfully, and document privacy and moderation requirements.
2. **Build a local-first prototype:** use fictional or user-entered data for the CGPA calculator, course list, and routine builder. No account or university integration is needed for this phase.
3. **Test core correctness and usability:** add focused tests, accessibility checks, mobile testing, and clear handling of incomplete data.
4. **Add accounts and persistence only when needed:** define data ownership, authorization policies, deletion/export, backups, and two-account isolation tests before storing real student data.
5. **Add verified information and community tools:** use sourced content, moderation operations, reporting, and abuse controls.
6. **Consider integrations and AI last:** require explicit permission for university integrations, and prove that deterministic fallbacks work before enabling AI.
7. **Prepare for launch:** run security and privacy review, load tests, backup-restore drills, incident procedures, and a small opt-in pilot.

For detailed feature behavior, sample calculations, and current planning notes, see [iub_genex-guide.md](./iub_genex-guide.md). For course-planner data observations and its local-first concept, see [XHR_docs.md](./iras_and_irasv1_Featch/XHR_docs.md); its observations are not official API documentation and must not be treated as permission to integrate.

For component boundaries, data flows, security controls, scale strategy, and operations, see [ARCHITECTURE.md](./ARCHITECTURE.md). For working agreements, decision tracking, and readiness checks, see [PROJECT_PLAYBOOK.md](./PROJECT_PLAYBOOK.md).

## Project principles

- Make student value, privacy, and correctness more important than feature count.
- Be useful on a phone, with keyboard navigation and readable contrast.
- Explain what is known, what is assumed, and what is not verified.
- Keep the useful core working when AI or an external provider is unavailable.
- Do not use IUB branding or imply endorsement without permission.

**Created by S. M. S. Morsalin. Unofficial, not affiliated with IUB.**
