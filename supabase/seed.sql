-- Local development seed data only. Every row below is fictional demo data and
-- must not be presented as official IUB information. Replace through the admin
-- portal with entries copied from official IUB sources before production use.

insert into public.departments (name, is_active)
values
  ('Demo Department of Computing (fictional)', true),
  ('Demo Department of Business (fictional)', true)
on conflict (name) do nothing;

insert into public.courses (course_code, course_title, department_id, is_active)
select v.course_code, v.course_title, d.id, true
from (
  values
    ('DEMO101', 'Demo Introduction to Programming', 'Demo Department of Computing (fictional)'),
    ('DEMO201', 'Demo Data Structures', 'Demo Department of Computing (fictional)'),
    ('DEMO210', 'Demo Principles of Management', 'Demo Department of Business (fictional)')
) as v(course_code, course_title, department_name)
join public.departments d on d.name = v.department_name
on conflict (course_code) do nothing;

insert into public.faculty (full_name, department_id, designation, status)
select v.full_name, d.id, v.designation, 'published'
from (
  values
    ('Demo Faculty A (fictional)', 'Demo Department of Computing (fictional)', 'Demo designation'),
    ('Demo Faculty B (fictional)', 'Demo Department of Business (fictional)', 'Demo designation')
) as v(full_name, department_name, designation)
join public.departments d on d.name = v.department_name
where not exists (select 1 from public.faculty f where f.full_name = v.full_name);

insert into public.faculty_courses (faculty_id, course_id)
select f.id, c.id
from public.faculty f
join public.courses c on c.course_code in ('DEMO101', 'DEMO201')
where f.full_name = 'Demo Faculty A (fictional)'
on conflict do nothing;

insert into public.faculty_courses (faculty_id, course_id)
select f.id, c.id
from public.faculty f
join public.courses c on c.course_code = 'DEMO210'
where f.full_name = 'Demo Faculty B (fictional)'
on conflict do nothing;

insert into public.advisors (
  full_name, department_id, designation, email, office_location, office_hours,
  contact_url, source_note, status
)
select
  'Demo Advisor (fictional)',
  d.id,
  'Demo designation',
  'demo.advisor@example.invalid',
  'Demo office - replace with official IUB source',
  'Demo hours - replace with official IUB source',
  null,
  'Fictional seed row for local development only.',
  'published'
from public.departments d
where d.name = 'Demo Department of Computing (fictional)'
  and not exists (select 1 from public.advisors a where a.full_name = 'Demo Advisor (fictional)');

-- ---------------------------------------------------------------------------
-- Local-only test accounts (never use these in production).
--
--   admin:     test-admin@example.com      / TestPass123!
--   moderator: test-moderator@example.com  / TestPass123!
--   normal:    test-student@iub.edu.bd     / TestPass123!
--
-- The admin and moderator allowlist rows must exist before the auth.users
-- inserts so the domain-enforcement and profile/role triggers accept them.
-- Passwords are local test values only and are exposed by the app UI only
-- when running development against a loopback Supabase URL. Production still
-- signs in with Google OAuth.
-- ---------------------------------------------------------------------------
create extension if not exists pgcrypto with schema extensions;

insert into private.admin_email_allowlist (email, created_by)
values ('test-admin@example.com', 'local-seed')
on conflict (email) do nothing;

insert into private.moderator_email_allowlist (email, permissions, created_by)
values (
  'test-moderator@example.com',
  array[
    'ideas.review',
    'ideas.moderate',
    'ideas.pin',
    'reviews.review',
    'reviews.moderate',
    'advisors.edit',
    'faculty.edit',
    'feedback.review',
    'reports.resolve'
  ],
  'local-seed'
)
on conflict (email) do update
  set permissions = excluded.permissions;

with test_users as (
  select *
  from (
    values
      (
        '11111111-1111-4111-8111-111111111111'::uuid,
        'test-admin@example.com',
        'Test Admin'
      ),
      (
        '22222222-2222-4222-8222-222222222222'::uuid,
        'test-moderator@example.com',
        'Test Moderator'
      ),
      (
        '33333333-3333-4333-8333-333333333333'::uuid,
        'test-student@iub.edu.bd',
        'Test Student'
      )
  ) as v(id, email, full_name)
)
insert into auth.users (
  instance_id,
  id,
  aud,
  role,
  email,
  encrypted_password,
  email_confirmed_at,
  raw_app_meta_data,
  raw_user_meta_data,
  created_at,
  updated_at,
  confirmation_token,
  email_change,
  email_change_token_new,
  recovery_token
)
select
  '00000000-0000-0000-0000-000000000000'::uuid,
  t.id,
  'authenticated',
  'authenticated',
  t.email,
  extensions.crypt('TestPass123!', extensions.gen_salt('bf')),
  now(),
  jsonb_build_object('provider', 'email', 'providers', jsonb_build_array('email')),
  jsonb_build_object('full_name', t.full_name, 'name', t.full_name),
  now(),
  now(),
  '',
  '',
  '',
  ''
from test_users t
where not exists (
  select 1
  from auth.users u
  where u.id = t.id or lower(u.email) = t.email
);

insert into auth.identities (
  id,
  user_id,
  identity_data,
  provider,
  provider_id,
  last_sign_in_at,
  created_at,
  updated_at
)
select
  gen_random_uuid(),
  u.id,
  jsonb_build_object(
    'sub', u.id::text,
    'email', u.email,
    'email_verified', true
  ),
  'email',
  u.id::text,
  now(),
  now(),
  now()
from auth.users u
where u.id in (
  '11111111-1111-4111-8111-111111111111'::uuid,
  '22222222-2222-4222-8222-222222222222'::uuid,
  '33333333-3333-4333-8333-333333333333'::uuid
)
  and not exists (
    select 1
    from auth.identities i
    where i.user_id = u.id and i.provider = 'email'
  );
