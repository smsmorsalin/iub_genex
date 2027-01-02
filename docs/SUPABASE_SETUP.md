# Community backend deployment setup (Supabase + Cloudflare)

This guide is for the project owner deploying the optional community backend.
The academic tools (`/`, `/grades`, `/routine`, `/cgpa`, `/attendance`,
`/advice`, `/import`, `/settings`) remain local-first and do not require
Supabase. Community modules are guarded so builds and local use still work when
Supabase environment variables are blank.

## Security boundaries

- Supabase provides Auth + PostgreSQL + Row Level Security (RLS). There is no
  Express/Node API server in this repository.
- The browser uses only the Supabase **publishable/anon key**. Never put a
  service-role key, `sb_secret_*` key, database password, or Google OAuth client
  secret in `NEXT_PUBLIC_*`, Cloudflare build variables visible to the browser,
  Git, logs, or frontend code. `src/lib/supabase/client.ts` refuses keys that
  start with `sb_secret_`.
- IRAS credentials, cookies, and tokens stay only in the user's browser and the
  optional extension. They are never sent to Supabase or any IUB Genex server.
- Google is the only sign-in provider in the app UI. Normal login is limited to
  verified `@iub.edu.bd` accounts. The database trigger on `auth.users` and
  `public.is_iub_user()` enforce the exact verified domain (rejecting lookalike
  and subdomain addresses). Two explicit exceptions exist for staff:
  - allowlisted admin emails in `private.admin_email_allowlist` may use a
    non-IUB Google/Gmail account for owner/admin access;
  - owner-invited non-IUB moderator emails in
    `private.moderator_email_allowlist` may sign in for moderator task access.
  `is_iub_user()` stays strict, so ordinary community student actions remain
  IUB-only.
- RLS is enabled on every exposed table. Authorship, roles, permissions,
  status, timestamps, and audit rows are derived in SQL from `auth.uid()` and
  trusted database state.
- The first platform admin/owner is bootstrapped manually in SQL. Owner/admin
  access comes only from `private.admin_allowlist` (by `user_id`) or
  `private.admin_email_allowlist` (by normalized verified email). After the
  first admin exists, additional admin emails can be added or removed from the
  owner console (`Admin -> Admin access`) through owner-only, audited RPCs.
  Private allowlist tables still have no direct browser grants or routes, and a
  non-owner can never grant admin access. A permitted non-IUB admin remains
  outside IUB community membership (`is_iub_user()` is false).
- Moderator role alone grants nothing. The owner must grant specific
  permissions (`ideas.review`, `ideas.moderate`, `ideas.pin`,
  `reviews.review`, `reviews.moderate`, `advisors.edit`, `faculty.edit`,
  `feedback.review`, `reports.resolve`). `ideas.pin` is not granted by default;
  pinning also works for the owner.
- Staff accounts - the owner, any account with the moderator role, or any
  account with at least one moderator permission - have read-only access to
  community pages. They can view ideas, comments, faculty reviews, and
  feedback, but cannot submit ideas/comments/reviews/feedback, vote, report, or
  self-delete community content. The restriction is enforced by RLS/RPCs and
  mirrored in the UI.
- Reviewer identity for anonymous faculty reviews is stored in
  `private.review_identity`. Public/moderator safe views omit author UUIDs,
  emails, and identity mappings, and base-table `SELECT` is revoked from client
  roles.
- Broadcast messages are stored in `public.broadcast_messages` and read
  receipts in `public.broadcast_reads`. Client table grants are revoked; all
  reads and writes go through SECURITY DEFINER RPCs with audience checks.
- `public.system_events` does not accept browser inserts. Use a trusted Edge
  Function or external monitoring later if server-side event ingestion is
  needed.

## 1. Create the Supabase project

1. Create a Supabase project (keep the database password and service-role key
   only in the Supabase dashboard/password manager).
2. In **Authentication -> Providers**, enable Google and add your Google OAuth
   client ID/secret. Use the Supabase callback URL shown there
   (`https://<project-ref>.supabase.co/auth/v1/callback`) in the Google Cloud
   OAuth consent screen.
3. Add the app origins and redirect URLs in **Authentication -> URL
   Configuration**:
   - Site URL: your deployed site URL (for example
     `https://iub-genex.smsmorsalin.workers.dev`).
   - Redirect URL: `<site-url>/auth/callback` (plus
     `http://localhost:3000/auth/callback` for local testing).
4. Disable email/password signup where possible so Google OAuth is the only
   provider in production. Keep "confirm email" enabled for any provider.
5. Configure Supabase Auth rate limits and CAPTCHA/bot protection in the
   dashboard as appropriate for your traffic.

## 2. Apply database migrations

Migrations live in `supabase/migrations/` and are repeatable:

1. `0001_initial_community_schema.sql` - tables, indexes, triggers, exact IUB
   domain enforcement, profile/role bootstrap, and reference-data audit
   triggers.
2. `0002_rls_policies.sql` - RLS on all tables (including private schema
   defense-in-depth), helper functions, grants/revokes.
3. `0003_rpc_functions.sql` - RPCs for community writes, moderation, owner
   management, and aggregate owner metrics. RPCs validate input and append
   audit rows.
4. `0004_safe_views.sql` - explicit-column safe views with `security_barrier`
   and grants for client reads. Views are owned by the migration role and use
   explicit `is_iub_user()`/permission/ownership predicates instead of relying
   on base-table RLS (the `my_faculty_reviews` view must join
   `private.review_identity`).
5. `0005_faculty_votes.sql` - public published-faculty ranking safe view,
   public search/pagination RPC, one-vote-per-user-per-faculty table/policy,
   and the signed-in `toggle_faculty_vote()` RPC. Viewing rankings needs only
   the public key; voting requires a verified `@iub.edu.bd` account.
6. `0006_admin_email_allowlist.sql` - explicit admin-email allowlist for
   permitted non-IUB Google accounts (for example, a Gmail admin), shared owner
   helper updates, auth-trigger allowance for allowlisted admin emails, owner
   read/view access, and owner-console RPCs to manage admin emails and create
   moderator task access while ordinary community actions remain IUB-only.
7. `0007_portal_idea_posts.sql` - portal-authored ideas/comments. Posts made
   from the moderator portal by the owner show
   `<admin display name> (admin)`; posts made by a moderator show only
   `Moderator` and never the moderator's display name. Normal community posting
   keeps the normal profile display name. An account with `ideas.moderate` can
   post from the moderator portal (the admin portal intentionally has no
   posting section); RPCs set the attribution server-side so clients cannot
   spoof it.
8. `0008_moderation_broadcasts_and_roles.sql` - non-IUB moderator invitations
   with task access, `has_staff_access()` read-only staff rules, automated
   screening flags for new posts/comments/reviews/feedback, self-delete RPCs
   for idea authors/comments, pinned comments, pending-invite management RPCs,
   and broadcast messaging with audience rules and read receipts.
9. `0009_project_mates_contact_rules.sql` - rejects email addresses, phone
   numbers, links, and contact handles in project-mate posts and comments at
   the database boundary. Posting still requires a verified IUB student
   account.
10. `0010_automatic_idea_screening.sql` - publishes idea posts/comments that
    pass the existing deterministic screen and sends flagged items to human
    moderation. Also rejects staff votes at the database boundary and
    constrains moderator invitations to non-IUB emails.
11. `0011_temporary_posts_editing_and_notifications.sql` - separates
    Temporary Posts (project mates, faculty review discussion, course
    suggestions) from permanent Ideas; adds 7-day expiry and bounded cleanup;
    allows only `@iub.edu.bd` contact emails in Temporary Posts/comments;
    adds author edit RPCs with automatic rescreening; lets task-access staff
    delete any post and notify the author; adds per-user notifications,
    anonymous public attribution, and the pinned `IUB-Genex AI` reply; and
    keeps voting and portal posting on permanent Ideas only.

Apply them with the Supabase CLI:

```bash
supabase login
supabase link --project-ref <project-ref>
supabase migration list --remote
supabase db push --dry-run --remote
supabase db push --remote
```

On Windows, if `supabase` is not recognized and Node.js 20 or later is
installed, run each command through `npx` instead (this does not add the CLI to
the app's dependencies):

```powershell
npx supabase@latest login
npx supabase@latest link --project-ref <project-ref>
npx supabase@latest migration list --remote
```

Or paste each file in order into the Supabase SQL editor. The migrations are
written to be idempotent where practical (`create ... if not exists`,
`create or replace`, `drop trigger if exists`).

`supabase db push --remote` applies pending migration files to the project
linked by `supabase link`; it does not run `supabase/seed.sql`. Inspect the
dry-run output before applying, and do not run the local test-account seed on
production.

#### If migrations 0001-0007 were already run in SQL Editor

The SQL Editor changes the database schema but may not record those files in
the CLI migration history. Do not immediately run `db push`, and do not paste
all migration files again. First make a database backup from the Supabase
dashboard and install/update the Supabase CLI, then:

1. Authenticate and link the exact production project:

   ```bash
   supabase login
   supabase link --project-ref <project-ref>
   ```

2. Compare local files with the remote migration history:

   ```bash
   supabase migration list --remote
   ```

   Confirm the CLI's `Target` is the intended project. If remote versions
   `0001` through `0007` are already listed, do not repair them. If they are
   absent remotely but present locally, continue only after confirming each
   corresponding SQL migration completed successfully in that project, in
   order. If any migration failed or only partly ran, stop and inspect/fix the
   schema before proceeding; do not mark a partial migration applied.

3. If—and only if—all seven SQL migrations completed but the remote history
   entries are missing, record those already-applied versions. This updates
   migration history; it does **not** execute or change their SQL:

   ```bash
   supabase migration repair 0001 0002 0003 0004 0005 0006 0007 --status applied --remote
   ```

   Review the project confirmation prompt before accepting. If only some of
   these versions are missing remotely, pass only those verified missing
   versions. Check again:

   ```bash
   supabase migration list --remote
   ```

   Versions `0001`-`0007` should now match on both sides.

4. Preview what remains before deploying:

   ```bash
   supabase db push --dry-run --remote
   ```

   For this repository, expect only `0008`, `0009`, `0010`, and `0011` to be
   pending when `0001`-`0007` are recorded as applied. If the preview proposes
   any earlier migration or unexpected changes, cancel and resolve the history
   or schema mismatch first.

5. Apply the pending migrations and verify history:

   ```bash
   supabase db push --remote
   supabase migration list --remote
   ```

   Confirm `0001`-`0011` match locally and remotely. Do not run `supabase db
   reset` against production; that command is for the local development
   database.

### Local test accounts

The local Supabase config enables email/password auth only for local testing.
Start Supabase and reset the local database to apply migrations and seed the
three fictional test accounts:

```bash
supabase start
supabase db reset
supabase status
```

Use the local API URL and anon/publishable key printed by `supabase status` in
`.env.local` as `NEXT_PUBLIC_SUPABASE_URL` and
`NEXT_PUBLIC_SUPABASE_ANON_KEY`, then run `npm run dev`. The sign-in card shows
a local-only test-account selector for the seeded admin, moderator, and
student (`TestPass123!`). It appears only in development when the configured
Supabase URL is a loopback address; production OAuth remains unchanged. Open
`/admin` for the seeded admin, `/moderator` for the moderator, or `/ideas` for
the student login form.

### Local development

Requires Docker (or Podman) and the Supabase CLI:

```bash
supabase start
supabase db reset   # applies migrations + supabase/seed.sql
```

`supabase/seed.sql` contains only fictional demo departments, courses, faculty,
and an advisor, plus three **local-only** test auth accounts:

| Role | Email | Password |
| --- | --- | --- |
| Admin/owner (non-IUB, allowlisted) | `test-admin@example.com` | `TestPass123!` |
| Moderator (non-IUB, invited with task access) | `test-moderator@example.com` | `TestPass123!` |
| Normal IUB student | `test-student@iub.edu.bd` | `TestPass123!` |

These credentials are local test values only and must never be used in
production. The app UI still signs in with Google OAuth; the seeded accounts
are useful for exercising Supabase Auth password sign-in, RLS, and RPCs from
tests or API calls. Do not treat seeded demo data as official IUB information.
For production, seed only entries copied from official IUB sources through the
owner console.

## 3. Configure the frontend build

Copy `.env.example` to `.env.local` for local development and set:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable/anon key only>
# optional, scrubbed error reporting
NEXT_PUBLIC_SENTRY_DSN=
```

For the Cloudflare Worker build (`npm run cf:build`), set the same public
variables in the Worker's **Settings -> Builds -> Build variables**. These
values are embedded into the client bundle at build time, so changing them
requires a new build/deploy. Leave them unset to deploy local-first mode with
community modules disabled. Never add a Supabase service-role key or Google
client secret to Cloudflare build variables exposed to the browser.

## 4. Provision the first platform owner or primary admins (manual SQL)

Bootstrap the initial admin/owner account(s) manually in the Supabase SQL
editor before their first sign-in. Never commit a real owner/admin email or
UUID to the repo. After at least one admin can open the owner console, more
admins and permitted moderators can be managed from `Admin -> Admin access`
and `Admin -> Access control`. Choose the allowlist that matches the initial
account:

- `private.admin_allowlist` - by `user_id`, provisioned after the account has
  signed in once (works for verified `@iub.edu.bd` owners and any existing
  allowlisted account).
- `private.admin_email_allowlist` - by exact normalized email, provisioned
  before first sign-in. This is required for a permitted non-`@iub.edu.bd`
  Gmail/Google admin because the auth trigger must allow that email to create
  its account. The email also grants owner access once verified.

### 4A. IUB Google owner via user-id allowlist

Ask the owner to sign in once with their exact IUB Google account. Then, in the
Supabase SQL editor, verify the account and insert it into the owner allowlist.
Replace the placeholder email locally; never commit the real owner email or
UUID:

```sql
-- Step 1: verify exactly one verified @iub.edu.bd account matches. Check the
-- output manually; do not proceed if more than one row is returned.
select id, email, email_confirmed_at
from auth.users
where lower(email) = lower('owner@iub.edu.bd')
  and email_confirmed_at is not null
  and lower(email) ~ '^[^[:space:]@]+@iub\.edu\.bd$';

-- Step 2: reviewed manual operation. Replace the placeholder email locally only
-- (never commit the real owner email or UUID). The block refuses to proceed
-- unless exactly one verified IUB account matches.
do $$
declare
  v_count integer;
  v_id uuid;
begin
  select count(*) into v_count
  from auth.users
  where lower(email) = lower('owner@iub.edu.bd')
    and email_confirmed_at is not null
    and lower(email) ~ '^[^[:space:]@]+@iub\.edu\.bd$';

  if v_count <> 1 then
    raise exception 'Expected exactly one verified IUB owner account, found %', v_count;
  end if;

  select id into v_id
  from auth.users
  where lower(email) = lower('owner@iub.edu.bd')
    and email_confirmed_at is not null
    and lower(email) ~ '^[^[:space:]@]+@iub\.edu\.bd$'
  limit 1;

  insert into private.admin_allowlist (user_id, created_by)
  values (v_id, 'manual-provisioning')
  on conflict (user_id) do nothing;
end
$$;
```

After insertion, refresh the app; the owner account gets an owner badge and
access to the private owner console. The allowlist table is not writable by
browser roles.

### 4B. Permitted non-IUB Gmail admin via email allowlist

For an explicitly permitted admin whose Google account is not `@iub.edu.bd`
(for example, a personal Gmail account), allowlist the exact email **before**
their first sign-in. Replace the placeholder locally only; never commit the
real admin email:

```sql
-- Replace placeholder locally only; never commit the real admin email.
insert into private.admin_email_allowlist (email, created_by)
values (lower(trim('admin@example.com')), 'manual-provisioning')
on conflict (email) do nothing;
```

Then sign in with that exact Google account and verify the confirmed account
row in the SQL editor:

```sql
select id, email, email_confirmed_at
from auth.users
where lower(email) = lower('admin@example.com')
  and email_confirmed_at is not null;
```

The trigger permits only that allowlisted email to create the auth account and
`handle_new_user()` creates a profile for it. After sign-in/refresh, the account
has owner access and `is_iub_user()` remains false, so ordinary student
community features stay read-only/unavailable to it. If the account already
existed in `auth.users` without a profile row, insert one manually (replace
email locally):

```sql
insert into public.profiles (id, display_name)
select id, 'Admin'
from auth.users
where lower(email) = lower('admin@example.com')
on conflict (id) do nothing;
```

After one admin is active, add further admins from `Admin -> Admin access`
(or delete the matching `private.admin_email_allowlist` /
`private.admin_allowlist` row manually in SQL). The owner console cannot remove
its own admin access, so the signed-in owner cannot accidentally lock
themselves out. Changes take effect on the next access check or API request;
existing sessions lose owner access immediately because `is_owner()` is
evaluated server-side. Never expose either allowlist table directly to browser
roles; only the owner-gated RPCs may touch them and every change is audited.

### 4C. Non-IUB moderators with task access

Moderators are created by an owner in `Admin -> Access control` using an exact
non-IUB email address (for example, a personal Gmail account) and a selected
set of task permissions. The owner can also do this manually before first
sign-in:

```sql
-- Replace placeholder locally only; never commit the real moderator email.
insert into private.moderator_email_allowlist (email, permissions, created_by)
values (
  lower(trim('moderator@example.com')),
  array['ideas.review', 'ideas.moderate', 'feedback.review'],
  'manual-provisioning'
)
on conflict (email) do update
  set permissions = excluded.permissions;
```

The invitation appears under "Pending moderator invites" until the person
signs in with that Google account for the first time; access then activates
automatically and the invite disappears. Pending invites can be revoked from
the owner console. Existing moderators can have permissions toggled or the
moderator role revoked there. Moderator role alone grants nothing: only the
selected task permissions unlock each moderation queue. Granting
`ideas.moderate` also lets them post official ideas/comments from the
moderator portal, which display only as `Moderator`. An owner using the same
moderator portal posting section displays as `<display name> (admin)`. The
admin portal itself does not expose portal posting.

Staff accounts are read-only on the public community pages: they can view
ideas, comments, reviews, and feedback, but cannot submit, vote, report, or
self-delete. Every moderation/owner action is written to the audit log.

**Owner loss / emergency recovery:** use Supabase project-owner dashboard
access plus the relevant Google account recovery. If an allowlist entry needs
to be transferred, do it manually in the SQL editor: verify the new account's
UUID and confirmed email, insert the new row, then review and remove the old
row. Never add a public backdoor or client-side role grant.

## 5. Community behavior notes

- **Staff portal layout:** Moderator portal sections are Overview, Portal
  posting, Idea moderation, Idea comments, Faculty reviews, Feedback, Reports,
  My tasks, and Directory. Admin portal sections are Overview, Admin access,
  Access control, Assignments, Departments, Advisors, Faculty, Courses, and
  Audit & events. Tabs show red count badges for pending items, and the
  Overview bell/card shows unread broadcast and account notifications.
- **Automatic screening:** new and edited ideas, Temporary Posts, comments,
  faculty reviews, and feedback run through a simple server-side
  keyword/pattern screen. Clear idea/post/comment content publishes
  automatically; flagged items remain pending in the moderation queues with
  `automod_flags`. Flagged edits of published content are hidden until
  re-approved, while clear edits preserve accepted/in-progress/implemented
  status. Faculty reviews and feedback retain their existing human review
  flow. The deterministic `IUB-Genex AI` filter is not a machine-learning
  model and may miss harmful content or produce false positives.
- **Temporary Posts vs Ideas:** `/faculty-posts` uses separate temporary views
  for project-mate requests, faculty review discussion, and course
  suggestions. Temporary Posts and their comments are anonymous, expire after
  7 days, and are deleted on page load in bounded batches by
  `purge_expired_temporary_posts`. Only an `@iub.edu.bd` email is allowed as
  contact information in Temporary Posts/comments; other emails, phones,
  links, and handles are rejected in the UI and database triggers. Permanent
  Ideas use the regular Ideas views and RPCs; temporary categories are
  rejected by `submit_idea` and portal posting.
- **Editing:** ordinary verified IUB users can edit their own posts and
  comments from both the Ideas and Temporary Posts pages. The edit RPCs
  rescreen content automatically and write audit entries.
- **Self-delete and staff deletion:** ordinary verified IUB users can delete
  their own Ideas/Temporary Posts (which cascades comments) and their own
  comments. Staff cannot use self-delete. Task-access `ideas.moderate` staff
  (and the owner) can delete any post from the moderation queue; the author
  receives a per-account notification with the optional reason.
- **Broadcasts and account notifications:** owners and any account with
  task-access permissions can send broadcasts to Everyone, Users, Moderators,
  or Admins. Recipients see a notification bell with an unread red badge/count
  covering both broadcasts and per-account moderation notifications; clicking
  a message marks it read and read state persists.

## 6. Cloudflare edge protections

Cloudflare Access on the private owner path is recommended as an extra gate in
front of the browser route. It does not replace Supabase RLS/owner checks, and
Access does not protect direct Supabase REST/Auth requests. Allow only the
owner's exact verified email identity (IUB or allowlisted Gmail admin), verify
that static assets and the OAuth callback still load, and keep Supabase owner
checks enabled even if Access is available. Add Cloudflare WAF rate limits for
the admin route and high-risk community actions if abuse occurs. If you enable
Turnstile later, validate tokens server-side (for example via a Supabase Edge
Function), not only in the browser.

## 7. Monitoring and abuse handling

- **Sentry (optional):** set `NEXT_PUBLIC_SENTRY_DSN` to enable browser error
  reporting. `src/lib/monitoring.ts` strips request bodies, cookies, headers,
  user emails/IPs, and sensitive keys (tokens, emails, review bodies, messages).
  Never send credentials, tokens, emails, or review text to logs.
- **Automated screening:** new and edited ideas, Temporary Posts, and comments
  that pass the basic deterministic keyword/pattern checks publish
  automatically; flagged submissions and flagged edits remain pending/hidden
  for human moderation. Faculty reviews and feedback retain their existing
  human review flows. This is not an AI/ML safety filter and may miss harmful
  content or produce false positives; reports and moderator queues remain
  available.
- **Quotas/rate limits:** RPCs include per-user daily quota checks for ideas,
  comments, reviews, feedback, and reports, plus a duplicate open-report
  constraint. Add Supabase Auth rate limits and Cloudflare WAF limits as
  defense-in-depth.

## 8. Verification checklist before enabling community modules

Use fictional test accounts in a staging Supabase project first; never commit
real student data or credentials. Locally, `supabase db reset` creates the
seeded admin/moderator/normal test accounts listed in section 2.

- [ ] Run migrations `0001`-`0011` on a fresh project with no SQL errors.
- [ ] Confirm normal non-IUB and unverified Google accounts are rejected at
      sign-in and at the database boundary, except explicitly allowlisted admin
      emails and invited moderator emails.
- [ ] Confirm an allowlisted non-IUB Gmail admin can use the normal login and
      open the owner console while `is_iub_user()` stays false.
- [ ] Confirm an owner can add/remove another admin email in the owner console
      and cannot remove their own admin access.
- [ ] Confirm an owner can create a non-IUB moderator with selected task
      access, that the pending invite is listed and revocable before first
      sign-in, and that access activates automatically on first sign-in.
- [ ] Confirm an IUB email is rejected for moderator creation and non-IUB
      emails are rejected if they are not on the moderator allowlist.
- [ ] Confirm a moderator can sign in and visit the normal system read-only,
      and that a moderator with `ideas.moderate` can post an idea/comment from
      the moderator portal displayed only as `Moderator`; owner posts from that
      portal display as `<admin display name> (admin)` and the admin portal has
      no posting section.
- [ ] Confirm the login/account controls remain available on Home, local-first
      routes, community pages, and the admin/moderator operations areas.
- [ ] Confirm staff accounts cannot submit ideas/comments/reviews/feedback,
      vote, report, or self-delete on community pages; normal IUB students can.
- [ ] Confirm local-only seeded admin, moderator, and student accounts can
      sign in on the local Supabase URL, and that no local password option is
      available in a production build or against a remote Supabase URL.
- [ ] Sign in as a normal IUB student: can submit ideas/comments/reviews/
      feedback/reports, delete their own ideas/comments, and cannot read
      pending ideas, hidden comments, other students' reviews, feedback
      queues, reports, audit logs, or owner tools.
- [ ] Verify clean ideas/Temporary Posts/comments publish automatically while
      submissions containing screened patterns stay pending with flags for
      human review.
- [ ] Verify a Temporary Post disappears from Ideas and from Temporary Posts
      after 7 days (or with a past `expires_at`) and is removed by
      `purge_expired_temporary_posts`.
- [ ] Verify `@iub.edu.bd` contact emails are accepted in Temporary
      Posts/comments while other emails, phone numbers, links, and handles are
      rejected.
- [ ] Verify an author can edit an Idea/Temporary Post/comment: clear edits
      publish immediately, flagged edits hide pending re-review, and accepted/
      in-progress/implemented status is preserved for clear edits.
- [ ] Verify a task-access moderator can delete any post with an optional
      reason, and the author sees the notification in the account bell.
- [ ] Verify public pages show `Anonymous` for ordinary authors and a pinned
      `IUB-Genex AI` reply with the "AI can make mistakes" note; synthetic AI
      replies have no report/edit/delete controls.
- [ ] Verify owner/moderator can send broadcasts to each audience; recipients
      see unread bell/tab badges, clicking marks read, and read state persists.
- [ ] Verify a published review response never includes `author_id`, email,
      reviewer UUID, or identity mapping; direct base-table reads are denied.
- [ ] Verify a moderator without permissions sees no queue actions; grant one
      permission and confirm only that queue unlocks.
- [ ] Verify owner can grant/revoke moderator role and permissions, assign
      tasks, pin ideas/comments, edit reference data, and read audit logs/metrics.
- [ ] Verify every moderation/owner action appends audit rows.
- [ ] Verify normal browser roles cannot insert into `system_events`,
      `broadcast_messages`, `broadcast_reads`, or `private.*` tables.
- [ ] Confirm `npm run build` and `npm run cf:build` pass with env vars unset
      (local-first mode) and with public vars set.
- [ ] Run `npm test`, `npm run lint`, and `npx tsc --noEmit`.

## 9. Step-by-step production publish guide

Do not run `supabase db reset` against production. Never paste service-role
keys, database passwords, Google client secrets, or real allowlist values into
the repository, build variables, shell history, or chat logs.

1. **Verify the local release.** Confirm only intended web-app files and docs
   are staged or modified; leave unrelated extension work out of the web-app
   release. Run:
   ```bash
   npx tsc --noEmit
   npm test
   npm run lint
   npm run build
   npm run cf:build
   ```
   `npm run cf:build` should pass both with the public Supabase build variables
   unset (local-first mode) and with them set (community mode).
2. **Confirm the database migration plan.** Ensure the Supabase CLI is linked to
   the production project, then preview and apply pending migrations:
   ```bash
   supabase migration list --remote
   supabase db push --dry-run --remote
   supabase db push --remote
   supabase migration list --remote
   ```
   For the current checkout, `0011_temporary_posts_editing_and_notifications`
   should be the only pending migration, and all versions `0001`-`0011` should
   match locally and remotely afterward.
3. **Verify Supabase Auth settings.** In Supabase **Authentication -> URL
   Configuration**, set the production Site URL and add
   `<production-site-url>/auth/callback` (keep the localhost callback for local
   development). Confirm Google OAuth credentials are configured, allowed
   domains/redirects are exact, and an owner allowlist entry exists for the
   intended admin account. Do not store those secrets or allowlist values in
   Git.
4. **Configure the Cloudflare Worker.** Connect the GitHub repository and
   production branch to Cloudflare Workers Builds with:
   - Build command: `npm run cf:build`
   - Deploy command: `npx wrangler deploy`
   - Build variables: the public project URL, publishable/anon key, and
     optional Sentry DSN (same names as `.env.example`)
   Use only browser-safe public values. Changing these variables requires a new
   build and deploy.
5. **Publish the web app.** Either push the approved commit to the production
   branch to trigger Cloudflare Workers Builds, or deploy from an authenticated
   machine:
   ```bash
   npx wrangler login
   npm run cf:deploy
   ```
   If you deploy from the CLI, make sure the current checkout contains only
   the intended web-app release.
6. **Smoke-test production.** Open the deployed site and verify:
   - Home and local-first academic routes load without community access.
   - Google sign-in redirects back through `/auth/callback`; unauthorized
     non-IUB accounts are rejected, while an allowlisted owner can open
     `/admin`.
   - `/faculty-posts` and `/ideas` load for a verified IUB student; clear posts
     and comments publish, flagged content stays pending, and only
     `@iub.edu.bd` contact emails are accepted in Temporary Posts.
   - Author edit/delete works, expired Temporary Posts are absent, and a
     task-access moderator can delete a post with a reason that appears in the
     author's notification bell.
   - `/moderator` tabs and notification badges show expected counts; a
     broadcast can be sent and marked read across sessions.
7. **Watch after launch.** Check Cloudflare Worker logs/build status and
   Supabase logs/rate limits. If a deployment is faulty, roll back to the
   previous good Worker deployment in Cloudflare and do not run destructive
   database commands; restore from a Supabase backup only if data recovery is
   actually required.
