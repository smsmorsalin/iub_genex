-- IUB Genex community backend: public faculty star voting.
-- Viewing the ranking is public (anon + authenticated). Voting requires a
-- verified @iub.edu.bd account and one vote per user per faculty member.

create table if not exists public.faculty_votes (
  faculty_id uuid not null references public.faculty(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (faculty_id, user_id)
);
create index if not exists faculty_votes_user_idx on public.faculty_votes(user_id);

alter table public.faculty_votes enable row level security;

-- Defense in depth only: clients do not get direct table grants and toggle
-- votes via the security-definer RPC below.
drop policy if exists "faculty_votes_read_own" on public.faculty_votes;
create policy "faculty_votes_read_own" on public.faculty_votes
for select to authenticated
using (user_id = (select auth.uid()) and public.is_iub_user());

revoke all on public.faculty_votes from public, anon, authenticated;
revoke all on all sequences in schema public from anon, authenticated;

-- Public safe view: no voter UUIDs, emails, or hidden faculty rows. One row per
-- published faculty active course link, or one course-less row if unlinked.
create or replace view public.public_faculty_rankings
with (security_invoker = false, security_barrier = true) as
with active_courses as (
  select
    fc.faculty_id,
    c.id as course_id,
    c.course_code,
    c.course_title
  from public.faculty_courses fc
  join public.courses c on c.id = fc.course_id
  where c.is_active = true
)
select
  f.id as faculty_id,
  f.full_name,
  f.designation,
  d.name as department_name,
  ac.course_id,
  ac.course_code,
  ac.course_title,
  coalesce((
    select count(*)::integer
    from public.faculty_votes fv
    where fv.faculty_id = f.id
  ), 0) as vote_count
from public.faculty f
left join active_courses ac on ac.faculty_id = f.id
left join public.departments d on d.id = f.department_id
where f.status = 'published';

create or replace view public.my_faculty_votes
with (security_invoker = false, security_barrier = true) as
select v.faculty_id
from public.faculty_votes v
where public.is_iub_user()
  and v.user_id = (select auth.uid());

revoke all on public.public_faculty_rankings from public;
grant select on public.public_faculty_rankings to anon, authenticated;

revoke all on public.my_faculty_votes from public, anon;
grant select on public.my_faculty_votes to authenticated;

-- Toggle the current user's star for a published faculty member.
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
  if v_uid is null or not public.is_iub_user() then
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

-- Public searchable ranking query with pagination and total count.
create or replace function public.list_faculty_rankings(
  p_query text default '',
  p_offset integer default 0,
  p_limit integer default 100
)
returns table (
  faculty_id uuid,
  full_name text,
  designation text,
  department_name text,
  course_id uuid,
  course_code text,
  course_title text,
  vote_count integer,
  total_count bigint
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  v_query text := lower(left(trim(coalesce(p_query, '')), 80));
  v_offset integer := greatest(coalesce(p_offset, 0), 0);
  v_limit integer := least(greatest(coalesce(p_limit, 100), 1), 200);
begin
  return query
    select
      r.faculty_id,
      r.full_name,
      r.designation,
      r.department_name,
      r.course_id,
      r.course_code,
      r.course_title,
      r.vote_count,
      count(*) over () as total_count
    from public.public_faculty_rankings r
    where v_query = ''
      or position(
        v_query in lower(
          coalesce(r.full_name, '') || ' ' ||
          coalesce(r.designation, '') || ' ' ||
          coalesce(r.department_name, '') || ' ' ||
          coalesce(r.course_code, '') || ' ' ||
          coalesce(r.course_title, '')
        )
      ) > 0
    order by r.vote_count desc, r.course_code nulls last, r.full_name asc
    limit v_limit
    offset v_offset;
end;
$$;
revoke all on function public.list_faculty_rankings(text, integer, integer) from public, anon;
grant execute on function public.list_faculty_rankings(text, integer, integer) to anon, authenticated;
