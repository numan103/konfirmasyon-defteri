# Alfa Dergi update workflow redesign — 2026-12-03

## Findings / contract

Surface: shared desktop / phone magazine editor and public reader.

The user found image attachment undiscoverable and “updates” indistinguishable
from the initial publication. The previous section editor overwrote `note` and
`images`, had no update identity/date/history, and could toast “saved” before
verification. Public API also excluded article `type:update` records entirely.

New editorial contract:

1. Initial analysis/note/images remain intact.
2. A section update is a separate append-only record under that section with
   id, optional heading, explanation, images and publication timestamp.
3. Reader cards visibly say **GÜNCELLEME**, show date/time in Istanbul timezone,
   identify their section/parent article and retain the initial analysis above.
4. Admin starts from **+ Güncelleme ekle**, fills **Ne değişti?**, adds optional
   images and explicitly presses **Güncellemeyi yayınla**.
5. The draft does not auto-publish. Empty updates are refused. A write must be
   read-back verified before success/re-render. Failure retains the input draft,
   restores prior reader state and does not toast success. Retrying uses the
   same draft identity, not a duplicate update.

## Changes

- `index.html`: update data helper preserves the original section and existing
  history; maximum 50 records, refusing overflow rather than deleting history.
  Existing undated content is not assigned an invented publication date.
- Focusable, contenteditable photo target explicitly says “Buraya tıkla,
  ardından Ctrl+V ile fotoğraf yapıştır”; click focuses it, never opens a file
  picker. Native image paste is handled without inserting clipboard HTML/text.
  Separate **Fotoğraf ekle** button, drag/drop, draft previews/removal retained.
- Clear draft/preparing/publish/verification-failed states. Pending image
  processing is awaited; image errors block publication rather than silently
  dropping the requested photo. Phone inputs are >=16px; buttons >=44px.
- Top-of-section update entry button scrolls/focuses the editor instead of
  requiring users to discover controls below a long article.
- Old article-linked updates gain creation dates; parent selector excludes
  other updates. Their photo control no longer shows an unchanged original
  image as if it were a new “after” photo. Click-to-paste no longer triggers
  a competing native file dialog; image decoding uses the bounded path.
- `api/edu-shared.mjs`: bounded safe section-update projection (no unknown
  fields); public article updates are included only with eligible parents.
  Section readers now display those linked cards rather than discarding them.
- Bot exclusion from the previous release is preserved. Stored records are
  not migrated or deleted. No real account or production writes used in QA.

## Regression-first / verification

- `tests/magazine-update-flow.test.mjs` was added and failed before implementation:
  non-destructive history/date/idempotency, blank/overflow rejection, paste UI.
- `tests/alfa-news-media.test.mjs`: section update projection, field privacy,
  linked updates preserved/orphans excluded, bot filtering and originals retained.
- `tests/magazine-paste.test.mjs`: updated the former overwrite contract to the
  user's explicit dated-update contract; clipboard fallbacks retained.
- `tests/browser/magazine-paste.browser.mjs`: PASS with a **native browser
  clipboard image and real Control+V**, not only a synthetic paste event.
  Verifies focused paste target, draft-only attachment, original preservation,
  timestamped reader card/image decoding, empty rejection, failed-save draft
  retention/no success toast, successful retry without duplication, article
  linkage, article-body paste and 390/768/1440 no overflow.
- Full units: **1388/1388 PASS**, 0 skipped/retries.
- `git diff --check`: PASS (Windows line-ending warnings only).
- Screenshots: `.qa-reports/magazine-update-flow/` (ignored).
- Full shared nightly on frozen final product source `558c622`:
  **63/63 PASS, 0 FAIL, retried=0**. Report:
  `.qa-reports/all-20261203-190522`.
  This does not establish real-account Auth/cloud verification.
- Follow-up failing-first browser regression found that image paste inside an
  existing article-update textarea bubbled into the original article's image
  handler. The update card now consumes that paste and stores it in `afterImg`,
  without changing the initial article's images. Regression failed before and
  passed after the fix.
- The first general nightly was deliberately stopped (incomplete, not a pass)
  so a fresh run can verify the final image-ownership correction on frozen
  product sources. Its partial output is not used as full-suite evidence.

## Isolation / remaining risk

Worktree `magazine-update-flow-20261203`, branch
`fix/magazine-update-flow-20261203`, based on complete `8356ce3` history.
Prior chart/Other tasks and bot separation changes are preserved.
Product changes are only shared `index.html` and `api/edu-shared.mjs`.
No SQL migration, credentials, production data mutation or dependency upgrades.
Four existing high-severity dependency findings remain outside this change.
Actual administrator Auth/cloud saving is not proven by the synthetic client.
Global readiness stays **BLOCKED / NO-GO**.
