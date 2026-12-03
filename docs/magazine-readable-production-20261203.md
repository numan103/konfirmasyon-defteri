# Alfa Dergi large-reader production release — 2026-12-03

- Target: Cloudflare Pages **alfa-traders / main**, https://alfa-trader.com.
- User requested larger phone/web reading, especially home, and instructed
  continuing implementation/publication.
- Source: `1fc53e8c245335844d0a42b64032817935615b60`.
- Deployment: **`f4c078fa-d142-49d2-bf63-4b4cce9f6eaa`**.
- Immutable URL: https://f4c078fa.alfa-traders.pages.dev.
- Rechecked prior production / rollback:
  **`6bf48c66-9d02-4af2-8b08-6136273c6d4c`**, source `558c622`,
  https://6bf48c66.alfa-traders.pages.dev.

## Scope / preservation

Natural-height public readers on home and the full magazine page; wide charts,
18px phone / 20px desktop body type, direct named sections and lead image before
long prose. No fixed-height nested scrollbook or secondary image thumbnails.
Initial publication, dated update workflow, clipboard support, bot separation,
and all prior chart / Other tasks history are preserved.

Product files: `index.html`, `assets/magazine-layout.css?v=1`.
Detailed findings, changed tests and risks:
`docs/magazine-readable-layout-20261203.md`.
Normal QA registry now includes three magazine suites (66 entries with unit).

Published from clean tracked `git archive` export:
`C:/Users/Pc/AppData/Local/Temp/opencode/magazine-layout-1fc53e8`.
No credentials, real account, SQL migration, financial/document mutation,
payment, Telegram send, main merge/push or staging deployment performed.

## Verification

- Full units: **1388/1388 PASS**, 0 skipped/retried.
- Local new reading regression: PASS, both readers, 390/768/1024/1440,
  light/dark, actual type/image sizes, uncropped image decoding, natural
  height, selected-section DOM state, collapse/touch and correct article link.
- Local native clipboard/update regression: PASS.
- Local full magazine role/editor/zoom suite: PASS for all three fixture roles.
- Local archived-image regression: PASS.
- Local common home/nav layout: PASS, four widths.
- Live reading regression: **PASS**, first attempt, synthetic public content.
- Live native clipboard/update regression: **PASS**, first attempt, synthetic
  admin/client API only; no real user save.
- Live SHA-256 **5/5 MATCH** against deployment archive: `index.html`,
  `assets/magazine-layout.css?v=1`, `alfa-charts.html`,
  `assets/alfa-charts.mjs`, `assets/edu-plans.mjs`.
- Pages listing confirmed Production/main/source `1fc53e8`.
- Expanded full nightly on frozen product source completed:
  **65/66 PASS, 1 FAIL, retried=0**. `alfa-mobile-chart-interactions` timed out
  at its 6000ms state wait; chart product files were unchanged by this release.
  This failure is not waived. Report: `.qa-reports/all-20261203-211128`.
  `scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8793 -MaxAttempts 1`.

## Remaining risk / honest gate

Separate `admin-preview.browser.mjs` fails on its earlier home results-widget
fixture/readiness check; reproduced identically on the pre-layout source.
It is recorded, not removed or represented as green. See the implementation
report for the exact selector and baseline comparison.
Real Auth/cloud saving and dependency audit caveats remain. Public reader changes
intentionally affect both phone and desktop; chart product files are unchanged.
Global release-readiness stays **BLOCKED / NO-GO** despite publication.
