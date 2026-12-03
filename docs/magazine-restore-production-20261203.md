# Restore original magazine production release — 2026-12-03

- Explicit user request: restore old magazine and leave only update editing.
- Target: **Cloudflare Pages alfa-traders / main**, https://alfa-trader.com.
- Source: `4251ad9a77e8438abba03d1ac852240ae43dbcec`.
- Deployment: **`06138a22-6c27-4299-b3dd-f8f2cd51f429`**.
- Immutable URL: https://06138a22.alfa-traders.pages.dev.
- Immediately previous deployment, rechecked before release:
  `06944657-2380-4c52-ae78-44e60cd86cc5`, source `5ec1422`.
- Mechanical rollback URL: https://06944657.alfa-traders.pages.dev.
  That target contains the reader rejected by the user; do not promote it
  without an explicit need. Earlier book/update baseline is `6bf48c66`.

Restored original book geometry/cover/page turns through scoped `index.html`
changes, not an old full-site deploy. The only open editor is the section update
form outside the book. Clipboard/dates/verified save and bot separation remain;
original articles/images and other site work were not overwritten.
Files/tests/contract decisions: `docs/magazine-restore-original-20261203.md`.

Published from clean `git archive` export:
`C:/Users/Pc/AppData/Local/Temp/opencode/magazine-restore-4251ad9`.
No real accounts, credentials, DB writes/deletes, migrations, financial actions,
Telegram sends, push/main merge or staging rebuild.

Verification:

- Full units **1388/1388 PASS**, no skipped/retried tests.
- Local restored-book/update-only regression: PASS.
- Local native clipboard/update/failed-save regression: PASS.
- Local archived-photo regression: PASS.
- Live restored-book/update-only regression: **PASS**, synthetic admin/client
  and document writes only. Original body preserved after synthetic update.
- Live SHA-256 **3/3 MATCH**: `index.html`, `alfa-charts.html`,
  `assets/edu-plans.mjs`.
- Pages listing confirmed Production/main/source `4251ad9`.
- Fresh 66-entry full nightly completed on frozen product source:
  `scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8795 -MaxAttempts 1`.
  **66/66 PASS, 0 FAIL, retried=0**, all first attempt.
  Report: `.qa-reports/all-20261203-225054`.

Global gate remains **BLOCKED / NO-GO**. Existing real Auth/cloud, separate
admin-preview fixture and dependency audit caveats remain. The prior screen-fit
nightly passed 67/67, but that design was explicitly rejected by the user and
is intentionally no longer the active reader contract.
