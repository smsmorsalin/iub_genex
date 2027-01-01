-- IUB Genex community backend: allowlisted non-IUB admin sign-in.
-- Ordinary community access still requires a verified @iub.edu.bd account.
-- Owner/admin access may also be granted to an explicitly allowlisted admin
-- email (for example, a personal Gmail account) in private.admin_email_allowlist.
-- Never expose this table to browser roles.

create table if not exists private.admin_email_allowlist (
  email text primary key
    check (
      length(email) <= 320
      and email = lower(btrim(email))
      and email ~ '^[^[:space:]@]+@[^[:space:]@]+$'
    ),
  created_at timestamptz not null default now(),
  created_by text not null default 'manual-provisioning'
);

alter table private.admin_email_allowlist enable row level security;
revoke all on table private.admin_email_allowlist from public, anon, authenticated;
-- No RLS policies on purpose: only security-definer functions and the
-- dashboard/service role can access this table.

-- Central owner check shared by policies, RPCs and owner tooling. In addition
-- to the original user-id allowlist, an explicitly allowlisted verified email
-- (which may be a non-IUB Google account) grants owner access.
create or replace function private.is_owner_user(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1
    from auth.users u
    where u.id = p_user_id
      and u.email_confirmed_at is not null
      and (
        exists (
          select 1
          from private.admin_allowlist a
          where a.user_id = u.id
        )
        or exists (
          select 1
          from private.admin_email_allowlist e
          where e.email = lower(btrim(coalesce(u.email, '')))
        )
      )
  );
$$;
revoke all on function private.is_owner_user(uuid) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Authorization helpers
-- ---------------------------------------------------------------------------

create or replace function public.is_owner()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select private.is_owner_user((select auth.uid()));
$$;

-- Permissions are still restricted to verified IUB accounts, except that an
-- owner (including an allowlisted non-IUB owner) always has every permission.
create or replace function public.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_owner() or (
    public.is_iub_user() and exists (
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
  select public.is_owner() or (
    public.is_iub_user() and exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'moderator'
    )
  );
$$;

revoke all on function public.is_owner() from public, anon;
revoke all on function public.has_permission(text) from public, anon;
revoke all on function public.is_moderator() from public, anon;
grant execute on function public.is_owner() to authenticated;
grant execute on function public.has_permission(text) to authenticated;
grant execute on function public.is_moderator() to authenticated;

-- ---------------------------------------------------------------------------
-- Auth user triggers: allow only IUB accounts or explicitly allowed admins
-- ---------------------------------------------------------------------------

create or replace function public.enforce_iub_email_domain()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  v_email := lower(btrim(coalesce(new.email, '')));
  if v_email !~ '^[^[:space:]@]+@iub\.edu\.bd$'
     and not exists (
       select 1 from private.admin_email_allowlist e where e.email = v_email
     )
     and not exists (
       select 1 from private.admin_allowlist a where a.user_id = new.id
     )
  then
    raise exception 'Only verified @iub.edu.bd accounts are allowed';
  end if;
  return new;
end;
$$;

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_name text;
  v_is_iub boolean;
  v_is_admin boolean;
begin
  v_email := lower(btrim(coalesce(new.email, '')));
  v_is_iub := v_email ~ '^[^[:space:]@]+@iub\.edu\.bd$';
  v_is_admin := exists (
      select 1 from private.admin_email_allowlist e where e.email = v_email
    )
    or exists (
      select 1 from private.admin_allowlist a where a.user_id = new.id
    );
  if not v_is_iub and not v_is_admin then
    return new;
  end if;

  v_name := coalesce(
    nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'name'), ''),
    split_part(v_email, '@', 1),
    'Student'
  );
  v_name := trim(v_name);
  if length(v_name) < 2 then
    v_name := 'Student';
  end if;
  v_name := left(v_name, 80);

  insert into public.profiles (id, display_name)
  values (new.id, v_name)
  on conflict (id) do nothing;

  if v_is_iub then
    insert into public.user_roles (user_id, role)
    values (new.id, 'student')
    on conflict (user_id, role) do nothing;
  end if;

  return new;
end;
$$;

revoke all on function public.enforce_iub_email_domain() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;

drop trigger if exists enforce_iub_email_domain on auth.users;
create trigger enforce_iub_email_domain
before insert or update of email on auth.users
for each row execute function public.enforce_iub_email_domain();

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function public.handle_new_user();

-- ---------------------------------------------------------------------------
-- RLS policies: owner may read reference data/profiles, community remains IUB-only
-- ---------------------------------------------------------------------------

drop policy if exists "profiles_select_iub" on public.profiles;
create policy "profiles_select_iub" on public.profiles
for select to authenticated
using (public.is_iub_user() or public.is_owner());

drop policy if exists "departments_read_iub" on public.departments;
create policy "departments_read_iub" on public.departments
for select to authenticated
using (public.is_iub_user() or public.is_owner());

drop policy if exists "advisors_read_published" on public.advisors;
create policy "advisors_read_published" on public.advisors
for select to authenticated
using (
  (public.is_iub_user() or public.is_owner()) and (
    status = 'published'
    or public.is_owner()
    or public.has_permission('advisors.edit')
  )
);

drop policy if exists "faculty_read_iub" on public.faculty;
create policy "faculty_read_iub" on public.faculty
for select to authenticated
using (
  (public.is_iub_user() or public.is_owner()) and (
    status = 'published'
    or public.is_owner()
    or public.has_permission('faculty.edit')
  )
);

drop policy if exists "courses_read_iub" on public.courses;
create policy "courses_read_iub" on public.courses
for select to authenticated
using (public.is_iub_user() or public.is_owner());

drop policy if exists "faculty_courses_read_iub" on public.faculty_courses;
create policy "faculty_courses_read_iub" on public.faculty_courses
for select to authenticated
using (public.is_iub_user() or public.is_owner());

drop policy if exists "ideas_read_published_or_own_or_moderator" on public.ideas;
create policy "ideas_read_published_or_own_or_moderator" on public.ideas
for select to authenticated
using (
  (public.is_iub_user() or public.is_owner()) and (
    status in ('accepted','in_progress','implemented')
    or author_id = (select auth.uid())
    or public.has_permission('ideas.review')
    or public.has_permission('ideas.moderate')
    or public.is_owner()
  )
);

drop policy if exists "comments_read" on public.idea_comments;
create policy "comments_read" on public.idea_comments
for select to authenticated
using (
  (public.is_iub_user() or public.is_owner()) and (
    status = 'published'
    or author_id = (select auth.uid())
    or public.has_permission('ideas.moderate')
    or public.is_owner()
  )
);

drop policy if exists "reviews_read_published_or_own_or_moderator" on public.faculty_reviews;
create policy "reviews_read_published_or_own_or_moderator" on public.faculty_reviews
for select to authenticated
using (
  (public.is_iub_user() or public.is_owner()) and (
    status = 'published'
    or author_id = (select auth.uid())
    or public.has_permission('reviews.review')
    or public.has_permission('reviews.moderate')
    or public.is_owner()
  )
);

-- ---------------------------------------------------------------------------
-- Moderator/admin views: owner access works for non-IUB allowlisted admins
-- ---------------------------------------------------------------------------

create or replace view public.moderator_ideas
with (security_invoker = false, security_barrier = true) as
select
  i.id,
  i.title,
  i.body,
  i.category,
  i.status,
  i.is_pinned,
  i.published_at,
  i.reviewed_at,
  i.created_at,
  i.updated_at,
  coalesce(p.display_name, 'Student') as author_display_name,
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count
from public.ideas i
join public.profiles p on p.id = i.author_id
where (public.is_iub_user() or public.is_owner())
  and (
    public.is_owner()
    or public.has_permission('ideas.review')
    or public.has_permission('ideas.moderate')
  );

create or replace view public.moderator_idea_comments
with (security_invoker = false, security_barrier = true) as
select
  c.id,
  c.idea_id,
  c.body,
  c.status,
  c.created_at,
  coalesce(p.display_name, 'Student') as author_display_name
from public.idea_comments c
join public.profiles p on p.id = c.author_id
where (public.is_iub_user() or public.is_owner())
  and (public.is_owner() or public.has_permission('ideas.moderate'));

create or replace view public.moderator_review_queue
with (security_invoker = false, security_barrier = true) as
select
  r.id,
  r.faculty_id,
  r.course_id,
  f.full_name as faculty_name,
  c.course_code,
  c.course_title,
  r.semester,
  r.rating,
  r.review_text,
  r.status,
  r.created_at,
  r.updated_at
from public.faculty_reviews r
join public.faculty f on f.id = r.faculty_id
join public.courses c on c.id = r.course_id
where (public.is_iub_user() or public.is_owner())
  and (
    public.is_owner()
    or public.has_permission('reviews.review')
    or public.has_permission('reviews.moderate')
  )
  and r.status <> 'published';

create or replace view public.moderator_feedback_queue
with (security_invoker = false, security_barrier = true) as
select
  f.id,
  f.category,
  f.subject,
  f.message,
  f.page,
  f.role,
  f.rating,
  f.status,
  f.created_at,
  f.updated_at,
  coalesce(p.display_name, 'Student') as author_display_name
from public.feedback f
join public.profiles p on p.id = f.author_id
where (public.is_iub_user() or public.is_owner())
  and (public.is_owner() or public.has_permission('feedback.review'));

create or replace view public.moderator_reports_queue
with (security_invoker = false, security_barrier = true) as
select
  r.id,
  r.target_type,
  r.target_id,
  r.reason,
  r.status,
  r.resolution_note,
  r.created_at,
  r.resolved_at,
  coalesce(rp.display_name, 'Student') as reporter_display_name,
  coalesce(ap.display_name, 'Student') as assigned_display_name
from public.content_reports r
join public.profiles rp on rp.id = r.reporter_id
left join public.profiles ap on ap.id = r.assigned_to
where (public.is_iub_user() or public.is_owner())
  and (public.is_owner() or public.has_permission('reports.resolve'));

grant select on public.moderator_ideas, public.moderator_idea_comments,
  public.moderator_review_queue, public.moderator_feedback_queue,
  public.moderator_reports_queue
  to authenticated;

-- ---------------------------------------------------------------------------
-- RPC adjustments for the central owner helper
-- ---------------------------------------------------------------------------

create or replace function public.complete_moderator_task(p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not (public.is_iub_user() or public.is_owner()) then
    raise exception 'Authentication required';
  end if;
  update public.moderator_assignments m
  set completed_at = coalesce(m.completed_at, now())
  where m.id = p_assignment_id
    and (m.moderator_id = v_uid or public.is_owner());
  if not found then
    raise exception 'Assignment not found';
  end if;
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (v_uid, 'moderator.complete_task', 'assignment', p_assignment_id, '{}'::jsonb);
end;
$$;
revoke all on function public.complete_moderator_task(uuid) from public, anon;
grant execute on function public.complete_moderator_task(uuid) to authenticated;

create or replace function public.revoke_moderator_role(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  if private.is_owner_user(p_user_id) then
    raise exception 'Cannot revoke the owner';
  end if;
  delete from public.moderator_permissions p where p.moderator_id = p_user_id;
  delete from public.moderator_assignments m where m.moderator_id = p_user_id;
  delete from public.user_roles r where r.user_id = p_user_id and r.role = 'moderator';
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (v_uid, 'moderator.revoke_role', 'user', p_user_id, '{}'::jsonb);
end;
$$;
revoke all on function public.revoke_moderator_role(uuid) from public, anon;
grant execute on function public.revoke_moderator_role(uuid) to authenticated;

create or replace function public.admin_find_users(
  p_query text,
  p_limit integer default 20
)
returns table (
  id uuid,
  display_name text,
  email text,
  roles text[],
  is_owner boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := trim(coalesce(p_query, ''));
  v_limit integer := least(greatest(coalesce(p_limit, 20), 1), 50);
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  if length(v_query) < 2 then
    return;
  end if;
  return query
    select
      u.id,
      coalesce(p.display_name, 'Student') as display_name,
      u.email::text as email,
      coalesce(
        array_agg(distinct r.role) filter (where r.role is not null),
        '{}'::text[]
      ) as roles,
      private.is_owner_user(u.id) as is_owner
    from auth.users u
    left join public.profiles p on p.id = u.id
    left join public.user_roles r on r.user_id = u.id
    where u.email_confirmed_at is not null
      and lower(coalesce(u.email, '')) ~ '^[^[:space:]@]+@iub\.edu\.bd$'
      and (
        lower(coalesce(u.email, '')) like '%' || lower(v_query) || '%'
        or lower(coalesce(p.display_name, '')) like '%' || lower(v_query) || '%'
      )
    group by u.id, p.display_name, u.email
    order by p.display_name nulls last, u.email
    limit v_limit;
end;
$$;
revoke all on function public.admin_find_users(text, integer) from public, anon;
grant execute on function public.admin_find_users(text, integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Owner console: manage admin allowlist and moderator task access
-- ---------------------------------------------------------------------------

create or replace function public.admin_list_admin_access()
returns table (
  email text,
  user_id uuid,
  display_name text,
  is_confirmed boolean,
  source text,
  is_self boolean,
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_self_email text;
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  select lower(btrim(coalesce(u.email, ''))) into v_self_email
  from auth.users u
  where u.id = v_uid;

  return query
    select *
    from (
      select
        e.email,
        u.id as user_id,
        p.display_name,
        (u.id is not null and u.email_confirmed_at is not null) as is_confirmed,
        'email'::text as source,
        (e.email = coalesce(v_self_email, '')) as is_self,
        e.created_at
      from private.admin_email_allowlist e
      left join auth.users u
        on lower(btrim(coalesce(u.email, ''))) = e.email
      left join public.profiles p on p.id = u.id
      union all
      select
        lower(btrim(coalesce(u.email, ''))) as email,
        u.id as user_id,
        p.display_name,
        (u.email_confirmed_at is not null) as is_confirmed,
        'user_id'::text as source,
        (u.id = v_uid) as is_self,
        a.created_at
      from private.admin_allowlist a
      join auth.users u on u.id = a.user_id
      left join public.profiles p on p.id = u.id
      where not exists (
        select 1
        from private.admin_email_allowlist e
        where e.email = lower(btrim(coalesce(u.email, '')))
      )
    ) entries
    order by entries.email;
end;
$$;
revoke all on function public.admin_list_admin_access() from public, anon;
grant execute on function public.admin_list_admin_access() to authenticated;

create or replace function public.admin_grant_admin_email(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_target_id uuid;
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  if length(v_email) < 3
     or length(v_email) > 320
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+$'
  then
    raise exception 'Invalid email address';
  end if;

  insert into private.admin_email_allowlist (email, created_by)
  values (v_email, 'owner-console')
  on conflict (email) do nothing;

  select u.id into v_target_id
  from auth.users u
  where lower(btrim(coalesce(u.email, ''))) = v_email
  limit 1;

  insert into public.admin_activity_logs (
    actor_id, action, target_type, target_id, metadata
  ) values (
    v_uid, 'admin.grant_email', 'admin_email', v_target_id,
    jsonb_build_object('email', v_email)
  );
end;
$$;
revoke all on function public.admin_grant_admin_email(text) from public, anon;
grant execute on function public.admin_grant_admin_email(text) to authenticated;

create or replace function public.admin_revoke_admin_email(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_self_email text;
  v_removed_email_rows integer := 0;
  v_removed_user_rows integer := 0;
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  if length(v_email) < 3
     or length(v_email) > 320
     or v_email !~ '^[^[:space:]@]+@[^[:space:]@]+$'
  then
    raise exception 'Invalid email address';
  end if;

  select lower(btrim(coalesce(u.email, ''))) into v_self_email
  from auth.users u
  where u.id = v_uid;
  if v_self_email = v_email then
    raise exception 'You cannot remove your own admin access';
  end if;

  delete from private.admin_email_allowlist e where e.email = v_email;
  get diagnostics v_removed_email_rows = row_count;

  delete from private.admin_allowlist a
  using auth.users u
  where a.user_id = u.id
    and lower(btrim(coalesce(u.email, ''))) = v_email;
  get diagnostics v_removed_user_rows = row_count;

  if v_removed_email_rows + v_removed_user_rows = 0 then
    raise exception 'Admin not found';
  end if;

  insert into public.admin_activity_logs (
    actor_id, action, target_type, target_id, metadata
  ) values (
    v_uid, 'admin.revoke_email', 'admin_email', null,
    jsonb_build_object('email', v_email)
  );
end;
$$;
revoke all on function public.admin_revoke_admin_email(text) from public, anon;
grant execute on function public.admin_revoke_admin_email(text) to authenticated;

create or replace function public.admin_grant_moderator_access(
  p_email text,
  p_permissions text[] default '{}'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_permissions text[];
  v_user_id uuid;
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  if v_email !~ '^[^[:space:]@]+@iub\.edu\.bd$' then
    raise exception 'Moderators must use a verified @iub.edu.bd account';
  end if;

  select coalesce(
    array_agg(
      distinct lower(btrim(coalesce(item.value, '')))
      order by lower(btrim(coalesce(item.value, '')))
    ),
    '{}'::text[]
  )
  into v_permissions
  from unnest(coalesce(p_permissions, '{}'::text[])) as item(value)
  where lower(btrim(coalesce(item.value, ''))) <> '';

  if exists (
    select 1
    from unnest(v_permissions) as x(permission)
    where not private.is_valid_permission(x.permission)
  ) then
    raise exception 'Invalid permission';
  end if;

  select u.id into v_user_id
  from auth.users u
  join public.profiles p on p.id = u.id
  where lower(btrim(coalesce(u.email, ''))) = v_email
    and u.email_confirmed_at is not null
  limit 1;
  if v_user_id is null then
    raise exception 'No verified IUB account matches that email. Ask them to sign in once first.';
  end if;

  insert into public.user_roles (user_id, role, created_by)
  values (v_user_id, 'moderator', v_uid)
  on conflict (user_id, role) do nothing;

  insert into public.moderator_permissions (moderator_id, permission, granted_by)
  select v_user_id, x.permission, v_uid
  from unnest(v_permissions) as x(permission)
  on conflict (moderator_id, permission) do nothing;

  insert into public.admin_activity_logs (
    actor_id, action, target_type, target_id, metadata
  ) values (
    v_uid, 'moderator.grant_access', 'user', v_user_id,
    jsonb_build_object('permissions', to_jsonb(v_permissions))
  );

  return v_user_id;
end;
$$;
revoke all on function public.admin_grant_moderator_access(text, text[]) from public, anon;
grant execute on function public.admin_grant_moderator_access(text, text[]) to authenticated;
