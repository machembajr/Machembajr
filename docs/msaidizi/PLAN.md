# Msaidizi: v1 plan

Status: approved on 2026-12-01 and built. See `msaidizi/README.md` for the implementation, tests and launch checklist.

---

## 1. Co-founder review: what would make this the No. 1 AI tender business in Tanzania

The brief is solid: narrow user (small Dar contractors), clear job ("can I bid, and what am I missing?"), honest rules. To lead the market, the product has to be **more trustworthy than a consultant and faster than reading the tender**. These changes get it there.

### A. Changes to v1 (recommended, small cost, large payoff)

1. **The AI reads, code decides.** The AI only extracts requirements, with citations. The Yes / Not yet / No verdict comes from a plain, tested rules engine that compares extracted requirements with the company profile. This makes verdicts explainable, repeatable and auditable, and it stops the AI from inventing a verdict.
2. **Every citation is machine-checked.** The AI must return the exact quote and page number. We store each page's text and check that the quote really appears on that page. If it does not, the item becomes "Check manually". This is the strongest guard against invented requirements.
3. **Read tenders the way PPRA writes them.** Most public tenders follow PPRA standard bidding documents: Instructions to Bidders, the **Bid Data Sheet** and the **Evaluation and Qualification Criteria** section. We point the AI at those sections first. That is where deadlines, bid security, CRB class, turnover, experience, staff and equipment live.
4. **Profile fields that tenders actually test.** The brief lists registration, tax, class, experience, staff and equipment. Real qualification criteria also check:
   - average annual turnover (last 3 to 5 years)
   - liquid assets or access to credit (bank credit line letter)
   - current workload (ongoing contracts and their remaining value)
   - similar works: number of contracts of a stated value and nature within N years
   - key staff: qualification, years of experience, professional registration (ERB, AQRB)
   - litigation history, and no debarment

   Without these fields the check would say "unclear" on half of every tender.
5. **Separate bid security from a bid-securing declaration.** Many tenders accept a declaration instead of a bank guarantee. Small firms care a lot about this difference.
6. **Track every critical date.** Capture more than the closing date: clarification deadline, **mandatory site visit or pre-bid meeting** (missing it often disqualifies), bid validity and opening date.
7. **Addenda.** Tenders change. We keep file versions and rerun the extraction and checks when an addendum is uploaded, and we flag "Requirements changed since your last check".
8. **Expert approval before companies see results.** In v1, a tender is visible to companies only after a procurement expert has approved its extraction. Quality beats volume, and a "Verified by expert" badge is our trust brand.
9. **Special-group set-asides.** The procurement law reserves a share of procurement for special groups (women, youth, persons with disabilities, elderly). We capture "special group registration" in the profile and the "reserved for special groups" flag on tenders. This is cheap to add and a real advantage for many small firms.
10. **Privacy by design.** We follow the Personal Data Protection Act 2022 (registration with the PDPC). The AI reads **only public tender documents** in v1, never company documents. Company files stay in private storage behind row-level security.
11. **Sample data is labelled at the data level** (`is_sample` column) and shown with a visible "SAMPLE / MFANO" badge. Sample buyers are fictional ("Sample Municipal Council"), never real entities.

### B. Building the moat (after v1; design the schema for it now)

| Moat | Why it wins | What v1 does now |
|---|---|---|
| **Accuracy you can prove** | A 30-tender "golden set" labelled by our expert. We publish the extraction accuracy and track it every time the prompt or model changes. | Store prompt version, model and every correction made by a reviewer. |
| **Outcome data** | Companies record bid, won, lost or disqualified, with the reason. Over time we learn which buyers disqualify for what. No competitor has this. | Leave room for a `bid_outcomes` table; capture "I plan to bid". |
| **Award and price intelligence** | Award notices show who won, at what price and for which buyer, so "similar contracts were awarded at TZS X to Y". | `buyers` is a proper table, not free text. |
| **Readiness, not only matching** | "You are 2 documents away from 14 open tenders" brings users back every week. | Readiness score from the vault plus approved tenders. |
| **Distribution** | Partnerships with contractor associations, CRB trainings, banks and insurers (bid bonds), and hardware suppliers. | Tag each company with its referral source at sign-up. |
| **Channels Tanzanians use** | WhatsApp alerts, M-Pesa, Airtel Money and Tigo Pesa payments, phone-number login. | Store the phone number in E.164 format; keep alerts as an outbox table so we can add channels later. |
| **Partner matching (JV)** | "Needs partner" leads directly to a marketplace of complementary firms. | Each check item records *which gap* a partner would fill. |

### C. What we will not do (this protects the brand)

- No win predictions, no bid prices, no auto-submission, no NeST credentials.
- No AI verdict without a citation. No requirement without a page and quote.
- Do not bury "Check manually". It is a feature, not a failure.

---

## 2. Architecture

| Layer | Choice | Why |
|---|---|---|
| Frontend | Next.js (App Router) + TypeScript + Tailwind, built as a PWA | Mobile-first, installable, works on low bandwidth, easy to host |
| i18n | `next-intl`, Swahili and English message files, language switch on every screen | Swahili first-class from day one |
| Auth, DB, files | Supabase Auth (email + password / magic link; phone OTP later), Postgres with row-level security on every table, private Storage buckets with signed URLs | Data isolation is enforced in the database, not only in the UI |
| AI | Server-side only (Supabase Edge Function or Next.js server route), Claude API with PDF input (handles scanned PDFs), strict JSON output schema | No AI keys in the browser; structured output; citations |
| Rules engine | Pure TypeScript module with unit tests | Deterministic, explainable verdicts |
| Jobs | `pg_cron` daily: expiry reminders and closing-date updates | No extra infrastructure |
| Hosting | Vercel (frontend) + Supabase (closest region) | Both already connected to your accounts |
| Tests | Vitest (rules, parsing), RLS tests (two sample companies cannot see each other), Playwright at phone width | Each feature ships with tests |

---

## 3. Screens (mobile-first, about 360px wide)

### Company user

| # | Screen | Contents |
|---|---|---|
| C1 | Welcome / language | Swahili / English choice, what Msaidizi does and does not do |
| C2 | Sign up / Log in | Email + password or magic link; accept terms and the data-protection notice |
| C3 | Onboarding wizard (save and continue) | 1 Company basics (name, BRELA no., TIN, VAT, region) → 2 CRB registrations (category + class + expiry, several allowed) → 3 Tax and legal (tax clearance, business licence, NSSF/WCF, special-group status) → 4 Experience (projects) → 5 Staff → 6 Equipment → 7 Finances (turnover by year, credit line, ongoing contracts). Shows a completeness percentage. |
| C4 | Home | Readiness score; documents expiring in 30 days; tenders closing soon; "Approved tenders you may fit" |
| C5 | Document vault | List grouped by type, expiry badges (Valid / Expires in N days / Expired), upload (camera or file), set issue and expiry dates, private preview |
| C6 | Tender list | Search; filter bottom sheet: sector, region, closing date, buyer, contractor class, contract value; "Value not stated" chip; "Verified by expert" badge; days left |
| C7 | Tender detail | Key facts (buyer, ref no., closing date and time, site visit, bid security or declaration, value), each with a "Source: p. 12, BDS ITB 19.1" link that opens the quote; required documents; qualification requirements; "Can I bid?" button |
| C8 | "Can I bid?" result | Verdict (Yes / Not yet / No) + label (Good fit / Needs partner / Too large for now / Check manually); checklist split into Met / Missing / Unclear, each with the tender citation and the matching profile record or document; "What to do next"; fixed disclaimer: "This is guidance, not a guarantee. Always read the full tender." |
| C9 | Company profile and settings | Edit profile sections, language, log out |

### Admin / procurement expert

| # | Screen | Contents |
|---|---|---|
| A1 | Tender queue | Tabs: Draft · Extracting · Needs review · Published · Closed. Counts and age |
| A2 | Add tender | Manual form and/or PDF upload(s), mark as addendum, buyer picker |
| A3 | Review extraction | PDF page viewer next to the extracted fields; every field shows its quote, page, confidence and a "citation verified" tick. Approve / Edit / Reject per item; add missing requirements by hand. All edits are logged. |
| A4 | Publish | Checklist (all critical fields reviewed) → Publish |
| A5 | Reference data | CRB categories, classes and value limits (with source and "last verified" date), document types, buyers, sectors |
| A6 | Accuracy panel | Per-tender correction rate, compared across prompt versions (simple table) |

---

## 4. Database tables (Supabase Postgres)

Every table has `id uuid`, `created_at` and `updated_at`. Every content table also has `is_sample boolean default false`.

### Identity and access
| Table | Key columns | Access (RLS) |
|---|---|---|
| `profiles` | user_id (auth), full_name, phone_e164, preferred_language (`sw`/`en`) | The user only |
| `staff_roles` | user_id, role (`admin`, `reviewer`) | Read: self. Write: admins only (via service role) |
| `companies` | name, brela_reg_no, tin, vat_no, region, district, address, special_group (`none`/`women`/`youth`/`pwd`/`elderly`), referral_source | Company members only |
| `company_members` | company_id, user_id, role (`owner`, `member`) | Company members only |

### Company profile
| Table | Key columns |
|---|---|
| `company_crb_registrations` | company_id, category (`building`/`civil`/`electrical`/`mechanical`/`specialist`), class, reg_no, expiry_date, document_id |
| `company_financials` | company_id, year, turnover_tzs, document_id |
| `company_credit_facilities` | company_id, bank, amount_tzs, valid_until, document_id |
| `company_projects` | company_id, name, client, category, value_tzs, start_date, end_date, status (`completed`/`ongoing`), remaining_value_tzs, role (`main`/`sub`/`jv`), completion_doc_id |
| `company_staff` | company_id, name, position, qualification, years_experience, professional_body, reg_no, cv_doc_id |
| `company_equipment` | company_id, type, quantity, capacity, ownership (`owned`/`leased`), document_id |

RLS on all of these: member of `company_id` only.

### Document vault
| Table | Key columns |
|---|---|
| `document_types` | code, name_en, name_sw, has_expiry, default_validity_months (reference, admin-editable) |
| `company_documents` | company_id, document_type_code, title, storage_path, issue_date, expiry_date, notes |
| `notifications` | user_id, company_id, kind (`doc_expiring`, `doc_expired`, `tender_closing`, `requirements_changed`), payload, channel (`in_app`, `email`), send_at, sent_at, read_at |

Storage bucket `company-docs` is private, with the path `{company_id}/…`. The policy checks company membership. Files are opened only with short-lived signed URLs.

### Tenders (public to signed-in users only once published)
| Table | Key columns |
|---|---|
| `buyers` | name, type (`ministry`/`agency`/`lga`/`parastatal`/`donor_project`/`private`), region |
| `tenders` | ref_no, title, buyer_id, sector, works_category, region, procurement_method, crb_category_required, crb_class_required, estimated_value_tzs (nullable), value_stated (bool), reserved_for_special_groups, jv_allowed (`yes`/`no`/`not_stated`), published_at, closing_at, clarification_deadline, site_visit_at, site_visit_mandatory, bid_validity_days, bid_security_type (`guarantee`/`declaration`/`none`/`not_stated`), bid_security_amount_tzs, source (`nest`/`newspaper`/`buyer_site`/`other`), source_url, status (`draft`/`extracting`/`needs_review`/`published`/`closed`/`cancelled`), published_by, published_at |
| `tender_files` | tender_id, storage_path, version, is_addendum, page_count, uploaded_by |
| `tender_pages` | tender_file_id, page_no, text (used to verify citations and for search) |
| `extraction_runs` | tender_id, tender_file_ids[], model, prompt_version, status, raw_output jsonb, error, tokens_in, tokens_out, started_at, finished_at |
| `tender_requirements` | tender_id, extraction_run_id, kind (`crb_registration`/`experience`/`turnover`/`credit`/`staff`/`equipment`/`document`/`bid_security`/`key_date`/`eligibility`/`other`), text_en, text_sw, params jsonb (e.g. `{"min_contracts":2,"min_value_tzs":500000000,"within_years":5}`), mandatory (bool), source_file_id, source_page, source_clause, source_quote, citation_verified (bool), confidence (`high`/`medium`/`low`), review_status (`ai_draft`/`approved`/`edited`/`rejected`/`added_by_expert`), reviewed_by, reviewed_at |
| `audit_log` | actor_id, entity, entity_id, action, before jsonb, after jsonb |

RLS: companies can read `tenders` and approved `tender_requirements` only when `status = 'published'`. Draft tenders, runs, pages and the audit log are visible to `staff_roles` only. Storage bucket `tender-docs` is readable once the tender is published.

### Eligibility ("Can I bid?")
| Table | Key columns |
|---|---|
| `crb_class_limits` | category, class, max_contract_value_tzs, source, verified_at, verified_by (reference, admin-maintained, never hard-coded) |
| `eligibility_checks` | company_id, tender_id, verdict (`yes`/`not_yet`/`no`), label (`good_fit`/`needs_partner`/`too_large`/`check_manually`), rules_version, requirements_snapshot_at, created_by |
| `eligibility_check_items` | check_id, requirement_id, status (`met`/`missing`/`unclear`), evidence_table, evidence_id, reason_code, explanation_en, explanation_sw, partner_could_fill (bool) |

RLS: company members only.

---

## 5. "Can I bid?" rules (deterministic, unit-tested)

Each **approved** requirement is scored as:
- **Met**: profile data or a valid (unexpired on the closing date) vault document clearly satisfies it.
- **Missing**: the profile clearly falls short, or a document is absent or expires before the closing date.
- **Unclear**: the requirement is not machine-checkable, the profile field is empty, or the tender value is not stated where it matters.

Verdict and label:

| Situation | Verdict | Label |
|---|---|---|
| All mandatory items met | Yes | Good fit |
| Only fixable gaps (missing or expired documents, profile fields to fill) | Not yet | Good fit |
| Gaps are experience, turnover, staff or equipment, and the tender allows a JV | Not yet | Needs partner |
| Wrong CRB category, or the tender value exceeds the company's class limit, or required turnover/experience is far beyond the profile, with no JV route | No | Too large for now |
| Any mandatory item unclear, or JV status not stated where it decides the result | Not yet | Check manually |

"Check manually" always wins over the other labels when a mandatory item is unclear. We never upgrade an unclear item to met.

---

## 6. AI extraction pipeline

1. Admin uploads the PDF → store it → extract the text of each page into `tender_pages` (scanned pages go through the model's vision input).
2. Call the model with the PDF, a fixed JSON schema and these instructions: extract only what is written; for every item give the page, clause and exact quote; use `not_stated` when absent; do not infer values.
3. Validate the JSON against the schema. Check every quote against `tender_pages` (normalised whitespace). On failure, set `citation_verified = false` and `confidence = low`.
4. Save the run and the requirements with status `ai_draft`; tender moves to `needs_review`.
5. The expert reviews them in A3 and publishes.

Prompt and model are versioned; corrections are logged so we can measure accuracy.

---

## 7. Build order (one feature at a time, each tested with SAMPLE data)

| Step | Feature | Done when |
|---|---|---|
| 0 | Scaffold: Next.js PWA, Supabase project, auth, i18n (sw/en), base RLS, sample-data seed script, SAMPLE badge | Two sample users log in; switching language works; RLS test passes |
| 1 | Company sign-up and profile (C2, C3, C9) | Wizard saves all sections; company A cannot read company B (automated test) |
| 2 | Document vault and expiry reminders (C5, notifications, daily job) | Upload, preview and expiry badges work; reminders are created at 30/7/0 days |
| 3 | Tender admin + tender list and filters (A1, A2, A5, C6) | Admin adds tenders; filters work; "Value not stated" shown |
| 4 | AI extraction with citations (pipeline, A3 read-only) | On 5 SAMPLE tender PDFs, every item has a page and quote; invalid quotes are flagged |
| 5 | Expert review and correction, publish (A3, A4, audit log) | Edit, approve, reject and add items; only published tenders reach companies |
| 6 | "Can I bid?" (C7, C8, rules engine) | Rules unit tests cover each row of the table in §5; results match on sample cases |
| 7 | Hardening | Security review, Swahili copy check by a native speaker, accuracy report on the golden set, Playwright run at phone width |

After each step I stop, show you the result with sample data and wait for your OK before the next step.

---

## 8. Decisions needed from you

1. **Visibility:** show tenders to companies only after expert approval? (Recommended: yes.)
2. **Stack:** Next.js PWA on Vercel + Supabase, as above? (Recommended.)
3. **Supabase:** create a new project in your Supabase account (free tier is enough for v1)? Which organisation?
4. **AI:** Claude API (strong PDF and scanned-document reading). You will need to provide an API key, stored as a server secret.
5. **Login:** email + password / magic link for v1, with phone OTP later? (SMS costs money in TZ.)
6. **Reference data owner:** who confirms the CRB class value limits and document list? (The expert, before step 6.)
7. **Expert:** do you have a procurement expert who can label about 30 real tenders for the accuracy golden set?
