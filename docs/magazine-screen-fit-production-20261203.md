# Alfa Dergi screen-fit correction production — 2026-12-03

- Target: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- User explicitly rejected the oversized reader and requested image/text
  fitting together on screen. This release corrects that live iteration.
- Source: `5ec1422c558d57e45423e9f0c696d625f126889f`.
- Deployment: **`06944657-2380-4c52-ae78-44e60cd86cc5`**.
- Immutable URL: https://06944657.alfa-traders.pages.dev.
- Rechecked prior deployment / immediate rollback:
  `f4c078fa-d142-49d2-bf63-4b4cce9f6eaa`, source `1fc53e8`,
  https://f4c078fa.alfa-traders.pages.dev.
- Earlier pre-oversize fallback retaining dated updates:
  `6bf48c66-9d02-4af2-8b08-6136273c6d4c`, source `558c622`.

## Scope / verification

Product: `index.html`, `assets/magazine-fit.css?v=1`,
`assets/magazine-fit.mjs?v=1`. Details and regression files:
`docs/magazine-screen-fit-20261203.md`.
Desktop image/copy columns and phone stacked image/copy share a bounded frame.
Long copy is measured and paginated without shrinking below 16px or dropping
characters. Extra images, original analysis, update metadata and full zoom
remain reachable. The phone morning widget is kept in normal flow instead of
covering the reader; anonymous admin-button visibility is correctly hidden.

- Full units: **1388/1388 PASS**, 0 skipped/retried.
- Local fit regression: PASS at 390×844, 390×600, 844×390, 768×1024, 1440×900.
  Checks whole-reader/image/copy bounds, text reconstruction, extra images,
  updates, selected-section/keyboard/previous-next behavior and controls.
- Local category reading, full three-role magazine and native-paste suites:
  **PASS** (all first successful final-source runs).
- Live screen-fit regression: **PASS**, first attempt.
- Live native clipboard/update regression: **PASS**, first attempt.
- Live SHA-256 **5/5 MATCH**: `index.html`, fit CSS/module, `alfa-charts.html`,
  `assets/edu-plans.mjs`.
- Pages listing confirmed Production/main/source `5ec1422`.
- Expanded final nightly (67 entries including unit) completed on frozen
  source: `scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8794 -MaxAttempts 1`.
  **67/67 PASS, 0 FAIL, retried=0**, all first attempt.
  Report: `.qa-reports/all-20261203-213254`.

Deployment used clean tracked `git archive` export:
`C:/Users/Pc/AppData/Local/Temp/opencode/magazine-fit-5ec1422`.
Previous full history/chart/Other tasks work is preserved. No real-account
use, credentials, payment, Telegram send, production data mutation, SQL,
main merge/push or staging deploy performed.

## Remaining limitations

Previous natural-layout nightly: **65/66 PASS / one mobile chart state timeout**;
independent admin-preview results-widget baseline failure remains recorded.
The chart interaction suite passed on this fresh final run; its earlier timeout
remains historical evidence, not silently erased. The separate admin-preview
baseline check was not part of this nightly and is not represented as passed.
Reader/editor tests are anonymous/synthetic and do not establish real Auth/cloud
persistence. Existing dependency findings remain unchanged.
Global readiness stays **BLOCKED / NO-GO**.
