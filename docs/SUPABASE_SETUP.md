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
- Google is the only sign-in provider. The `hd` query parameter is only a UX
  hint; the database trigger and `public.is_iub_user()` enforce the exact
  verified `@iub.edu.bd` domain (rejecting lookalike and subdomain addresses).
- RLS is enabled on every exposed table. Authorship, roles, permissions,
  status, timestamps, and audit rows are derived in SQL from `auth.uid()` and
  trusted database state.
- The first platform owner is provisioned manually in SQL after signing in
  once. Owner access comes only from the immutable `private.admin_allowlist`
  table. There is no browser route to grant owner access.
- Moderator role alone grants nothing. The owner must grant specific
  permissions (`ideas.review`, `ideas.moderate`, `ideas.pin`,
  `reviews.review`, `reviews.moderate`, `advisors.edit`, `faculty.edit`,
  `feedback.review`, `reports.resolve`). `ideas.pin` is not granted by default;
  pinning also works for the owner.
- Reviewer identity for anonymous faculty reviews is stored in
  `private.review_identity`. Public/moderator safe views omit author UUIDs,
  emails, and identity mappings, and base-table `SELECT` is revoked from client
  roles.
- `public.system_events` does not accept browser inserts. Use a trusted Edge
  Function or external monitoring later if server-side event ingestion is
  needed.

## 1. Create the Supabase project

1. Create a Supabase project (keep the database password and service-role key
   only in the Supabase dashboard/password manager).
2. In **Authentication → Providers**, enable Google and add your Google OAuth
   client ID/secret. Use the Supabase callback URL shown there
   (`https://<project-ref>.supabase.co/auth/v1/callback`) in the Google Cloud
   OAuth consent screen.
3. Add the app origins and redirect URLs in **Authentication → URL
   Configuration**:
   - Site URL: your deployed site URL (for example
     `https://iub-genex.smsmorsalin.workers.dev`).
   - Redirect URL: `<site-url>/auth/callback` (plus
     `http://localhost:3000/auth/callback` for local testing).
4. Disable email/password signup where possible so Google OAuth is the only
   provider. Keep "confirm email" enabled for any provider.
5. Configure Supabase Auth rate limits and CAPTCHA/bot protection in the
   dashboard as appropriate for your traffic.

## 2. Apply database migrations

Migrations live in `supabase/migrations/` and are repeatable:

1. `0001_initial_community_schema.sql` — tables, indexes, triggers, exact IUB
   domain enforcement, profile/role bootstrap, and reference-data audit
   triggers.
2. `0002_rls_policies.sql` — RLS on all tables (including private schema
   defense-in-depth), helper functions, grants/revokes.
3. `0003_rpc_functions.sql` — RPCs for community writes, moderation, owner
   management, and aggregate owner metrics. RPCs validate input and append
   audit rows.
4. `0004_safe_views.sql` — explicit-column safe views with `security_barrier`
   and grants for client reads. Views are owned by the migration role and use
   explicit `is_iub_user()`/permission/ownership predicates instead of relying
   on base-table RLS (the `my_faculty_reviews` view must join
   `private.review_identity`).
5. `0005_faculty_votes.sql` — public published-faculty ranking safe view,
   public search/pagination RPC, one-vote-per-user-per-faculty table/policy,
   and the signed-in `toggle_faculty_vote()` RPC. Viewing rankings needs only
   the public key; voting requires a verified `@iub.edu.bd` account.

Apply them with the Supabase CLI:

```bash
supabase link --project-ref <project-ref>
supabase db push
```

Or paste each file in order into the Supabase SQL editor. The migrations are
written to be idempotent where practical (`create ... if not exists`,
`create or replace`, `drop trigger if exists`).

Local development (requires Docker/Supabase CLI):

```bash
supabase start
supabase db reset   # applies migrations + supabase/seed.sql
```

`supabase/seed.sql` contains only fictional demo departments, courses,
faculty, and an advisor. Do not treat it as official IUB data. For production,
seed only entries copied from official IUB sources through the owner console.

## 3. Configure the frontend build

Copy `.env.example` to `.env.local` for local development and set:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=<publishable/anon key only>
# optional, scrubbed error reporting
NEXT_PUBLIC_SENTRY_DSN=
```

For the Cloudflare Worker build (`npm run cf:build`), set the same public
variables in the Worker's **Settings → Builds → Build variables**. These values
are embedded into the client bundle at build time, so changing them requires a
new build/deploy. Leave them unset to deploy local-first mode with community
modules disabled. Never add a Supabase service-role key or Google client secret
to Cloudflare build variables exposed to the browser.

## 4. Provision the first platform owner (manual SQL)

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

**Owner loss / emergency recovery:** use Supabase project-owner dashboard
access plus the owner's Google Workspace recovery. If the allowlist needs to be
transferred, do it manually in the SQL editor: verify the new account's UUID
and verified `@iub.edu.bd` email, insert the new row, then review and remove the
old row. Never add a public backdoor or client-side role grant.

## 5. Cloudflare edge protections

Cloudflare Access on the private owner path is recommended as an extra gate in
front of the browser route. It does not replace Supabase RLS/owner checks, and
Access does not protect direct Supabase REST/Auth requests. Allow only the
owner's exact verified email identity, verify that static assets and the OAuth
callback still load, and keep Supabase owner checks enabled even if Access is
available. Add Cloudflare WAF rate limits for the admin route and high-risk
community actions if abuse occurs. If you enable Turnstile later, validate
tokens server-side (for example via a Supabase Edge Function), not only in the
browser.

## 6. Monitoring and abuse handling

- **Sentry (optional):** set `NEXT_PUBLIC_SENTRY_DSN` to enable browser error
  reporting. `src/lib/monitoring.ts` strips request bodies, cookies, headers,
  user emails/IPs, and sensitive keys (tokens, emails, review bodies, messages).
  Never send credentials, tokens, emails, or review text to logs.
- **Bad words:** the product rule forbids bad words in user-written fields. An
  automated bad-word cleanup moderation bot is still planned, not implemented.
  Until it exists, community submissions are held as pending for human
  moderation review; reports and moderation queues handle abuse.
- **Quotas/rate limits:** RPCs include per-user daily quota checks for ideas,
  comments, reviews, feedback, and reports, plus a duplicate open-report
  constraint. Add Supabase Auth rate limits and Cloudflare WAF limits as
  defense-in-depth.

## 7. Verification checklist before enabling community modules

Use fictional test accounts in a staging Supabase project first; never commit
real student data or credentials.

- [ ] Run migrations on a fresh project with no SQL errors.
- [ ] Confirm non-IUB and unverified Google accounts are rejected at sign-in and
      at the database boundary.
- [ ] Sign in as a normal IUB student: can submit ideas/comments/reviews/
      feedback/reports; cannot read pending ideas, hidden comments, other
      students' reviews, feedback queues, reports, audit logs, or owner tools.
- [ ] Verify a published review response never includes `author_id`, email,
      reviewer UUID, or identity mapping; direct base-table reads are denied.
- [ ] Verify a moderator without permissions sees no queue actions; grant one
      permission and confirm only that queue unlocks.
- [ ] Verify owner can grant/revoke moderator role and permissions, assign
      tasks, pin ideas, edit reference data, and read audit logs/metrics.
- [ ] Verify every moderation/owner action appends audit rows.
- [ ] Verify normal browser roles cannot insert into `system_events` or
      `private.*` tables.
- [ ] Confirm `npm run build` and `npm run cf:build` pass with env vars unset
      (local-first mode) and with public vars set.
- [ ] Run `npm test`, `npm run lint`, and `npx tsc --noEmit`.
