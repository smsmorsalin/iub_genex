-- Publish idea posts/comments that pass the existing deterministic screen.
-- Flagged content stays pending for the human moderation queues.

create or replace function public.publish_unflagged_idea()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(cardinality(new.automod_flags), 0) = 0 then
    new.status := 'accepted';
    new.published_at := coalesce(new.published_at, now());
  else
    new.status := 'pending';
    new.published_at := null;
  end if;
  return new;
end;
$$;
revoke all on function public.publish_unflagged_idea()
  from public, anon, authenticated;

drop trigger if exists ideas_publish_unflagged on public.ideas;
create trigger ideas_publish_unflagged
before insert on public.ideas
for each row
execute function public.publish_unflagged_idea();

create or replace function public.publish_unflagged_idea_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if coalesce(cardinality(new.automod_flags), 0) = 0 then
    new.status := 'published';
  else
    new.status := 'pending';
  end if;
  return new;
end;
$$;
revoke all on function public.publish_unflagged_idea_comment()
  from public, anon, authenticated;

drop trigger if exists idea_comments_publish_unflagged
  on public.idea_comments;
create trigger idea_comments_publish_unflagged
before insert on public.idea_comments
for each row
execute function public.publish_unflagged_idea_comment();

-- Moderator invitations must use an email outside the IUB domain, including
-- writes made directly by a trusted database operator.
do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'moderator_email_allowlist_non_iub_check'
      and conrelid = 'private.moderator_email_allowlist'::regclass
  ) then
    alter table private.moderator_email_allowlist
      add constraint moderator_email_allowlist_non_iub_check
      check (lower(email) !~ '^[^[:space:]@]+@iub\.edu\.bd$');
  end if;
end;
$$;

-- The public-page controls already hide voting for staff; enforce the same
-- rule in the database even for IUB-domain owners/moderators.
create or replace function public.reject_staff_community_vote()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.has_staff_access() then
    raise exception 'Admins and moderators cannot vote on community content';
  end if;
  return new;
end;
$$;
revoke all on function public.reject_staff_community_vote()
  from public, anon, authenticated;

drop trigger if exists idea_votes_reject_staff_insert
  on public.idea_votes;
create trigger idea_votes_reject_staff_insert
before insert on public.idea_votes
for each row
execute function public.reject_staff_community_vote();

drop trigger if exists faculty_votes_reject_staff_insert
  on public.faculty_votes;
create trigger faculty_votes_reject_staff_insert
before insert on public.faculty_votes
for each row
execute function public.reject_staff_community_vote();
