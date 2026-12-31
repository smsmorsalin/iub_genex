-- IUB Genex community backend: safe client-facing views.
-- These views are owned by the migration role and intentionally explicit about columns.
-- Sensitive columns such as author UUIDs, emails, reviewer identity and internal notes
-- are never selected. Base-table SELECT on these tables is revoked from client roles.

-- ---------------------------------------------------------------------------
-- Ideas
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
  coalesce(p.display_name, 'Student') as author_display_name,
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count
from public.ideas i
join public.profiles p on p.id = i.author_id
where public.is_iub_user()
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
where public.is_iub_user()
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
  coalesce(p.display_name, 'Student') as author_display_name,
  (select count(*)::integer from public.idea_votes v where v.idea_id = i.id) as vote_count
from public.ideas i
join public.profiles p on p.id = i.author_id
where public.is_iub_user()
  and (
    public.is_owner()
    or public.has_permission('ideas.review')
    or public.has_permission('ideas.moderate')
  );

create or replace view public.my_idea_votes
with (security_invoker = false, security_barrier = true) as
select v.idea_id
from public.idea_votes v
where public.is_iub_user()
  and v.user_id = (select auth.uid());

create or replace view public.public_idea_comments
with (security_invoker = false, security_barrier = true) as
select
  c.id,
  c.idea_id,
  c.body,
  c.created_at,
  coalesce(p.display_name, 'Student') as author_display_name
from public.idea_comments c
join public.profiles p on p.id = c.author_id
join public.ideas i on i.id = c.idea_id
where public.is_iub_user()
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
where public.is_iub_user()
  and c.author_id = (select auth.uid());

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
where public.is_iub_user()
  and (public.is_owner() or public.has_permission('ideas.moderate'));

-- ---------------------------------------------------------------------------
-- Faculty reviews (reviewer identity deliberately omitted)
-- ---------------------------------------------------------------------------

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
where public.is_iub_user()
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
where public.is_iub_user()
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
  r.updated_at
from public.faculty_reviews r
join public.faculty f on f.id = r.faculty_id
join public.courses c on c.id = r.course_id
where public.is_iub_user()
  and (
    public.is_owner()
    or public.has_permission('reviews.review')
    or public.has_permission('reviews.moderate')
  )
  and r.status <> 'published';

-- ---------------------------------------------------------------------------
-- Feedback and reports
-- ---------------------------------------------------------------------------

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
where public.is_iub_user()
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
where public.is_iub_user()
  and (public.is_owner() or public.has_permission('reports.resolve'));

-- ---------------------------------------------------------------------------
-- View grants
-- ---------------------------------------------------------------------------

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
