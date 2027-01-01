-- Project-mate posts use verified IUB accounts for identity and must not
-- publish personal contact details.

create or replace function private.has_project_mate_contact_info(p_text text)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select coalesce(p_text, '') ~* '[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}'
    or coalesce(p_text, '') ~* '(https?://|www\.)'
    or coalesce(p_text, '') ~* '(\+?[0-9][0-9 ()-]{7,}[0-9])'
    or coalesce(p_text, '') ~* '@[a-z0-9_][a-z0-9_.]{1,}'
    or coalesce(p_text, '') ~* '(whatsapp|telegram|signal|wechat|facebook|instagram|discord|snapchat|contact[[:space:]]+me|dm[[:space:]]+me)';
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

  if v_category = 'project_mates'
     and private.has_project_mate_contact_info(v_text) then
    raise exception
      'Project-mate posts and comments cannot include email addresses, phone numbers, links, or contact handles.';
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
