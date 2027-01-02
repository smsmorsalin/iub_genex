# IUB Genex — Architecture Plan

**Status:** implementation notes for an unofficial student project. The academic workspace is local-first in the browser; the optional community backend uses Supabase Auth + PostgreSQL + RLS called directly from the browser with the publishable/anon key. Nothing here implies IUB approval. Confirm current academic rules and obtain explicit authorization before any university-system integration.

## Goals and non-goals

### Goals

- Support many students using course planning and campus tools concurrently.
- Keep personal student data private and separate from shared, public information.
- Make calculations and recommendations explainable, testable, and useful without AI.
- Begin with low operational complexity and scale only when measurements justify it.
- Make outages, stale data, and incomplete information visible rather than silently guessing.

### Non-goals for the first release

- Microservices, Kubernetes, or a distributed event system.
- Automated access to IRAS or other university systems.
- AI as a source of academic calculations, policy, or authoritative answers.
- Collecting unnecessary sensitive or identifying information.

## Current architecture

The app is a **modular Next.js monolith** prerendered and deployed as a Cloudflare Worker through OpenNext, with no custom server API. Academic data stays in browser `localStorage`. Optional community modules call Supabase directly from the browser using the public publishable/anon key; Supabase enforces authorization in PostgreSQL RLS policies, explicit-column safe views, and RPC functions. The optional Bridge extension talks only to fixed IRAS endpoints for the user's own account and never sends IRAS credentials/tokens to the app or Supabase.

```text
Student browser
    |-- Local-first academic workspace (localStorage)
    |     |-- Deterministic CGPA / routine / advice / attendance rules
    |     |-- IRAS snapshot exported by the optional extension
    |
    |-- Optional community modules (verified @iub.edu.bd Google OAuth; allowlisted admin email exception)
    |     |
    |     +---- HTTPS (publishable/anon key only) ----> Supabase
    |             |-- Auth (Google provider)
    |             |-- PostgreSQL + RLS
    |             |     |-- Profiles, roles, granular moderator permissions
    |             |     |-- Ideas, comments, votes, reports
    |             |     |-- Anonymous faculty reviews + private identity map
    |             |     |-- Reference data, feedback, audit logs, metrics
    |             |-- Safe views + security-definer RPC validation
    |
    |-- Optional browser error monitoring (Sentry, scrubbed, off by default)
    |
    v
Cloudflare edge (Worker static/prerendered app, optional Access/WAF)
```

IRAS credentials and tokens remain only in extension memory for a user-initiated sync and go only to `iras.iub.edu.bd`. There is no server-side IRAS proxy or credential storage. The stack is described in [README.md](./README.md). Core academic rules stay framework-independent so a provider change is not a rewrite.

## Main design boundaries

### Application modules

Keep module interfaces explicit, even while the modules share one deployment:

- **Identity:** sign-in, session validation, and account lifecycle.
- **Student workspace:** private course history, preferences, attendance records, and planning inputs.
- **Academic rules:** pure, deterministic functions for grade calculations, prerequisites, and schedule conflicts.
- **Reference information:** courses, sections, advisors, events, and policies, each with source and verification date where applicable.
- **Community:** reviews, ideas, reports, moderation actions, and public visibility rules; add only after moderation is operational.
- **Integrations:** isolated adapters for approved external services. No adapter should be built for an undocumented system without explicit permission.
- **AI:** optional adapter for narrowly scoped tasks, such as explaining an already-computed result or searching approved documents.

### Data classification and ownership

| Class | Examples | Access rule |
|---|---|---|
| Student-private (local) | Course history, personal plans, preferences, self-recorded attendance, IRAS snapshot | Stored in the user's browser only; never uploaded to Supabase; clears on shared-device reset |
| Shared reference | Community department/faculty/course/advisor entries with source notes | Readable by verified IUB users when published; edits require owner or explicit `faculty.edit` / `advisors.edit` permission |
| Community content | Reviews, ideas, comments, idea/faculty star votes, reports, feedback | Pending until moderation; public views omit emails/UUIDs and reviewer identity; faculty ranking view is public but exposes only published faculty/course/aggregate vote counts; reports only for authorized resolvers |
| Account/role metadata | Profile display name/avatar, roles, granular permissions, assignments | Self/owner reads; writes are RPC-only with owner checks and audit logs |
| Operational | Security/system events, admin activity logs, aggregate metrics | Owner or narrowly permitted readers; `system_events` has no browser insert path |

Use stable internal identifiers. Do not treat a student number or email address as a public identifier. Keep private records logically distinct from published community data; never expose private planning data by joining it into a public response. Public ideas and Temporary Posts show ordinary authors as `Anonymous` (never email or author UUID); moderator/admin portal attribution is server-controlled, and anonymous reviews keep identity only in `private.review_identity`.

## Request and data flows

### Planning a routine

1. The browser submits selected courses and preferences to the application.
2. The application validates the input and obtains only the authorized student's data, if saved data is used.
3. Deterministic schedule code checks section compatibility and marks missing or unknown times.
4. The application returns candidate routines and the reasons for any warnings.
5. Any optional AI explanation receives only the minimum non-sensitive summary, never credentials or a student's identity.

### Publishing a community post

1. An authenticated, verified `@iub.edu.bd` student submits content through Zod validation and a Supabase RPC; identity, pending status, and timestamps are assigned from `auth.uid()`/database state, not client input.
2. Bad words and disallowed contact details are forbidden. Clear content passes deterministic `IUB-Genex AI` screening and publishes automatically; flagged content stays pending for human moderation, and flagged edits are hidden pending re-review. Temporary Posts use separate views, expire after 7 days, and allow only `@iub.edu.bd` contact emails. Per-user daily quotas limit submissions.
3. A moderator with the specific permission reviews the queue through safe views that omit reviewer identity and hidden/internal fields. Every status change appends audit rows.
4. Pinning is owner-only by default (owner or an explicitly granted `ideas.pin` permission); owner and permission management RPCs enforce `is_owner()` and log to `admin_activity_logs`.
5. Reports (with duplicate-open-report prevention) and corrections enter the moderation queue; unreviewed content is never presented as verified fact.

### External information

Store a source URL and a last-verified date for policy and campus facts. Expired or uncertain information should be marked stale or unavailable. Do not scrape social platforms or use unofficial endpoints as an implied source of truth. Any IUB integration requires explicit authorization and a documented supported interface.

## Security and privacy controls

### Current security status

Academic records stay in browser `localStorage`, which any script executing on the app's origin can read; this is not protection against XSS or a compromised browser profile. Optional community accounts require verified `@iub.edu.bd` Google OAuth; the exact domain is enforced by a database trigger on `auth.users` and by RLS helper functions. The only exceptions are explicitly allowlisted admin emails in `private.admin_email_allowlist` for non-IUB Gmail admin sign-in and owner-invited non-IUB moderator emails in `private.moderator_email_allowlist` with specific task permissions; `is_iub_user()` remains false for those accounts so ordinary community actions stay IUB-only and staff remain read-only. The browser uses only the Supabase publishable/anon key; a `sb_secret_` key is refused. Next.js adds baseline browser security headers in `next.config.ts`. A strict CSP is not enabled because the root layout uses a fixed inline theme bootstrap and needs a compatible nonce/hash design. The optional extension's direct sync is implemented locally, but its IRAS interfaces are undocumented and written IUB approval has not been received. See [IRAS_BRIDGE.md](./IRAS_BRIDGE.md) and [docs/SUPABASE_SETUP.md](./docs/SUPABASE_SETUP.md).

- **Authentication is not authorization.** RLS is enabled on every exposed table; identity, roles, permissions, authorship, status, and timestamps come from `auth.uid()` and database checks. Role alone grants nothing; each moderator capability requires an explicit permission row. Owner access comes only from the manual SQL allowlists in `private.admin_allowlist` (user id) or `private.admin_email_allowlist` (verified email). Portal-authored ideas/comments are attributed server-side: admin-portal posts show `<display name> (admin)`, moderator-portal posts show only `Moderator` (never the moderator's name), and normal community posts keep the normal profile name.
- Reviewer anonymity uses explicit-column safe views; base-table select on ideas/reviews/feedback/reports/faculty votes is revoked from client roles, and reviewer identity lives in `private.review_identity`. Safe views are `security_barrier` views owned by the migration role with explicit access predicates. The public faculty ranking view intentionally allows anon reads of published faculty/course/aggregate star counts only; voting toggles through a signed-in RPC with one vote per user per faculty.
- Unique constraint/index prevents duplicate votes and duplicate open reports by the same reporter. RPCs enforce allowed status transitions, links, size limits, and per-user daily quotas; browser writes to `system_events` and `private.*` are denied.
- Use an approved identity provider if available. Otherwise, make the verification policy clear; an email-domain check must not be presented as IUB-provided authentication.
- Collect only fields the feature needs. The web app and any server must never request, store, or proxy IRAS passwords, cookies, or tokens; avoid NID, family, address, income, and payment data. Only the optional local browser extension may use a user's own IRAS credentials/token in memory for a user-initiated direct sync, never persisting them and never sending them anywhere except `iras.iub.edu.bd` (see `IRAS_BRIDGE.md`).
- Validate inputs at boundaries (Zod + SQL constraints/RPC checks), use parameterized database operations, encode output, and paginate every list. Optional Sentry reporting scrubs tokens, emails, request data, and form/review content.
- Store secrets only in managed server-side secret storage (Supabase dashboard / Cloudflare secret config). Never put service-role keys, `sb_secret_*`, database passwords, or Google client secrets in browser env, Git, or logs.
- Require TLS in transit and correctly configured encryption at rest. Restrict administrative access (private/noindex operations routes plus recommended Cloudflare Access) and use multifactor authentication for privileged accounts where supported.
- Define retention, account export, and deletion behavior before real student data is stored. Include related jobs and derived records in lifecycle handling. Community data deletion/removal requests are handled through the project issue tracker until a self-service flow exists; authors can edit/delete their own content and task-access moderators can delete posts with an optional reason notification.
- Use fictional data in development and tests. Redact sensitive values from operational logs; retain only what is needed to diagnose and investigate incidents.
- Document a security contact, incident response steps, and a backup restoration procedure before launch.

## Availability, performance, and scaling

### Initial approach

- Keep web handlers stateless and horizontally deployable.
- Keep computation local to the application when it is small and deterministic.
- Use indexed, bounded queries and pagination. Avoid repeated fetching of large course datasets.
- Cache only non-sensitive reference data with explicit expiration and invalidation. Do not put user-specific responses in shared caches.
- Apply request timeouts, payload limits, concurrency limits, and database connection-pool limits.
- Use a queue only for slow work that can be retried safely. Jobs need bounded retries, idempotency, visible failure status, and a way to avoid duplicate notifications or output.

### Measure before adding complexity

Track request latency and errors, database utilization and saturation, cache effectiveness, and queue depth/age. Load-test expected peak periods in a staging environment, including sign-in and database-heavy paths. Set capacity targets and service objectives from expected usage and pilot results rather than guessing a user count.

If measurements show a bottleneck, address it in order: inefficient queries, missing indexes, excessive payloads, and caching opportunities; then consider larger managed capacity, read replicas, or separating a specific high-load module. A microservice split is a later option only when an independently scaling or independently operated boundary is demonstrated.

## Failure behavior

- If authentication or authorization cannot be verified, fail closed for private data.
- If a database request fails, return a clear error; do not return success-shaped empty data.
- If reference data is stale, show its source and stale status or withhold it when misleading.
- If a course time cannot be parsed, warn that conflict detection is incomplete; do not claim the routine is clash-free.
- If AI is unavailable or returns invalid output, use a deterministic or user-driven fallback and show that AI assistance was unavailable when relevant.
- If a background job fails after bounded retries, expose its failure state and provide a safe retry path.

## Delivery and operations

1. **Local-first prototype:** no account or server-side student storage; use manual inputs and fictional sample data. — done.
2. **Core correctness:** test CGPA, retake handling, prerequisites, and schedule edge cases with focused test data. — done for deterministic rules; deeper device/accessibility checks remain.
3. **Persistence and accounts:** define ownership, deletion, backups, and cross-account isolation before storing real student data. — community Supabase migrations/RLS implemented; apply to a live project and run two-account isolation checks before launch.
4. **Public information and community:** add verification sources, publishing roles, moderation queues, and abuse reporting. — moderation/owner portals, reporting, quotas, automatic deterministic screening, Temporary Posts/Ideas separation, edit/delete, notifications, and anonymous public attribution implemented; official IUB seed data and moderation staffing remain before launch.
5. **Launch readiness:** accessibility and mobile checks, security review, load tests, backup-restore drill, monitoring, and a small opt-in pilot.

Use reviewed schema migrations and separate development, staging, and production environments. Keep production credentials and data out of development. Before each release, verify migration behavior, authorization tests, and rollback or recovery steps. Restore backups into a test environment periodically; a backup that has never been restored is not a verified recovery plan.

## Decisions to revisit

- Which hosting and database providers meet cost, privacy, region, backup, and operational needs?
- Is there an IUB-approved identity provider or supported data interface?
- What data is essential for each feature, and how long should it be retained?
- What moderation capacity and rules are needed before community features are enabled?
- What peak usage and response-time targets should the pilot measure?

See [README.md](./README.md) for product direction and phases, [iub_genex-guide.md](./iub_genex-guide.md) for feature notes, [PROJECT_PLAYBOOK.md](./PROJECT_PLAYBOOK.md) for project working agreements, and [XHR_docs.md](./iras_and_irasv1_Featch/XHR_docs.md) for planner observations. The planner observations are not official API documentation or authorization.
