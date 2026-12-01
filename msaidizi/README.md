# Msaidizi: AI tender assistant (v1)

A mobile-first web app for small construction firms in Dar es Salaam. A company finds a tender, sees whether it qualifies, and learns what is missing. English and Swahili.

- **Plan and data model:** [`../docs/msaidizi/PLAN.md`](../docs/msaidizi/PLAN.md)
- **Stack:** Next.js 16 (App Router), Tailwind 4, next-intl, Supabase (Auth, Postgres with row-level security, Storage, pg_cron), Claude API.
- **Supabase project:** `Msaidizi` (`hkxidunliujplbhlkpjf`, eu-central-1), used only by this app.

## How it works

1. **The expert adds a tender:** metadata, then one or more PDFs. Every page's text is stored.
2. **AI extraction:** Claude reads the PDF and returns facts and requirements as structured JSON. Every item carries a page number, clause and exact quote.
3. **Citation check:** each quote is matched against that page's text. Unmatched items are marked *not verified* and their confidence is set to low.
4. **Expert review:** the expert approves, edits, rejects or adds each requirement. Every change is written to `audit_log`. A tender cannot be published while AI drafts remain.
5. **Companies see only published tenders and approved requirements.** This is enforced by RLS, not only by the UI.
6. **"Can I bid?":** a deterministic, unit-tested rules engine (`src/lib/eligibility/rules.ts`) compares the requirements with the company profile and vault:
   - It returns a verdict (**Yes / Not yet / No**), a label (**Good fit / Needs partner / Too large for now / Check manually**), and a list of what is met, missing or unclear.
   - Anything it can't confirm becomes *unclear*. It is never treated as met.
   - With no approved requirements it never says Yes.

The AI never decides eligibility, never sees company data, and never writes bids.

## Run locally

```bash
cp .env.example .env.local   # fill in values
npm install
npm run dev                  # http://localhost:3000
```

| Variable | Notes |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public values (Supabase → Project settings → API) |
| `ANTHROPIC_API_KEY` | **Server only.** Without it, AI extraction is switched off and experts enter requirements by hand. |
| `ANTHROPIC_MODEL` | Optional. Defaults to `claude-opus-5-5`. |
| `NEXT_PUBLIC_SITE_URL` | Production URL, used for email links. |

Database: apply `supabase/migrations/*.sql` in order, then `supabase/seed/01_reference.sql`. `supabase/seed/02_sample.sql` adds SAMPLE data; replace the `__PW_*__` placeholders before running it. Passwords are never committed.

## Tests

| Command | What it checks |
|---|---|
| `npm test` | Rules engine (each row of the verdict table) and citation verification: 26 tests |
| `npm run test:rls` | Live RLS tests with the SAMPLE accounts: company A/B isolation on every table and in storage, anonymous access, role escalation, drafts hidden: 22 tests |
| `npm run test:e2e` | Playwright at phone width (390 px) against a running server. Expert flow: upload, cite, reject an invented quote, publish, publishing blocked. Company flows: filters, "Can I bid?", vault upload → verdict changes, profile edits, Swahili, isolation, new-user wizard. |

The RLS and e2e tests read `SAMPLE_PW_*` from `.env.local`. Inside a proxied sandbox, prefix them with `NODE_USE_ENV_PROXY=1` and `NODE_PATH=$(npm root -g)`.

## SAMPLE data

Every SAMPLE row has `is_sample = true` and shows a **SAMPLE / MFANO** badge. Buyers are fictional.

| Account | Role |
|---|---|
| `sample.owner.a@example.com` | Mfano Builders Ltd (SAMPLE): Building V, Civil VI |
| `sample.owner.b@example.com` | Kijiji Works Co. (SAMPLE): Building VII, youth group |
| `sample.new@example.com` | Account created during tests: SAMPLE Ujenzi Bora Ltd |
| `sample.admin@example.com` | Procurement expert (admin) |

Remove all sample data before launch:

```sql
delete from public.companies where is_sample;
delete from public.tenders where is_sample;
delete from public.buyers where is_sample;
delete from public.crb_class_limits where is_sample;
-- then delete the sample.*@example.com users in Supabase Auth
```

## Before launch

- [ ] Replace the **SAMPLE CRB class limits** with official figures (Admin → Reference data). The value check uses them.
- [ ] Set `ANTHROPIC_API_KEY` on the server, then run extraction on about 30 real tenders labelled by the expert. Track the result on Admin → Accuracy.
- [ ] Supabase Auth settings:
  - set the Site URL and redirect URLs to the production domain;
  - set up custom SMTP (the default sender is heavily rate-limited);
  - turn on leaked-password protection.
- [ ] Have a native speaker review the Swahili copy (`messages/sw.json`).
- [ ] Register as a data controller with the PDPC and publish the privacy notice and terms (the sign-up text refers to them).
- [ ] Delete the SAMPLE data.

## Not in v1

Out of scope by design: partner matching, payments, WhatsApp, automatic tender collection and bid writing. Email reminders are also not in v1: reminders are in-app, with a `channel` column ready for email or WhatsApp. The admin screens are English-only.
