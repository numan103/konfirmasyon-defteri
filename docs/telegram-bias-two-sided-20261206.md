# Restore conditional two-sided brush opportunities

- Finding: compact 15M bias omitted the previously supported forward long/short
  brush scenarios and described only historical annotations / 0.382 readiness.
- Surface: shared Telegram on-demand and scheduled chart rendering; not the
  desktop/phone chart application.
- Revised user contract: show potential long and short break/retest/continuation
  ideas even without an approved 0.382 setup. Keep these distinct from confirmed
  trades; never fabricate actual entries, stops, numeric targets or authorization.
- Regression first: the new potential-path test failed against production code
  because neither `data-scenario` path existed in the compact SVG.
- Fix files:
  - `lib/telegram-bias-chart.mjs`: compact conditional geometry, short long/short
    captions, consistent model/context, bounded viewport padding.
  - `lib/telegram-bias-brush-svg.mjs`: reserve future sketch space, draw both
    smooth paths and expected-retest hand circles with conditional labels.
  - `lib/telegram-bias-worker-image.mjs`: same paths in raster fallback.
  - `tests/telegram-bias-style.test.mjs`: potential scenarios without approved
    setups/marks, extreme prices, geometry bounds, WASM target-injection checks.
  - `tests/telegram-bias-chart.test.mjs`: deliberately replace the previous
    EMA-only caption expectation with the user's conditional long wording.
- Old numeric-target injection protections remain. `executionAuthorized` is
  still false. Canonical strategy execution rules were not loosened or rewritten.
- Review preview: `.qa-reports/bias-two-sided-preview.png`, generated from the
  historical deterministic fixture, not a live market recommendation.
- Focused checks: style, compact, chart, daily, scheduled and Cloudflare adapter
  suites. No broad/nightly loop or production Telegram test broadcasts.
- Risk: scenario lines are illustrative break/retest ideas based on observed
  reference pivots, not proof that all taught discretionary strategy conditions
  have been validated. Expected circles must not be called completed signals.
- Release target: Pages `alfa-traders`, Production/main, alfa-trader.com.
  Rollback: product `7ae7d81`, deployment `00275029` (keeps no-auto-ban and schedule).
- 09:00/16:00 Public Charts schedule, portfolio routing, disabled auto-bans and
  global release readiness **BLOCKED / NO-GO** remain unchanged.

## Published verification

- **51/51 PASS**, no retries, for the six focused suites named above.
- Product `121b669` pushed to `origin/fix/channel-stop-photos-20261204`.
  Clean archive deployed to Pages `alfa-traders`, Production/main:
  https://2b49c401.alfa-traders.pages.dev / https://alfa-trader.com.
- Protected production read-only status returned `ready:true`,
  `renderer:resvg-wasm`, BTC/15m, Public Charts topic 4, 09:00/16:00 Istanbul.
  No Telegram broadcast sent during verification.
- Rollback deployment: https://00275029.alfa-traders.pages.dev (`7ae7d81`).
  Scheduler/backup configuration was not changed; no main-branch merge.
