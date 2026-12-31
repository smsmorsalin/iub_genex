-- IUB Genex community backend: authorization helpers, RLS policies and grants.

-- ---------------------------------------------------------------------------
-- Authorization helper functions
-- ---------------------------------------------------------------------------

create or replace function public.is_iub_user()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from auth.users u
    where u.id = (select auth.uid())
      and u.email_confirmed_at is not null
      and lower(coalesce(u.email, '')) ~ '^[^[:space:]@]+@iub\.edu\.bd$'
  );
$$;

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_iub_user() and exists (
    select 1 from private.admin_allowlist a
    where a.user_id = (select auth.uid())
  );
$$;

create or replace function public.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_iub_user() and (
    public.is_owner() or exists (
      select 1 from public.moderator_permissions p
      where p.moderator_id = (select auth.uid())
        and p.permission = p_permission
    )
  );
$$;

create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_iub_user() and (
    public.is_owner() or exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'moderator'
    )
  );
$$;

revoke all on function public.is_iub_user() from public, anon;
revoke all on function public.is_owner() from public, anon;
revoke all on function public.has_permission(text) from public, anon;
revoke all on function public.is_moderator() from public, anon;
grant execute on function public.is_iub_user() to authenticated;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.is_moderator() to authenticated;

revoke all on function private.set_updated_at() from public, anon, authenticated;
revoke all on function private.touch_reference_row() from public, anon, authenticated;
revoke all on function private.audit_reference_change() from public, anon, authenticated;
revoke all on function private.is_valid_permission(text) from public, anon, authenticated;
revoke all on function private.handle_new_review_identity() from public, anon, authenticated;
revoke all on function public.enforce_iub_email_domain() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Enable RLS on every table and remove default grants
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.user_roles enable row level security;
alter table public.moderator_permissions enable row level security;
alter table public.moderator_assignments enable row level security;
alter table public.departments enable row level security;
alter table public.advisors enable row level security;
alter table public.faculty enable row level security;
alter table public.courses enable row level security;
alter table public.faculty_courses enable row level security;
alter table public.ideas enable row level security;
alter table public.idea_votes enable row level security;
alter table public.idea_comments enable row level security;
alter table public.faculty_reviews enable row level security;
alter table public.feedback enable row level security;
alter table public.content_reports enable row level security;
alter table public.moderation_actions enable row level security;
alter table public.admin_activity_logs enable row level security;
alter table public.system_events enable row level security;

-- Private schema tables are not exposed through the API; RLS is enabled as
-- defense in depth. Security-definer functions owned by the migration role
-- still access them, and clients have no schema usage or table privileges.
alter table private.admin_allowlist enable row level security;
alter table private.idea_internal_notes enable row level security;
alter table private.review_identity enable row level security;

revoke all on all tables in schema public from anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;
revoke all on all tables in schema private from anon, authenticated;
revoke all on all sequences in schema private from anon, authenticated;

-- Profiles: IUB users can see display names; users edit own public fields; owner can update any profile.
create policy "profiles_select_iub" on public.profiles
for select to authenticated
using (public.is_iub_user());

create policy "profiles_update_own" on public.profiles
for update to authenticated
using (id = (select auth.uid()) and public.is_iub_user())
with check (id = (select auth.uid()) and public.is_iub_user());

create policy "profiles_update_owner" on public.profiles
for update to authenticated
using (public.is_owner())
with check (public.is_owner());

grant select on public.profiles to authenticated;
grant update (display_name, avatar_url) on public.profiles to authenticated;

-- Role, permission and assignment records: self or owner reads only; writes are RPC-only.
create policy "roles_read_self_or_owner" on public.user_roles
for select to authenticated
using (user_id = (select auth.uid()) or public.is_owner());

create policy "permissions_read_self_or_owner" on public.moderator_permissions
for select to authenticated
using (moderator_id = (select auth.uid()) or public.is_owner());

create policy "assignments_read_assignee_or_owner" on public.moderator_assignments
for select to authenticated
using (moderator_id = (select auth.uid()) or public.is_owner());

grant select on public.user_roles, public.moderator_permissions, public.moderator_assignments
  to authenticated;

-- Reference data: authenticated IUB users read published rows; owner/permitted editors manage.
create policy "departments_read_iub" on public.departments
for select to authenticated
using (public.is_iub_user());

create policy "departments_manage_owner" on public.departments
for all to authenticated
using (public.is_owner())
with check (public.is_owner());

create policy "advisors_read_published" on public.advisors
for select to authenticated
using (
  public.is_iub_user() and (
    status = 'published'
    or public.is_owner()
    or public.has_permission('advisors.edit')
  )
);

create policy "advisors_manage" on public.advisors
for all to authenticated
using (public.is_owner() or public.has_permission('advisors.edit'))
with check (public.is_owner() or public.has_permission('advisors.edit'));

create policy "faculty_read_iub" on public.faculty
for select to authenticated
using (
  public.is_iub_user() and (
    status = 'published'
    or public.is_owner()
    or public.has_permission('faculty.edit')
  )
);

create policy "faculty_manage" on public.faculty
for all to authenticated
using (public.is_owner() or public.has_permission('faculty.edit'))
with check (public.is_owner() or public.has_permission('faculty.edit'));

create policy "courses_read_iub" on public.courses
for select to authenticated
using (public.is_iub_user());

create policy "courses_manage" on public.courses
for all to authenticated
using (public.is_owner() or public.has_permission('faculty.edit'))
with check (public.is_owner() or public.has_permission('faculty.edit'));

create policy "faculty_courses_read_iub" on public.faculty_courses
for select to authenticated
using (public.is_iub_user());

create policy "faculty_courses_manage" on public.faculty_courses
for all to authenticated
using (public.is_owner() or public.has_permission('faculty.edit'))
with check (public.is_owner() or public.has_permission('faculty.edit'));

grant select, insert, update, delete on
  public.departments, public.advisors, public.faculty, public.courses, public.faculty_courses
  to authenticated;

-- Ideas base table policies (defense in depth; direct grants are intentionally absent —
-- clients read via safe views and mutate via RPC functions).
create policy "ideas_read_published_or_own_or_moderator" on public.ideas
for select to authenticated
using (
  public.is_iub_user() and (
    status in ('accepted','in_progress','implemented')
    or author_id = (select auth.uid())
    or public.has_permission('ideas.review')
    or public.has_permission('ideas.moderate')
    or public.is_owner()
  )
);

create policy "ideas_insert_as_self" on public.ideas
for insert to authenticated
with check (
  public.is_iub_user()
  and author_id = (select auth.uid())
  and status = 'pending'
  and is_pinned = false
  and reviewed_by is null
  and reviewed_at is null
  and published_at is null
);

create policy "ideas_update_moderator" on public.ideas
for update to authenticated
using (public.is_owner() or public.has_permission('ideas.moderate'))
with check (public.is_owner() or public.has_permission('ideas.moderate'));

create policy "votes_read_iub" on public.idea_votes
for select to authenticated
using (public.is_iub_user());

create policy "votes_insert_self" on public.idea_votes
for insert to authenticated
with check (
  public.is_iub_user()
  and user_id = (select auth.uid())
  and exists (
    select 1 from public.ideas i
    where i.id = idea_id and i.status in ('accepted','in_progress','implemented')
  )
);

create policy "votes_delete_self" on public.idea_votes
for delete to authenticated
using (user_id = (select auth.uid()) and public.is_iub_user());

create policy "comments_read" on public.idea_comments
for select to authenticated
using (
  public.is_iub_user() and (
    status = 'published'
    or author_id = (select auth.uid())
    or public.has_permission('ideas.moderate')
    or public.is_owner()
  )
);

create policy "comments_insert_self" on public.idea_comments
for insert to authenticated
with check (
  public.is_iub_user()
  and author_id = (select auth.uid())
  and status = 'pending'
);

create policy "comments_moderate" on public.idea_comments
for update to authenticated
using (public.is_owner() or public.has_permission('ideas.moderate'))
with check (public.is_owner() or public.has_permission('ideas.moderate'));

create policy "reviews_read_published_or_own_or_moderator" on public.faculty_reviews
for select to authenticated
using (
  public.is_iub_user() and (
    status = 'published'
    or author_id = (select auth.uid())
    or public.has_permission('reviews.review')
    or public.has_permission('reviews.moderate')
    or public.is_owner()
  )
);

create policy "reviews_insert_self_pending" on public.faculty_reviews
for insert to authenticated
with check (
  public.is_iub_user()
  and author_id = (select auth.uid())
  and status = 'pending'
);

create policy "reviews_moderate" on public.faculty_reviews
for update to authenticated
using (public.is_owner() or public.has_permission('reviews.moderate'))
with check (public.is_owner() or public.has_permission('reviews.moderate'));

create policy "feedback_insert_self" on public.feedback
for insert to authenticated
with check (
  public.is_iub_user()
  and author_id = (select auth.uid())
  and status = 'new'
  and assigned_to is null
);

create policy "feedback_read_moderator_or_owner" on public.feedback
for select to authenticated
using (public.is_owner() or public.has_permission('feedback.review'));

create policy "feedback_manage_moderator_or_owner" on public.feedback
for update to authenticated
using (public.is_owner() or public.has_permission('feedback.review'))
with check (public.is_owner() or public.has_permission('feedback.review'));

create policy "reports_insert_self" on public.content_reports
for insert to authenticated
with check (
  public.is_iub_user()
  and reporter_id = (select auth.uid())
  and status = 'open'
  and assigned_to is null
  and resolved_by is null
);

create policy "reports_read_owner_or_resolver" on public.content_reports
for select to authenticated
using (
  public.is_owner()
  or public.has_permission('reports.resolve')
  or assigned_to = (select auth.uid())
);

create policy "reports_update_owner_or_resolver" on public.content_reports
for update to authenticated
using (public.is_owner() or public.has_permission('reports.resolve'))
with check (public.is_owner() or public.has_permission('reports.resolve'));

-- Audit and operational tables: read-only for permitted roles; writes only through trusted RPCs.
create policy "audit_read_owner" on public.admin_activity_logs
for select to authenticated
using (public.is_owner());

create policy "moderation_log_read_permitted" on public.moderation_actions
for select to authenticated
using (
  public.is_owner()
  or public.has_permission('ideas.moderate')
  or public.has_permission('reviews.moderate')
);

create policy "system_events_read_owner" on public.system_events
for select to authenticated
using (public.is_owner());

grant select on public.moderation_actions, public.admin_activity_logs, public.system_events
  to authenticated;
