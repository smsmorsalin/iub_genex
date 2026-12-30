# IUB Genex — Architecture Plan

**Status:** proposal for a planned, unofficial student project. This document describes a possible design; it does not describe deployed systems or imply IUB approval. Confirm current academic rules and obtain explicit authorization before any university-system integration.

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

## Proposed architecture

Start with a **modular monolith**: one web application with clear internal modules, a managed relational database when persistent accounts are needed, and optional managed background jobs. This provides a straightforward deployment and a path to evolve without prematurely operating many services.

```text
Student browser
    |
    | HTTPS
    v
Web application / API
    |-- Identity and session checks
    |-- Course planner and deterministic rules
    |-- Student-owned data
    |-- Verified public information
    |-- Moderation and community features (later)
    |-- Optional AI adapter (later; non-authoritative)
    |
    +---- Managed PostgreSQL
    |       |-- Private student records
    |       |-- Shared reference data
    |       |-- Moderated public content
    |
    +---- Bounded background queue (only for slow/retryable work)
            |-- PDFs, notifications, or optional AI summaries
```

The first-build stack is chosen in [README.md](./README.md): Next.js with TypeScript, Tailwind CSS, Supabase, and free managed hosting. These are starting decisions, revisited if free-tier limits, terms, costs, or privacy needs change. Before launch, compare current costs, region and data handling, backup and restore support, and availability. Core academic rules stay framework-independent so a provider change is not a rewrite.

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
| Student-private | Course history, personal plans, preferences, self-recorded attendance | Only the authenticated owner and narrowly authorized support functions |
| Shared reference | Verified course data, policy citations, event details | Readable as published; changes restricted to trusted maintainers |
| Community content | Reviews, ideas, comments, reports | Public only after applicable moderation and privacy rules |
| Operational | Security events, job status, aggregated service metrics | Restricted; exclude grades, tokens, and unnecessary message contents |

Use stable internal identifiers. Do not treat a student number or email address as a public identifier. Keep private records logically distinct from published community data; never expose private planning data by joining it into a public response.

## Request and data flows

### Planning a routine

1. The browser submits selected courses and preferences to the application.
2. The application validates the input and obtains only the authorized student's data, if saved data is used.
3. Deterministic schedule code checks section compatibility and marks missing or unknown times.
4. The application returns candidate routines and the reasons for any warnings.
5. Any optional AI explanation receives only the minimum non-sensitive summary, never credentials or a student's identity.

### Publishing a community post (later phase)

1. An authenticated student submits content subject to size and input validation.
2. Bad words are forbidden. A moderation bot automatically cleans up (masks or removes) bad words before content is saved or shown; nothing containing bad words is published as-is.
3. Abuse controls and moderation rules determine whether it is held for review or eligible for publication. Repeated attempts to post bad words go to the moderator queue.
4. A moderator action is access-controlled and recorded.
5. Reports, corrections, and appeals enter a visible moderation workflow; unreviewed content is not presented as verified fact.

### External information

Store a source URL and a last-verified date for policy and campus facts. Expired or uncertain information should be marked stale or unavailable. Do not scrape social platforms or use unofficial endpoints as an implied source of truth. Any IUB integration requires explicit authorization and a documented supported interface.

## Security and privacy controls

### Current prototype security status

The current prototype has no account system, backend, or server-side student records. User data is stored in browser `localStorage`, which any script executing on the app's origin can read; this is not protection against XSS or a compromised browser profile. Next.js adds baseline browser security headers in `next.config.ts`. A strict CSP is not enabled because the root layout currently uses a fixed inline theme bootstrap and needs a compatible nonce/hash design. The optional extension's direct sync is implemented locally, but its IRAS interfaces are undocumented and written IUB approval has not been received. See [IRAS_BRIDGE.md](./IRAS_BRIDGE.md) for the data flow and limitations.

- **Authentication is not authorization.** Check ownership and role permissions on every server-side read and write.
- If PostgreSQL row-level security is used, apply least-privilege policies and test cross-account access with separate accounts. Keep server authorization checks as well.
- Use an approved identity provider if available. Otherwise, make the verification policy clear; an email-domain check must not be presented as IUB-provided authentication.
- Collect only fields the feature needs. The web app and any server must never request, store, or proxy IRAS passwords, cookies, or tokens; avoid NID, family, address, income, and payment data. Only the optional local browser extension may use a user's own IRAS credentials/token in memory for a user-initiated direct sync, never persisting them and never sending them anywhere except `iras.iub.edu.bd` (see `IRAS_BRIDGE.md`).
- Validate inputs at boundaries, use parameterized database operations, encode output, protect state-changing requests, limit uploads, and apply per-account and per-IP abuse limits appropriate to the feature.
- Store secrets only in managed server-side secret storage. Do not expose them in browser bundles, logs, source control, or prompts to AI providers.
- Require TLS in transit and correctly configured encryption at rest. Restrict administrative access and use multifactor authentication for privileged accounts where supported.
- Define retention, account export, and deletion behavior before real student data is stored. Include related jobs and derived records in lifecycle handling.
- Use fictional data in development and tests. Redact sensitive values from operational logs; retain only what is needed to diagnose and investigate incidents.
- Document a security contact, incident response steps, and backup restoration procedure before launch.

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

1. **Local-first prototype:** no account or server-side student storage; use manual inputs and fictional sample data.
2. **Core correctness:** test CGPA, retake handling, prerequisites, and schedule edge cases with focused test data.
3. **Persistence and accounts:** introduce only after defining ownership, deletion, backups, and cross-account isolation tests.
4. **Public information and community:** add verification sources, publishing roles, moderation queues, and abuse reporting.
5. **Launch readiness:** accessibility and mobile checks, security review, load tests, backup-restore drill, monitoring, and a small opt-in pilot.

Use reviewed schema migrations and separate development, staging, and production environments. Keep production credentials and data out of development. Before each release, verify migration behavior, authorization tests, and rollback or recovery steps. Restore backups into a test environment periodically; a backup that has never been restored is not a verified recovery plan.

## Decisions to revisit

- Which hosting and database providers meet cost, privacy, region, backup, and operational needs?
- Is there an IUB-approved identity provider or supported data interface?
- What data is essential for each feature, and how long should it be retained?
- What moderation capacity and rules are needed before community features are enabled?
- What peak usage and response-time targets should the pilot measure?

See [README.md](./README.md) for product direction and phases, [iub_genex-guide.md](./iub_genex-guide.md) for feature notes, [PROJECT_PLAYBOOK.md](./PROJECT_PLAYBOOK.md) for project working agreements, and [XHR_docs.md](./iras_and_irasv1_Featch/XHR_docs.md) for planner observations. The planner observations are not official API documentation or authorization.
