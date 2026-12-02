# Watchlist, split charts, drawing rail and sessions

Status: local verification in progress; **BLOCKED / NO-GO remains unchanged**.
No push, merge or deployment was performed in this follow-up.

## Findings and fixes

| Finding | Surface | Root cause / fix | Regression |
| --- | --- | --- | --- |
| Watchlist click created another chart tab in single mode | Shared | `notifySymbol` now replaces the active pane; explicit add/split still creates a pane | `tests/browser/alfa-watchlist-flows.browser.mjs` |
| Split toggle immediately opened two charts | Web | Toggle now opens the layout picker first; choosing a layout enters multi-chart mode | `tests/browser/alfa-multichart-layouts.browser.mjs`, workspace/watchlist suites |
| Magnet pulled distant anchors to candle prices | Shared drawing engine | OHLC snap now uses a 12-screen-pixel tolerance, including nonlinear scales | `tests/alfa-drawings.test.mjs`, `tests/browser/alfa-drawings.browser.mjs` |
| Tools and favorites were not stacked on the left | Web | Existing draggable rail is vertical; global favorites are inline buttons below groups, not another floating strip | `tests/browser/alfa-drawings.browser.mjs` |
| Inline favorites remained disabled on initial load | Web | Added inline buttons to the engine's readiness/button update list; cold-start assertion failed before the fix | `tests/browser/alfa-drawings.browser.mjs` |
| Venue picker omitted source labels and anonymous-access badges | Shared picker | Preserve descriptor label and test free access with `m.key`, not nonexistent `m.ref`; gold explicitly discloses `GC=F` futures source | `tests/browser/alfa-watchlist-tv.browser.mjs` |
| Session labels and styling could not be configured | Shared | Added persistent labels toggle, per-session colors and 0–30px corner radius; legacy settings retain defaults | `tests/alfa-session-boxes.test.mjs`, `tests/browser/alfa-session-appearance.browser.mjs` |

Product files: `alfa-charts.html`, `assets/alfa-charts.css`,
`assets/alfa-charts.mjs`, `assets/alfa-drawings.mjs`,
`assets/alfa-multichart.mjs`, `assets/alfa-session-boxes.mjs`,
`assets/alfa-watchlist.mjs`. Browser suite registration:
`scripts/alfa-qa-run.ps1`.

## Verification

All focused browser runs used the local static server at `http://127.0.0.1:8787`
and a single attempt:

- Drawings: **25/25 PASS**, including initial favorites readiness.
- Workspace: **26/26 PASS**, including real embedded-pane synchronization.
- Watchlist TV: **9/9 PASS**, including source/badge regression.
- Session appearance: **PASS** for SVG state, settings, reload and reset.
- UX eight: **8/8 PASS**, including draggable vertical rail.
- Drawing UX: **9/9 PASS**, including phone and landscape single-surface behavior.
- Focused unit command:
  `node --test tests/alfa-drawings.test.mjs tests/alfa-session-boxes.test.mjs tests/chart-market-data.test.mjs tests/alfa-market-data-public.test.mjs`
  — **43/43 PASS**.
- Full units: `node --test tests/*.test.mjs` — **1243/1243 PASS**.
  The first nightly unit phase failed on a stale DOM mock (missing document
  event listeners) and old exact cache-version expectations. The mock now models
  the newly used API; cache tests pin the new versions and reject the old ones.
  The split module import was also bumped to prevent browsers retaining its old
  behavior. No state assertion was removed or relaxed.
- Full command launched:
  `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8787 -MaxAttempts 1 -Shots .qa-reports/ux-completion`.
  First run completed: **52/52 browser suites PASS, retried=0**. Report:
  `.qa-reports/all-20261202-142122/summary.json`.
  Its unit row remains FAIL as historical evidence; the separate full unit rerun
  above is green. This is not represented as a completely green nightly run.
- A fresh full nightly run against the final product state has been launched
  with the same command and `-Shots .qa-reports/ux-completion-final`; result pending.

Anonymous, read-only staging data checks (no credentials, no deployment):

| Ref | Chartable | 1h candles returned |
| --- | --- | --- |
| `BYBIT:BTCUSDT`, `BYBIT:ETHUSDT`, `BYBIT:SOLUSDT` | Yes | 1000 each |
| `BYBIT:BTCUSDT.P`, `BYBIT:ETHUSDT.P`, `BYBIT:SOLUSDT.P` | Yes | 1000 each |
| `TVC:GOLD`, `FX:XAUUSD` | Yes | 5734 each |

These six Bybit references were already in the catalogue; no unverified symbol
expansion was necessary. Gold uses Yahoo `GC=F` futures, **not an independent
spot XAUUSD feed**. Market opening hours, upstream outages and rate limits remain
external constraints.

Real local embedded-chart evidence: BTCUSDT and ETHUSDT each loaded 1000 candles;
both chart hosts measured 605×677px, neither received desktop `chart-first`,
and no uncaught browser errors occurred. Evidence is ignored under `.qa-reports/`:
`ux-request-real-multi.json` and `ux-request-*.png`.

## Risks / exclusions

- Snap, session rendering and symbol picker code are shared by desktop and phone;
  full mobile/nightly verification is required before calling the change done.
- Real authenticated staging login/cloud sync remains unverified because staging
  Auth returns `Invalid JWT`; anonymous fixture tests do not establish real login.
- No production smoke suite was run. No release gate was changed.
