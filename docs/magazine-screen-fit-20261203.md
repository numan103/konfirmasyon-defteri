# Alfa Dergi image + text screen-fit correction — 2026-12-03

## Revised user contract

The user explicitly rejected the previous long-document layout: image and text
must be visible together without repeatedly scrolling up/down.
This supersedes the prior natural-height design, not the saved content.

Surface: shared phone/tablet/desktop home and full magazine readers.

- A bounded reading frame shows image and copy side-by-side on desktop and
  image above copy on portrait phones.
- Text stays at least 16px. It is measured in the real available copy area
  and split into numbered pages; it is **not** reduced indefinitely or discarded.
- Previous/next buttons and focused keyboard arrows move through the article,
  not an unrelated category. Additional images and dated updates remain pages.
- Resize repaginates and retains the current text position/image when possible.
- Header, section menu, image, text and pagination controls fit inside the
  available viewport, reserving space for the site navigation.
- Full-image zoom retains the complete associated article text.
- Existing editor forms remain outside the reading frame; long editing forms
  intentionally remain scrollable.

## Product / risks

`assets/magazine-fit.mjs?v=1` performs measured pagination; new
`assets/magazine-fit.css?v=1` bounds the frame. `index.html` supplies immutable
reader records from existing data and refreshes only visible sections.
The previous layout stylesheet remains as a no-script/readable fallback.
No article, image or update is rewritten, shortened in storage or deleted.

Two additional findings were reproduced during verification:

- Measuring hidden home content initially produced zero-height text geometry.
  The fitter now ignores non-visible sections and refreshes on page visibility
  and font readiness without duplicating frames.
- The old `.hmr-edit-btn {display:inline-flex}` overrode native `hidden`,
  showing admin buttons to anonymous readers. A failing-first assertion now
  requires real invisibility; the scoped hidden rule restores that state.
- The phone morning widget was fixed over the reading area. Only while this
  fitted home reader exists, it now stays in normal document flow, matching
  its existing desktop behavior. It is not removed or disabled.

Shared reader code affects both web and phone; the widget correction is
explicitly phone-only. Chart product, APIs and storage schemas are unchanged.
Prior bot exclusion, paste support, original analysis and dated updates remain.

## Tests / evidence

- `tests/browser/magazine-screen-fit.browser.mjs` failed before implementation.
  PASS on home/full reader at 390×844, 390×600, 844×390 landscape, 768×1024
  and 1440×900. Asserts actual reader height, non-overflowing copy, image bounds,
  minimum font and hit targets; reconstructs **every original character** from
  text pages; asserts all images, updates and navigation are retained.
- `magazine-readable.browser.mjs` deliberately updated from the superseded
  long-scroll contract to fit/reachable-image assertions; category selection,
  collapse, correct weekly links, themes and responsive state checks retained.
- `alfa-dergi.browser.mjs` updated to interact with the real visible fitted
  image instead of hidden source markup; all three fixture roles PASS,
  including zoom, editor persistence, reload and archive preservation.
- `magazine-paste.browser.mjs`: PASS (native clipboard, update identity,
  original preservation, failed-save/retry and phone/web editing).
- Full units: **1388/1388 PASS**, no skipped/retried tests.
- Screenshots: `.qa-reports/magazine-screen-fit/` (ignored).
- Expanded nightly adds the new fit suite (67 entries including unit).
  Final frozen-source run: **67/67 PASS, 0 FAIL, retried=0**.
  Report: `.qa-reports/all-20261203-213254`.

The previous natural-layout nightly completed **65/66 PASS, 1 FAIL, retried=0**:
unchanged chart interaction suite timed out. That historical result is recorded
in `docs/magazine-readable-production-20261203.md`, not presented as green.
The independent admin-preview baseline results-widget failure also remains.

## Isolation

Branch/worktree: `fix/magazine-screen-fit-20261203` /
`magazine-screen-fit-20261203`, based on complete `7006b0b` ancestry.
No account, credentials, production write, payment, Telegram send, SQL migration,
main merge/push or unrelated dependency upgrade used in verification.
Global readiness remains **BLOCKED / NO-GO** with existing Auth/cloud/audit caveats.
