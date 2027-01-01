-- IUB Genex community backend:
-- 1. Non-IUB moderators (invited by exact email) and admin/moderator access to
--    community read views, while ordinary student actions stay IUB-only.
-- 2. Admin/moderator accounts cannot submit community content (UI + RPCs).
-- 3. Simple deterministic automated content screening routes flagged posts and
--    comments to moderation.
-- 4. Authors can delete their own ideas/comments; staff can pin idea comments.
-- 5. Broadcast messages with audience targeting, read receipts and notifications.

-- ---------------------------------------------------------------------------
-- Authorization helpers
-- ---------------------------------------------------------------------------

-- Owner, moderator role, or any task-access permission holder. Used for
-- read-only access to community pages and content.
create or replace function public.has_staff_access()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_owner()
    or exists (
      select 1 from public.user_roles r
      where r.user_id = (select auth.uid()) and r.role = 'moderator'
    )
    or exists (
      select 1 from public.moderator_permissions p
      where p.moderator_id = (select auth.uid())
    );
$$;
revoke all on function public.has_staff_access() from public, anon;
grant execute on function public.has_staff_access() to authenticated;

-- Permissions no longer require an @iub.edu.bd email: non-IUB moderators are
-- created explicitly by an owner and only get the permissions granted to them.
create or replace function public.has_permission(p_permission text)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_owner() or exists (
    select 1 from public.moderator_permissions p
    where p.moderator_id = (select auth.uid())
      and p.permission = p_permission
  );
$$;
revoke all on function public.has_permission(text) from public, anon;
grant execute on function public.has_permission(text) to authenticated;

create or replace function public.is_moderator()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_owner() or exists (
    select 1 from public.user_roles r
    where r.user_id = (select auth.uid()) and r.role = 'moderator'
  );
$$;
revoke all on function public.is_moderator() from public, anon;
grant execute on function public.is_moderator() to authenticated;

-- ---------------------------------------------------------------------------
-- Non-IUB moderator invitations
-- ---------------------------------------------------------------------------

create table if not exists private.moderator_email_allowlist (
  email text primary key
    check (
      length(email) <= 320
      and email = lower(btrim(email))
      and email ~ '^[^[:space:]@]+@[^[:space:]@]+$'
    ),
  permissions text[] not null default '{}',
  created_at timestamptz not null default now(),
  created_by text not null default 'owner-console'
);

alter table private.moderator_email_allowlist enable row level security;
revoke all on table private.moderator_email_allowlist from public, anon, authenticated;
-- No RLS policies on purpose: only security-definer functions and the
-- dashboard/service role can access this table.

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
       select 1 from private.moderator_email_allowlist m where m.email = v_email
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
revoke all on function public.enforce_iub_email_domain() from public, anon, authenticated;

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
  v_mod_permissions text[];
  v_perm text;
begin
  v_email := lower(btrim(coalesce(new.email, '')));
  v_is_iub := v_email ~ '^[^[:space:]@]+@iub\.edu\.bd$';
  v_is_admin := exists (
      select 1 from private.admin_email_allowlist e where e.email = v_email
    )
    or exists (
      select 1 from private.admin_allowlist a where a.user_id = new.id
    );
  select m.permissions into v_mod_permissions
  from private.moderator_email_allowlist m
  where m.email = v_email;
  if not v_is_iub and not v_is_admin and v_mod_permissions is null then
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

  if v_mod_permissions is not null then
    insert into public.user_roles (user_id, role)
    values (new.id, 'moderator')
    on conflict (user_id, role) do nothing;
    foreach v_perm in array v_mod_permissions loop
      v_perm := lower(btrim(coalesce(v_perm, '')));
      if private.is_valid_permission(v_perm) then
        insert into public.moderator_permissions (moderator_id, permission, granted_by)
        values (new.id, v_perm, new.id)
        on conflict (moderator_id, permission) do nothing;
      end if;
    end loop;
  end if;

  return new;
end;
$$;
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
-- RLS updates: staff can read community pages, non-IUB moderators can manage
-- the reference tables their task permissions unlock.
-- ---------------------------------------------------------------------------

drop policy if exists "profiles_select_iub" on public.profiles;
create policy "profiles_select_iub" on public.profiles
for select to authenticated
using (
  public.is_iub_user()
  or public.has_staff_access()
  or id = (select auth.uid())
);

drop policy if exists "departments_read_iub" on public.departments;
create policy "departments_read_iub" on public.departments
for select to authenticated
using (
  public.is_iub_user()
  or public.has_staff_access()
);

drop policy if exists "advisors_read_published" on public.advisors;
create policy "advisors_read_published" on public.advisors
for select to authenticated
using (
  (public.is_iub_user() or public.has_staff_access()) and (
    status = 'published'
    or public.is_owner()
    or public.has_permission('advisors.edit')
  )
);

drop policy if exists "faculty_read_iub" on public.faculty;
create policy "faculty_read_iub" on public.faculty
for select to authenticated
using (
  (public.is_iub_user() or public.has_staff_access()) and (
    status = 'published'
    or public.is_owner()
    or public.has_permission('faculty.edit')
  )
);

drop policy if exists "courses_read_iub" on public.courses;
create policy "courses_read_iub" on public.courses
for select to authenticated
using (
  public.is_iub_user()
  or public.has_staff_access()
);

drop policy if exists "faculty_courses_read_iub" on public.faculty_courses;
create policy "faculty_courses_read_iub" on public.faculty_courses
for select to authenticated
using (
  public.is_iub_user()
  or public.has_staff_access()
);

drop policy if exists "ideas_read_published_or_own_or_moderator" on public.ideas;
create policy "ideas_read_published_or_own_or_moderator" on public.ideas
for select to authenticated
using (
  (public.is_iub_user() or public.has_staff_access()) and (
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
  (public.is_iub_user() or public.has_staff_access()) and (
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
  (public.is_iub_user() or public.has_staff_access()) and (
    status = 'published'
    or author_id = (select auth.uid())
    or public.has_permission('reviews.review')
    or public.has_permission('reviews.moderate')
    or public.is_owner()
  )
);

-- ---------------------------------------------------------------------------
-- Automated content screening
-- ---------------------------------------------------------------------------

alter table public.ideas
  add column if not exists automod_flags text[] not null default '{}';
alter table public.idea_comments
  add column if not exists automod_flags text[] not null default '{}';
alter table public.idea_comments
  add column if not exists is_pinned boolean not null default false;
alter table public.faculty_reviews
  add column if not exists automod_flags text[] not null default '{}';
alter table public.feedback
  add column if not exists automod_flags text[] not null default '{}';

-- Deterministic keyword/pattern screen. Returns a list of safe flag codes.
-- Flagged content is always routed to the human moderation queues.
create or replace function private.bot_moderation_flags(p_text text)
returns text[]
language plpgsql
immutable
set search_path = ''
as $$
declare
  v_text text := coalesce(p_text, '');
  v_lower text := lower(coalesce(p_text, ''));
  v_letters text;
  v_upper integer;
  v_flags text[] := '{}';
begin
  if length(trim(v_text)) = 0 then
    return v_flags;
  end if;

  if v_lower ~ '\m(fuck|shit|bitch|asshole|bastard|slut|whore|retard|nigger|faggot|idiot|moron|scam|spam|porn)\M' then
    v_flags := array_append(v_flags, 'profanity');
  end if;
  if v_lower ~ '(https?://|www\.)' then
    v_flags := array_append(v_flags, 'links');
  end if;
  if v_lower ~ '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}' then
    v_flags := array_append(v_flags, 'email_address');
  end if;
  if v_lower ~ '(\+?[0-9][0-9 ()-]{7,}[0-9])' then
    v_flags := array_append(v_flags, 'phone_number');
  end if;
  if v_lower ~ '(free money|click here|buy now|whatsapp|telegram|crypto|casino|earn money|guaranteed income)' then
    v_flags := array_append(v_flags, 'spam');
  end if;
  if v_text ~ '(.)\1\1\1\1\1' then
    v_flags := array_append(v_flags, 'repeated_chars');
  end if;
  v_letters := regexp_replace(v_text, '[^A-Za-z]', '', 'g');
  if length(v_letters) >= 20 then
    v_upper := length(v_letters) - length(regexp_replace(v_letters, '[A-Z]', '', 'g'));
    if (v_upper::numeric / length(v_letters)::numeric) >= 0.7 then
      v_flags := array_append(v_flags, 'shouting');
    end if;
  end if;

  return v_flags;
end;
$$;
revoke all on function private.bot_moderation_flags(text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Safe views (append-only new columns; staff read-only access)
-- ---------------------------------------------------------------------------

create or replace view public.public_ideas
with (security_invoker = false, security_barrier = true) as
select
  i.id,
  i.title,
  i.body,
  i.category,
  i.status,
  i.is_pinned,
  i.published_at,
  i.created_at,
  i.updated_at,
  case i.portal_role
    when 'admin' then coalesce(p.display_name, 'Admin') || ' (admin)'
    when 'moderator' then 'Moderator'
    else coalesce(p.display_name, 'Student')
  end as author_display_name,
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count,
  (i.author_id = (select auth.uid())) as is_own
from public.ideas i
join public.profiles p on p.id = i.author_id
where (public.is_iub_user() or public.has_staff_access())
  and i.status in ('accepted','in_progress','implemented');

create or replace view public.my_ideas
with (security_invoker = false, security_barrier = true) as
select
  i.id,
  i.title,
  i.body,
  i.category,
  i.status,
  i.is_pinned,
  i.published_at,
  i.created_at,
  i.updated_at,
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count
from public.ideas i
where (public.is_iub_user() or public.has_staff_access())
  and i.author_id = (select auth.uid());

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
  case i.portal_role
    when 'admin' then coalesce(p.display_name, 'Admin') || ' (admin)'
    when 'moderator' then 'Moderator'
    else coalesce(p.display_name, 'Student')
  end as author_display_name,
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count,
  coalesce(i.automod_flags, '{}'::text[]) as automod_flags
from public.ideas i
join public.profiles p on p.id = i.author_id
where public.is_owner()
  or public.has_permission('ideas.review')
  or public.has_permission('ideas.moderate');

create or replace view public.public_idea_comments
with (security_invoker = false, security_barrier = true) as
select
  c.id,
  c.idea_id,
  c.body,
  c.created_at,
  case c.portal_role
    when 'admin' then coalesce(p.display_name, 'Admin') || ' (admin)'
    when 'moderator' then 'Moderator'
    else coalesce(p.display_name, 'Student')
  end as author_display_name,
  c.is_pinned,
  (c.author_id = (select auth.uid())) as is_own
from public.idea_comments c
join public.profiles p on p.id = c.author_id
join public.ideas i on i.id = c.idea_id
where (public.is_iub_user() or public.has_staff_access())
  and c.status = 'published'
  and i.status in ('accepted','in_progress','implemented');

create or replace view public.my_idea_comments
with (security_invoker = false, security_barrier = true) as
select
  c.id,
  c.idea_id,
  c.body,
  c.status,
  c.created_at
from public.idea_comments c
where (public.is_iub_user() or public.has_staff_access())
  and c.author_id = (select auth.uid());

create or replace view public.moderator_idea_comments
with (security_invoker = false, security_barrier = true) as
select
  c.id,
  c.idea_id,
  c.body,
  c.status,
  c.created_at,
  case c.portal_role
    when 'admin' then coalesce(p.display_name, 'Admin') || ' (admin)'
    when 'moderator' then 'Moderator'
    else coalesce(p.display_name, 'Student')
  end as author_display_name,
  coalesce(c.automod_flags, '{}'::text[]) as automod_flags,
  c.is_pinned
from public.idea_comments c
join public.profiles p on p.id = c.author_id
where public.is_owner()
  or public.has_permission('ideas.moderate');

create or replace view public.public_faculty_reviews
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
  r.created_at
from public.faculty_reviews r
join public.faculty f on f.id = r.faculty_id
join public.courses c on c.id = r.course_id
where (public.is_iub_user() or public.has_staff_access())
  and r.status = 'published';

create or replace view public.my_faculty_reviews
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
join private.review_identity ri on ri.review_id = r.id
join public.faculty f on f.id = r.faculty_id
join public.courses c on c.id = r.course_id
where (public.is_iub_user() or public.has_staff_access())
  and ri.author_id = (select auth.uid());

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
  r.updated_at,
  coalesce(r.automod_flags, '{}'::text[]) as automod_flags
from public.faculty_reviews r
join public.faculty f on f.id = r.faculty_id
join public.courses c on c.id = r.course_id
where (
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
  coalesce(p.display_name, 'Student') as author_display_name,
  coalesce(f.automod_flags, '{}'::text[]) as automod_flags
from public.feedback f
join public.profiles p on p.id = f.author_id
where public.is_owner()
  or public.has_permission('feedback.review');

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
where public.is_owner()
  or public.has_permission('reports.resolve');

revoke all on public.public_ideas, public.my_ideas, public.moderator_ideas,
  public.my_idea_votes, public.public_idea_comments, public.my_idea_comments,
  public.moderator_idea_comments, public.public_faculty_reviews,
  public.my_faculty_reviews, public.moderator_review_queue,
  public.moderator_feedback_queue, public.moderator_reports_queue
  from public, anon;

grant select on public.public_ideas, public.my_ideas, public.moderator_ideas,
  public.my_idea_votes, public.public_idea_comments, public.my_idea_comments,
  public.moderator_idea_comments, public.public_faculty_reviews,
  public.my_faculty_reviews, public.moderator_review_queue,
  public.moderator_feedback_queue, public.moderator_reports_queue
  to authenticated;

-- ---------------------------------------------------------------------------
-- Community submission RPCs: staff read-only + automated screening flags
-- ---------------------------------------------------------------------------

create or replace function public.submit_idea(
  p_title text,
  p_body text,
  p_category text default 'general'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_category text := trim(coalesce(nullif(p_category, ''), 'general'));
  v_uid uuid := (select auth.uid());
  v_flags text[];
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot submit community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;
  if length(v_title) < 8 or length(v_title) > 160 then
    raise exception 'Invalid title';
  end if;
  if length(v_body) < 20 or length(v_body) > 10000 then
    raise exception 'Invalid idea description';
  end if;
  if length(v_category) < 2 or length(v_category) > 40 then
    raise exception 'Invalid category';
  end if;
  if (
    select count(*) from public.ideas i
    where i.author_id = v_uid and i.created_at > now() - interval '24 hours'
  ) >= 5 then
    raise exception 'You have submitted too many ideas today. Please try again later.';
  end if;

  v_flags := private.bot_moderation_flags(v_title || E'\n' || v_body);
  if exists (
    select 1 from public.ideas i
    where i.author_id = v_uid
      and lower(i.title) = lower(v_title)
      and i.created_at > now() - interval '7 days'
  ) then
    v_flags := array_append(v_flags, 'duplicate');
  end if;

  insert into public.ideas (author_id, title, body, category, status, automod_flags)
  values (v_uid, v_title, v_body, v_category, 'pending', v_flags)
  returning id into v_id;

  if cardinality(v_flags) > 0 then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'Automated screening flagged a submitted idea for moderation.',
      v_uid,
      jsonb_build_object('target_type', 'idea', 'target_id', v_id, 'flags', to_jsonb(v_flags))
    );
  end if;

  return v_id;
end;
$$;
revoke all on function public.submit_idea(text, text, text) from public, anon;
grant execute on function public.submit_idea(text, text, text) to authenticated;

create or replace function public.submit_idea_comment(
  p_idea_id uuid,
  p_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
  v_body text := trim(coalesce(p_body, ''));
  v_flags text[];
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot submit community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;
  if length(v_body) < 1 or length(v_body) > 3000 then
    raise exception 'Invalid comment';
  end if;
  if not exists (
    select 1 from public.ideas i
    where i.id = p_idea_id and i.status in ('accepted','in_progress','implemented')
  ) then
    raise exception 'Idea is not open for comments';
  end if;
  if (
    select count(*) from public.idea_comments c
    where c.author_id = v_uid and c.created_at > now() - interval '24 hours'
  ) >= 30 then
    raise exception 'You have posted too many comments today. Please try again later.';
  end if;

  v_flags := private.bot_moderation_flags(v_body);
  insert into public.idea_comments (idea_id, author_id, body, status, automod_flags)
  values (p_idea_id, v_uid, v_body, 'pending', v_flags)
  returning id into v_id;

  if cardinality(v_flags) > 0 then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'Automated screening flagged a submitted comment for moderation.',
      v_uid,
      jsonb_build_object('target_type', 'comment', 'target_id', v_id, 'flags', to_jsonb(v_flags))
    );
  end if;

  return v_id;
end;
$$;
revoke all on function public.submit_idea_comment(uuid, text) from public, anon;
grant execute on function public.submit_idea_comment(uuid, text) to authenticated;

create or replace function public.submit_faculty_review(
  p_faculty_id uuid,
  p_course_id uuid,
  p_semester text,
  p_rating integer,
  p_review_text text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
  v_semester text := trim(coalesce(p_semester, ''));
  v_text text := trim(coalesce(p_review_text, ''));
  v_flags text[];
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot submit community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;
  if p_rating is null or p_rating < 1 or p_rating > 5 then
    raise exception 'Invalid rating';
  end if;
  if length(v_semester) < 3 or length(v_semester) > 30 then
    raise exception 'Invalid semester';
  end if;
  if length(v_text) < 20 or length(v_text) > 5000 then
    raise exception 'Invalid review text';
  end if;
  if not exists (
    select 1 from public.faculty f where f.id = p_faculty_id and f.status = 'published'
  ) then
    raise exception 'Faculty not found';
  end if;
  if not exists (
    select 1 from public.courses c where c.id = p_course_id and c.is_active
  ) then
    raise exception 'Course not found';
  end if;
  if not exists (
    select 1 from public.faculty_courses fc
    where fc.faculty_id = p_faculty_id and fc.course_id = p_course_id
  ) then
    raise exception 'That course is not linked to this faculty member';
  end if;
  if (
    select count(*) from public.faculty_reviews r
    where r.author_id = v_uid and r.created_at > now() - interval '24 hours'
  ) >= 5 then
    raise exception 'You have submitted too many reviews today. Please try again later.';
  end if;

  v_flags := private.bot_moderation_flags(v_text);
  insert into public.faculty_reviews (
    author_id, faculty_id, course_id, semester, rating, review_text, status, automod_flags
  ) values (
    v_uid, p_faculty_id, p_course_id, v_semester, p_rating, v_text, 'pending', v_flags
  )
  returning id into v_id;

  if cardinality(v_flags) > 0 then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'Automated screening flagged a submitted faculty review for moderation.',
      v_uid,
      jsonb_build_object('target_type', 'review', 'target_id', v_id, 'flags', to_jsonb(v_flags))
    );
  end if;

  return v_id;
end;
$$;
revoke all on function public.submit_faculty_review(uuid, uuid, text, integer, text) from public, anon;
grant execute on function public.submit_faculty_review(uuid, uuid, text, integer, text) to authenticated;

create or replace function public.submit_feedback(
  p_category text,
  p_subject text,
  p_message text,
  p_page text default null,
  p_role text default null,
  p_rating integer default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
  v_category text := trim(coalesce(nullif(p_category, ''), 'general'));
  v_subject text := trim(coalesce(p_subject, ''));
  v_message text := trim(coalesce(p_message, ''));
  v_page text := nullif(left(trim(coalesce(p_page, '')), 40), '');
  v_role text := nullif(left(trim(coalesce(p_role, '')), 40), '');
  v_flags text[];
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot submit community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;
  if length(v_category) < 2 or length(v_category) > 40 then
    raise exception 'Invalid category';
  end if;
  if length(v_subject) < 3 or length(v_subject) > 160 then
    raise exception 'Invalid subject';
  end if;
  if length(v_message) < 10 or length(v_message) > 5000 then
    raise exception 'Invalid message';
  end if;
  if p_rating is not null and (p_rating < 1 or p_rating > 5) then
    raise exception 'Invalid rating';
  end if;
  if (
    select count(*) from public.feedback f
    where f.author_id = v_uid and f.created_at > now() - interval '24 hours'
  ) >= 10 then
    raise exception 'You have submitted too much feedback today. Please try again later.';
  end if;

  v_flags := private.bot_moderation_flags(v_subject || E'\n' || v_message);
  insert into public.feedback (
    author_id, category, subject, message, page, role, rating, status, automod_flags
  ) values (
    v_uid, v_category, v_subject, v_message, v_page, v_role, p_rating, 'new', v_flags
  )
  returning id into v_id;

  if cardinality(v_flags) > 0 then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'Automated screening flagged submitted feedback for moderation.',
      v_uid,
      jsonb_build_object('target_type', 'feedback', 'target_id', v_id, 'flags', to_jsonb(v_flags))
    );
  end if;

  return v_id;
end;
$$;
revoke all on function public.submit_feedback(text, text, text, text, text, integer) from public, anon;
grant execute on function public.submit_feedback(text, text, text, text, text, integer) to authenticated;

create or replace function public.toggle_idea_vote(p_idea_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot submit community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;
  if not exists (
    select 1 from public.ideas i
    where i.id = p_idea_id and i.status in ('accepted','in_progress','implemented')
  ) then
    raise exception 'Idea not found';
  end if;

  if exists (
    select 1 from public.idea_votes v where v.idea_id = p_idea_id and v.user_id = v_uid
  ) then
    delete from public.idea_votes v
    where v.idea_id = p_idea_id and v.user_id = v_uid;
    return false;
  else
    insert into public.idea_votes (idea_id, user_id)
    values (p_idea_id, v_uid)
    on conflict (idea_id, user_id) do nothing;
    return true;
  end if;
end;
$$;
revoke all on function public.toggle_idea_vote(uuid) from public, anon;
grant execute on function public.toggle_idea_vote(uuid) to authenticated;

create or replace function public.toggle_faculty_vote(p_faculty_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_voted boolean;
  v_count integer;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot submit community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;
  if not exists (
    select 1 from public.faculty f
    where f.id = p_faculty_id and f.status = 'published'
  ) then
    raise exception 'Faculty not found';
  end if;

  if exists (
    select 1 from public.faculty_votes v
    where v.faculty_id = p_faculty_id and v.user_id = v_uid
  ) then
    delete from public.faculty_votes v
    where v.faculty_id = p_faculty_id and v.user_id = v_uid;
    v_voted := false;
  else
    insert into public.faculty_votes (faculty_id, user_id)
    values (p_faculty_id, v_uid)
    on conflict (faculty_id, user_id) do nothing;
    v_voted := true;
  end if;

  select count(*)::integer into v_count
  from public.faculty_votes v
  where v.faculty_id = p_faculty_id;

  return jsonb_build_object('voted', v_voted, 'vote_count', v_count);
end;
$$;
revoke all on function public.toggle_faculty_vote(uuid) from public, anon;
grant execute on function public.toggle_faculty_vote(uuid) to authenticated;

create or replace function public.submit_content_report(
  p_target_type text,
  p_target_id uuid,
  p_reason text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
  v_reason text := trim(coalesce(p_reason, ''));
  v_exists boolean := false;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot submit community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;
  if p_target_type is null or p_target_type not in ('idea','comment','review','advisor','faculty') then
    raise exception 'Invalid report target';
  end if;
  if length(v_reason) < 5 or length(v_reason) > 1000 then
    raise exception 'Invalid report reason';
  end if;

  if p_target_type = 'idea' then
    select exists (
      select 1 from public.ideas i
      where i.id = p_target_id and i.status in ('accepted','in_progress','implemented')
    ) into v_exists;
  elsif p_target_type = 'comment' then
    select exists (
      select 1 from public.idea_comments c
      where c.id = p_target_id and c.status = 'published'
    ) into v_exists;
  elsif p_target_type = 'review' then
    select exists (
      select 1 from public.faculty_reviews r
      where r.id = p_target_id and r.status = 'published'
    ) into v_exists;
  elsif p_target_type = 'advisor' then
    select exists (
      select 1 from public.advisors a
      where a.id = p_target_id and a.status = 'published'
    ) into v_exists;
  elsif p_target_type = 'faculty' then
    select exists (
      select 1 from public.faculty f
      where f.id = p_target_id and f.status = 'published'
    ) into v_exists;
  end if;

  if not v_exists then
    raise exception 'Content not found';
  end if;
  if exists (
    select 1 from public.content_reports r
    where r.reporter_id = v_uid
      and r.target_type = p_target_type
      and r.target_id = p_target_id
      and r.status in ('open','assigned')
  ) then
    raise exception 'You already reported this content.';
  end if;
  if (
    select count(*) from public.content_reports r
    where r.reporter_id = v_uid and r.created_at > now() - interval '24 hours'
  ) >= 20 then
    raise exception 'You have submitted too many reports today. Please try again later.';
  end if;

  insert into public.content_reports (reporter_id, target_type, target_id, reason, status)
  values (v_uid, p_target_type, p_target_id, v_reason, 'open')
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.submit_content_report(text, uuid, text) from public, anon;
grant execute on function public.submit_content_report(text, uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Portal posting RPCs: screen content; flagged portal posts go to moderation
-- ---------------------------------------------------------------------------

create or replace function public.portal_post_idea(
  p_title text,
  p_body text,
  p_category text default 'general'
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_category text := trim(coalesce(nullif(p_category, ''), 'general'));
  v_portal_role text;
  v_flags text[];
  v_flagged boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.is_owner() then
    v_portal_role := 'admin';
  elsif public.is_moderator() and public.has_permission('ideas.moderate') then
    v_portal_role := 'moderator';
  else
    raise exception 'Not authorized';
  end if;

  if length(v_title) < 8 or length(v_title) > 160 then
    raise exception 'Invalid title';
  end if;
  if length(v_body) < 20 or length(v_body) > 10000 then
    raise exception 'Invalid idea description';
  end if;
  if length(v_category) < 2 or length(v_category) > 40 then
    raise exception 'Invalid category';
  end if;

  v_flags := private.bot_moderation_flags(v_title || E'\n' || v_body);
  v_flagged := cardinality(v_flags) > 0;

  insert into public.ideas (
    author_id, title, body, category, status, published_at,
    reviewed_by, reviewed_at, portal_role, automod_flags
  ) values (
    v_uid, v_title, v_body, v_category,
    case when v_flagged then 'pending' else 'accepted' end,
    case when v_flagged then null else now() end,
    v_uid, now(), v_portal_role, v_flags
  )
  returning id into v_id;

  if v_flagged then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'Automated screening routed a portal idea to moderation.',
      v_uid,
      jsonb_build_object('target_type', 'idea', 'target_id', v_id, 'flags', to_jsonb(v_flags))
    );
  end if;

  insert into public.admin_activity_logs (
    actor_id, action, target_type, target_id, metadata
  ) values (
    v_uid, 'portal.post_idea', 'idea', v_id,
    jsonb_build_object('portal_role', v_portal_role, 'flagged', v_flagged)
  );
  return v_id;
end;
$$;
revoke all on function public.portal_post_idea(text, text, text) from public, anon;
grant execute on function public.portal_post_idea(text, text, text) to authenticated;

create or replace function public.portal_post_idea_comment(
  p_idea_id uuid,
  p_body text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
  v_body text := trim(coalesce(p_body, ''));
  v_portal_role text;
  v_flags text[];
  v_flagged boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.is_owner() then
    v_portal_role := 'admin';
  elsif public.is_moderator() and public.has_permission('ideas.moderate') then
    v_portal_role := 'moderator';
  else
    raise exception 'Not authorized';
  end if;

  if length(v_body) < 1 or length(v_body) > 3000 then
    raise exception 'Invalid comment';
  end if;
  if not exists (
    select 1 from public.ideas i where i.id = p_idea_id
  ) then
    raise exception 'Idea not found';
  end if;
  if not exists (
    select 1 from public.ideas i
    where i.id = p_idea_id
      and i.status in ('accepted','in_progress','implemented')
  ) then
    raise exception 'Idea is not open for comments';
  end if;

  v_flags := private.bot_moderation_flags(v_body);
  v_flagged := cardinality(v_flags) > 0;

  insert into public.idea_comments (
    idea_id, author_id, body, status, portal_role, automod_flags
  ) values (
    p_idea_id, v_uid, v_body,
    case when v_flagged then 'pending' else 'published' end,
    v_portal_role, v_flags
  )
  returning id into v_id;

  if v_flagged then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'Automated screening routed a portal comment to moderation.',
      v_uid,
      jsonb_build_object('target_type', 'comment', 'target_id', v_id, 'flags', to_jsonb(v_flags))
    );
  end if;

  insert into public.admin_activity_logs (
    actor_id, action, target_type, target_id, metadata
  ) values (
    v_uid, 'portal.post_idea_comment', 'idea_comment', v_id,
    jsonb_build_object('idea_id', p_idea_id, 'portal_role', v_portal_role, 'flagged', v_flagged)
  );
  return v_id;
end;
$$;
revoke all on function public.portal_post_idea_comment(uuid, text) from public, anon;
grant execute on function public.portal_post_idea_comment(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Author self-delete and comment pinning
-- ---------------------------------------------------------------------------

create or replace function public.delete_my_idea(p_idea_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot delete community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;
  delete from public.ideas i
  where i.id = p_idea_id and i.author_id = v_uid;
  if not found then
    raise exception 'Idea not found';
  end if;
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (v_uid, 'idea.self_delete', 'idea', p_idea_id, '{}'::jsonb);
end;
$$;
revoke all on function public.delete_my_idea(uuid) from public, anon;
grant execute on function public.delete_my_idea(uuid) to authenticated;

create or replace function public.delete_my_idea_comment(p_comment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot delete community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;
  delete from public.idea_comments c
  where c.id = p_comment_id and c.author_id = v_uid;
  if not found then
    raise exception 'Comment not found';
  end if;
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (v_uid, 'comment.self_delete', 'comment', p_comment_id, '{}'::jsonb);
end;
$$;
revoke all on function public.delete_my_idea_comment(uuid) from public, anon;
grant execute on function public.delete_my_idea_comment(uuid) to authenticated;

create or replace function public.set_idea_comment_pinned(
  p_comment_id uuid,
  p_pinned boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_old_pinned boolean;
  v_new_pinned boolean := coalesce(p_pinned, false);
begin
  if not (
    public.is_owner()
    or public.has_permission('ideas.pin')
    or public.has_permission('ideas.moderate')
  ) then
    raise exception 'Not authorized';
  end if;
  select c.is_pinned into v_old_pinned
  from public.idea_comments c
  where c.id = p_comment_id
  for update;
  if not found then
    raise exception 'Comment not found';
  end if;
  update public.idea_comments
  set is_pinned = v_new_pinned, updated_at = now()
  where id = p_comment_id;
  insert into public.moderation_actions (
    actor_id, target_type, target_id, action, before_data, after_data
  ) values (
    v_uid, 'comment', p_comment_id, 'pin_change',
    jsonb_build_object('pinned', v_old_pinned),
    jsonb_build_object('pinned', v_new_pinned)
  );
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'comment.pin', 'comment', p_comment_id,
    jsonb_build_object('pinned', v_new_pinned)
  );
end;
$$;
revoke all on function public.set_idea_comment_pinned(uuid, boolean) from public, anon;
grant execute on function public.set_idea_comment_pinned(uuid, boolean) to authenticated;

-- ---------------------------------------------------------------------------
-- Owner/moderator management updates for non-IUB moderators
-- ---------------------------------------------------------------------------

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
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
    raise exception 'Invalid email address';
  end if;
  if v_email ~ '^[^[:space:]@]+@iub\.edu\.bd$' then
    raise exception 'Moderators must use a non-IUB email address.';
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

  insert into private.moderator_email_allowlist (email, permissions, created_by)
  values (v_email, v_permissions, 'owner-console')
  on conflict (email) do update
    set permissions = excluded.permissions;

  select u.id into v_user_id
  from auth.users u
  where lower(btrim(coalesce(u.email, ''))) = v_email
    and u.email_confirmed_at is not null
  limit 1;

  if v_user_id is not null then
    insert into public.user_roles (user_id, role, created_by)
    values (v_user_id, 'moderator', v_uid)
    on conflict (user_id, role) do nothing;

    delete from public.moderator_permissions p
    where p.moderator_id = v_user_id
      and not (p.permission = any(v_permissions));

    insert into public.moderator_permissions (moderator_id, permission, granted_by)
    select v_user_id, x.permission, v_uid
    from unnest(v_permissions) as x(permission)
    on conflict (moderator_id, permission) do nothing;
  end if;

  insert into public.admin_activity_logs (
    actor_id, action, target_type, target_id, metadata
  ) values (
    v_uid, 'moderator.grant_access', 'user', v_user_id,
    jsonb_build_object('email', v_email, 'permissions', to_jsonb(v_permissions), 'pending_signup', v_user_id is null)
  );

  return v_user_id;
end;
$$;
revoke all on function public.admin_grant_moderator_access(text, text[]) from public, anon;
grant execute on function public.admin_grant_moderator_access(text, text[]) to authenticated;

create or replace function public.grant_moderator_role(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  select lower(btrim(coalesce(u.email, ''))) into v_email
  from auth.users u
  where u.id = p_user_id
    and u.email_confirmed_at is not null;
  if v_email is null then
    raise exception 'User not found';
  end if;
  if v_email ~ '^[^[:space:]@]+@iub\.edu\.bd$' then
    raise exception 'Moderators must use a non-IUB email address.';
  end if;
  insert into public.user_roles (user_id, role, created_by)
  values (p_user_id, 'moderator', v_uid)
  on conflict (user_id, role) do nothing;
  insert into private.moderator_email_allowlist (email, permissions, created_by)
  values (v_email, '{}'::text[], 'owner-console')
  on conflict (email) do nothing;
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (v_uid, 'moderator.grant_role', 'user', p_user_id, '{}'::jsonb);
end;
$$;
revoke all on function public.grant_moderator_role(uuid) from public, anon;
grant execute on function public.grant_moderator_role(uuid) to authenticated;

create or replace function public.revoke_moderator_role(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text;
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  if private.is_owner_user(p_user_id) then
    raise exception 'Cannot revoke the owner';
  end if;
  select lower(btrim(coalesce(u.email, ''))) into v_email
  from auth.users u
  where u.id = p_user_id;
  delete from public.moderator_permissions p where p.moderator_id = p_user_id;
  delete from public.moderator_assignments m where m.moderator_id = p_user_id;
  delete from public.user_roles r where r.user_id = p_user_id and r.role = 'moderator';
  if v_email is not null then
    delete from private.moderator_email_allowlist m where m.email = v_email;
  end if;
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (v_uid, 'moderator.revoke_role', 'user', p_user_id, '{}'::jsonb);
end;
$$;
revoke all on function public.revoke_moderator_role(uuid) from public, anon;
grant execute on function public.revoke_moderator_role(uuid) to authenticated;

create or replace function public.admin_list_moderator_invites()
returns table (
  email text,
  permissions text[],
  created_at timestamptz
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  return query
    select
      m.email,
      coalesce(m.permissions, '{}'::text[]) as permissions,
      m.created_at
    from private.moderator_email_allowlist m
    where not exists (
      select 1 from auth.users u
      where lower(btrim(coalesce(u.email, ''))) = m.email
    )
    order by m.created_at desc;
end;
$$;
revoke all on function public.admin_list_moderator_invites() from public, anon;
grant execute on function public.admin_list_moderator_invites() to authenticated;

create or replace function public.admin_revoke_moderator_invite(p_email text)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_email text := lower(btrim(coalesce(p_email, '')));
  v_removed integer := 0;
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  if v_email !~ '^[^[:space:]@]+@[^[:space:]@]+$' then
    raise exception 'Invalid email address';
  end if;
  if exists (
    select 1 from auth.users u
    where lower(btrim(coalesce(u.email, ''))) = v_email
  ) then
    raise exception 'Target user is not a pending moderator invite';
  end if;
  delete from private.moderator_email_allowlist m where m.email = v_email;
  get diagnostics v_removed = row_count;
  if v_removed = 0 then
    raise exception 'Moderator invite not found';
  end if;
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'moderator.revoke_invite', 'moderator_email', null,
    jsonb_build_object('email', v_email)
  );
end;
$$;
revoke all on function public.admin_revoke_moderator_invite(text) from public, anon;
grant execute on function public.admin_revoke_moderator_invite(text) to authenticated;

-- ---------------------------------------------------------------------------
-- Broadcast messages
-- ---------------------------------------------------------------------------

create table if not exists public.broadcast_messages (
  id uuid primary key default gen_random_uuid(),
  sender_id uuid not null references auth.users(id) on delete restrict,
  sender_role text not null check (sender_role in ('admin', 'moderator')),
  title text not null check (length(trim(title)) between 3 and 120),
  body text not null check (length(trim(body)) between 1 and 2000),
  audience text not null check (audience in ('all', 'admin', 'moderator', 'user')),
  created_at timestamptz not null default now()
);
create index if not exists broadcast_messages_created_idx
  on public.broadcast_messages(created_at desc);

create table if not exists public.broadcast_reads (
  message_id uuid not null references public.broadcast_messages(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  read_at timestamptz not null default now(),
  primary key (message_id, user_id)
);
create index if not exists broadcast_reads_user_idx on public.broadcast_reads(user_id);

alter table public.broadcast_messages enable row level security;
alter table public.broadcast_reads enable row level security;
revoke all on public.broadcast_messages, public.broadcast_reads from public, anon, authenticated;
-- RLS enabled as defense in depth. Clients only use the security-definer RPCs below.

create or replace function public.can_send_broadcast()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select public.is_owner() or exists (
    select 1 from public.moderator_permissions p
    where p.moderator_id = (select auth.uid())
  );
$$;
revoke all on function public.can_send_broadcast() from public, anon, authenticated;

create or replace function public.can_receive_broadcast(p_audience text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_owner boolean;
  v_is_mod boolean;
  v_has_perm boolean;
  v_app boolean;
begin
  if v_uid is null then
    return false;
  end if;
  v_owner := public.is_owner();
  v_is_mod := v_owner or exists (
    select 1 from public.user_roles r
    where r.user_id = v_uid and r.role = 'moderator'
  );
  v_has_perm := exists (
    select 1 from public.moderator_permissions p
    where p.moderator_id = v_uid
  );
  v_app := public.is_iub_user() or v_owner or v_is_mod or v_has_perm;
  if not v_app then
    return false;
  end if;
  return case p_audience
    when 'all' then true
    when 'admin' then v_owner
    when 'moderator' then v_is_mod
    when 'user' then public.is_iub_user() and not v_is_mod and not v_has_perm
    else false
  end;
end;
$$;
revoke all on function public.can_receive_broadcast(text) from public, anon, authenticated;

create or replace function public.send_broadcast(
  p_title text,
  p_body text,
  p_audience text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_audience text := lower(trim(coalesce(p_audience, '')));
  v_role text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if not public.can_send_broadcast() then
    raise exception 'Not authorized';
  end if;
  if v_audience not in ('all', 'admin', 'moderator', 'user') then
    raise exception 'Invalid audience';
  end if;
  if length(v_title) < 3 or length(v_title) > 120 then
    raise exception 'Invalid broadcast title';
  end if;
  if length(v_body) < 1 or length(v_body) > 2000 then
    raise exception 'Invalid broadcast message';
  end if;

  v_role := case when public.is_owner() then 'admin' else 'moderator' end;

  insert into public.broadcast_messages (sender_id, sender_role, title, body, audience)
  values (v_uid, v_role, v_title, v_body, v_audience)
  returning id into v_id;

  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'broadcast.send', 'broadcast', v_id,
    jsonb_build_object('audience', v_audience, 'sender_role', v_role)
  );

  return v_id;
end;
$$;
revoke all on function public.send_broadcast(text, text, text) from public, anon;
grant execute on function public.send_broadcast(text, text, text) to authenticated;

create or replace function public.list_my_broadcasts(p_limit integer default 50)
returns table (
  id uuid,
  title text,
  body text,
  audience text,
  sender_role text,
  created_at timestamptz,
  read_at timestamptz,
  is_read boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 50), 1), 100);
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  return query
    select
      m.id,
      m.title,
      m.body,
      m.audience,
      m.sender_role,
      m.created_at,
      br.read_at,
      br.read_at is not null as is_read
    from public.broadcast_messages m
    left join public.broadcast_reads br
      on br.message_id = m.id and br.user_id = v_uid
    where public.can_receive_broadcast(m.audience)
    order by m.created_at desc
    limit v_limit;
end;
$$;
revoke all on function public.list_my_broadcasts(integer) from public, anon;
grant execute on function public.list_my_broadcasts(integer) to authenticated;

create or replace function public.list_sent_broadcasts(p_limit integer default 25)
returns table (
  id uuid,
  title text,
  body text,
  audience text,
  sender_role text,
  created_at timestamptz,
  read_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if not public.can_send_broadcast() then
    raise exception 'Not authorized';
  end if;
  return query
    select
      m.id,
      m.title,
      m.body,
      m.audience,
      m.sender_role,
      m.created_at,
      (select count(*) from public.broadcast_reads br where br.message_id = m.id) as read_count
    from public.broadcast_messages m
    where m.sender_id = v_uid
    order by m.created_at desc
    limit v_limit;
end;
$$;
revoke all on function public.list_sent_broadcasts(integer) from public, anon;
grant execute on function public.list_sent_broadcasts(integer) to authenticated;

create or replace function public.mark_broadcast_read(p_message_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_audience text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  select m.audience into v_audience
  from public.broadcast_messages m
  where m.id = p_message_id;
  if v_audience is null or not public.can_receive_broadcast(v_audience) then
    raise exception 'Broadcast not found';
  end if;
  insert into public.broadcast_reads (message_id, user_id)
  values (p_message_id, v_uid)
  on conflict (message_id, user_id) do nothing;
end;
$$;
revoke all on function public.mark_broadcast_read(uuid) from public, anon;
grant execute on function public.mark_broadcast_read(uuid) to authenticated;
