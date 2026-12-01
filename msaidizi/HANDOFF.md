# Msaidizi: where we stopped (1 Dec 2026)

## Live
- App: https://project-6dy6j.vercel.app. Vercel project `project-6dy6j`, root directory `msaidizi`; deploys on every push to `main`.
- Database: Supabase project `Msaidizi` (`hkxidunliujplbhlkpjf`). Migrations 0001–0004 are applied.
- Supabase auth: Site URL and redirect URLs point to the live app; minimum password length is 8.

## Open pull request
- PR #2 (document/profile editing, admin Companies and Team panels, comma amounts, responsive layout, AI hardening) is **waiting to be merged**. Merge it to deploy.

## Accounts
- Admin: `machemba.jnr+admin@gmail.com`. The owner's client account `machemba.jnr@gmail.com` (company "Mjrbider") is also admin for now; it can be downgraded in Admin → Team.
- SAMPLE accounts: `sample.owner.a@example.com`, `sample.owner.b@example.com`, `sample.admin@example.com`. Passwords are not in the repo.

## Next steps
1. Merge PR #2.
2. Add `ANTHROPIC_API_KEY` (as a Secret) in Vercel to switch on AI tender reading, then run it on real tenders and check Admin → Accuracy.
3. Replace the SAMPLE CRB class limits with official figures (Admin → Reference data).
4. Connect an email service (SMTP) in Supabase. The free sender allows only 2 emails per hour.
5. Have a native speaker review the Swahili copy (`messages/sw.json`).
6. PDPC registration, privacy notice and terms pages.
7. Delete the SAMPLE data before launch (SQL in README).
8. Delete the Supabase access token used for setup (supabase.com/dashboard/account/tokens) when it is no longer needed.

## Ideas discussed for later
- Partner matching (JV), WhatsApp alerts, M-Pesa payments, automatic tender collection, bid outcome tracking, award and price data.
