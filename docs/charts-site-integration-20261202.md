# Combined Charts / site integration — 2026-12-02

Status: **HOLD — not deployed**. Global release gate remains **BLOCKED / NO-GO**.
The other session is the sole production release owner. This session must not
push, merge main, or deploy.

## Source and rollback

- Integration branch: `integration/charts-site-20261202`.
- Isolated worktree: `C:\Users\Pc\.local\share\opencode\worktree\345b6f\charts-site-integration-20261202`.
- Full merge parents: site `770794085722eac87bb22e5043dba4ce83c7a2b9`
  and chart `6bf455e` (not a single-commit cherry-pick).
- Combined product merge: `960dfc2423cf1c44556d117e8bf505a9ba48ffef`.
  Working tree was clean after creating this merge commit.
- Current production supplied/verified by release owner: Pages `alfa-traders/main`,
  https://alfa-trader.com, source `4361fc186320484365f299dd0b89d1323bf7bcbe`.
- Combined-release rollback: `72d8013c-e5f1-4881-9e2b-570d6b8bf514`,
  https://72d8013c.alfa-traders.pages.dev. Release owner must re-check immediately
  before any eventual deployment.
- The live report was clarified: **Pozisyonu geri aç** waits indefinitely after
  confirmation, not creation of a new position. The release owner is diagnosing
  the request/auth lifecycle in the other worktree. **Publication is on hold**;
  no fix or real production mutation is claimed here.

## Conflict resolution and shared surfaces

Nine conflicted files were resolved deliberately:
`alfa-charts.html`, `assets/alfa-charts.css`, `assets/alfa-charts.mjs`,
`assets/alfa-drawings.mjs`, `assets/alfa-watchlist.mjs`,
`scripts/alfa-qa-run.ps1`, `tests/browser/alfa-drawing-experience.browser.mjs`,
`tests/browser/alfa-mobile-shell.browser.mjs`, `tests/cache-busting.test.mjs`.

- Keep the site's current tabbed phone drawing sheet, selected-provider gold
  quotes, mobile alarm crosshair, chart trade tools, education, CRM and safe
  portfolio-reopening changes.
- Bring in all chart-branch replay, compact panel, watchlist, split picker,
  vertical rail/favorites, snap tolerance, session appearance, tests and history.
- Preserve both phone validation-error cleanup and desktop property-draft cleanup.
- Suite registry includes both branches' tests; no failing suite is removed.
- Main `index.html` changes from integration work are limited to the checklist
  embed module's cache version; education/portfolio behavior is not edited here.
- Cache graph now uses Charts CSS 91, mobile CSS 17, Charts JS 136, market data 17,
  drawings 28, watchlist 21, watchlist model 15 and multichart 12. All affected
  MTF/replay/public-study/research/paper/lab/checklist import hops are versioned.

### Integration findings

1. **Gold semantics — shared.** The newer site branch correctly keeps broker spot
   symbols quote-only when matching OHLC is unavailable. Older chart-branch
   `TVC:GOLD` / `FX:XAUUSD` futures aliases are intentionally not restored.
   Added separate public `COMEX:GC1!` → Yahoo `GC=F`, explicitly labelled futures,
   not spot. It is listed in the catalogue and venue filter. Regression:
   `tests/chart-market-data.test.mjs` first failed with “COMEX için veri kaynağı
   yok”, then passed; picker/source assertions cover both futures and spot.
   No execution price or broker spot quote is substituted.
2. **Phone shortcut hit areas — mobile.** Existing deterministic controls
   regression reproduced 33px quick-timeframe targets. Scoped mobile stylesheet
   now provides 44×44 targets. Other desktop/embed styling is untouched.
3. **Pane overlays block the rail — web.** First combined workspace suite failed:
   pane labels used z-index 2147483647; after reducing that, LWC's native pane
   resize handle (z-index 50) still intercepted the rail (20). New regression
   asserts label layering and real `elementFromPoint` hits. Pane labels now use
   16 and rail 60, below flyout menus. Focused workspace then passed all 26 checks.
4. **Stale phone tests — test contract, not removed behavior.** Old tests targeted
   a removed favorites-first drill-down, fixed five-category layout, duplicated
   rail, or undo/lock/hide buttons in the old edit bar. Tests now use the released
   seven-tab/three-column grouped sheet, separate undo/redo controls and actual
   object-tree lock/visibility buttons, retaining drawing-state and persistence
   assertions. The position-risk test opens the collapsed Advanced group first.
   Compact phone guidance remains non-intercepting and not a visible extra panel.
   `docs/alfa-qa-invariants.md` records the newer explicit-tap pair-preview and
   action-location contract instead of silently enforcing obsolete auto-commit.

## Verification (anonymous / synthetic)

Local static server: `node tests/browser/serve.mjs 8788`, serving this worktree.
All browser runs use installed Chrome and
`C:/Users/Pc/AppData/Local/Temp/opencode/alfa-chart-browser-tests/node_modules/playwright/index.mjs`.
Tests use no real accounts, order data, payments, Telegram sends or DB credentials.

- `node --test tests/*.test.mjs`: **1378/1378 PASS**, no retries.
  Initial dependency-missing failures in the new worktree were environmental;
  `npm.cmd install --no-package-lock --ignore-scripts` installed local ignored
  dependencies, without modifying manifests/lockfiles.
- Initial combined nightly: **62/63 PASS, retried=0**,
  `.qa-reports/all-20261202-144240/summary.json`; workspace failed on the rail
  interception described above. This historical run is not represented as green.
- Focused `alfa-workspace`: **26/26 PASS** after the pointer-hit regression/fix.
- Focused `alfa-mobile-controls-fixes`: **15/15 PASS**.
- Focused `alfa-drawing-experience`: **PASS**, including undo/redo, lock/hide,
  reload and landscape.
- Focused `alfa-drawing-ux`: **9/9 PASS**.
- Focused `alfa-watchlist-tv`: **9/9 PASS**, including separate futures/spot sources.
- `education-simple`, `edu-plans`, `education-crm`, `member-education`,
  `portfolio-reopen`, `portfolio-safety` browser suites: **6/6 PASS**.
  Portfolio API is mocked; this does not establish a real live reversal or fix
  the new live stalled-reopen report.
- `tests/portfolio-reopen-db.integration.mjs` with isolated PGlite:
  **PASS** (atomic backup/reopen, short inference, leverage, partial close, stale
  revisions, malformed records, permissions and unchanged normal-save guard).
- All six targeted browser suites and PGlite were rerun on frozen product merge
  `960dfc2`: **7/7 PASS, one attempt each**. Logs:
  `.qa-reports/integration-site-960dfc2/summary.json`.
- Final combined nightly against frozen product sources: pending.

## Remaining limitations

- Actual staging Auth/cloud sync remains unverified (`Invalid JWT` synthetic
  staging); mocked identities do not validate real login or cross-device sync.
- No production migration, portfolio mutation, live reversal, push, main merge,
  staging deployment or production deployment performed by this session.
- Dependencies reported four high-severity audit findings during installation;
  no unrelated dependency upgrades or `audit fix --force` were applied.
- Exact broker spot-gold OHLC remains unavailable. `COMEX:GC1!` is an explicit
  futures alternative only; upstream availability/rate limits still apply.
- Await release owner's diagnosis/tested commit for the live stalled-reopen report
  before removing the combined release hold.
