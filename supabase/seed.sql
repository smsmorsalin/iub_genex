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
