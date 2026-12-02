# Education / portfolio refresh — 2026-12-02

Status: implementation verified locally; production release and live sale reversal **not performed**.
Global release gate remains **BLOCKED / NO-GO**.

## Findings and changes

### Education

- Finding: the $350 coaching offer still advertised three months.
- Surface: shared desktop / phone education page, checkout and CRM.
- Fix: two calendar months, two private sessions weekly. No fictional fixed session total.
  Stored historical contract schedules remain intact; CSV uses the record's own cadence.
- Files: `assets/edu-plans-model.mjs`, `assets/edu-plans.mjs`,
  `assets/edu-checkout.mjs`, `assets/edu-application.mjs`,
  `assets/education-crm-model.mjs`, `assets/education-crm.mjs`,
  `assets/edu-simple.css`, `index.html`.
- Programme illustrations, explicit enrollment opportunities, and three short alumni
  excerpts from the user-supplied images are included. Original images are expandable:
  `assets/edu-alumni-reviews-1.jpg`, `assets/edu-alumni-reviews-2.png`.
  Reviews are individual experiences, not verified profit claims or guaranteed results.
- Regression: `tests/education-refresh.test.mjs`, `tests/education-offers-v2.test.mjs`,
  `tests/browser/education-simple.browser.mjs`, `tests/browser/edu-plans.browser.mjs`.
- Updated stale assertions: the prior prohibition on `edu-execution.jpg` no longer
  matches the user's explicit request for programme images. Cache version assertions
  in `tests/cache-busting.test.mjs`, `tests/edu-plans.test.mjs`,
  `tests/site-partners.test.mjs` now match the bumped asset graph.

### Portfolio

- Finding: an intended stop note could only be entered through unrelated editing/closing controls.
- Surface: shared Alfa Portfolio (not the separate device-local “Portföyüm” implementation).
- Fix: a bounded, escaped **Stop bölgesi** text field on position/hedge forms and cards.
  It is informational only, explicitly does not execute a sale or close a position.
  New closes retain a position snapshot, direction and leverage for safe reversals.
- Finding: historical sales could not be reversed through the admin UI.
- Fix: admin-only **Pozisyonu geri aç** action selects one server-stored sale by ID;
  no browser-supplied portfolio document is trusted. The revision-locked SQL RPC
  removes exactly that sale, restores its quantity, recalculates cash, and takes
  an atomic versioned backup. A compatible partial position is merged; incompatible
  identifiers/costs/directions/leverage fail closed.
- Legacy direction is inferred only from an unambiguous P/L match; unknown leverage
  defaults to 1x and is disclosed in the confirmation. Ambiguous records require
  manual review, not a guessed long position. Existing history is retained.
- Regression also found stale hidden sale buttons after removing the final sale:
  both render paths now clear the empty sales container.
- The new phone stop input is explicitly 16px to avoid focus zoom; the browser
  regression failed at the inherited 13px before this scoped correction.
- Files: `index.html`, `lib/portfolio.mjs`,
  `supabase/site/019_portfolio_reopen.sql`.
- Regression: `tests/portfolio-safety.test.mjs`,
  `tests/browser/portfolio-reopen.browser.mjs`,
  `tests/portfolio-reopen-db.integration.mjs`.

## Verification

All API/browser identities and financial documents used in tests were synthetic.
No real login, payment, Telegram send, or production mutation was used.

- `node --test tests/*.test.mjs`: **1373/1373 PASS**, no retries.
- `education-simple.browser.mjs`: PASS (390 / 768 / 1440, roles, themes, no overflow).
- `edu-plans.browser.mjs`: PASS (TR/EN, 320px, programme/alumni image decoding).
- `portfolio-reopen.browser.mjs`: PASS (390 / 768 / 1440, persisted stop text,
  unchanged sales on stop edit, server-selected reversal, hidden viewer controls).
- `portfolio-safety.browser.mjs`: PASS (quiet saves and failure-only recovery).
- `education-crm.browser.mjs`: PASS (manual approval, filters, phone, no auto revenue).
- `member-education.browser.mjs`: PASS (390 / 768 / 1024 / 1440, roles, TR/EN,
  contrast). Its image-loading check was updated to open the new alumni
  disclosure and scroll/decode lazy images, rather than waiting for hidden
  images to download automatically.
- `portfolio-reopen-db.integration.mjs`: PASS in isolated PGlite PostgreSQL:
  idempotent install, service-role execute, inferred short, leverage/snapshot/stop,
  partial close, stale revision, duplicate reversal, malformed/ambiguous sale,
  position conflict, anonymous denial, and unchanged normal-save deletion protection.
  PGlite is installed outside the repository; run with `ALFA_PGLITE` pointing to
  its `dist/index.js`.
- Full local nightly: **48/50 PASS, 2 FAIL, retried=0**, using `-MaxAttempts 1`.
  Report: `.qa-reports/all-20261202-142158`. All 37 desktop suites passed.
  The same two previously documented phone failures remain:
  `alfa-mobile-controls-fixes` (a target is below 44px) and
  `alfa-drawing-experience` (missing `undo` edit action). Neither chart-drawing
  behavior was changed in this work. These failures are not waived; the
  global gate remains **BLOCKED / NO-GO**.
- `git diff --check`: PASS (Windows LF/CRLF warnings only).

## Deployment prerequisite / handoff

1. A database administrator must apply `supabase/site/019_portfolio_reopen.sql`
   in Supabase SQL Editor after reviewing it. It is additive/idempotent and
   **does not modify any portfolio data on installation**.
2. Confirm the `portfolio_reopen(timestamptz,text,uuid)` RPC is available only
   to the server/service role. Do not expose any service key to the browser.
3. Deploy the reviewed application from a clean tracked export, then record
   the exact source commit, deployment and previous production rollback ID.
4. An administrator can then reopen the intended sale from the UI and enter
   the desired stop region through **Düzenle**. Verify revision/backup
   acknowledgement and the resulting cash/position state before declaring success.

The requested live -$23 correction is **pending**, not silently marked complete.
This environment has Pages deployment access but no Supabase management login or
database credentials. Do not bypass the database sales-removal guard or introduce
an unauthenticated repair endpoint to work around that limitation.

## Risk / release

- Shared `index.html`, education CSS/model and portfolio API affect both screen sizes;
  targeted tests cover both. Chart drawing code was not changed.
- Existing three-month saved contracts are not retroactively shortened.
- Reversal fails closed until the migration is installed.
- No push, merge, staging rebuild or production deploy performed.
- Production remains deployment `3ba83f59-c929-420e-a1e3-72681f7a729d`
  (source `5acf85d`); existing rollback `59c069a2-5864-4ffb-a706-bde6f10c91a7`
  (source `9e709fd`) is unchanged.
- Existing `.session-claim` and `artifacts/` user/session files were left untouched.
