# Education / portfolio production release — 2026-12-02

- Authorization: user confirmed applying the SQL and explicitly requested site publication.
- Target: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- Published source: `4361fc186320484365f299dd0b89d1323bf7bcbe`.
- Deployment: `72d8013c-e5f1-4881-9e2b-570d6b8bf514`.
- Immutable URL: https://72d8013c.alfa-traders.pages.dev.
- Rollback deployment: `3ba83f59-c929-420e-a1e3-72681f7a729d` (source `5acf85d`).
- Rollback URL: https://3ba83f59.alfa-traders.pages.dev.

## Scope and isolation

Published the two-month $350 coaching offer, programme illustrations, enrollment
opportunities and sourced alumni excerpts; informational stop regions and the
admin-only, server-selected position-reopening UI/API.
Files, regressions and local results are listed in
`docs/education-portfolio-refresh-20261202.md`.

Deployment used a clean `git archive` export at
`C:\Users\Pc\AppData\Local\Temp\opencode\education-portfolio-4361fc1`.
Untracked `.session-claim`, `artifacts/`, local secrets and `.qa-reports/`
were not included. Wrangler's working-directory warning refers to these
untracked files, not the clean exported deployment contents.

The user reports applying `supabase/site/019_portfolio_reopen.sql`.
We did not apply or independently verify that migration with database
administrative credentials. Live portfolio data was **not changed**:
the requested historical -$23 sale reversal still requires the administrator
to use **Pozisyonu geri aç**, then edit the restored position's stop region.

## Verification

- Pages deployment list confirmed **Production / main / 4361fc1**.
- SHA-256 **4/4 MATCH** against the deployed tracked archive:
  `/`, `assets/edu-plans.mjs?v=14`, `assets/edu-simple.css?v=4`,
  `assets/edu-plans-model.mjs?v=6`.
  The initial comparison to working files differed due to Windows CRLF;
  comparison to the actual LF archive verified exact served bytes.
- Live `edu-plans.browser.mjs`: PASS.
- Live `education-simple.browser.mjs`: PASS.
- Live `portfolio-reopen.browser.mjs`: PASS, using a fully mocked portfolio API.
  This verifies the deployed client, **not** a real database reversal.
- Tests used synthetic identities/API responses; no real login, payment,
  portfolio mutation or Telegram send. Production smoke wrapper was not run.
- Pre-release unit: **1373/1373 PASS**.
- Local nightly: **48/50 PASS**, no retries, with the same known two mobile
  failures (44px target, missing undo). Global gate stays **BLOCKED / NO-GO**.
- No Git push/merge or staging deployment performed.

## Supabase billing warning

No subscription, payment method or spend-cap setting was changed.
Current organization usage and plan are not available in this environment.
Official billing FAQ says the expired grace-period warning can persist even
after usage drops below quota. A subsequent overage can trigger restrictions
without another grace period; affected services may return 402, be paused,
or become read-only.

Next step: inspect organization **Usage**, current billing period, limits and
Billing/payment status. Reduce the identified usage source or explicitly
approve a suitable paid-plan change. Do not blindly disable the spend cap;
it permits billable overages and does not cap every charge.

Sources:
- https://supabase.com/docs/guides/platform/billing-faq#what-is-a-grace-period-and-does-it-reset-after-usage-drops
- https://supabase.com/docs/guides/platform/billing-on-supabase
- https://supabase.com/docs/guides/platform/spend-cap
