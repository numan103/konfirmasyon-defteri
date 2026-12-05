# Mentor delivery diagnostics and explicit TP results — 2026-12-05

## Findings

- User reports yesterday's BTC TP is missing after the previous release.
  Exact source text/message link is not yet available; public Telegram group
  pages do not expose the message. Its actual rejection/delivery cause is
  therefore **not confirmed**, and no production backfill has been performed.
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
- Full units: **1399/1399 PASS**.
- Mentor trade browser: **PASS**, synthetic admin and mocked Telegram status,
  including desktop/phone, escaping, protected media and logout.
- Before/after browser: **PASS** (synthetic fixtures only).
- Full desktop/mobile runner started with `-Surface all -MaxAttempts 1`;
  completion must be recorded before production promotion.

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
