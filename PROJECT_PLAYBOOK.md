# IUB Genex — Project Playbook

**Status:** planning guidance for a planned, unofficial student project. Use this document to keep work small, decisions visible, and changes verifiable. It does not grant permission to access IUB systems or use IUB data.

## How to use the project documents

- [README.md](./README.md): project purpose, candidate features, and delivery direction.
- [ARCHITECTURE.md](./ARCHITECTURE.md): proposed system boundaries, security controls, and scaling approach.
- [iub_genex-guide.md](./iub_genex-guide.md): detailed feature sketches and sample calculations. Policy notes here are unverified until checked against current official sources.
- [iras_and_irasv1_Featch/XHR_docs.md](./iras_and_irasv1_Featch/XHR_docs.md): observations about course-planner data and a local-first prototype. These are not official API documentation, stable contracts, or permission to integrate.
- [iub_genex-future.md](./iub_genex-future.md): possible later features, not a committed roadmap.

If documents disagree, do not silently choose the more specific or newer-looking claim. Record the discrepancy and verify it with an authoritative source or an explicit project decision.

## Working agreements

1. **Keep each change small.** State the student problem, scope, non-goals, and acceptance checks before implementation.
2. **Verify facts before encoding them.** Academic policies, course requirements, campus information, and integrations need authoritative sources and a verification date. Mark unknowns as unknown.
3. **Protect real data.** Use synthetic data in source control, tests, screenshots, and demos. The web app/server must never receive IRAS credentials, tokens, or cookies. The unofficial extension's user-initiated direct sync may handle the user's own credentials in memory and send them only to IRAS; written IUB permission has not been received. Never retrieve another student's data.
4. **Prefer local-first work.** Build and validate manual-entry tools before accounts, persistence, external integrations, or AI.
5. **Keep core behavior deterministic.** Academic calculations and schedule checks belong in tested code. AI can assist with wording or discovery, not determine grades or policy.
6. **Fail visibly and safely.** Do not turn timeouts, parse errors, authorization failures, or missing data into success-shaped results.
7. **Minimize dependencies and sensitive data.** Add a provider, package, or stored field only when a clear need, risk assessment, and maintenance owner exist.
8. **Do not imply endorsement.** Keep the unofficial-project notice visible and do not use IUB marks or official-sounding claims without permission.
9. **Forbid bad words in user-written content.** Ideas, comments, advice notes and reviews must not contain bad words; a moderation bot automatically cleans them up, and human moderation handles repeated abuse.

## Definition of ready

Before starting a feature, be able to answer:

- Which student problem does it address, and how will we learn that it helps?
- What is included and explicitly excluded from this change?
- What are the expected behavior and important edge cases?
- What data is required, where does it come from, and is its use authorized?
- What must remain private, and who is allowed to read or change it?
- What observable checks demonstrate success, including failure behavior?
- What source supports any policy or campus fact shown to students?

If a privacy, authorization, policy, or integration question is unresolved, keep that part out of scope rather than guessing.

## Definition of done

A feature is ready to be considered complete when applicable items are satisfied:

- Acceptance checks cover normal behavior and meaningful edge cases.
- The smallest relevant test, lint, type-check, or build command passes; results and any limitation are recorded.
- Authorization is checked at the server boundary for private data, and cross-account access is tested when accounts exist.
- Loading, empty, stale, invalid, and error states are understandable and do not overstate certainty.
- Accessibility and phone-sized layouts are checked for user-facing changes.
- Documentation and data-source notes are updated where behavior or assumptions changed.
- New data collection, external services, dependencies, and operational costs have been reviewed.
- No secrets, real student information, unrelated edits, or unverified claims were introduced.

## Decision records

Record consequential choices in this file or in a dedicated architecture decision record if the history grows. Keep each entry short:

```text
Decision:
Status: proposed | accepted | rejected | superseded
Context:
Options considered:
Reason:
Consequences and revisit trigger:
Source / date (when factual):
```

### Current open decisions

These are not settled architecture choices; resolve them only when the related phase is approaching:

- **Identity provider:** determine whether an approved option exists. Do not equate email-domain filtering with official IUB authentication.
- **Persistence and provider:** starting choice is Supabase Free with Next.js on Vercel Hobby (see [README.md](./README.md)). Revisit before storing real student data, and recheck privacy, region, backup/restore, availability, free-tier terms, and cost.
- **Official data access:** ask IUB for written authorization and a supported interface before any integration work.
- **Current Bridge exception:** `IRAS_BRIDGE.md` records the implemented local-only extension path and the owner's risk decision. This project decision does not imply IUB authorization or settle university policy.
- **Academic policy source:** verify each policy against a current official source before using it in student-facing recommendations.
- **Community launch:** define moderation staffing, rules (including the rule that bad words are forbidden and automatically cleaned up by the moderation bot), reporting, correction, and appeal processes before enabling public posts or reviews.
- **Capacity targets:** establish expected peak usage and response-time targets from discovery and pilot measurements; do not choose infrastructure based on guessed user counts.

## Risk and launch gates

| Risk | Gate before proceeding |
|---|---|
| Incorrect or outdated academic advice | Verify policy source and date; show assumptions and advisor-confirmation guidance |
| Exposure of one student's data to another | Server-side authorization; test with separate accounts and negative cases |
| Unauthorized or brittle university integration | Written permission and supported interface; otherwise use manual entry or user-controlled files |
| Sensitive data retained longer than needed | Data inventory, retention period, export/delete path, and access controls defined |
| Community abuse or reputational harm | Moderation capacity, reporting, transparent rules, automatic bad-word cleanup bot, and correction/appeal workflow in place |
| Service overload during peak periods | Staging load test, monitored limits, tested backup/restore, and clear degraded-service behavior |
| AI makes up policy or fails unpredictably | AI remains optional; validate output, cite approved sources, and test a useful non-AI fallback |

Do not treat a checklist as proof of safety by itself. For any feature that stores personal data, publishes student-generated content, or connects to an external system, get an appropriate privacy/security review before launch.

## First practical milestone

When implementation begins, start with a local-only prototype using made-up data: a CGPA calculator and a routine planner. Write down their input assumptions and edge cases, add focused tests, and gather student feedback before introducing login, a database, public content, AI, or university integrations.
