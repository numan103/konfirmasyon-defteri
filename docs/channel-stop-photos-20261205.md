# Channel stop/media correction — 2026-12-05

## Findings and fixes

- Shared mentor ingestion: the supplied `gbpaud üzdü üzdü -1r` screenshot
  exposed two independent filters: unsupported GBPAUD and intervening loss
  wording. Recognize GBPAUD and the exact loss phrase with explicit negative
  signed R; do not infer a loss from bare stop text or future trade plans.
- Shared history ingestion: verified JPEG evidence was rejected by the live
  Telegram file-ID guard. Accept downloaded history evidence without inventing
  file IDs; permit text results replying to an authenticated author's photo.
- Shared storage: media/pairing corrections with unchanged text/version were
  incorrectly treated as duplicates. Include media and pairing fields.
- Shared before/after UI: bound image concurrency to two, validate decoding,
  time out stalled loads, expose status-specific errors/retry, and sort newest
  first before taking eight cards. Update asset cache versions.
- Portfolio public notifications: route to Website (default topic 434), not
  Public Charts (topic 4). Preserve private premium details/destination.

## Files and regression coverage

- `lib/mentorship-trades.mjs`, `assets/mentor-feed-model.mjs`:
  `tests/mentor-stop-media-regression.test.mjs`.
- `assets/mentor-before-after.mjs`, `assets/mentor-before-after.css`:
  `tests/browser/mentor-before-after.browser.mjs`.
- `api/tg.mjs`: `tests/tg-teaser.test.mjs`, `tests/website-notify.test.mjs`.
- Cache references: `index.html`, `assets/mentor-curve.mjs`,
  `assets/mentor-results-preview.mjs`, `assets/mentorship-trades.mjs`;
  `tests/cache-busting.test.mjs`, `tests/mentor-before-after.test.mjs`.
- `scripts/alfa-qa-run.ps1` now includes the three mentor browser suites.

## Verification

- `node --test tests/*.test.mjs`: **1395/1395 PASS**.
- Before/after browser regression: **PASS**, synthetic images only; includes
  error/retry, timeout, decoding, concurrency, ordering, phone overflow.
- Mentor feed-access and mentorship-trades browser regressions: **PASS**.
- Full runner `-Surface all -Url http://127.0.0.1:4187 -MaxAttempts 1`:
  **68/68 PASS, 0 retries**, report `.qa-reports/all-20261205-082332`.
- Earlier broad run was interrupted by the local server/tool time limit;
  the complete replacement run above passed on the final product code.
- Original magazine regression and desktop/mobile suites passed. No magazine
  layout/editor changes. Tests used synthetic users/data, no production writes
  or Telegram sends.

## Release and remaining risks

- User requested production promotion after the passing checks.
- Target: Cloudflare Pages `alfa-traders`, production branch `main`,
  https://alfa-trader.com. No staging rebuild.
- Verified current rollback deployment:
  `06138a22-6c27-4299-b3dd-f8f2cd51f429` (source `4251ad9`).
- Old rejected magazine deployment `06944657` must not be promoted.
- Deployment does not replay old Telegram updates or repair persisted records
  automatically. The old message requires verified history import or a genuine
  new edited-message delivery. No synthetic production record will be created.
- Anonymous image requests correctly remain unauthorized. Real member-session
  media access and existing stored Telegram file availability remain unverified;
  synthetic regression passes are not evidence that those live records work.
- Shared code affects desktop and phone; both surfaces were tested.
- Global release-readiness gate remains **BLOCKED / NO-GO**.
