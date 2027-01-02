-- IUB Genex community backend:
-- 1. Separate Temporary Posts from permanent Ideas and expire temporary posts
--    after 7 days.
-- 2. Allow Temporary Posts to include only a verified @iub.edu.bd email as
--    contact information; all other contact details remain blocked.
-- 3. Let authors edit their own community posts/comments with automatic
--    IUB-Genex AI screening and moderation routing for flagged edits.
-- 4. Let task-access moderators/admins delete any post and notify its author.
-- 5. Add the pinned IUB-Genex AI reply to public posts and make ordinary
--    public posts/comments anonymous while keeping moderation attribution.

-- ---------------------------------------------------------------------------
-- Temporary post expiry (7 days)
-- ---------------------------------------------------------------------------

alter table public.ideas
  add column if not exists expires_at timestamptz;

update public.ideas
set expires_at = created_at + interval '7 days'
where category in ('project_mates', 'faculty_review', 'course_suggestion')
  and expires_at is null;

create index if not exists ideas_temporary_expiry_idx
  on public.ideas(expires_at)
  where category in ('project_mates', 'faculty_review', 'course_suggestion');

create or replace function private.set_temporary_post_expiry()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.category in ('project_mates', 'faculty_review', 'course_suggestion') then
    if tg_op = 'INSERT' and new.expires_at is null then
      new.expires_at := coalesce(new.created_at, now()) + interval '7 days';
    end if;
    if new.expires_at is null then
      new.expires_at := now() + interval '7 days';
    end if;
  else
    new.expires_at := null;
  end if;
  return new;
end;
$$;
revoke all on function private.set_temporary_post_expiry()
  from public, anon, authenticated;

drop trigger if exists ideas_set_temporary_post_expiry on public.ideas;
create trigger ideas_set_temporary_post_expiry
before insert or update of category on public.ideas
for each row
execute function private.set_temporary_post_expiry();

-- ---------------------------------------------------------------------------
-- Temporary contact rule: only @iub.edu.bd email is allowed
-- ---------------------------------------------------------------------------

create or replace function private.has_temporary_post_contact_info(p_text text)
returns boolean
language plpgsql
immutable
security invoker
set search_path = ''
as $$
declare
  v_text text := coalesce(p_text, '');
  v_email text;
  v_clean text;
begin
  for v_email in
    select m[1]
    from regexp_matches(
      v_text,
      '([a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,})',
      'gi'
    ) as m
  loop
    if lower(v_email) !~ '^[a-z0-9._%+-]+@iub\.edu\.bd$' then
      return true;
    end if;
  end loop;

  v_clean := regexp_replace(
    v_text,
    '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}',
    ' ',
    'gi'
  );

  return v_clean ~* '(https?://|www\.)'
    or v_clean ~* '(\+?[0-9][0-9 ()-]{7,}[0-9])'
    or v_clean ~* '@[a-z0-9_][a-z0-9_.]{1,}'
    or v_clean ~* '(whatsapp|telegram|signal|wechat|facebook|instagram|discord|snapchat)';
end;
$$;
revoke all on function private.has_temporary_post_contact_info(text)
  from public, anon, authenticated;

-- Backwards-compatible alias for earlier migrations/code paths.
create or replace function private.has_project_mate_contact_info(p_text text)
returns boolean
language sql
immutable
security invoker
set search_path = ''
as $$
  select private.has_temporary_post_contact_info(p_text);
$$;
revoke all on function private.has_project_mate_contact_info(text)
  from public, anon, authenticated;

create or replace function public.enforce_project_mates_no_contact_details()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_category text;
  v_text text;
begin
  if tg_table_name = 'ideas' then
    v_category := new.category;
    v_text := coalesce(new.title, '') || E'\n' || coalesce(new.body, '');
  else
    select i.category into v_category
    from public.ideas i
    where i.id = new.idea_id;
    v_text := coalesce(new.body, '');
  end if;

  if v_category in ('project_mates', 'faculty_review', 'course_suggestion')
     and private.has_temporary_post_contact_info(v_text) then
    raise exception 'Temporary posts and comments may only include an @iub.edu.bd email as contact info. Do not include other emails, phone numbers, links, or contact handles.';
  end if;

  return new;
end;
$$;
revoke all on function public.enforce_project_mates_no_contact_details()
  from public, anon, authenticated;

drop trigger if exists ideas_project_mates_no_contact_details
  on public.ideas;
create trigger ideas_project_mates_no_contact_details
before insert or update of title, body, category on public.ideas
for each row
execute function public.enforce_project_mates_no_contact_details();

drop trigger if exists idea_comments_project_mates_no_contact_details
  on public.idea_comments;
create trigger idea_comments_project_mates_no_contact_details
before insert or update of body, idea_id on public.idea_comments
for each row
execute function public.enforce_project_mates_no_contact_details();

-- ---------------------------------------------------------------------------
-- Per-user account notifications (used for staff post removals)
-- ---------------------------------------------------------------------------

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  title text not null check (length(trim(title)) between 3 and 160),
  body text not null check (length(trim(body)) between 1 and 2000),
  kind text not null default 'moderation'
    check (kind in ('moderation', 'system')),
  created_at timestamptz not null default now(),
  read_at timestamptz
);
create index if not exists user_notifications_user_created_idx
  on public.user_notifications(user_id, created_at desc);

alter table public.user_notifications enable row level security;
revoke all on public.user_notifications from public, anon, authenticated;
-- No direct table grants or policies: clients use the security-definer RPCs.

create or replace function public.list_my_notifications(p_limit integer default 50)
returns table (
  id uuid,
  title text,
  body text,
  kind text,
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
      n.id,
      n.title,
      n.body,
      n.kind,
      n.created_at,
      n.read_at,
      n.read_at is not null as is_read
    from public.user_notifications n
    where n.user_id = v_uid
    order by n.created_at desc
    limit v_limit;
end;
$$;
revoke all on function public.list_my_notifications(integer) from public, anon;
grant execute on function public.list_my_notifications(integer) to authenticated;

create or replace function public.mark_notification_read(p_notification_id uuid)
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
  update public.user_notifications n
  set read_at = coalesce(n.read_at, now())
  where n.id = p_notification_id and n.user_id = v_uid;
  if not found then
    raise exception 'Notification not found';
  end if;
end;
$$;
revoke all on function public.mark_notification_read(uuid) from public, anon;
grant execute on function public.mark_notification_read(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Safe views: Ideas and Temporary Posts are separate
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
    else 'Anonymous'
  end as author_display_name,
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count,
  (i.author_id = (select auth.uid())) as is_own,
  i.expires_at
from public.ideas i
join public.profiles p on p.id = i.author_id
where (public.is_iub_user() or public.has_staff_access())
  and i.category not in ('project_mates', 'faculty_review', 'course_suggestion')
  and i.status in ('accepted','in_progress','implemented');

create or replace view public.public_temporary_posts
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
    else 'Anonymous'
  end as author_display_name,
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count,
  (i.author_id = (select auth.uid())) as is_own,
  coalesce(i.expires_at, i.created_at + interval '7 days') as expires_at
from public.ideas i
join public.profiles p on p.id = i.author_id
where (public.is_iub_user() or public.has_staff_access())
  and i.category in ('project_mates', 'faculty_review', 'course_suggestion')
  and i.status in ('accepted','in_progress','implemented')
  and coalesce(i.expires_at, i.created_at + interval '7 days') > now();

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
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count,
  i.expires_at
from public.ideas i
where (public.is_iub_user() or public.has_staff_access())
  and i.author_id = (select auth.uid())
  and i.category not in ('project_mates', 'faculty_review', 'course_suggestion');

create or replace view public.my_temporary_posts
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
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count,
  coalesce(i.expires_at, i.created_at + interval '7 days') as expires_at
from public.ideas i
where (public.is_iub_user() or public.has_staff_access())
  and i.author_id = (select auth.uid())
  and i.category in ('project_mates', 'faculty_review', 'course_suggestion')
  and coalesce(i.expires_at, i.created_at + interval '7 days') > now();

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
  coalesce(i.automod_flags, '{}'::text[]) as automod_flags,
  i.expires_at
from public.ideas i
join public.profiles p on p.id = i.author_id
where public.is_owner()
  or public.has_permission('ideas.review')
  or public.has_permission('ideas.moderate');

-- Public comments for permanent Ideas, including the pinned synthetic AI reply.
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
    else 'Anonymous'
  end as author_display_name,
  c.is_pinned,
  (c.author_id = (select auth.uid())) as is_own,
  false as is_ai_reply
from public.idea_comments c
join public.profiles p on p.id = c.author_id
join public.ideas i on i.id = c.idea_id
where (public.is_iub_user() or public.has_staff_access())
  and i.category not in ('project_mates', 'faculty_review', 'course_suggestion')
  and c.status = 'published'
  and i.status in ('accepted','in_progress','implemented')
union all
select
  md5(i.id::text || ':iub-genex-ai')::uuid as id,
  i.id as idea_id,
  'IUB-Genex AI checked this post with automated screening. AI can make mistakes; a human moderator reviews flagged content.'::text as body,
  coalesce(i.published_at, i.created_at) as created_at,
  'IUB-Genex AI'::text as author_display_name,
  true as is_pinned,
  false as is_own,
  true as is_ai_reply
from public.ideas i
where (public.is_iub_user() or public.has_staff_access())
  and i.category not in ('project_mates', 'faculty_review', 'course_suggestion')
  and i.status in ('accepted','in_progress','implemented');

-- Public comments for Temporary Posts, including the pinned synthetic AI reply.
create or replace view public.public_temporary_post_comments
with (security_invoker = false, security_barrier = true) as
select
  c.id,
  c.idea_id,
  c.body,
  c.created_at,
  case c.portal_role
    when 'admin' then coalesce(p.display_name, 'Admin') || ' (admin)'
    when 'moderator' then 'Moderator'
    else 'Anonymous'
  end as author_display_name,
  c.is_pinned,
  (c.author_id = (select auth.uid())) as is_own,
  false as is_ai_reply
from public.idea_comments c
join public.profiles p on p.id = c.author_id
join public.ideas i on i.id = c.idea_id
where (public.is_iub_user() or public.has_staff_access())
  and i.category in ('project_mates', 'faculty_review', 'course_suggestion')
  and coalesce(i.expires_at, i.created_at + interval '7 days') > now()
  and c.status = 'published'
  and i.status in ('accepted','in_progress','implemented')
union all
select
  md5(i.id::text || ':iub-genex-ai')::uuid as id,
  i.id as idea_id,
  'IUB-Genex AI checked this temporary post with automated screening. AI can make mistakes; a human moderator reviews flagged content.'::text as body,
  coalesce(i.published_at, i.created_at) as created_at,
  'IUB-Genex AI'::text as author_display_name,
  true as is_pinned,
  false as is_own,
  true as is_ai_reply
from public.ideas i
where (public.is_iub_user() or public.has_staff_access())
  and i.category in ('project_mates', 'faculty_review', 'course_suggestion')
  and coalesce(i.expires_at, i.created_at + interval '7 days') > now()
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
join public.ideas i on i.id = c.idea_id
where (public.is_iub_user() or public.has_staff_access())
  and i.category not in ('project_mates', 'faculty_review', 'course_suggestion')
  and c.author_id = (select auth.uid());

create or replace view public.my_temporary_post_comments
with (security_invoker = false, security_barrier = true) as
select
  c.id,
  c.idea_id,
  c.body,
  c.status,
  c.created_at
from public.idea_comments c
join public.ideas i on i.id = c.idea_id
where (public.is_iub_user() or public.has_staff_access())
  and i.category in ('project_mates', 'faculty_review', 'course_suggestion')
  and coalesce(i.expires_at, i.created_at + interval '7 days') > now()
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
  c.is_pinned,
  i.category as post_category
from public.idea_comments c
join public.profiles p on p.id = c.author_id
join public.ideas i on i.id = c.idea_id
where public.is_owner()
  or public.has_permission('ideas.moderate');

revoke all on public.public_ideas, public.public_temporary_posts,
  public.my_ideas, public.my_temporary_posts, public.moderator_ideas,
  public.public_idea_comments, public.public_temporary_post_comments,
  public.my_idea_comments, public.my_temporary_post_comments,
  public.moderator_idea_comments
  from public, anon;

grant select on public.public_ideas, public.public_temporary_posts,
  public.my_ideas, public.my_temporary_posts, public.moderator_ideas,
  public.public_idea_comments, public.public_temporary_post_comments,
  public.my_idea_comments, public.my_temporary_post_comments,
  public.moderator_idea_comments
  to authenticated;

-- ---------------------------------------------------------------------------
-- Submission RPCs: separate categories, screening and expiry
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
  if v_category in ('project_mates', 'faculty_review', 'course_suggestion') then
    raise exception 'Invalid category';
  end if;
  if (
    select count(*) from public.ideas i
    where i.author_id = v_uid
      and i.category not in ('project_mates', 'faculty_review', 'course_suggestion')
      and i.created_at > now() - interval '24 hours'
  ) >= 5 then
    raise exception 'You have submitted too many ideas today. Please try again later.';
  end if;

  v_flags := private.bot_moderation_flags(v_title || E'\n' || v_body);
  if exists (
    select 1 from public.ideas i
    where i.author_id = v_uid
      and i.category not in ('project_mates', 'faculty_review', 'course_suggestion')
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
      'IUB-Genex AI screening flagged a submitted idea for moderation.',
      v_uid,
      jsonb_build_object('target_type', 'idea', 'target_id', v_id, 'flags', to_jsonb(v_flags))
    );
  end if;

  return v_id;
end;
$$;
revoke all on function public.submit_idea(text, text, text) from public, anon;
grant execute on function public.submit_idea(text, text, text) to authenticated;

create or replace function public.submit_temporary_post(
  p_title text,
  p_body text,
  p_category text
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
  v_category text := trim(coalesce(p_category, ''));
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
  if v_category not in ('project_mates', 'faculty_review', 'course_suggestion') then
    raise exception 'Invalid category';
  end if;
  if length(v_title) < 8 or length(v_title) > 160 then
    raise exception 'Invalid title';
  end if;
  if length(v_body) < 20 or length(v_body) > 10000 then
    raise exception 'Invalid temporary post description';
  end if;
  if private.has_temporary_post_contact_info(v_title || E'\n' || v_body) then
    raise exception 'Temporary posts and comments may only include an @iub.edu.bd email as contact info. Do not include other emails, phone numbers, links, or contact handles.';
  end if;
  if (
    select count(*) from public.ideas i
    where i.author_id = v_uid
      and i.category in ('project_mates', 'faculty_review', 'course_suggestion')
      and i.created_at > now() - interval '24 hours'
  ) >= 10 then
    raise exception 'You have submitted too many temporary posts today. Please try again later.';
  end if;

  v_flags := private.bot_moderation_flags(v_title || E'\n' || v_body);
  -- An @iub.edu.bd email is explicitly allowed in Temporary Posts.
  v_flags := array_remove(
    array_remove(v_flags, 'email_address'),
    'phone_number'
  );
  if exists (
    select 1 from public.ideas i
    where i.author_id = v_uid
      and i.category in ('project_mates', 'faculty_review', 'course_suggestion')
      and lower(i.title) = lower(v_title)
      and i.created_at > now() - interval '7 days'
  ) then
    v_flags := array_append(v_flags, 'duplicate');
  end if;

  insert into public.ideas (
    author_id, title, body, category, status, automod_flags, expires_at
  )
  values (
    v_uid, v_title, v_body, v_category, 'pending', v_flags,
    now() + interval '7 days'
  )
  returning id into v_id;

  if cardinality(v_flags) > 0 then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'IUB-Genex AI screening flagged a submitted temporary post for moderation.',
      v_uid,
      jsonb_build_object('target_type', 'temporary_post', 'target_id', v_id, 'flags', to_jsonb(v_flags))
    );
  end if;

  return v_id;
end;
$$;
revoke all on function public.submit_temporary_post(text, text, text) from public, anon;
grant execute on function public.submit_temporary_post(text, text, text) to authenticated;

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
  v_category text;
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

  select i.category into v_category
  from public.ideas i
  where i.id = p_idea_id;
  if v_category is null then
    raise exception 'Idea is not open for comments';
  end if;
  if v_category in ('project_mates', 'faculty_review', 'course_suggestion') then
    if not exists (
      select 1 from public.ideas i
      where i.id = p_idea_id
        and i.status in ('accepted','in_progress','implemented')
        and coalesce(i.expires_at, i.created_at + interval '7 days') > now()
    ) then
      raise exception 'Idea is not open for comments';
    end if;
    if private.has_temporary_post_contact_info(v_body) then
      raise exception 'Temporary posts and comments may only include an @iub.edu.bd email as contact info. Do not include other emails, phone numbers, links, or contact handles.';
    end if;
  else
    if not exists (
      select 1 from public.ideas i
      where i.id = p_idea_id
        and i.status in ('accepted','in_progress','implemented')
    ) then
      raise exception 'Idea is not open for comments';
    end if;
  end if;

  if (
    select count(*) from public.idea_comments c
    where c.author_id = v_uid and c.created_at > now() - interval '24 hours'
  ) >= 30 then
    raise exception 'You have posted too many comments today. Please try again later.';
  end if;

  v_flags := private.bot_moderation_flags(v_body);
  if v_category in ('project_mates', 'faculty_review', 'course_suggestion') then
    v_flags := array_remove(
      array_remove(v_flags, 'email_address'),
      'phone_number'
    );
  end if;

  insert into public.idea_comments (idea_id, author_id, body, status, automod_flags)
  values (p_idea_id, v_uid, v_body, 'pending', v_flags)
  returning id into v_id;

  if cardinality(v_flags) > 0 then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'IUB-Genex AI screening flagged a submitted comment for moderation.',
      v_uid,
      jsonb_build_object('target_type', 'comment', 'target_id', v_id, 'flags', to_jsonb(v_flags))
    );
  end if;

  return v_id;
end;
$$;
revoke all on function public.submit_idea_comment(uuid, text) from public, anon;
grant execute on function public.submit_idea_comment(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Author editing RPCs with automatic screening
-- ---------------------------------------------------------------------------

create or replace function public.edit_my_idea(
  p_idea_id uuid,
  p_title text,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_title text := trim(coalesce(p_title, ''));
  v_body text := trim(coalesce(p_body, ''));
  v_author_id uuid;
  v_category text;
  v_current_status text;
  v_expires_at timestamptz;
  v_created_at timestamptz;
  v_flags text[];
  v_status text;
  v_flagged boolean;
  v_published_at timestamptz;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot edit community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;

  select i.author_id, i.category, i.status, i.expires_at, i.created_at
  into v_author_id, v_category, v_current_status, v_expires_at, v_created_at
  from public.ideas i
  where i.id = p_idea_id
  for update;
  if v_author_id is null or v_author_id <> v_uid then
    raise exception 'Post not found';
  end if;
  if v_current_status in ('rejected', 'archived') then
    raise exception 'This post can no longer be edited.';
  end if;
  if v_category in ('project_mates', 'faculty_review', 'course_suggestion')
     and coalesce(v_expires_at, v_created_at + interval '7 days') <= now() then
    raise exception 'Temporary post has expired.';
  end if;

  if length(v_title) < 8 or length(v_title) > 160 then
    raise exception 'Invalid title';
  end if;
  if length(v_body) < 20 or length(v_body) > 10000 then
    raise exception 'Invalid idea description';
  end if;

  if v_category in ('project_mates', 'faculty_review', 'course_suggestion') then
    if private.has_temporary_post_contact_info(v_title || E'\n' || v_body) then
      raise exception 'Temporary posts and comments may only include an @iub.edu.bd email as contact info. Do not include other emails, phone numbers, links, or contact handles.';
    end if;
  end if;

  v_flags := private.bot_moderation_flags(v_title || E'\n' || v_body);
  if v_category in ('project_mates', 'faculty_review', 'course_suggestion') then
    v_flags := array_remove(
      array_remove(v_flags, 'email_address'),
      'phone_number'
    );
  end if;
  v_flagged := cardinality(v_flags) > 0;
  v_status := case
    when v_flagged then 'pending'
    when v_current_status in ('accepted', 'in_progress', 'implemented')
      then v_current_status
    else 'accepted'
  end;

  update public.ideas i
  set title = v_title,
      body = v_body,
      status = v_status,
      published_at = case
        when v_flagged then null
        else coalesce(i.published_at, now())
      end,
      reviewed_by = null,
      reviewed_at = null,
      automod_flags = v_flags,
      updated_at = now()
  where i.id = p_idea_id
  returning i.published_at into v_published_at;

  if v_flagged then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'IUB-Genex AI screening flagged an edited post for moderation.',
      v_uid,
      jsonb_build_object(
        'target_type', case
          when v_category in ('project_mates', 'faculty_review', 'course_suggestion')
            then 'temporary_post'
          else 'idea'
        end,
        'target_id', p_idea_id,
        'flags', to_jsonb(v_flags),
        'edited', true
      )
    );
  end if;

  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'idea.edit', 'idea', p_idea_id,
    jsonb_build_object('flagged', v_flagged, 'status', v_status)
  );

  return jsonb_build_object(
    'id', p_idea_id,
    'status', v_status,
    'flagged', v_flagged,
    'published_at', v_published_at
  );
end;
$$;
revoke all on function public.edit_my_idea(uuid, text, text) from public, anon;
grant execute on function public.edit_my_idea(uuid, text, text) to authenticated;

create or replace function public.edit_my_idea_comment(
  p_comment_id uuid,
  p_body text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_body text := trim(coalesce(p_body, ''));
  v_author_id uuid;
  v_idea_id uuid;
  v_category text;
  v_current_status text;
  v_flags text[];
  v_status text;
  v_flagged boolean;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot edit community content';
  end if;
  if not public.is_iub_user() then
    raise exception 'Authentication required';
  end if;

  select c.author_id, c.idea_id, c.status, i.category
  into v_author_id, v_idea_id, v_current_status, v_category
  from public.idea_comments c
  join public.ideas i on i.id = c.idea_id
  where c.id = p_comment_id
  for update of c;
  if v_author_id is null or v_author_id <> v_uid then
    raise exception 'Comment not found';
  end if;
  if v_current_status = 'hidden' then
    raise exception 'This comment can no longer be edited.';
  end if;

  if v_category in ('project_mates', 'faculty_review', 'course_suggestion') then
    if not exists (
      select 1 from public.ideas i
      where i.id = v_idea_id
        and i.status in ('accepted','in_progress','implemented')
        and coalesce(i.expires_at, i.created_at + interval '7 days') > now()
    ) then
      raise exception 'Idea is not open for comments';
    end if;
    if private.has_temporary_post_contact_info(v_body) then
      raise exception 'Temporary posts and comments may only include an @iub.edu.bd email as contact info. Do not include other emails, phone numbers, links, or contact handles.';
    end if;
  else
    if not exists (
      select 1 from public.ideas i
      where i.id = v_idea_id
        and i.status in ('accepted','in_progress','implemented')
    ) then
      raise exception 'Idea is not open for comments';
    end if;
  end if;

  if length(v_body) < 1 or length(v_body) > 3000 then
    raise exception 'Invalid comment';
  end if;

  v_flags := private.bot_moderation_flags(v_body);
  if v_category in ('project_mates', 'faculty_review', 'course_suggestion') then
    v_flags := array_remove(
      array_remove(v_flags, 'email_address'),
      'phone_number'
    );
  end if;
  v_flagged := cardinality(v_flags) > 0;
  v_status := case when v_flagged then 'pending' else 'published' end;

  update public.idea_comments c
  set body = v_body,
      status = v_status,
      automod_flags = v_flags,
      updated_at = now()
  where c.id = p_comment_id;

  if v_flagged then
    insert into public.system_events (severity, source, event_code, message, actor_id, metadata)
    values (
      'warning', 'automod', 'content.flagged',
      'IUB-Genex AI screening flagged an edited comment for moderation.',
      v_uid,
      jsonb_build_object('target_type', 'comment', 'target_id', p_comment_id, 'flags', to_jsonb(v_flags), 'edited', true)
    );
  end if;

  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'comment.edit', 'comment', p_comment_id,
    jsonb_build_object('flagged', v_flagged, 'status', v_status)
  );

  return jsonb_build_object(
    'id', p_comment_id,
    'status', v_status,
    'flagged', v_flagged
  );
end;
$$;
revoke all on function public.edit_my_idea_comment(uuid, text) from public, anon;
grant execute on function public.edit_my_idea_comment(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Staff post deletion with author notification
-- ---------------------------------------------------------------------------

create or replace function public.staff_delete_idea(
  p_idea_id uuid,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_author_id uuid;
  v_title text;
  v_category text;
  v_status text;
  v_reason text := left(trim(coalesce(p_reason, '')), 500);
  v_kind text;
  v_body text;
begin
  if v_uid is null then
    raise exception 'Authentication required';
  end if;
  if not (public.is_owner() or public.has_permission('ideas.moderate')) then
    raise exception 'Not authorized';
  end if;

  select i.author_id, i.title, i.category, i.status
  into v_author_id, v_title, v_category, v_status
  from public.ideas i
  where i.id = p_idea_id
  for update;
  if v_author_id is null then
    raise exception 'Post not found';
  end if;

  v_kind := case
    when v_category in ('project_mates', 'faculty_review', 'course_suggestion')
      then 'temporary post'
    else 'idea'
  end;
  v_body := 'Your ' || v_kind || ' "' || left(v_title, 120) ||
    '" was removed by a moderator.';
  if v_reason <> '' then
    v_body := v_body || E'\nReason: ' || v_reason;
  end if;

  insert into public.user_notifications (user_id, title, body, kind)
  values (v_author_id, 'Your post was removed', v_body, 'moderation');

  delete from public.ideas i where i.id = p_idea_id;

  insert into public.moderation_actions (
    actor_id, target_type, target_id, action, reason, before_data, after_data
  ) values (
    v_uid, 'idea', p_idea_id, 'delete', nullif(v_reason, ''),
    jsonb_build_object('title', v_title, 'category', v_category, 'status', v_status),
    jsonb_build_object('deleted', true)
  );

  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'idea.staff_delete', 'idea', p_idea_id,
    jsonb_build_object('reason', nullif(v_reason, ''), 'notified_author', true)
  );
end;
$$;
revoke all on function public.staff_delete_idea(uuid, text) from public, anon;
grant execute on function public.staff_delete_idea(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Lightweight on-demand cleanup of expired Temporary Posts
-- ---------------------------------------------------------------------------

create or replace function public.purge_expired_temporary_posts(
  p_limit integer default 100
)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 500);
  v_deleted integer := 0;
begin
  if (select auth.uid()) is null then
    raise exception 'Authentication required';
  end if;
  if not (public.is_iub_user() or public.has_staff_access()) then
    raise exception 'Authentication required';
  end if;

  delete from public.ideas i
  where i.id in (
    select expired.id
    from public.ideas expired
    where expired.category in ('project_mates', 'faculty_review', 'course_suggestion')
      and coalesce(expired.expires_at, expired.created_at + interval '7 days') <= now()
    order by coalesce(expired.expires_at, expired.created_at + interval '7 days') asc
    limit v_limit
    for update skip locked
  );
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;
revoke all on function public.purge_expired_temporary_posts(integer) from public, anon;
grant execute on function public.purge_expired_temporary_posts(integer) to authenticated;

-- ---------------------------------------------------------------------------
-- Keep voting and portal posting on permanent Ideas only
-- ---------------------------------------------------------------------------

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
    where i.id = p_idea_id
      and i.category not in ('project_mates', 'faculty_review', 'course_suggestion')
      and i.status in ('accepted','in_progress','implemented')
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
  if v_category in ('project_mates', 'faculty_review', 'course_suggestion') then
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
      'IUB-Genex AI screening routed a portal idea to moderation.',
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
    select 1 from public.ideas i
    where i.id = p_idea_id
      and i.category not in ('project_mates', 'faculty_review', 'course_suggestion')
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
      'IUB-Genex AI screening routed a portal comment to moderation.',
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
