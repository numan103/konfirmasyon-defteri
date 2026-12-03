# Restore original Alfa Dergi book; leave update-only editing — 2026-12-03

User explicitly requested abandoning the reader redesigns and restoring the old
magazine, retaining only the ability to add updates. No further visual redesign.

## Scope

- `index.html`: restored pre-redesign book CSS/geometry, cover-first navigation,
  page turning, original image sizing and original text/image order from
  `558c622`. Unlinked the new natural-reader/fitted-reader stylesheets/module.
  Removed their runtime navigation/pagination data and hooks.
- Kept the existing article-to-section link correctness fix, dated update
  storage, image clipboard support, bot separation and original content.
- Existing magazine editor now exposes only a section selector and its update
  form. No full original-article edit/delete/create cards are left open.
  General editing toolbar is hidden; original book pages have no embedded
  editor forms. Home's button is labelled **Güncelleme ekle**.
- The update form remains outside the book so editing does not change its old
  reading geometry. Save still requires the existing verified admin write.
- The scoped `hidden` rule for anonymous admin buttons is retained.
- Prior layout assets/test files are retained as history but are no longer
  loaded in production. No stored article/image/update was deleted or migrated.
- Charts, portfolio, education, other site work and APIs were not rolled back.

## Regression / verification

`tests/browser/magazine-restored.browser.mjs` failed before the scoped restore
and now passes: no new reader/pagination/category strip, original absolute book
pages and aspect ratio, cover-first 1/9 counter, real next-page action, update-only
UI, synthetic update publication with unchanged original text, 390/768/1440
editor no-overflow and no page errors.

- Full units: **1388/1388 PASS**, 0 skipped/retried.
- Restored reader / update-only browser: PASS.
- Native clipboard / original-preservation / failed-save retry browser: PASS.
- Archived magazine photo browser: PASS.
- `git diff --check`: PASS (Windows LF/CRLF warnings only).

The user explicitly superseded the natural/fitted reader contracts. Their test
files are not deleted; active QA registry now uses the restored-reader contract
instead of asserting the rejected layouts. The full writer-card UI is likewise
intentionally superseded by update-only editing. Unit geometry/cache assertions
now verify the restored, actually loaded layout.

Expanded nightly registry: **66/66 PASS, 0 FAIL, retried=0**, all first attempt.
Report: `.qa-reports/all-20261203-225054`.
Global readiness remains **BLOCKED / NO-GO**, with existing
Auth/cloud, admin-preview baseline and dependency audit limitations unchanged.

## Isolation / release

Branch/worktree: `fix/magazine-restore-original-20261203` /
`magazine-restore-original-20261203`, based on complete `6f73c49` history.
This is a scoped code restore, not deployment of an old full-site artifact.
No credentials, real accounts, payment, Telegram sends or production data writes
were used. No push, main merge, schema migration or staging rebuild.
Exact production source/deployment/rollback will be recorded after publication.
