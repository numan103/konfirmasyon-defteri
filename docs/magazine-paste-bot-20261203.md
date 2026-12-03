# Alfa Dergi image paste / bot separation — 2026-12-03

Status: implementation, focused verification and full nightly passed.
Subsequently deployed by explicit user request; see
`docs/magazine-production-release-20261203.md`. No push performed.
Global release gate stays **BLOCKED / NO-GO**.

## Findings

### Image paste

- Surface: shared desktop / phone magazine editing and public reading.
- Root cause: the section editor only saved a title and text note. It had no
  image attachment model or paste handler. The article editor handled image
  paste only in its upload/link controls, not the body/title, and accepted only
  the first clipboard item with no `clipboardData.files` fallback.
- Fix: `index.html` adds a section-scoped draft image editor with paste, file
  selection, drag/drop, preview and removal. Images use the existing bounded
  image decoding/compression path (12 per section, 20 MB input, <=500000-character
  encoded output). Save waits for pending image processing and stores section
  images alongside its title/note; the public section renders them.
- Article body/title image paste now reaches the existing attachment path.
  Ordinary text/URL paste in those fields is untouched. Handled child paste
  events are not processed twice; multiple image items and files-only clipboard
  data are supported.
- `api/edu-shared.mjs` preserves bounded section images using the same media
  projection as article images, including complete data URIs without truncation.

### Bot content

- Root cause: `lib/market-news.mjs` explicitly mirrored successful automated
  Alfa News Telegram sends into `alfanews`, marking them as manual articles.
  Existing `msg.from.is_bot` webhook checks could not prevent this direct write.
- Fix: remove the mirror call/import entirely. Telegram delivery and its
  seen/daily-limit bookkeeping remain unchanged; response compatibility fields
  now explicitly report `magazineSaved:false`, null id, no duplicate.
- Public API and weekly reader exclude identifiable legacy bot articles
  (`alfa_news_` id prefix or `newsEventKey`). This does not delete or rewrite
  stored entries, and the full admin document remains intact for editing.
- Genuine hand-written articles and authorized human posts in the designated
  Telegram magazine topic remain supported; this is not a shutdown of that
  intentional editorial source.

## Regression / verification

- Regression-first clipboard/section and legacy-bot visibility tests failed
  against the original product. The previous test demanding successful bot
  mirroring was deliberately changed to the user's new separation requirement.
- `node --test tests/*.test.mjs`: **1385/1385 PASS**, no skipped tests or retries.
- `tests/browser/magazine-paste.browser.mjs`: **PASS**, first successful complete
  fixture run after correcting fixture syntax/external-script response mocks.
  Covers section textarea paste, unsaved note retention, draft-only attachment,
  explicit save/read-back through a synthetic client, reader image decode,
  article-body files-only paste, no duplicated attachment, and 390/768/1440
  no-horizontal-overflow assertions.
- `tests/browser/magazine-legacy-photo.browser.mjs`: **PASS**, first attempt.
- `tests/alfa-news-media.test.mjs`: bot exclusion, stored-data retention,
  section-image projection including malformed data-URI rejection.
- `tests/magazine-paste.test.mjs`: clipboard fallbacks/multiple images,
  preservation of ordinary text paste, section image contract.
- `tests/magazine-week.test.mjs`: legacy bot exclusion with real manual article
  preservation. `tests/market-news-magazine.test.mjs`: no automated send mirror.
- `git diff --check`: PASS (Windows LF/CRLF warnings only).
- Full nightly command (**63/63 PASS, retried=0**):
  `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8791 -MaxAttempts 1`.
  Product sources were not changed after starting this run.
  Report: `.qa-reports/all-20261203-175638`.

## Files / isolation / risks

Product: `index.html`, `api/edu-shared.mjs`, `lib/market-news.mjs`.
Tests: the six test files listed above, including two new paste regression files.

Isolated worktree: `magazine-paste-bot-20261203`, branch
`fix/magazine-paste-bot-20261203`, based on published combined source `f63ec84`.
All prior chart / Other tasks history is retained; no older full artifact is used.
Existing session artifacts in the other worktree were left untouched.

No real account, payment, Telegram send, production write, data deletion,
SQL migration, main merge, push or deploy was performed. Browser tests use
synthetic admin/document state and mocked API/database responses; this does not
prove a real administrator's Auth/cloud save. Existing dependencies were installed
locally with no manifest/lockfile change; their four high-severity audit findings
remain outside this scoped fix.

Before any requested release, re-check current production. Last published target
is Pages `alfa-traders/main`, deployment
`103be309-1b3e-4544-85f5-b9a2cf55845f`, source `f63ec84`.
