-- IUB Genex community backend: initial schema.
-- Academic records stay in browser localStorage; these tables store community content only.

create extension if not exists pgcrypto;

create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Shared helpers
-- ---------------------------------------------------------------------------

create or replace function private.set_updated_at()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create or replace function private.touch_reference_row()
returns trigger
language plpgsql
security invoker
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    new.created_at := now();
    new.updated_at := now();
    if (select auth.uid()) is not null then
      new.created_by := (select auth.uid());
      new.updated_by := (select auth.uid());
    end if;
  else
    new.created_by := old.created_by;
    new.created_at := old.created_at;
    new.updated_at := now();
    if (select auth.uid()) is not null then
      new.updated_by := (select auth.uid());
    end if;
  end if;
  return new;
end;
$$;

create or replace function private.is_valid_permission(p_permission text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_permission in (
    'ideas.review','ideas.moderate','ideas.pin',
    'reviews.review','reviews.moderate',
    'advisors.edit','faculty.edit',
    'feedback.review','reports.resolve'
  );
$$;

-- ---------------------------------------------------------------------------
-- Identity and roles
-- ---------------------------------------------------------------------------

-- Profiles are created from the trusted Auth user record.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text not null check (length(trim(display_name)) between 2 and 80),
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- One owner allowlist row. Never exposed to client roles.
create table if not exists private.admin_allowlist (
  user_id uuid primary key references auth.users(id) on delete restrict,
  created_at timestamptz not null default now(),
  created_by text not null default 'manual-provisioning'
);

create table if not exists public.user_roles (
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null check (role in ('student','moderator','admin')),
  created_at timestamptz not null default now(),
  created_by uuid references auth.users(id),
  primary key (user_id, role)
);

create table if not exists public.moderator_permissions (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid not null references auth.users(id) on delete cascade,
  permission text not null check (permission in (
    'ideas.review','ideas.moderate','ideas.pin',
    'reviews.review','reviews.moderate',
    'advisors.edit','faculty.edit',
    'feedback.review','reports.resolve'
  )),
  granted_by uuid not null references auth.users(id),
  granted_at timestamptz not null default now(),
  unique (moderator_id, permission)
);

create table if not exists public.moderator_assignments (
  id uuid primary key default gen_random_uuid(),
  moderator_id uuid not null references auth.users(id) on delete cascade,
  task_type text not null check (task_type in ('idea','review','advisor','faculty','feedback','report')),
  task_id uuid not null,
  assigned_by uuid not null references auth.users(id),
  assigned_at timestamptz not null default now(),
  due_at timestamptz,
  completed_at timestamptz,
  notes text check (notes is null or length(notes) <= 1000)
);
create index if not exists moderator_assignments_mod_status_idx
  on public.moderator_assignments(moderator_id, completed_at, due_at);

-- ---------------------------------------------------------------------------
-- Reference data (published only from official sources)
-- ---------------------------------------------------------------------------

create table if not exists public.departments (
  id uuid primary key default gen_random_uuid(),
  name text not null unique check (length(trim(name)) between 2 and 120),
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.advisors (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 160),
  department_id uuid references public.departments(id) on delete set null,
  designation text check (designation is null or length(designation) <= 160),
  email text check (email is null or length(email) <= 254),
  office_location text check (office_location is null or length(office_location) <= 200),
  office_hours text check (office_hours is null or length(office_hours) <= 300),
  contact_url text check (contact_url is null or contact_url ~* '^https?://'),
  source_note text check (source_note is null or length(source_note) <= 500),
  status text not null default 'published' check (status in ('draft','published','archived')),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists advisors_status_idx on public.advisors(status);

create table if not exists public.faculty (
  id uuid primary key default gen_random_uuid(),
  full_name text not null check (length(trim(full_name)) between 2 and 160),
  department_id uuid references public.departments(id) on delete set null,
  designation text check (designation is null or length(designation) <= 160),
  profile_url text check (profile_url is null or profile_url ~* '^https?://'),
  status text not null default 'published' check (status in ('draft','published','archived')),
  created_by uuid references auth.users(id),
  updated_by uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists faculty_status_idx on public.faculty(status);

create table if not exists public.courses (
  id uuid primary key default gen_random_uuid(),
  course_code text not null unique check (length(trim(course_code)) between 2 and 30),
  course_title text not null check (length(trim(course_title)) between 2 and 200),
  department_id uuid references public.departments(id) on delete set null,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.faculty_courses (
  faculty_id uuid not null references public.faculty(id) on delete cascade,
  course_id uuid not null references public.courses(id) on delete cascade,
  primary key (faculty_id, course_id)
);

-- ---------------------------------------------------------------------------
-- Ideas
-- ---------------------------------------------------------------------------

create table if not exists public.ideas (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete restrict,
  title text not null check (length(trim(title)) between 8 and 160),
  body text not null check (length(trim(body)) between 20 and 10000),
  category text not null default 'general' check (length(trim(category)) between 2 and 40),
  status text not null default 'pending' check (status in (
    'pending','under_review','accepted','in_progress','implemented','rejected','archived'
  )),
  is_pinned boolean not null default false,
  published_at timestamptz,
  reviewed_by uuid references auth.users(id),
  reviewed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists ideas_public_feed_idx
  on public.ideas(is_pinned desc, published_at desc)
  where status in ('accepted','in_progress','implemented');
create index if not exists ideas_author_created_idx on public.ideas(author_id, created_at desc);
create index if not exists ideas_status_created_idx on public.ideas(status, created_at desc);

-- Private moderator-only notes; never exposed to students or ordinary moderators.
create table if not exists private.idea_internal_notes (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  author_id uuid not null references auth.users(id),
  note text not null check (length(note) <= 5000),
  created_at timestamptz not null default now()
);

create table if not exists public.idea_votes (
  idea_id uuid not null references public.ideas(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (idea_id, user_id)
);
create index if not exists idea_votes_user_idx on public.idea_votes(user_id);

create table if not exists public.idea_comments (
  id uuid primary key default gen_random_uuid(),
  idea_id uuid not null references public.ideas(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  body text not null check (length(trim(body)) between 1 and 3000),
  status text not null default 'pending' check (status in ('pending','published','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists idea_comments_idea_status_idx
  on public.idea_comments(idea_id, status, created_at);
create index if not exists idea_comments_author_created_idx
  on public.idea_comments(author_id, created_at desc);

-- ---------------------------------------------------------------------------
-- Faculty reviews (anonymous to the public and ordinary moderators)
-- ---------------------------------------------------------------------------

create table if not exists public.faculty_reviews (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete restrict,
  faculty_id uuid not null references public.faculty(id) on delete restrict,
  course_id uuid not null references public.courses(id) on delete restrict,
  semester text not null check (length(trim(semester)) between 3 and 30),
  rating smallint not null check (rating between 1 and 5),
  review_text text not null check (length(trim(review_text)) between 20 and 5000),
  status text not null default 'pending' check (status in ('pending','published','rejected','hidden')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists faculty_reviews_public_idx
  on public.faculty_reviews(faculty_id, course_id, created_at desc)
  where status = 'published';
create index if not exists faculty_reviews_status_idx
  on public.faculty_reviews(status, created_at desc);
create index if not exists faculty_reviews_author_created_idx
  on public.faculty_reviews(author_id, created_at desc);

-- Keep private identity mapping separate from review text. Only owner-level access.
create table if not exists private.review_identity (
  review_id uuid primary key references public.faculty_reviews(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete restrict,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------
-- Feedback, reports, audit and operational events
-- ---------------------------------------------------------------------------

create table if not exists public.feedback (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references auth.users(id) on delete restrict,
  category text not null default 'general' check (length(trim(category)) between 2 and 40),
  subject text not null check (length(trim(subject)) between 3 and 160),
  message text not null check (length(trim(message)) between 10 and 5000),
  page text check (page is null or length(page) between 1 and 40),
  role text check (role is null or length(role) between 1 and 40),
  rating smallint check (rating is null or rating between 1 and 5),
  status text not null default 'new' check (status in ('new','assigned','in_progress','resolved','closed')),
  assigned_to uuid references auth.users(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists feedback_status_created_idx on public.feedback(status, created_at desc);
create index if not exists feedback_author_created_idx on public.feedback(author_id, created_at desc);

create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references auth.users(id) on delete restrict,
  target_type text not null check (target_type in ('idea','comment','review','advisor','faculty')),
  target_id uuid not null,
  reason text not null check (length(trim(reason)) between 5 and 1000),
  status text not null default 'open' check (status in ('open','assigned','resolved','dismissed')),
  assigned_to uuid references auth.users(id),
  resolved_by uuid references auth.users(id),
  resolution_note text check (resolution_note is null or length(resolution_note) <= 1000),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);
create index if not exists content_reports_status_created_idx
  on public.content_reports(status, created_at desc);
-- Duplicate reports by the same reporter for the same target while still open are rejected.
create unique index if not exists content_reports_open_unique_idx
  on public.content_reports(reporter_id, target_type, target_id)
  where status in ('open','assigned');
create index if not exists content_reports_reporter_created_idx
  on public.content_reports(reporter_id, created_at desc);

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id),
  target_type text not null,
  target_id uuid not null,
  action text not null,
  reason text,
  before_data jsonb,
  after_data jsonb,
  created_at timestamptz not null default now()
);
create index if not exists moderation_actions_target_idx
  on public.moderation_actions(target_type, target_id, created_at desc);

create table if not exists public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid not null references auth.users(id),
  action text not null,
  target_type text,
  target_id uuid,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists admin_activity_logs_created_idx
  on public.admin_activity_logs(created_at desc);

create table if not exists public.system_events (
  id uuid primary key default gen_random_uuid(),
  severity text not null check (severity in ('info','warning','error','critical')),
  source text not null,
  event_code text not null,
  message text not null check (length(message) <= 2000),
  request_id text,
  actor_id uuid references auth.users(id),
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);
create index if not exists system_events_created_idx on public.system_events(created_at desc);
create index if not exists system_events_severity_idx on public.system_events(severity, created_at desc);

-- ---------------------------------------------------------------------------
-- Triggers
-- ---------------------------------------------------------------------------

-- Reject non-IUB accounts at the Auth boundary. The trigger only checks the exact
-- email domain (not email_confirmed_at, which Supabase may populate after insert).
create or replace function public.enforce_iub_email_domain()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
begin
  v_email := lower(coalesce(new.email, ''));
  if v_email !~ '^[^[:space:]@]+@iub\.edu\.bd$' then
    raise exception 'Only verified @iub.edu.bd accounts are allowed';
  end if;
  return new;
end;
$$;

drop trigger if exists enforce_iub_email_domain on auth.users;
create trigger enforce_iub_email_domain
before insert or update of email on auth.users
for each row execute function public.enforce_iub_email_domain();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_email text;
  v_name text;
begin
  v_email := lower(coalesce(new.email, ''));
  if v_email !~ '^[^[:space:]@]+@iub\.edu\.bd$' then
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

  insert into public.user_roles (user_id, role)
  values (new.id, 'student')
  on conflict (user_id, role) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_profile on auth.users;
create trigger on_auth_user_created_profile
after insert on auth.users
for each row execute function public.handle_new_user();

create or replace function private.handle_new_review_identity()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into private.review_identity (review_id, author_id)
  values (new.id, new.author_id)
  on conflict (review_id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_faculty_review_created_identity on public.faculty_reviews;
create trigger on_faculty_review_created_identity
after insert on public.faculty_reviews
for each row execute function private.handle_new_review_identity();

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
before update on public.profiles
for each row execute function private.set_updated_at();

drop trigger if exists ideas_set_updated_at on public.ideas;
create trigger ideas_set_updated_at
before update on public.ideas
for each row execute function private.set_updated_at();

drop trigger if exists idea_comments_set_updated_at on public.idea_comments;
create trigger idea_comments_set_updated_at
before update on public.idea_comments
for each row execute function private.set_updated_at();

drop trigger if exists faculty_reviews_set_updated_at on public.faculty_reviews;
create trigger faculty_reviews_set_updated_at
before update on public.faculty_reviews
for each row execute function private.set_updated_at();

drop trigger if exists feedback_set_updated_at on public.feedback;
create trigger feedback_set_updated_at
before update on public.feedback
for each row execute function private.set_updated_at();

drop trigger if exists advisors_touch_reference_row on public.advisors;
create trigger advisors_touch_reference_row
before insert or update on public.advisors
for each row execute function private.touch_reference_row();

drop trigger if exists faculty_touch_reference_row on public.faculty;
create trigger faculty_touch_reference_row
before insert or update on public.faculty
for each row execute function private.touch_reference_row();

-- Reference-data edits by signed-in owners/permitted moderators are audited.
-- SQL/seed operations without an Auth request actor (auth.uid() is null) are skipped.
create or replace function private.audit_reference_change()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_uid uuid := (select auth.uid());
  v_before jsonb;
  v_after jsonb;
  v_target_id uuid;
begin
  if v_uid is null then
    return null;
  end if;

  if tg_op in ('UPDATE','DELETE') then
    v_before := to_jsonb(old)
      - 'email' - 'created_by' - 'updated_by' - 'created_at' - 'updated_at';
  end if;
  if tg_op in ('INSERT','UPDATE') then
    v_after := to_jsonb(new)
      - 'email' - 'created_by' - 'updated_by' - 'created_at' - 'updated_at';
    v_target_id := nullif(v_after ->> 'id', '')::uuid;
  else
    v_target_id := nullif(v_before ->> 'id', '')::uuid;
  end if;

  insert into public.admin_activity_logs (
    actor_id, action, target_type, target_id, metadata
  ) values (
    v_uid,
    'reference.' || tg_table_name || '.' || lower(tg_op),
    tg_table_name,
    v_target_id,
    jsonb_build_object('before', v_before, 'after', v_after)
  );
  return null;
end;
$$;

drop trigger if exists departments_audit_reference on public.departments;
create trigger departments_audit_reference
after insert or update or delete on public.departments
for each row execute function private.audit_reference_change();

drop trigger if exists advisors_audit_reference on public.advisors;
create trigger advisors_audit_reference
after insert or update or delete on public.advisors
for each row execute function private.audit_reference_change();

drop trigger if exists faculty_audit_reference on public.faculty;
create trigger faculty_audit_reference
after insert or update or delete on public.faculty
for each row execute function private.audit_reference_change();

drop trigger if exists courses_audit_reference on public.courses;
create trigger courses_audit_reference
after insert or update or delete on public.courses
for each row execute function private.audit_reference_change();

drop trigger if exists faculty_courses_audit_reference on public.faculty_courses;
create trigger faculty_courses_audit_reference
after insert or update or delete on public.faculty_courses
for each row execute function private.audit_reference_change();
