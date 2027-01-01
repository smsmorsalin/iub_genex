-- IUB Genex community backend: portal-authored ideas and comments.
-- Posts created from the admin portal are attributed as "<display name> (admin)".
-- Posts created from the moderator portal are attributed only as "Moderator"
-- without exposing the moderator's display name. Normal community posts keep
-- using the author's profile display name. Attribution is stored in a
-- server-controlled column set only by the portal RPCs below.

alter table public.ideas
  add column if not exists portal_role text
  check (portal_role is null or portal_role in ('admin', 'moderator'));

alter table public.idea_comments
  add column if not exists portal_role text
  check (portal_role is null or portal_role in ('admin', 'moderator'));

-- ---------------------------------------------------------------------------
-- Safe views with portal-aware author labels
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
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count
from public.ideas i
join public.profiles p on p.id = i.author_id
where public.is_iub_user()
  and i.status in ('accepted','in_progress','implemented');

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
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count
from public.ideas i
join public.profiles p on p.id = i.author_id
where (public.is_iub_user() or public.is_owner())
  and (
    public.is_owner()
    or public.has_permission('ideas.review')
    or public.has_permission('ideas.moderate')
  );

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
  end as author_display_name
from public.idea_comments c
join public.profiles p on p.id = c.author_id
join public.ideas i on i.id = c.idea_id
where public.is_iub_user()
  and c.status = 'published'
  and i.status in ('accepted','in_progress','implemented');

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
  end as author_display_name
from public.idea_comments c
join public.profiles p on p.id = c.author_id
where (public.is_iub_user() or public.is_owner())
  and (public.is_owner() or public.has_permission('ideas.moderate'));

-- ---------------------------------------------------------------------------
-- Portal posting RPCs (server decides the attribution role)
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

  insert into public.ideas (
    author_id, title, body, category, status, published_at,
    reviewed_by, reviewed_at, portal_role
  ) values (
    v_uid, v_title, v_body, v_category, 'accepted', now(),
    v_uid, now(), v_portal_role
  )
  returning id into v_id;

  insert into public.admin_activity_logs (
    actor_id, action, target_type, target_id, metadata
  ) values (
    v_uid, 'portal.post_idea', 'idea', v_id,
    jsonb_build_object('portal_role', v_portal_role)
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

  insert into public.idea_comments (
    idea_id, author_id, body, status, portal_role
  ) values (
    p_idea_id, v_uid, v_body, 'published', v_portal_role
  )
  returning id into v_id;

  insert into public.admin_activity_logs (
    actor_id, action, target_type, target_id, metadata
  ) values (
    v_uid, 'portal.post_idea_comment', 'idea_comment', v_id,
    jsonb_build_object('idea_id', p_idea_id, 'portal_role', v_portal_role)
  );
  return v_id;
end;
$$;
revoke all on function public.portal_post_idea_comment(uuid, text) from public, anon;
grant execute on function public.portal_post_idea_comment(uuid, text) to authenticated;
