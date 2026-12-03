# Alfa Dergi dated-update workflow production release — 2026-12-03

Target: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
Continuation of the user's requested live magazine correction: make photo
paste discoverable and updates editorially meaningful, preserving initial work.

## Release sequence / rollback

- Initial redesign source `e20445b580cf05c76774c5537902c7f4964dbf7b`:
  deployment `61c81d80-4806-4aa0-a9c6-175c0ae8aad9`,
  https://61c81d80.alfa-traders.pages.dev.
- Follow-up failing-first regression found existing article-update textarea
  photo paste bubbling into the original article. Final corrected source:
  **`558c6221c353b3cb6cce05a2a807eaed82548009`**.
- Final production deployment:
  **`6bf48c66-9d02-4af2-8b08-6136273c6d4c`**,
  https://6bf48c66.alfa-traders.pages.dev.
- Immediate previous deployment: `61c81d80-4806-4aa0-a9c6-175c0ae8aad9`.
- Recommended pre-redesign rollback (retains earlier paste/bot fixes):
  **`8349fdca-ea7f-4ba5-b916-fd1bb1177e21`**, source `d4eeb33`,
  https://8349fdca.alfa-traders.pages.dev.

Both deployments used clean tracked `git archive` exports in the approved
OpenCode temp directory. Prior chart / education / Other tasks history is
preserved; neither deployment changes chart product files.
No push, main merge, staging rebuild, SQL migration or production data mutation.

## Product and regressions

Product: shared `index.html`, `api/edu-shared.mjs`.
Detailed rationale/files: `docs/magazine-update-flow-20261203.md`.

Initial text/images remain intact. Updates append as separate dated cards.
Editor states explicitly distinguish draft/preparing/publishing/verified/error.
The visible photo target is keyboard-focusable and supports real native Ctrl+V;
file selection is a separate action, not a competing click behavior.
Reader shows section/parent, update badge/date/time and original context.
Article updates can no longer parent other updates or silently disappear from
the public projection; orphan records remain excluded.

## Verification

- Final full units: **1388/1388 PASS**, no skipped/retried tests.
- Final local magazine browser: PASS, native clipboard image plus actual
  Control+V, original preservation, dated timeline, parent linkage, empty
  rejection, failed-save draft retention, retry idempotency, photo ownership,
  and 390/768/1440 DOM/state checks.
- Final live magazine browser: **PASS**, same regression suite, synthetic
  admin/client and mocked APIs only. No real account save.
- Initial redesign live magazine browser: PASS before the additional
  article-update-image-ownership regression was introduced.
- Local archived-photo regression: PASS.
- Final served SHA-256 **4/4 MATCH**: `index.html`, `alfa-charts.html`,
  `assets/alfa-charts.mjs`, `assets/edu-plans.mjs`.
- Pages listing confirmed Production/main/source `558c622`.
- Initial redesign public magazine GET: HTTP 200 / ok; zero bot-prefixed entries.
- First nightly stopped intentionally after the image-ownership finding:
  incomplete, **not** represented as a full pass.
- Fresh final nightly on frozen `558c622` product sources completed:
  **63/63 PASS, 0 FAIL, retried=0**, all first attempt.
  `scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8792 -MaxAttempts 1`.
  Report: `.qa-reports/all-20261203-190522`.

## Remaining risks

Real administrator Auth/cloud saving remains outside the synthetic QA evidence.
Unknown network write outcomes must be checked before retrying; the UI never
claims verified success on a failed read-back. No historical record was migrated
or removed; existing undated material is not given fabricated timestamps.
Global gate stays **BLOCKED / NO-GO**, including existing Auth/cloud and
dependency audit caveats.
