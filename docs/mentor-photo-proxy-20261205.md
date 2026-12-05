# Telegram photo proxy correction — 2026-12-05

- Live image-only tail on deployment `c1e64230-847d-4186-90da-34b67d3c3feb`
  captured repeated `telegram_file_metadata_invalid` and some
  `telegram_download_failed` without an upstream HTTP status.
- This proves failures after successful getFile at metadata validation and
  during file retrieval. The exact rejected path/size and network exception
  were not logged, so their precise live subtype is not claimed as confirmed.
- The old proxy only accepted a flat `photos/*.jpg|png|webp` path and 2 MB.
  It also rejected every redirect.
- `lib/mentorship-trades.mjs`: accept safe relative getFile path segments, reject
  traversal/absolute paths, keep downloads on `https://api.telegram.org/file/`,
  and permit at most two redirects on that same origin/path. No external
  redirect is followed. Raise the bounded photo selection/download limit to
  10 MB, enforced on metadata, content length and streamed bytes.
- Actual JPEG/PNG/WebP byte validation, account authorization, encrypted row
  retrieval and historical-import byte limits remain unchanged.
- Metadata failures now distinguish invalid path and oversized media; redirect
  failures distinguish blocked/invalid redirects without exposing URLs.
- `tests/mentor-image-errors.test.mjs`: three positive proxy regressions first
  failed on nested paths, 2.5 MB metadata and same-origin redirects, then pass.
  Also cover traversal, external redirect, >10 MB and non-image bytes.
- Only the focused photo suite ran: **8/8 PASS**, no broad QA loop.
- These synthetic checks do not establish that real member images now load;
  a new live retry is still required. Some network errors may remain.
- Target: `alfa-traders`, Production/main, https://alfa-trader.com.
- Rollback: `c1e64230-847d-4186-90da-34b67d3c3feb` (source `65496f6`).
- No real accounts, credentials, production writes or Telegram sends in tests.
- Global release-readiness remains **BLOCKED / NO-GO**.
