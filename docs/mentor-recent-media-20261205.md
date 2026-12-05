# Recent mentor feed and photo loading — 2026-12-05

## User scope

- Display only the last one to two weeks of trades. Use a rolling 14-day
  window, not deletion; all retained confirmed results still contribute to R.
- Address trade-card photo loading without changing the working bot connection.
- Previous GBPAUD stop remains a recovery request, not permission to invent a
  source date, before chart, result record or Telegram file ID.

## Findings and fixes

- `lib/mentorship-trades.mjs`: apply the 14-day cutoff before list pagination,
  category counts and `more` for member results and premium feeds. Keep summary
  calculations and stored source records unfiltered. Existing protected image
  authorization remains unchanged.
- `assets/mentorship-trades.mjs`: a stalled image could monopolize the bounded
  request queue indefinitely. Add 15-second timeout, abort on context cleanup,
  MIME/decode validation, and status-specific retry messages. Do not display a
  broken image as successfully loaded. Discard/revoke stale object URLs.
- `assets/mentor-curve.mjs`, `assets/mentor-results-preview.mjs`: home evaluation
  must use the API's full-history summary, not recompute totals from the new
  recent/page-limited records. Recent rows use full-history cumulative totals.
- Cache references updated through `index.html`, the above modules and
  `assets/mentor-before-after.mjs`; CSS unchanged.
- No magazine, portfolio-notification or bot connection changes.

## Regressions and verification

- `tests/mentorship-trades.test.mjs`: regression initially failed with 3 instead
  of 2 recent records. Verify inclusive day-14 boundary, old source retention,
  recent premium/free/result views and full-history net R/count. Existing
  fixture clock is frozen so old synthetic timestamps remain deterministic.
- `tests/browser/mentorship-trades.browser.mjs`: regression initially failed
  because image errors hid HTTP status. Verify 401, broken image decoding,
  stalled request timeout/retry, successful image decoding, phone and logout.
  Fixture image is a valid canvas-generated PNG rather than an unchecked blob.
- `tests/browser/mentor-before-after.browser.mjs`: regression initially failed
  with +1R instead of archived +4R. Verify summary override and cumulative row.
- Updated cache tests: `tests/cache-busting.test.mjs`,
  `tests/mentor-before-after.test.mjs`.
- Full units **1401/1401 PASS**.
- Mentor trade browser, before/after browser, mentor feed access: **PASS**.
- Full desktop/phone runner was stopped on the user's explicit request to
  stop further testing and deploy immediately. No full-suite PASS is claimed.

## Remaining limits and release plan

- Tests use synthetic accounts/media/API responses only. The actual reason
  that particular stored photos fail (e.g. missing file or Telegram access)
  remains unverified; frontend recovery is not proof that live media works.
- GBPAUD has **not** been manually inserted. A genuine edited-message delivery
  can recover it, as confirmed by the user's successful BTC #1592 delivery;
  an admin import must still verify source author/topic.
- Target when passing: `alfa-traders`, Production/main, https://alfa-trader.com.
- Current rollback:
  `c7b67b37-b34d-469b-9ca5-2a3271cd6971` (source `c28b79b`).
- No staging release, real-account tests, production DB mutation or Telegram
  send during verification. Global gate remains **BLOCKED / NO-GO**.

## Published

- User explicitly requested immediate deployment without further tests.
- Product commit `834ea18`, pushed to `origin/fix/channel-stop-photos-20261204`.
- Target: Cloudflare Pages `alfa-traders`, Production/main,
  https://alfa-trader.com.
- Wrangler reported successful deployment:
  https://1285b436.alfa-traders.pages.dev.
- Deployed clean archive:
  `C:/Users/Pc/AppData/Local/Temp/opencode/mentor-recent-media-834ea18`.
- Rollback: `c7b67b37-b34d-469b-9ca5-2a3271cd6971`, source `c28b79b`.
- No post-deploy test suite was run, per user request. Real-session photo
  recovery and GBPAUD backfill remain unverified/not completed.
