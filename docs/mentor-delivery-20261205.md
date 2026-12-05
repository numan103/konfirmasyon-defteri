# Mentor delivery diagnostics and explicit TP results — 2026-12-05

## Findings

- User reports yesterday's BTC TP is missing after the previous release.
  Subsequently supplied source: https://t.me/alfakasim/6/1592, caption
  `BTC +1R`, replying to chart 1564 (`Btc`). This syntax was already supported;
  the TP-annotation change does **not** explain this particular missing result.
  Its live rejection/delivery cause is **not confirmed**, and no production
  backfill has been performed.
- Public widget retrieval via webfetch confirms result 1592's author/text/photo
  and reply 1564. The original 1564 widget hides its author and serves blurred
  media, so the strict history importer cannot verify that original's author.
  Local Node requests could not resolve either widget. Do not relax author
  verification, ingest a blurred preview, or fabricate original image IDs.
- Regression reproduces explicit `BTC +2R TP`, `BTC +2R tp oldu`,
  `BTC TP +2R`, and `BTC tp oldu +2R` being ignored as R results.
- Bot status previously interpreted any nonempty webhook URL as connected to
  this site. It did not expose pending delivery counts or last error time.
- Trusted-author messages rejected before ingestion left no diagnostic receipt.

## Changes

- `assets/mentor-feed-model.mjs`: recognize exact TP annotations alongside an
  explicit positive signed R. Bare TP, unspecified R and future target language
  remain excluded; no fabricated profit or trade outcome.
- `lib/mentorship-trades.mjs`: compare the actual webhook destination; expose
  message/edit subscription state, pending count and last delivery error time
  to admins, without exposing raw webhook URLs/error descriptions.
- Same server module: persist one bounded encrypted `mentor_ingest_status`
  receipt after authenticated source processing, including saved count or
  skip reason. No text, chart, bot token, or source file ID in this receipt.
  Storage failure remains retryable; unrelated/forged sources cannot update it.
- `assets/mentorship-trades.mjs`: admin-only read-only diagnostic button,
  actionable delivery warnings, and latest processing/skip state. Connection
  activation no longer implies that historical messages were imported.
- Cache dependency chain updated in `index.html`, `assets/mentor-curve.mjs`,
  `assets/mentor-before-after.mjs`, `assets/mentor-results-preview.mjs`.
- Regressions: `tests/mentorship-trades.test.mjs`,
  `tests/browser/mentorship-trades.browser.mjs`; cache expectations in
  `tests/cache-busting.test.mjs`, `tests/mentor-before-after.test.mjs`.

## Verification

- New TP and foreign-webhook tests first reproduced failures.
- New trusted-source receipt tests first reproduced missing audit state.
- New admin diagnostic browser test first failed on the missing control.
- Full units after the exact photo-caption/reply regression: **1400/1400 PASS**.
- Synthetic BTC +1R photo-caption/reply regression confirms one result, two
  image capabilities, correct root ID, and +1R/count=1 public cumulative summary.
  This verifies code paths, not the missing live row or actual bot delivery.
- Mentor trade browser: **PASS**, synthetic admin and mocked Telegram status,
  including desktop/phone, escaping, protected media and logout.
- Before/after browser: **PASS** (synthetic fixtures only).
- Full desktop/mobile runner `-Surface all -MaxAttempts 1`: **68/68 PASS**,
  zero failures/retries, report `.qa-reports/all-20261205-084857`.

## Scope and risk

- Shared ingestion/UI: both desktop and phone are affected and tested.
- Admin-only status adds one small encrypted storage row; no storage migration.
- Old Telegram messages are not replayed by deploying code. A genuine source
  message/link and authorized recovery remain necessary for missing history.
- No real accounts, production database writes or Telegram sends in tests.
- Magazine layout/editor, portfolio notification destination and charts remain
  unchanged. Global release-readiness remains **BLOCKED / NO-GO**.
- Production rollback for this follow-up is
  `ece97a06-0fc4-4e89-b921-107cfaf6eb5f` (product source `882e76e`).

## Production release

- Product source: `c28b79b`, pushed to
  `origin/fix/channel-stop-photos-20261204`; no main merge.
- Target: Cloudflare Pages `alfa-traders`, Production/main,
  https://alfa-trader.com.
- Deployment: `c7b67b37-b34d-469b-9ca5-2a3271cd6971`;
  https://c7b67b37.alfa-traders.pages.dev.
- Published from clean archive export
  `C:/Users/Pc/AppData/Local/Temp/opencode/mentor-delivery-c28b79b`.
  Working-tree changes at deployment were only the additional exact-caption
  regression and this report; archived product code was unchanged.
- Pages confirmed production source/branch. Custom-domain SHA-256 matches:
  index HTML, chart HTML, mentor model/feed/curve/preview/before-after JS.
- Anonymous read-only checks: public summary 200/ok; admin status POST 401.
  No production smoke suite, real account, webhook change, Telegram send or
  production backfill was performed.
- The newer exact-caption regression increases units from 1399 to 1400 without
  changing product code; all 1400 passed before deployment.
- Actual delivery cause for message 1592 and its backfill remain unresolved.
  Next required evidence: real admin's diagnostic status or a genuine Telegram
  edited-message delivery, not a fabricated record.
