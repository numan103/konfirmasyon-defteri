# Alfa Dergi paste / bot separation production release — 2026-12-03

- User explicitly requested immediate publication of the prepared fix.
- Target: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- Source: `d4eeb338f957d61a3100ad2616bdb568e31d710a`.
- Deployment: `8349fdca-ea7f-4ba5-b916-fd1bb1177e21`.
- Immutable URL: https://8349fdca.alfa-traders.pages.dev.
- Rollback: `103be309-1b3e-4544-85f5-b9a2cf55845f`, source `f63ec84`,
  https://103be309.alfa-traders.pages.dev.

## Scope / preservation

Section and article-body image paste, section attachment file/drop controls,
bounded public section-image projection, disabled bot-send mirroring and legacy
bot filtering without deleting stored data. Files and regression details:
`docs/magazine-paste-bot-20261203.md`.

The prior production source `f63ec84` was rechecked and confirmed an ancestor.
Deployment used a clean tracked `git archive` export at
`C:/Users/Pc/AppData/Local/Temp/opencode/magazine-d4eeb33`.
Chart, education and Other tasks changes are preserved.
No SQL migration, production data write/deletion, real-account use, push,
main merge or staging rebuild was performed.

## Verification

- Pre-release full units: **1385/1385 PASS**, no retries/skips.
- Local magazine paste browser regression: PASS (synthetic admin/client).
- Local archived magazine photo browser regression: PASS.
- Live magazine paste browser regression: PASS, first attempt; synthetic
  client verifies draft/explicit-save/reader rendering, not a real account save.
- Live public magazine GET: HTTP 200 / `ok:true`, **0 identifiable bot records**.
- Live SHA-256 **4/4 MATCH** against tracked archive: `index.html`,
  `alfa-charts.html`, `assets/alfa-charts.mjs`, `assets/edu-plans.mjs`.
- Pages deployment listing confirmed Production/main/source `d4eeb33`.
- Full shared-code nightly was started with `-MaxAttempts 1` before release
  and is **still running**, not represented as complete or green. Its current
  progress showed passing chart/cloud suites at release time.

## Risk / gate

Shared desktop/phone editor and public projection changed. Stored historical
records remain untouched; recognized bot entries are excluded only from readers.
Authorized human magazine-topic ingestion remains enabled.
No production bot was sent to verify the disabled mirror; regression tests
establish the direct mirror call is removed.
Actual admin Auth/cloud saving is not established by a mocked client.
Global release-readiness remains **BLOCKED / NO-GO**. Existing Auth/cloud and
dependency audit limitations remain recorded. Final nightly result will be
recorded separately when its background run completes.
