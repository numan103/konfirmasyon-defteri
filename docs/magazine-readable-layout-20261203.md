# Alfa Dergi readable home / web / phone layout — 2026-12-03

## Findings and deliberate design change

Surface: shared home magazine and full magazine reader; desktop/tablet/phone.

The user requested larger images and type, especially on the home page.
The prior fixed-aspect, viewport-capped 3D book nested a scrollbox inside each
page. Main text was 14px; later images were deliberately reduced to 28% width
and 24–64px height; portrait columns narrowed charts further.

New reader contract:

- One named section is displayed at a time, with natural document height.
  No inner scrollbox or fixed page aspect ratio constrains the article.
- Home opens the first section with actual content, not a decorative cover.
  Six named category buttons give direct navigation. Cover, contents, outro
  and previous/next routes remain available; inactive sections use real `hidden`
  state and cannot intercept input.
- Body type is **18px on phones**, **20px on tablet/desktop**, line height 1.8+.
  Titles are 28–42px. Prose has a comfortable line-length limit.
- Main, additional and update images fill the reading column, preserve their
  aspect ratios and are never cropped or capped to thumbnail height.
  The lead image appears directly below its article title, before long prose.
- The home magazine alone can extend beyond the older 900px home column on
  desktop. Global navigation/chart/video widths are not changed.
- Vertical phone gestures do not turn sections. Section navigation has >=44px
  hit targets, keyboard focus and accessible selected-state buttons.
- Collapse/expand is retained. A failing regression caught the new grid
  selector initially overriding the old collapse selector; scoped fix verified.
- Another failing-first regression caught **Dergide oku** opening a numerical
  article index instead of its category. Links now resolve to the real section.

## Files

Product: `index.html`, new scoped/cache-versioned
`assets/magazine-layout.css?v=1`.
Harness: `scripts/alfa-qa-run.ps1` now includes magazine readable, paste and
archived-photo suites in normal web/nightly runs (66 entries including unit).

Tests: new `tests/browser/magazine-readable.browser.mjs`;
`tests/browser/alfa-dergi.browser.mjs`, `tests/browser/admin-preview.browser.mjs`,
`tests/alfa-dergi.test.mjs`, `tests/home-editorial.test.mjs`,
`tests/cache-busting.test.mjs`.

Old tests requiring capped photo heights/two-column thumbnails were deliberately
updated to the user's opposite requirement. Hidden-cover waits use attached
state; active content is asserted separately, not bypassed with forced clicks.

## Verification

- New reading regression first failed on missing direct section navigation;
  collapse and wrong-section links also failed before their fixes.
- `magazine-readable.browser.mjs`: PASS, home + full reader, 390/768/1024/1440,
  light/dark screenshots, 18/20px computed fonts, line height, every image >=80%
  of its reader page width, decoded images, natural overflow/height, one visible
  section, category navigation, collapse, no accidental touch turn, and correct
  weekly article navigation. Images are assessed against the available reading
  column, not an arbitrary share of the whole desktop viewport.
- `magazine-paste.browser.mjs`: PASS, native clipboard, dated updates,
  failed-save/retry/original preservation and responsive editing.
- `alfa-dergi.browser.mjs`: PASS, new-member/premium/admin fixture roles,
  editor save/read-back/reload, archive preservation, images and zoom.
- `magazine-legacy-photo.browser.mjs`: PASS, no expired Telegram hotlink.
- `alfa-ui-refactor-v2.browser.mjs`: PASS all four widths and non-pilot nav.
- Full units: **1388/1388 PASS**, 0 skipped/retried.
- `git diff --check`: PASS (Windows LF/CRLF warnings only).
- Screenshots: `.qa-reports/magazine-readable/` (ignored).
- Expanded full nightly will run on frozen product source; final result pending.

### Unrelated baseline failure retained

`admin-preview.browser.mjs` fails at line 70 waiting for
`#home-results-slot > #home-results-panel .mentor-evaluation`. The identical
failure was reproduced against the unchanged pre-layout server on port 8792,
as well as this layout server on 8793. This is not labelled PASS and the test
is not deleted. The only change to that test is the later hidden-cover wait.
Its broader result-widget fixture/readiness issue remains outside this task.

## Preservation / risk

Isolated worktree `magazine-readable-layout-20261203`, branch
`fix/magazine-readable-layout-20261203`, based on complete `5a54868` ancestry.
Earlier chart/Other tasks, dated update history, image-paste and bot exclusion
are preserved. No API/schema/data migration, credentials, real accounts,
payment, Telegram send or production data mutation used.

Shared reader styling changes intentionally affect web and phone; editor cards
outside the public reader IDs remain untouched. Real Auth/cloud persistence is
not established by synthetic QA. Existing dependency audit findings are not
upgraded in this scoped change. Global gate remains **BLOCKED / NO-GO**.
