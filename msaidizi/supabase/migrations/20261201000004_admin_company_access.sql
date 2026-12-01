-- Platform admins (not reviewers) can READ every company's profile and documents,
-- to verify companies. Every view is written to admin_access_log (accountability under the PDPA).
-- Companies still cannot see each other, and admins cannot change company data.

do $$
declare t text;
begin
  foreach t in array array['company_members','company_documents','company_crb_registrations','company_financials',
    'company_credit_facilities','company_projects','company_staff','company_equipment','eligibility_checks']
  loop
    execute format('create policy %1$s_admin_read on public.%1$s for select to authenticated using (public.is_admin())', t);
  end loop;
end $$;

create policy companies_admin_read on public.companies for select to authenticated using (public.is_admin());
create policy eligibility_items_admin_read on public.eligibility_check_items for select to authenticated using (public.is_admin());

create policy company_docs_admin_read on storage.objects for select to authenticated
  using (bucket_id = 'company-docs' and public.is_admin());

create table public.admin_access_log (
  id bigint generated always as identity primary key,
  admin_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  action text not null check (action in ('view_company', 'open_document')),
  target_id uuid,
  created_at timestamptz not null default now()
);
create index on public.admin_access_log (company_id, created_at desc);
alter table public.admin_access_log enable row level security;
create policy admin_access_log_read on public.admin_access_log for select to authenticated using (public.is_admin());

create or replace function public.log_admin_access(p_company uuid, p_action text, p_target uuid default null)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then
    raise exception 'admins only';
  end if;
  insert into public.admin_access_log (admin_id, company_id, action, target_id)
  values (auth.uid(), p_company, p_action, p_target);
end $$;

-- Contact details of a company's users (emails live in auth.users), admins only.
create or replace function public.company_people(p_company uuid)
returns table (user_id uuid, email text, full_name text, phone text, role public.member_role, joined_at timestamptz, last_sign_in_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select m.user_id, u.email::text, p.full_name, p.phone_e164, m.role, m.created_at, u.last_sign_in_at
  from public.company_members m
  join auth.users u on u.id = m.user_id
  left join public.profiles p on p.user_id = m.user_id
  where m.company_id = p_company and public.is_admin();
$$;

revoke execute on function public.log_admin_access(uuid, text, uuid) from public, anon;
revoke execute on function public.company_people(uuid) from public, anon;
grant execute on function public.log_admin_access(uuid, text, uuid) to authenticated;
grant execute on function public.company_people(uuid) to authenticated;
