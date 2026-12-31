-- IUB Genex community backend: RPC functions for sensitive writes.
-- All identity, role, status, timestamp and audit values are derived from auth.uid()
-- and trusted database state. Clients never send author IDs, roles, or moderation flags.

-- ---------------------------------------------------------------------------
-- Access summary
-- ---------------------------------------------------------------------------

create or replace function public.get_my_access()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select jsonb_build_object(
    'is_iub_user', public.is_iub_user(),
    'is_owner', public.is_owner(),
    'is_moderator', public.is_moderator(),
    'roles', coalesce((
      select jsonb_agg(r.role order by r.role)
      from public.user_roles r
      where r.user_id = (select auth.uid())
    ), '[]'::jsonb),
    'permissions', coalesce((
      select jsonb_agg(p.permission order by p.permission)
      from public.moderator_permissions p
      where p.moderator_id = (select auth.uid())
    ), '[]'::jsonb)
  );
$$;
revoke all on function public.get_my_access() from public, anon;
grant execute on function public.get_my_access() to authenticated;

-- ---------------------------------------------------------------------------
-- Ideas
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
begin
  if v_uid is null or not public.is_iub_user() then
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

  insert into public.ideas (author_id, title, body, category, status)
  values (v_uid, v_title, v_body, v_category, 'pending')
  returning id into v_id;

  return v_id;
end;
$$;
revoke all on function public.submit_idea(text, text, text) from public, anon;
grant execute on function public.submit_idea(text, text, text) to authenticated;

create or replace function public.moderate_idea(
  p_idea_id uuid,
  p_new_status text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status text;
  v_uid uuid := (select auth.uid());
  v_reason text := left(trim(coalesce(p_reason, '')), 1000);
begin
  if not (public.is_owner() or public.has_permission('ideas.moderate')) then
    raise exception 'Not authorized';
  end if;
  if p_new_status is null or p_new_status not in (
    'pending','under_review','accepted','in_progress','implemented','rejected','archived'
  ) then
    raise exception 'Invalid idea status';
  end if;

  select i.status into v_old_status
  from public.ideas i
  where i.id = p_idea_id
  for update;
  if not found then
    raise exception 'Idea not found';
  end if;

  if not (
    (v_old_status = 'pending' and p_new_status in ('under_review','accepted','rejected'))
    or (v_old_status = 'under_review' and p_new_status in ('accepted','rejected','pending'))
    or (v_old_status = 'accepted' and p_new_status in ('in_progress','archived'))
    or (v_old_status = 'in_progress' and p_new_status in ('implemented','archived'))
    or (v_old_status = 'implemented' and p_new_status = 'archived')
    or (v_old_status = 'rejected' and p_new_status = 'pending' and public.is_owner())
  ) then
    raise exception 'Invalid status transition';
  end if;

  update public.ideas
  set status = p_new_status,
      reviewed_by = v_uid,
      reviewed_at = now(),
      published_at = case
        when p_new_status in ('accepted','in_progress','implemented')
          then coalesce(published_at, now())
        else published_at
      end,
      updated_at = now()
  where id = p_idea_id;

  insert into public.moderation_actions (
    actor_id, target_type, target_id, action, reason, before_data, after_data
  ) values (
    v_uid, 'idea', p_idea_id, 'status_change', nullif(v_reason, ''),
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', p_new_status)
  );
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'idea.moderate', 'idea', p_idea_id,
    jsonb_build_object('from', v_old_status, 'to', p_new_status, 'reason', nullif(v_reason, ''))
  );
end;
$$;
revoke all on function public.moderate_idea(uuid, text, text) from public, anon;
grant execute on function public.moderate_idea(uuid, text, text) to authenticated;

create or replace function public.set_idea_pinned(
  p_idea_id uuid,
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
  if not (public.is_owner() or public.has_permission('ideas.pin')) then
    raise exception 'Not authorized';
  end if;
  select i.is_pinned into v_old_pinned
  from public.ideas i
  where i.id = p_idea_id
  for update;
  if not found then
    raise exception 'Idea not found';
  end if;
  update public.ideas
  set is_pinned = v_new_pinned, updated_at = now()
  where id = p_idea_id;
  insert into public.moderation_actions (
    actor_id, target_type, target_id, action, before_data, after_data
  ) values (
    v_uid, 'idea', p_idea_id, 'pin_change',
    jsonb_build_object('pinned', v_old_pinned),
    jsonb_build_object('pinned', v_new_pinned)
  );
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (v_uid, 'idea.pin', 'idea', p_idea_id, jsonb_build_object('pinned', v_new_pinned));
end;
$$;
revoke all on function public.set_idea_pinned(uuid, boolean) from public, anon;
grant execute on function public.set_idea_pinned(uuid, boolean) to authenticated;

create or replace function public.toggle_idea_vote(p_idea_id uuid)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.is_iub_user() then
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
begin
  if v_uid is null or not public.is_iub_user() then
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

  insert into public.idea_comments (idea_id, author_id, body, status)
  values (p_idea_id, v_uid, v_body, 'pending')
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.submit_idea_comment(uuid, text) from public, anon;
grant execute on function public.submit_idea_comment(uuid, text) to authenticated;

create or replace function public.moderate_idea_comment(
  p_comment_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status text;
  v_uid uuid := (select auth.uid());
begin
  if not (public.is_owner() or public.has_permission('ideas.moderate')) then
    raise exception 'Not authorized';
  end if;
  if p_status is null or p_status not in ('pending','published','hidden') then
    raise exception 'Invalid comment status';
  end if;
  select c.status into v_old_status
  from public.idea_comments c
  where c.id = p_comment_id
  for update;
  if not found then
    raise exception 'Comment not found';
  end if;
  update public.idea_comments
  set status = p_status, updated_at = now()
  where id = p_comment_id;
  insert into public.moderation_actions (
    actor_id, target_type, target_id, action, before_data, after_data
  ) values (
    v_uid, 'comment', p_comment_id, 'status_change',
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', p_status)
  );
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'comment.moderate', 'comment', p_comment_id,
    jsonb_build_object('from', v_old_status, 'to', p_status)
  );
end;
$$;
revoke all on function public.moderate_idea_comment(uuid, text) from public, anon;
grant execute on function public.moderate_idea_comment(uuid, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Faculty reviews
-- ---------------------------------------------------------------------------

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
begin
  if v_uid is null or not public.is_iub_user() then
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

  insert into public.faculty_reviews (
    author_id, faculty_id, course_id, semester, rating, review_text, status
  ) values (
    v_uid, p_faculty_id, p_course_id, v_semester, p_rating, v_text, 'pending'
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.submit_faculty_review(uuid, uuid, text, integer, text) from public, anon;
grant execute on function public.submit_faculty_review(uuid, uuid, text, integer, text) to authenticated;

create or replace function public.moderate_review(
  p_review_id uuid,
  p_new_status text,
  p_reason text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status text;
  v_uid uuid := (select auth.uid());
  v_reason text := left(trim(coalesce(p_reason, '')), 1000);
begin
  if not (public.is_owner() or public.has_permission('reviews.moderate')) then
    raise exception 'Not authorized';
  end if;
  if p_new_status is null or p_new_status not in ('pending','published','rejected','hidden') then
    raise exception 'Invalid review status';
  end if;
  select r.status into v_old_status
  from public.faculty_reviews r
  where r.id = p_review_id
  for update;
  if not found then
    raise exception 'Review not found';
  end if;
  update public.faculty_reviews
  set status = p_new_status, updated_at = now()
  where id = p_review_id;
  insert into public.moderation_actions (
    actor_id, target_type, target_id, action, reason, before_data, after_data
  ) values (
    v_uid, 'review', p_review_id, 'status_change', nullif(v_reason, ''),
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', p_new_status)
  );
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'review.moderate', 'review', p_review_id,
    jsonb_build_object('from', v_old_status, 'to', p_new_status, 'reason', nullif(v_reason, ''))
  );
end;
$$;
revoke all on function public.moderate_review(uuid, text, text) from public, anon;
grant execute on function public.moderate_review(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Feedback, reports
-- ---------------------------------------------------------------------------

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
begin
  if v_uid is null or not public.is_iub_user() then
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

  insert into public.feedback (
    author_id, category, subject, message, page, role, rating, status
  ) values (
    v_uid, v_category, v_subject, v_message, v_page, v_role, p_rating, 'new'
  )
  returning id into v_id;
  return v_id;
end;
$$;
revoke all on function public.submit_feedback(text, text, text, text, text, integer) from public, anon;
grant execute on function public.submit_feedback(text, text, text, text, text, integer) to authenticated;

create or replace function public.update_feedback_status(
  p_feedback_id uuid,
  p_status text
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status text;
  v_uid uuid := (select auth.uid());
begin
  if not (public.is_owner() or public.has_permission('feedback.review')) then
    raise exception 'Not authorized';
  end if;
  if p_status is null or p_status not in ('new','assigned','in_progress','resolved','closed') then
    raise exception 'Invalid feedback status';
  end if;
  select f.status into v_old_status
  from public.feedback f
  where f.id = p_feedback_id
  for update;
  if not found then
    raise exception 'Feedback not found';
  end if;
  update public.feedback
  set status = p_status,
      assigned_to = case
        when p_status in ('assigned','in_progress') then coalesce(assigned_to, v_uid)
        else assigned_to
      end,
      updated_at = now()
  where id = p_feedback_id;
  insert into public.moderation_actions (
    actor_id, target_type, target_id, action, before_data, after_data
  ) values (
    v_uid, 'feedback', p_feedback_id, 'status_change',
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', p_status)
  );
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'feedback.status', 'feedback', p_feedback_id,
    jsonb_build_object('from', v_old_status, 'to', p_status)
  );
end;
$$;
revoke all on function public.update_feedback_status(uuid, text) from public, anon;
grant execute on function public.update_feedback_status(uuid, text) to authenticated;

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
  if v_uid is null or not public.is_iub_user() then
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

create or replace function public.resolve_content_report(
  p_report_id uuid,
  p_status text,
  p_resolution_note text default null
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_old_status text;
  v_uid uuid := (select auth.uid());
  v_note text := nullif(left(trim(coalesce(p_resolution_note, '')), 1000), '');
begin
  if not (public.is_owner() or public.has_permission('reports.resolve')) then
    raise exception 'Not authorized';
  end if;
  if p_status is null or p_status not in ('assigned','resolved','dismissed') then
    raise exception 'Invalid report status';
  end if;
  select r.status into v_old_status
  from public.content_reports r
  where r.id = p_report_id
  for update;
  if not found then
    raise exception 'Report not found';
  end if;
  update public.content_reports
  set status = p_status,
      assigned_to = case when p_status = 'assigned' then coalesce(assigned_to, v_uid) else assigned_to end,
      resolved_by = case when p_status in ('resolved','dismissed') then v_uid else resolved_by end,
      resolved_at = case when p_status in ('resolved','dismissed') then coalesce(resolved_at, now()) else resolved_at end,
      resolution_note = case when p_status in ('resolved','dismissed') then v_note else resolution_note end
  where id = p_report_id;
  insert into public.moderation_actions (
    actor_id, target_type, target_id, action, reason, before_data, after_data
  ) values (
    v_uid, 'report', p_report_id, 'status_change', v_note,
    jsonb_build_object('status', v_old_status),
    jsonb_build_object('status', p_status)
  );
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'report.resolve', 'report', p_report_id,
    jsonb_build_object('from', v_old_status, 'to', p_status, 'note', v_note)
  );
end;
$$;
revoke all on function public.resolve_content_report(uuid, text, text) from public, anon;
grant execute on function public.resolve_content_report(uuid, text, text) to authenticated;

-- ---------------------------------------------------------------------------
-- Owner: moderator management and task assignment
-- ---------------------------------------------------------------------------

create or replace function public.grant_moderator_role(p_user_id uuid)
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
  if not exists (
    select 1
    from public.profiles p
    join auth.users u on u.id = p.id
    where p.id = p_user_id
      and u.email_confirmed_at is not null
      and lower(coalesce(u.email, '')) ~ '^[^[:space:]@]+@iub\.edu\.bd$'
  ) then
    raise exception 'User not found';
  end if;
  insert into public.user_roles (user_id, role, created_by)
  values (p_user_id, 'moderator', v_uid)
  on conflict (user_id, role) do nothing;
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
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  if exists (select 1 from private.admin_allowlist a where a.user_id = p_user_id) then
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

create or replace function public.grant_moderator_permission(
  p_moderator_id uuid,
  p_permission text
)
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
  if not private.is_valid_permission(p_permission) then
    raise exception 'Invalid permission';
  end if;
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_moderator_id and r.role = 'moderator'
  ) then
    raise exception 'Target user is not a moderator';
  end if;
  insert into public.moderator_permissions (moderator_id, permission, granted_by)
  values (p_moderator_id, p_permission, v_uid)
  on conflict (moderator_id, permission) do nothing;
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'moderator.grant_permission', 'user', p_moderator_id,
    jsonb_build_object('permission', p_permission)
  );
end;
$$;
revoke all on function public.grant_moderator_permission(uuid, text) from public, anon;
grant execute on function public.grant_moderator_permission(uuid, text) to authenticated;

create or replace function public.revoke_moderator_permission(
  p_moderator_id uuid,
  p_permission text
)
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
  if not private.is_valid_permission(p_permission) then
    raise exception 'Invalid permission';
  end if;
  delete from public.moderator_permissions p
  where p.moderator_id = p_moderator_id and p.permission = p_permission;
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'moderator.revoke_permission', 'user', p_moderator_id,
    jsonb_build_object('permission', p_permission)
  );
end;
$$;
revoke all on function public.revoke_moderator_permission(uuid, text) from public, anon;
grant execute on function public.revoke_moderator_permission(uuid, text) to authenticated;

create or replace function public.assign_moderator_task(
  p_moderator_id uuid,
  p_task_type text,
  p_task_id uuid,
  p_due_at timestamptz default null,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_id uuid;
  v_uid uuid := (select auth.uid());
  v_notes text := nullif(left(trim(coalesce(p_notes, '')), 1000), '');
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  if p_task_type is null or p_task_type not in ('idea','review','advisor','faculty','feedback','report') then
    raise exception 'Invalid task type';
  end if;
  if not exists (
    select 1 from public.user_roles r
    where r.user_id = p_moderator_id and r.role = 'moderator'
  ) then
    raise exception 'Target user is not a moderator';
  end if;
  insert into public.moderator_assignments (
    moderator_id, task_type, task_id, assigned_by, due_at, notes
  ) values (
    p_moderator_id, p_task_type, p_task_id, v_uid, p_due_at, v_notes
  )
  returning id into v_id;
  insert into public.admin_activity_logs (actor_id, action, target_type, target_id, metadata)
  values (
    v_uid, 'moderator.assign_task', 'assignment', v_id,
    jsonb_build_object('moderator_id', p_moderator_id, 'task_type', p_task_type, 'task_id', p_task_id)
  );
  return v_id;
end;
$$;
revoke all on function public.assign_moderator_task(uuid, text, uuid, timestamptz, text) from public, anon;
grant execute on function public.assign_moderator_task(uuid, text, uuid, timestamptz, text) to authenticated;

create or replace function public.complete_moderator_task(p_assignment_id uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
begin
  if v_uid is null or not public.is_iub_user() then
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

-- ---------------------------------------------------------------------------
-- Owner: admin lookup and metrics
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
      exists (select 1 from private.admin_allowlist a where a.user_id = u.id) as is_owner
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

-- Drop the earlier unpaginated signature if this migration is rerun over an
-- older local database. Fresh databases simply skip this statement.
drop function if exists public.admin_list_moderators();

create or replace function public.admin_list_moderators(
  p_offset integer default 0,
  p_limit integer default 25
)
returns table (
  user_id uuid,
  display_name text,
  email text,
  permissions text[],
  open_assignments bigint,
  completed_assignments bigint,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_limit integer := least(greatest(coalesce(p_limit, 25), 1), 100);
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;
  return query
    select
      r.user_id,
      coalesce(p.display_name, 'Student') as display_name,
      u.email::text as email,
      coalesce(
        array_agg(distinct mp.permission) filter (where mp.permission is not null),
        '{}'::text[]
      ) as permissions,
      count(distinct m.id) filter (where m.completed_at is null) as open_assignments,
      count(distinct m.id) filter (where m.completed_at is not null) as completed_assignments,
      count(*) over () as total_count
    from public.user_roles r
    join auth.users u on u.id = r.user_id
    left join public.profiles p on p.id = r.user_id
    left join public.moderator_permissions mp on mp.moderator_id = r.user_id
    left join public.moderator_assignments m on m.moderator_id = r.user_id
    where r.role = 'moderator'
    group by r.user_id, p.display_name, u.email
    order by p.display_name nulls last, u.email
    limit v_limit
    offset v_offset;
end;
$$;
revoke all on function public.admin_list_moderators(integer, integer) from public, anon;
grant execute on function public.admin_list_moderators(integer, integer) to authenticated;

create or replace function public.admin_dashboard_metrics()
returns jsonb
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_result jsonb;
begin
  if not public.is_owner() then
    raise exception 'Not authorized';
  end if;

  select jsonb_build_object(
    'users', jsonb_build_object(
      'total', (select count(*) from auth.users),
      'new_7d', (select count(*) from auth.users where created_at > now() - interval '7 days'),
      'new_30d', (select count(*) from auth.users where created_at > now() - interval '30 days')
    ),
    'ideas', jsonb_build_object(
      'total', (select count(*) from public.ideas),
      'pinned', (select count(*) from public.ideas where is_pinned),
      'by_status', coalesce((
        select jsonb_object_agg(s.status, s.cnt)
        from (select status, count(*) as cnt from public.ideas group by status) s
      ), '{}'::jsonb)
    ),
    'reviews', jsonb_build_object(
      'total', (select count(*) from public.faculty_reviews),
      'by_status', coalesce((
        select jsonb_object_agg(s.status, s.cnt)
        from (select status, count(*) as cnt from public.faculty_reviews group by status) s
      ), '{}'::jsonb)
    ),
    'feedback', jsonb_build_object(
      'total', (select count(*) from public.feedback),
      'by_status', coalesce((
        select jsonb_object_agg(s.status, s.cnt)
        from (select status, count(*) as cnt from public.feedback group by status) s
      ), '{}'::jsonb),
      'by_category', coalesce((
        select jsonb_object_agg(s.category, s.cnt)
        from (select category, count(*) as cnt from public.feedback group by category) s
      ), '{}'::jsonb)
    ),
    'reports', jsonb_build_object(
      'total', (select count(*) from public.content_reports),
      'open', (select count(*) from public.content_reports where status in ('open','assigned')),
      'by_status', coalesce((
        select jsonb_object_agg(s.status, s.cnt)
        from (select status, count(*) as cnt from public.content_reports group by status) s
      ), '{}'::jsonb)
    ),
    'assignments', jsonb_build_object(
      'open', (select count(*) from public.moderator_assignments where completed_at is null),
      'overdue', (select count(*) from public.moderator_assignments
        where completed_at is null and due_at is not null and due_at < now()),
      'completed', (select count(*) from public.moderator_assignments where completed_at is not null)
    ),
    'moderator_workload', coalesce((
      select jsonb_agg(jsonb_build_object(
        'display_name', w.display_name,
        'open', w.open_count,
        'completed', w.completed_count
      ) order by w.display_name)
      from (
        select coalesce(p.display_name, 'Student') as display_name,
               count(m.id) filter (where m.completed_at is null) as open_count,
               count(m.id) filter (where m.completed_at is not null) as completed_count
        from public.user_roles r
        left join public.profiles p on p.id = r.user_id
        left join public.moderator_assignments m on m.moderator_id = r.user_id
        where r.role = 'moderator'
        group by p.display_name
      ) w
    ), '[]'::jsonb),
    'system_events_7d', coalesce((
      select jsonb_object_agg(s.severity, s.cnt)
      from (
        select severity, count(*) as cnt
        from public.system_events
        where created_at > now() - interval '7 days'
        group by severity
      ) s
    ), '{}'::jsonb)
  ) into v_result;

  return v_result;
end;
$$;
revoke all on function public.admin_dashboard_metrics() from public, anon;
grant execute on function public.admin_dashboard_metrics() to authenticated;
