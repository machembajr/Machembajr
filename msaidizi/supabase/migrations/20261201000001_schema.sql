-- Msaidizi v1 schema
-- Every content table carries is_sample so SAMPLE data can be labelled and removed.

create extension if not exists pgcrypto;
create extension if not exists pg_cron;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type public.lang as enum ('sw', 'en');
create type public.staff_role as enum ('admin', 'reviewer');
create type public.member_role as enum ('owner', 'member');
create type public.special_group as enum ('none', 'women', 'youth', 'pwd', 'elderly');
create type public.crb_category as enum ('building', 'civil', 'electrical', 'mechanical', 'specialist');
create type public.project_status as enum ('completed', 'ongoing');
create type public.project_role as enum ('main', 'sub', 'jv');
create type public.ownership as enum ('owned', 'leased');
create type public.buyer_type as enum ('ministry', 'agency', 'lga', 'parastatal', 'donor_project', 'private');
create type public.tender_source as enum ('nest', 'newspaper', 'buyer_site', 'other');
create type public.tender_status as enum ('draft', 'extracting', 'needs_review', 'published', 'closed', 'cancelled');
create type public.tri_state as enum ('yes', 'no', 'not_stated');
create type public.bid_security_type as enum ('guarantee', 'declaration', 'none', 'not_stated');
create type public.requirement_kind as enum (
  'crb_registration', 'experience', 'turnover', 'credit', 'staff', 'equipment',
  'document', 'bid_security', 'key_date', 'eligibility', 'other');
create type public.confidence as enum ('high', 'medium', 'low');
create type public.review_status as enum ('ai_draft', 'approved', 'edited', 'rejected', 'added_by_expert');
create type public.run_status as enum ('running', 'succeeded', 'failed');
create type public.verdict as enum ('yes', 'not_yet', 'no');
create type public.fit_label as enum ('good_fit', 'needs_partner', 'too_large', 'check_manually');
create type public.item_status as enum ('met', 'missing', 'unclear');
create type public.notification_kind as enum ('doc_expiring', 'doc_expired', 'tender_closing', 'requirements_changed');

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Identity and access
-- ---------------------------------------------------------------------------
create table public.profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  full_name text,
  phone_e164 text check (phone_e164 is null or phone_e164 ~ '^\+[1-9][0-9]{7,14}$'),
  preferred_language public.lang not null default 'sw',
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.staff_roles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  role public.staff_role not null,
  created_at timestamptz not null default now()
);

create table public.companies (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) > 1),
  brela_reg_no text,
  tin text,
  vat_no text,
  region text,
  district text,
  address text,
  special_group public.special_group not null default 'none',
  referral_source text,
  created_by uuid references auth.users(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.company_members (
  company_id uuid not null references public.companies(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  role public.member_role not null default 'member',
  created_at timestamptz not null default now(),
  primary key (company_id, user_id)
);
create index on public.company_members (user_id);

-- Security-definer helpers (bypass RLS internally, so policies don't recurse)
create or replace function public.is_staff() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_roles where user_id = auth.uid());
$$;

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.staff_roles where user_id = auth.uid() and role = 'admin');
$$;

create or replace function public.is_company_member(cid uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.company_members where company_id = cid and user_id = auth.uid());
$$;

-- Safe uuid parse for storage paths
create or replace function public.try_uuid(t text) returns uuid
language plpgsql immutable set search_path = '' as $$
begin
  return t::uuid;
exception when others then
  return null;
end $$;

-- New auth user -> profile row
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (user_id, full_name, preferred_language)
  values (
    new.id,
    nullif(new.raw_user_meta_data->>'full_name', ''),
    case when new.raw_user_meta_data->>'preferred_language' = 'en' then 'en'::public.lang else 'sw'::public.lang end
  )
  on conflict (user_id) do nothing;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Create a company and make the caller its owner (one company per user in v1)
create or replace function public.create_my_company(p_name text, p_region text default null, p_referral_source text default null)
returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if auth.uid() is null then
    raise exception 'not authenticated';
  end if;
  if exists (select 1 from public.company_members where user_id = auth.uid()) then
    raise exception 'user already belongs to a company';
  end if;
  insert into public.companies (name, region, referral_source, created_by)
  values (trim(p_name), p_region, p_referral_source, auth.uid())
  returning id into v_id;
  insert into public.company_members (company_id, user_id, role) values (v_id, auth.uid(), 'owner');
  return v_id;
end $$;

-- ---------------------------------------------------------------------------
-- Company profile
-- ---------------------------------------------------------------------------
create table public.document_types (
  code text primary key,
  name_en text not null,
  name_sw text not null,
  has_expiry boolean not null default false,
  default_validity_months int,
  sort_order int not null default 100,
  is_sample boolean not null default false
);

create table public.company_documents (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  document_type_code text not null references public.document_types(code),
  title text not null,
  storage_path text,
  issue_date date,
  expiry_date date,
  notes text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (expiry_date is null or issue_date is null or expiry_date >= issue_date)
);
create index on public.company_documents (company_id);
create index on public.company_documents (expiry_date);

create table public.company_crb_registrations (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  category public.crb_category not null,
  class int not null check (class between 1 and 7),
  reg_no text,
  expiry_date date,
  document_id uuid references public.company_documents(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.company_crb_registrations (company_id);

create table public.company_financials (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  year int not null check (year between 1990 and 2100),
  turnover_tzs numeric(18,2) not null check (turnover_tzs >= 0),
  document_id uuid references public.company_documents(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (company_id, year)
);

create table public.company_credit_facilities (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  bank text not null,
  amount_tzs numeric(18,2) not null check (amount_tzs >= 0),
  valid_until date,
  document_id uuid references public.company_documents(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.company_credit_facilities (company_id);

create table public.company_projects (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  client text,
  category public.crb_category,
  value_tzs numeric(18,2) check (value_tzs is null or value_tzs >= 0),
  start_date date,
  end_date date,
  status public.project_status not null default 'completed',
  remaining_value_tzs numeric(18,2) check (remaining_value_tzs is null or remaining_value_tzs >= 0),
  role public.project_role not null default 'main',
  completion_doc_id uuid references public.company_documents(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.company_projects (company_id);

create table public.company_staff (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  name text not null,
  position text not null,
  qualification text,
  years_experience int check (years_experience is null or years_experience between 0 and 70),
  professional_body text,
  reg_no text,
  cv_doc_id uuid references public.company_documents(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.company_staff (company_id);

create table public.company_equipment (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  type text not null,
  quantity int not null default 1 check (quantity > 0),
  capacity text,
  ownership public.ownership not null default 'owned',
  document_id uuid references public.company_documents(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.company_equipment (company_id);

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  company_id uuid references public.companies(id) on delete cascade,
  kind public.notification_kind not null,
  ref_id uuid,
  dedupe_key text not null,
  payload jsonb not null default '{}'::jsonb,
  channel text not null default 'in_app' check (channel in ('in_app', 'email')),
  send_at timestamptz not null default now(),
  sent_at timestamptz,
  read_at timestamptz,
  created_at timestamptz not null default now(),
  unique (user_id, dedupe_key)
);
create index on public.notifications (user_id, read_at);

-- ---------------------------------------------------------------------------
-- Reference data
-- ---------------------------------------------------------------------------
create table public.buyers (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  type public.buyer_type not null,
  region text,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.crb_class_limits (
  id uuid primary key default gen_random_uuid(),
  category public.crb_category not null,
  class int not null check (class between 1 and 7),
  max_contract_value_tzs numeric(18,2),  -- null = no upper limit
  source text not null,
  verified_at date,
  verified_by uuid references auth.users(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (category, class)
);

-- ---------------------------------------------------------------------------
-- Tenders
-- ---------------------------------------------------------------------------
create table public.tenders (
  id uuid primary key default gen_random_uuid(),
  ref_no text,
  title text not null,
  buyer_id uuid references public.buyers(id) on delete set null,
  sector text,
  works_category public.crb_category,
  region text,
  procurement_method text,
  crb_category_required public.crb_category,
  crb_class_required int check (crb_class_required is null or crb_class_required between 1 and 7),
  estimated_value_tzs numeric(18,2) check (estimated_value_tzs is null or estimated_value_tzs >= 0),
  value_stated boolean generated always as (estimated_value_tzs is not null) stored,
  reserved_for_special_groups public.tri_state not null default 'not_stated',
  jv_allowed public.tri_state not null default 'not_stated',
  published_on_source_at date,
  closing_at timestamptz,
  clarification_deadline timestamptz,
  site_visit_at timestamptz,
  site_visit_mandatory public.tri_state not null default 'not_stated',
  bid_validity_days int,
  bid_security_type public.bid_security_type not null default 'not_stated',
  bid_security_amount_tzs numeric(18,2),
  source public.tender_source not null default 'other',
  source_url text,
  status public.tender_status not null default 'draft',
  requirements_changed_at timestamptz,
  created_by uuid references auth.users(id) on delete set null,
  published_by uuid references auth.users(id) on delete set null,
  published_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.tenders (status, closing_at);

create table public.tender_files (
  id uuid primary key default gen_random_uuid(),
  tender_id uuid not null references public.tenders(id) on delete cascade,
  storage_path text not null,
  file_name text,
  version int not null default 1,
  is_addendum boolean not null default false,
  page_count int,
  uploaded_by uuid references auth.users(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.tender_files (tender_id);

create table public.tender_pages (
  id uuid primary key default gen_random_uuid(),
  tender_file_id uuid not null references public.tender_files(id) on delete cascade,
  page_no int not null check (page_no >= 1),
  text text not null default '',
  unique (tender_file_id, page_no)
);

create table public.extraction_runs (
  id uuid primary key default gen_random_uuid(),
  tender_id uuid not null references public.tenders(id) on delete cascade,
  tender_file_ids uuid[] not null default '{}',
  model text not null,
  prompt_version text not null,
  input_mode text,
  status public.run_status not null default 'running',
  raw_output jsonb,
  error text,
  tokens_in int,
  tokens_out int,
  started_by uuid references auth.users(id) on delete set null,
  started_at timestamptz not null default now(),
  finished_at timestamptz
);
create index on public.extraction_runs (tender_id);

create table public.tender_requirements (
  id uuid primary key default gen_random_uuid(),
  tender_id uuid not null references public.tenders(id) on delete cascade,
  extraction_run_id uuid references public.extraction_runs(id) on delete set null,
  kind public.requirement_kind not null,
  text_en text not null,
  text_sw text,
  params jsonb not null default '{}'::jsonb,
  mandatory boolean not null default true,
  source_file_id uuid references public.tender_files(id) on delete set null,
  source_page int,
  source_clause text,
  source_quote text,
  citation_verified boolean not null default false,
  confidence public.confidence not null default 'low',
  review_status public.review_status not null default 'ai_draft',
  reviewer_note text,
  reviewed_by uuid references auth.users(id) on delete set null,
  reviewed_at timestamptz,
  is_sample boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on public.tender_requirements (tender_id);

create table public.audit_log (
  id bigint generated always as identity primary key,
  actor_id uuid,
  entity text not null,
  entity_id uuid,
  action text not null,
  before jsonb,
  after jsonb,
  created_at timestamptz not null default now()
);
create index on public.audit_log (entity, entity_id);

-- ---------------------------------------------------------------------------
-- Eligibility
-- ---------------------------------------------------------------------------
create table public.eligibility_checks (
  id uuid primary key default gen_random_uuid(),
  company_id uuid not null references public.companies(id) on delete cascade,
  tender_id uuid not null references public.tenders(id) on delete cascade,
  verdict public.verdict not null,
  label public.fit_label not null,
  rules_version text not null,
  summary jsonb not null default '{}'::jsonb,
  requirements_snapshot_at timestamptz not null default now(),
  created_by uuid references auth.users(id) on delete set null,
  is_sample boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.eligibility_checks (company_id, tender_id, created_at desc);

create table public.eligibility_check_items (
  id uuid primary key default gen_random_uuid(),
  check_id uuid not null references public.eligibility_checks(id) on delete cascade,
  requirement_id uuid references public.tender_requirements(id) on delete set null,
  status public.item_status not null,
  reason_code text not null,
  evidence_table text,
  evidence_id uuid,
  explanation_en text not null,
  explanation_sw text not null,
  partner_could_fill boolean not null default false,
  created_at timestamptz not null default now()
);
create index on public.eligibility_check_items (check_id);

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
do $$
declare t text;
begin
  foreach t in array array['profiles','companies','company_documents','company_crb_registrations',
    'company_financials','company_credit_facilities','company_projects','company_staff',
    'company_equipment','buyers','crb_class_limits','tenders','tender_requirements']
  loop
    execute format('create trigger touch_%1$s before update on public.%1$s for each row execute function public.touch_updated_at()', t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Audit triggers (tenders + requirements)
-- ---------------------------------------------------------------------------
create or replace function public.write_audit() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.audit_log (actor_id, entity, entity_id, action, before, after)
  values (
    auth.uid(),
    tg_table_name,
    coalesce(new.id, old.id),
    lower(tg_op),
    case when tg_op in ('UPDATE','DELETE') then to_jsonb(old) end,
    case when tg_op in ('INSERT','UPDATE') then to_jsonb(new) end
  );
  return coalesce(new, old);
end $$;

create trigger audit_tenders after insert or update or delete on public.tenders
  for each row execute function public.write_audit();
create trigger audit_tender_requirements after insert or update or delete on public.tender_requirements
  for each row execute function public.write_audit();
create trigger audit_crb_class_limits after insert or update or delete on public.crb_class_limits
  for each row execute function public.write_audit();

-- ---------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------
alter table public.profiles enable row level security;
alter table public.staff_roles enable row level security;
alter table public.companies enable row level security;
alter table public.company_members enable row level security;
alter table public.document_types enable row level security;
alter table public.company_documents enable row level security;
alter table public.company_crb_registrations enable row level security;
alter table public.company_financials enable row level security;
alter table public.company_credit_facilities enable row level security;
alter table public.company_projects enable row level security;
alter table public.company_staff enable row level security;
alter table public.company_equipment enable row level security;
alter table public.notifications enable row level security;
alter table public.buyers enable row level security;
alter table public.crb_class_limits enable row level security;
alter table public.tenders enable row level security;
alter table public.tender_files enable row level security;
alter table public.tender_pages enable row level security;
alter table public.extraction_runs enable row level security;
alter table public.tender_requirements enable row level security;
alter table public.audit_log enable row level security;
alter table public.eligibility_checks enable row level security;
alter table public.eligibility_check_items enable row level security;

-- profiles: own row only
create policy profiles_select on public.profiles for select to authenticated using (user_id = (select auth.uid()));
create policy profiles_update on public.profiles for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- staff_roles: read own role; writes only via service role / SQL
create policy staff_roles_select on public.staff_roles for select to authenticated using (user_id = (select auth.uid()));

-- companies: members only (insert only through create_my_company)
create policy companies_select on public.companies for select to authenticated using (public.is_company_member(id));
create policy companies_update on public.companies for update to authenticated
  using (public.is_company_member(id)) with check (public.is_company_member(id));

create policy company_members_select on public.company_members for select to authenticated
  using (public.is_company_member(company_id));

-- company-owned tables: full CRUD for members of that company only
do $$
declare t text;
begin
  foreach t in array array['company_documents','company_crb_registrations','company_financials',
    'company_credit_facilities','company_projects','company_staff','company_equipment']
  loop
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (public.is_company_member(company_id))', t);
    execute format('create policy %1$s_insert on public.%1$s for insert to authenticated with check (public.is_company_member(company_id))', t);
    execute format('create policy %1$s_update on public.%1$s for update to authenticated using (public.is_company_member(company_id)) with check (public.is_company_member(company_id))', t);
    execute format('create policy %1$s_delete on public.%1$s for delete to authenticated using (public.is_company_member(company_id))', t);
  end loop;
end $$;

-- notifications: own only (rows are created by the reminder job)
create policy notifications_select on public.notifications for select to authenticated using (user_id = (select auth.uid()));
create policy notifications_update on public.notifications for update to authenticated
  using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

-- reference data: everyone signed in reads, admins write
do $$
declare t text;
begin
  foreach t in array array['document_types','buyers','crb_class_limits']
  loop
    execute format('create policy %1$s_select on public.%1$s for select to authenticated using (true)', t);
    execute format('create policy %1$s_write on public.%1$s for all to authenticated using (public.is_admin()) with check (public.is_admin())', t);
  end loop;
end $$;

-- tenders: companies see published/closed; staff see and manage everything
create policy tenders_select on public.tenders for select to authenticated
  using (status in ('published', 'closed') or public.is_staff());
create policy tenders_write on public.tenders for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy tender_files_select on public.tender_files for select to authenticated
  using (public.is_staff() or exists (select 1 from public.tenders t where t.id = tender_id and t.status in ('published','closed')));
create policy tender_files_write on public.tender_files for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy tender_pages_staff on public.tender_pages for all to authenticated
  using (public.is_staff()) with check (public.is_staff());
create policy extraction_runs_staff on public.extraction_runs for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy tender_requirements_select on public.tender_requirements for select to authenticated
  using (
    public.is_staff()
    or (review_status in ('approved', 'edited', 'added_by_expert')
        and exists (select 1 from public.tenders t where t.id = tender_id and t.status in ('published','closed')))
  );
create policy tender_requirements_write on public.tender_requirements for all to authenticated
  using (public.is_staff()) with check (public.is_staff());

create policy audit_log_select on public.audit_log for select to authenticated using (public.is_staff());

-- eligibility: own company only
create policy eligibility_checks_select on public.eligibility_checks for select to authenticated
  using (public.is_company_member(company_id));
create policy eligibility_checks_insert on public.eligibility_checks for insert to authenticated
  with check (public.is_company_member(company_id) and created_by = (select auth.uid()));
create policy eligibility_items_select on public.eligibility_check_items for select to authenticated
  using (exists (select 1 from public.eligibility_checks c where c.id = check_id and public.is_company_member(c.company_id)));
create policy eligibility_items_insert on public.eligibility_check_items for insert to authenticated
  with check (exists (select 1 from public.eligibility_checks c where c.id = check_id and public.is_company_member(c.company_id)));

-- Lock down helper functions
revoke execute on function public.create_my_company(text, text, text) from public, anon;
grant execute on function public.create_my_company(text, text, text) to authenticated;
revoke execute on function public.handle_new_user() from public, anon, authenticated;
revoke execute on function public.write_audit() from public, anon, authenticated;

-- ---------------------------------------------------------------------------
-- Storage
-- ---------------------------------------------------------------------------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('company-docs', 'company-docs', false, 10485760, array['application/pdf','image/jpeg','image/png','image/webp']),
  ('tender-docs', 'tender-docs', false, 31457280, array['application/pdf'])
on conflict (id) do nothing;

-- company-docs/{company_id}/...
create policy company_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'company-docs' and public.is_company_member(public.try_uuid((storage.foldername(name))[1])));
create policy company_docs_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'company-docs' and public.is_company_member(public.try_uuid((storage.foldername(name))[1])));
create policy company_docs_update on storage.objects for update to authenticated
  using (bucket_id = 'company-docs' and public.is_company_member(public.try_uuid((storage.foldername(name))[1])));
create policy company_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'company-docs' and public.is_company_member(public.try_uuid((storage.foldername(name))[1])));

-- tender-docs/{tender_id}/...
create policy tender_docs_select on storage.objects for select to authenticated
  using (bucket_id = 'tender-docs' and (
    public.is_staff()
    or exists (select 1 from public.tenders t
               where t.id = public.try_uuid((storage.foldername(name))[1]) and t.status in ('published','closed'))));
create policy tender_docs_write on storage.objects for insert to authenticated
  with check (bucket_id = 'tender-docs' and public.is_staff());
create policy tender_docs_update on storage.objects for update to authenticated
  using (bucket_id = 'tender-docs' and public.is_staff());
create policy tender_docs_delete on storage.objects for delete to authenticated
  using (bucket_id = 'tender-docs' and public.is_staff());

-- ---------------------------------------------------------------------------
-- Reminders: document expiry (30 / 7 / 0 days, and expired), daily
-- ---------------------------------------------------------------------------
create or replace function public.generate_document_reminders(p_today date default current_date)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_count int;
begin
  with due as (
    select d.id, d.company_id, d.title, d.expiry_date, d.is_sample,
      case
        when d.expiry_date < p_today then 'expired'
        when d.expiry_date - p_today <= 0 then 'd0'
        when d.expiry_date - p_today <= 7 then 'd7'
        when d.expiry_date - p_today <= 30 then 'd30'
      end as bucket
    from public.company_documents d
    where d.expiry_date is not null and d.expiry_date <= p_today + 30
  ), ins as (
    insert into public.notifications (user_id, company_id, kind, ref_id, dedupe_key, payload)
    select m.user_id, due.company_id,
      case when due.bucket = 'expired' then 'doc_expired'::public.notification_kind else 'doc_expiring'::public.notification_kind end,
      due.id,
      'doc:' || due.id || ':' || due.bucket || ':' || due.expiry_date,
      jsonb_build_object('title', due.title, 'expiry_date', due.expiry_date,
                         'days_left', due.expiry_date - p_today, 'is_sample', due.is_sample)
    from due join public.company_members m on m.company_id = due.company_id
    where due.bucket is not null
    on conflict (user_id, dedupe_key) do nothing
    returning 1
  )
  select count(*) into v_count from ins;
  return v_count;
end $$;
revoke execute on function public.generate_document_reminders(date) from public, anon, authenticated;

-- Close tenders whose closing time has passed
create or replace function public.close_past_tenders() returns int
language plpgsql security definer set search_path = '' as $$
declare v int;
begin
  update public.tenders set status = 'closed'
  where status = 'published' and closing_at is not null and closing_at < now();
  get diagnostics v = row_count;
  return v;
end $$;
revoke execute on function public.close_past_tenders() from public, anon, authenticated;

select cron.schedule('msaidizi-doc-reminders', '15 3 * * *', $$select public.generate_document_reminders()$$);
select cron.schedule('msaidizi-close-tenders', '*/30 * * * *', $$select public.close_past_tenders()$$);
