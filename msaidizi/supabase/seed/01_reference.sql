-- Reference data. Safe to re-run.

insert into public.document_types (code, name_en, name_sw, has_expiry, default_validity_months, sort_order) values
  ('brela_incorporation', 'Certificate of incorporation / business registration (BRELA)', 'Cheti cha usajili wa kampuni (BRELA)', false, null, 10),
  ('tin_certificate', 'TIN certificate (TRA)', 'Cheti cha TIN (TRA)', false, null, 20),
  ('tax_clearance', 'Tax clearance certificate (TRA)', 'Cheti cha uthibitisho wa kulipa kodi (TRA)', true, 12, 30),
  ('vat_certificate', 'VAT registration certificate', 'Cheti cha usajili wa VAT', false, null, 40),
  ('crb_certificate', 'CRB registration certificate', 'Cheti cha usajili wa CRB', true, 12, 50),
  ('business_licence', 'Business licence', 'Leseni ya biashara', true, 12, 60),
  ('nssf_compliance', 'NSSF compliance certificate', 'Cheti cha utii wa NSSF', true, 12, 70),
  ('wcf_compliance', 'WCF compliance certificate', 'Cheti cha utii wa WCF', true, 12, 80),
  ('osha_compliance', 'OSHA compliance certificate', 'Cheti cha utii wa OSHA', true, 12, 90),
  ('audited_accounts', 'Audited financial statements', 'Taarifa za fedha zilizokaguliwa', false, null, 100),
  ('bank_statement', 'Bank statement', 'Taarifa ya benki', false, null, 110),
  ('credit_line_letter', 'Bank credit line letter', 'Barua ya benki ya mkopo (credit line)', true, 6, 120),
  ('completion_certificate', 'Completion certificate (past project)', 'Cheti cha kukamilisha mradi', false, null, 130),
  ('power_of_attorney', 'Power of attorney', 'Hati ya uwakilishi (power of attorney)', false, null, 140),
  ('special_group_registration', 'Special group registration (women / youth / PWD)', 'Usajili wa kundi maalum (wanawake / vijana / wenye ulemavu)', true, 12, 150),
  ('staff_cv', 'Staff CV / certificate', 'CV / cheti cha mtumishi', false, null, 160),
  ('equipment_proof', 'Equipment ownership or lease proof', 'Uthibitisho wa umiliki au ukodishaji wa mitambo', false, null, 170),
  ('other', 'Other document', 'Hati nyingine', false, null, 999)
on conflict (code) do update set name_en = excluded.name_en, name_sw = excluded.name_sw,
  has_expiry = excluded.has_expiry, default_validity_months = excluded.default_validity_months, sort_order = excluded.sort_order;
