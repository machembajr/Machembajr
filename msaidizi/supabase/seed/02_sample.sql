-- SAMPLE data for testing. Everything here has is_sample = true and "SAMPLE" in its name.
-- Passwords are NOT stored in the repo: replace __PW_A__, __PW_B__, __PW_ADMIN__ at apply time.
-- Buyers are fictional. CRB class limits here are PLACEHOLDERS, not official values.

-- Users ---------------------------------------------------------------------
do $$
declare
  u record;
begin
  for u in select * from (values
    ('11111111-1111-4111-8111-111111111111'::uuid, 'sample.owner.a@example.com', '__PW_A__', 'Sample Owner A', 'en'),
    ('22222222-2222-4222-8222-222222222222'::uuid, 'sample.owner.b@example.com', '__PW_B__', 'Sample Owner B', 'sw'),
    ('33333333-3333-4333-8333-333333333333'::uuid, 'sample.admin@example.com', '__PW_ADMIN__', 'Sample Procurement Expert', 'en')
  ) as t(id, email, pw, full_name, lang)
  loop
    if not exists (select 1 from auth.users where id = u.id) then
      insert into auth.users (instance_id, id, aud, role, email, encrypted_password, email_confirmed_at,
        raw_app_meta_data, raw_user_meta_data, created_at, updated_at,
        confirmation_token, email_change, email_change_token_new, recovery_token)
      values ('00000000-0000-0000-0000-000000000000', u.id, 'authenticated', 'authenticated', u.email,
        extensions.crypt(u.pw, extensions.gen_salt('bf')), now(),
        '{"provider":"email","providers":["email"]}'::jsonb,
        jsonb_build_object('full_name', u.full_name, 'preferred_language', u.lang),
        now(), now(), '', '', '', '');
      insert into auth.identities (id, user_id, provider_id, identity_data, provider, last_sign_in_at, created_at, updated_at)
      values (gen_random_uuid(), u.id, u.id::text,
        jsonb_build_object('sub', u.id::text, 'email', u.email, 'email_verified', true),
        'email', now(), now(), now());
    end if;
  end loop;
end $$;

update public.profiles set is_sample = true
where user_id in ('11111111-1111-4111-8111-111111111111','22222222-2222-4222-8222-222222222222','33333333-3333-4333-8333-333333333333');

insert into public.staff_roles (user_id, role) values ('33333333-3333-4333-8333-333333333333', 'admin')
on conflict (user_id) do nothing;

-- Companies -----------------------------------------------------------------
insert into public.companies (id, name, brela_reg_no, tin, region, district, special_group, created_by, is_sample) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Mfano Builders Ltd (SAMPLE)', 'SAMPLE-BRELA-001', 'SAMPLE-TIN-001', 'Dar es Salaam', 'Temeke', 'none', '11111111-1111-4111-8111-111111111111', true),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'Kijiji Works Co. (SAMPLE)', 'SAMPLE-BRELA-002', 'SAMPLE-TIN-002', 'Dar es Salaam', 'Ubungo', 'youth', '22222222-2222-4222-8222-222222222222', true)
on conflict (id) do nothing;

insert into public.company_members (company_id, user_id, role) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', '11111111-1111-4111-8111-111111111111', 'owner'),
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', '22222222-2222-4222-8222-222222222222', 'owner')
on conflict do nothing;

-- Company A profile
insert into public.company_documents (id, company_id, document_type_code, title, issue_date, expiry_date, is_sample) values
  ('a0000000-0000-4000-8000-000000000001', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'tax_clearance', 'SAMPLE Tax clearance 2026', current_date - 360, current_date + 5, true),
  ('a0000000-0000-4000-8000-000000000002', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'brela_incorporation', 'SAMPLE Certificate of incorporation', '2015-03-10', null, true),
  ('a0000000-0000-4000-8000-000000000003', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'crb_certificate', 'SAMPLE CRB certificate', current_date - 165, current_date + 200, true),
  ('a0000000-0000-4000-8000-000000000004', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'nssf_compliance', 'SAMPLE NSSF compliance', current_date - 375, current_date - 10, true),
  ('a0000000-0000-4000-8000-000000000005', 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'tin_certificate', 'SAMPLE TIN certificate', '2015-04-01', null, true)
on conflict (id) do nothing;

insert into public.company_crb_registrations (company_id, category, class, reg_no, expiry_date, document_id, is_sample) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'building', 5, 'SAMPLE-CRB-B5-001', current_date + 200, 'a0000000-0000-4000-8000-000000000003', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'civil', 6, 'SAMPLE-CRB-C6-001', current_date + 200, null, true);

insert into public.company_financials (company_id, year, turnover_tzs, is_sample) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2023, 450000000, true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2024, 520000000, true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 2025, 610000000, true)
on conflict (company_id, year) do nothing;

insert into public.company_credit_facilities (company_id, bank, amount_tzs, valid_until, is_sample) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'SAMPLE Bank', 150000000, current_date + 120, true);

insert into public.company_projects (company_id, name, client, category, value_tzs, start_date, end_date, status, remaining_value_tzs, role, is_sample) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'SAMPLE Kindergarten block, Temeke', 'SAMPLE client council', 'building', 280000000, '2023-06-01', '2024-05-30', 'completed', null, 'main', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'SAMPLE Drainage works, Kigamboni', 'SAMPLE client agency', 'civil', 150000000, '2022-08-01', '2023-03-15', 'completed', null, 'main', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'SAMPLE Office renovation, Ilala', 'SAMPLE private client', 'building', 90000000, current_date - 60, null, 'ongoing', 40000000, 'main', true);

insert into public.company_staff (company_id, name, position, qualification, years_experience, professional_body, reg_no, is_sample) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'SAMPLE Engineer Asha', 'Civil Engineer', 'BSc Civil Engineering', 8, 'ERB', 'SAMPLE-ERB-001', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'SAMPLE Foreman Juma', 'Site Foreman', 'FTC Building', 12, null, null, true);

insert into public.company_equipment (company_id, type, quantity, capacity, ownership, is_sample) values
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Concrete mixer', 2, '350 litres', 'owned', true),
  ('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa', 'Tipper truck', 1, '10 tonnes', 'leased', true);

-- Company B profile (small, youth group)
insert into public.company_documents (id, company_id, document_type_code, title, issue_date, expiry_date, is_sample) values
  ('b0000000-0000-4000-8000-000000000001', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'tax_clearance', 'SAMPLE Tax clearance (B)', current_date - 100, current_date + 265, true),
  ('b0000000-0000-4000-8000-000000000002', 'bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'special_group_registration', 'SAMPLE Youth group registration', current_date - 30, current_date + 335, true)
on conflict (id) do nothing;

insert into public.company_crb_registrations (company_id, category, class, reg_no, expiry_date, is_sample) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 'building', 7, 'SAMPLE-CRB-B7-002', current_date + 300, true);

insert into public.company_financials (company_id, year, turnover_tzs, is_sample) values
  ('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb', 2025, 120000000, true)
on conflict (company_id, year) do nothing;

-- Reference: buyers (fictional) and CRB limits (placeholders) ----------------
insert into public.buyers (id, name, type, region, is_sample) values
  ('c0000000-0000-4000-8000-000000000001', 'Sample Municipal Council (SAMPLE)', 'lga', 'Dar es Salaam', true),
  ('c0000000-0000-4000-8000-000000000002', 'Sample Water Authority (SAMPLE)', 'agency', 'Dar es Salaam', true),
  ('c0000000-0000-4000-8000-000000000003', 'Sample Rural Roads Agency (SAMPLE)', 'agency', 'Pwani', true),
  ('c0000000-0000-4000-8000-000000000004', 'Sample Regional Health Office (SAMPLE)', 'ministry', 'Dar es Salaam', true)
on conflict (id) do nothing;

insert into public.crb_class_limits (category, class, max_contract_value_tzs, source, is_sample)
select c.category::public.crb_category, v.class, v.limit_tzs,
  'SAMPLE PLACEHOLDER - not official. Replace with current CRB figures before launch.', true
from (values ('building'), ('civil')) as c(category)
cross join (values (1, null::numeric), (2, 10000000000), (3, 5000000000), (4, 2500000000),
                   (5, 1000000000), (6, 500000000), (7, 200000000)) as v(class, limit_tzs)
on conflict (category, class) do nothing;

-- Tenders (metadata only; requirements come from extraction + expert review) --
insert into public.tenders (id, ref_no, title, buyer_id, sector, works_category, region, procurement_method,
  crb_category_required, crb_class_required, estimated_value_tzs, jv_allowed, reserved_for_special_groups,
  published_on_source_at, closing_at, site_visit_at, site_visit_mandatory,
  bid_security_type, bid_security_amount_tzs, source, status, is_sample) values
  ('d0000000-0000-4000-8000-000000000001', 'SAMPLE/LGA/W/01', 'SAMPLE - Construction of a two-classroom block',
    'c0000000-0000-4000-8000-000000000001', 'Education', 'building', 'Dar es Salaam', 'National Competitive Tendering',
    'building', 6, 350000000, 'not_stated', 'no', current_date - 5, ((current_date + 20) + time '10:00') at time zone 'Africa/Dar_es_Salaam', ((current_date + 7) + time '10:00') at time zone 'Africa/Dar_es_Salaam', 'yes',
    'declaration', null, 'other', 'draft', true),
  ('d0000000-0000-4000-8000-000000000002', 'SAMPLE/RRA/W/02', 'SAMPLE - Rehabilitation of 3 km gravel road',
    'c0000000-0000-4000-8000-000000000003', 'Roads', 'civil', 'Pwani', 'National Competitive Tendering',
    'civil', 5, null, 'yes', 'not_stated', current_date - 3, ((current_date + 10) + time '11:00') at time zone 'Africa/Dar_es_Salaam', null, 'not_stated',
    'guarantee', 6000000, 'other', 'draft', true),
  ('d0000000-0000-4000-8000-000000000003', 'SAMPLE/WA/W/03', 'SAMPLE - Water supply pipeline extension (1.2 km)',
    'c0000000-0000-4000-8000-000000000002', 'Water', 'civil', 'Dar es Salaam', 'National Competitive Tendering',
    null, null, null, 'not_stated', 'not_stated', current_date - 1, ((current_date + 25) + time '10:00') at time zone 'Africa/Dar_es_Salaam', null, 'not_stated',
    'not_stated', null, 'other', 'draft', true),
  ('d0000000-0000-4000-8000-000000000004', 'SAMPLE/RHO/W/04', 'SAMPLE - Construction of a district hospital',
    'c0000000-0000-4000-8000-000000000004', 'Health', 'building', 'Dar es Salaam', 'International Competitive Tendering',
    'building', 2, 8000000000, 'no', 'no', current_date - 10, ((current_date + 30) + time '10:00') at time zone 'Africa/Dar_es_Salaam', null, 'not_stated',
    'guarantee', 160000000, 'other', 'draft', true)
on conflict (id) do nothing;
