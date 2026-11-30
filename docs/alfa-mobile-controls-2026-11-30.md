# Mobile controls and shared watchlist data

Release gate: **BLOCKED / NO-GO** (unchanged). Local changes only; no push, merge or deploy.

Final verification: **50/50 nightly entries PASS, zero retries**, including **1330/1330 unit tests**. Successful report: `.qa-reports/all-20261130-182043/`.

## Findings and fixes

| Finding | Surface | Root cause | Fix / regression |
| --- | --- | --- | --- |
| Indicator names stayed horizontal and controls missed taps | Mobile | Late phone CSS forced a horizontal strip; the overlaid legend inherited `pointer-events:none` | Separate mobile stylesheet restores vertical, scrollable rows and 44px action targets. Deterministic browser case opens real EMA settings by touch. |
| Drawing edit action sometimes did nothing after touch drawing | Mobile | A native click can be suppressed after the drawing gesture; the 120ms selection painter also replaced button nodes | Stable action buttons and stationary touch-up activation, with duplicate-click suppression. Browser case draws both positions, opens settings, saves risk, rejects invalid stops and closes locked settings. |
| Full watchlist required going through the menu | Mobile | No direct bottom-strip entry | Up-arrow opens the existing watchlist, updates accessibility state, and selection closes it. Browser test scrolls a long list down and taps a row back near the top. |
| Quick swipes navigated before the user could consider a pair | Mobile | Pointer release committed immediately, bypassing the dwell timer | Release keeps the preview until approximately 500ms stationary; cancellation abandons it. The revised explicit user requirement supersedes the old quick-release invariant/test comment. |
| Pair changes retained the old chart framing | Mobile | Saved viewport and incoming layout scale were reapplied | Reset incoming pan/zoom and automatic scale without deleting studies, drawings or palette preferences. |
| Long/short could not be completed with one touch drag | Mobile | Position placement only completed on a second pointer-down | Touch drag completes placement, while stationary taps retain two-anchor placement. Separate width, entry, stop and target handles; mobile labels/colors respect the selected position style. |
| Empty size overrode risk sizing with zero; invalid settings disappeared | Mobile | Optional numeric blanks became `0`; close ignored validation | Preserve blanks as absent fields, make risk/size alternatives, retain invalid settings with an inline error, allow read-only/locked settings to close. |
| No alarm action at a held price | Mobile | Hold only exposed the date | Stationary touch hold exposes a right-axis `+` at the held price. It opens the existing alarm form prefilled; it does **not** save/arm an alarm automatically. Movement/cancel/market change disarms the shortcut. |
| Broker spot gold could differ from the displayed symbol | Shared | `FX:XAUUSD`, `FOREXCOM:XAUUSD`, `OANDA:XAUUSD`, `TVC:GOLD` resolved to Yahoo `GC=F` futures; XAU/TRY also incorrectly reused a USD futures feed | Exact requested-symbol quotes, no futures substitution. Failed sources remain unavailable instead of falling back to another instrument. Source/receipt/observation times remain distinct. |
| Old prices looked fresh or overwrote newer tickers | Shared | Server stamped receipt time as observation time; historical chart closes refreshed watchlist prices | Preserve exchange/Yahoo observation timestamps, label unknown/stale time in price metadata, reject older updates, update a watchlist row from a chart only for a received live tick. |
| Long lists refreshed slowly or lost healthy quotes | Shared | Sequential server requests, sequential venue groups, 60-second cadence, all-or-nothing Binance futures requests | Up to six server requests concurrently; independent venue jobs; up to three 20-symbol client batches; 15-second refresh; individual failures and owner changes are isolated. All 200 symbols covered. Embedded charts skip hidden full-watchlist polling. |
| Venue badge always read BINANCE | Shared | Static label was never repainted | Selected venue is derived from the real market descriptor. |
| Compact desktop iframe panes intercepted crosshair touches after the new phone legend styling | Shared regression caught during QA | Small embedded panes also match the phone media query | New mobile overrides explicitly exclude `.embed-chart`; a dedicated deterministic iframe-geometry case protects the compact legend. Full native workspace crosshair synchronization suite passes after this fix. |
| Loaded quote-only symbols never became diagnostically ready | Shared regression caught during QA | Readiness was coupled to the `live` connection state | A distinct `quote` connection state is ready without claiming a live candle feed. The legacy 44-reference watchlist suite passes. |

## Important gold limitation

An observed price difference of about $20 is consistent with the identified spot/futures substitution, but its exact size cannot be attributed without the user's comparison symbol and observation time. No constant offset or invented price correction is applied.

The current adapters do **not** supply matching broker spot OHLC history. These gold references therefore show an explicitly labelled quote-only view; they must not paint synthetic candles or COMEX candles as broker spot history. Derived gram gold similarly shows a clearly identified calculated quote, not fabricated OHLC. Actual OKX XAUT/USDT token candles remain available under their own identity and are not claimed to equal broker spot gold.

## Files

- Product: `alfa-charts.html`; `assets/alfa-charts-mobile.css`, `assets/alfa-charts-mobile.mjs`, `assets/alfa-charts.mjs`, `assets/alfa-charts-data.mjs`, `assets/alfa-drawings.mjs`, `assets/alfa-drawings-render.mjs`, `assets/alfa-watchlist.mjs`; `lib/chart-market-data.mjs`.
- Cache-import-only edits: `assets/alfa-watchlist-model.mjs`, `assets/alfa-mtf.mjs`, `assets/alfa-public-studies.mjs`, `assets/alfa-multichart.mjs`, `assets/alfa-replay-data.mjs`, `assets/alfa-excursions.mjs`, `assets/alfa-research-model.mjs`, `assets/alfa-lab.mjs`, `assets/alfa-paper.mjs`, `assets/alfa-research-sync.mjs`, `assets/alfa-research-transport.mjs`, `assets/alfa-research.mjs`.
- Regression tests: `tests/browser/alfa-mobile-controls-fixes.browser.mjs`, `tests/alfa-watchlist-quotes.test.mjs`; updated `tests/browser/alfa-mobile-shell.browser.mjs`, `tests/chart-market-data.test.mjs`, `tests/alfa-settings-conflict.test.mjs`, `tests/cache-busting.test.mjs`, `tests/egress.test.mjs`.
- Runner: `scripts/alfa-qa-run.ps1` includes the new phone suite.
- Existing `assets/alfa-charts.css` and unrelated `artifacts/` are untouched.

## Verification

- Deterministic phone/landscape/desktop/embedded-guard browser cases: **10 PASS**, including full-list scrolling and provider-correct gold quote rendering.
- Dedicated shared-data/touch unit cases: **11 PASS**.
- Full unit suite: **1330 PASS**.
- Mobile wrapper on the corrected local server `http://127.0.0.1:8788`, `-Unit -MaxAttempts 1`: **13/13 PASS, zero retries**. Report: `.qa-reports/mobile-20261130-180043/`.
- Targeted native `alfa-workspace` and `alfa-watchlist-tv` browser suites on `:8788`: **PASS** after the embedded/quote-readiness fixes.
- Final full nightly on `:8788`, `-MaxAttempts 1`: **50/50 PASS**, zero retries (`.qa-reports/all-20261130-182043/`), using `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8788 -MaxAttempts 1`.
- Intermediate nightly (`.qa-reports/all-20261130-180043/`): **49 PASS / 1 FAIL**. Its embedded native-crosshair case at `alfa-workspace.browser.mjs:613` was fixed by excluding embedded panes from the new phone CSS.
- Intermediate nightly (`.qa-reports/all-20261130-181017/`) passed every desktop/shared suite but exposed an existing mobile-shell test race: after selecting `3D`, the test read `history.at(-1).close` before the incoming data arrived. The test now waits for matching incoming interval, ready state, nonempty history, matching series length and cleared loading state before retaining the original real-price-spacing assertion. Its screenshot now respects `--shots`/`.qa-reports` instead of writing outside the worktree. Both targeted mobile-shell and final full nightly runs **PASS**.
- Earlier incomplete infrastructure runs are retained honestly: a 120-second tool timeout interrupted the initial run; the `:8787` temporary server then returned 404 for `/`, breaking the home-page suites. Its complete nightly result was 39 PASS / 11 FAIL, including the two real regressions above that have since been fixed. No assertion was deleted to obtain green.
- Screenshots and local logs: `.qa-reports/mobile-controls/` (ignored).
- Anonymous only. No production smoke, real account, credential or production data write.

## Risk

**Shared / cross-surface risk:** data identity, quote freshness, source badge and quote-only rendering intentionally affect desktop as well as mobile, as requested in the expanded watchlist task. Desktop drawing behavior and its stylesheet are unchanged. The import-only version propagation prevents cached replay/MTF/multi-chart consumers from retaining the old gold resolver.

Faster quote polling increases request frequency, bounded by batching/concurrency and suspended for hidden pages/embedded full lists. Quote availability still depends on the public upstream; exact broker candle history requires a matching data provider. Long/short changes improve touch placement and editing, not a claim of complete TradingView feature parity.
