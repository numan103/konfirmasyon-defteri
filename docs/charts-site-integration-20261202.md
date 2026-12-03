# Combined Charts / site integration — 2026-12-02

Status: **Local combined QA PASS — not deployed; release-owner handoff**.
Global release gate remains **BLOCKED / NO-GO**.
The other session is the sole production release owner. This session may push
only the integration branch after successful full QA under the user's later
authorization; it must not push/merge main or deploy.

## Source and rollback

- Integration branch: `integration/charts-site-20261202`.
- Isolated worktree: `C:\Users\Pc\.local\share\opencode\worktree\345b6f\charts-site-integration-20261202`.
- Full merge parents: site `770794085722eac87bb22e5043dba4ce83c7a2b9`
  and chart `6bf455e` (not a single-commit cherry-pick).
- Combined product merge: `960dfc2423cf1c44556d117e8bf505a9ba48ffef`.
  Working tree was clean after creating this merge commit.
- Latest Other tasks tip `9558d71b1687071845863c4702c8c084401b2927`
  was merged in full as `e7c250a51eb568dfa2093973c21e4ac9ae81ba82`.
  This adds the portfolio hotfix release record and original hotfix ancestry;
  there is no non-document/source delta from corrected product `aeb1f0c`.
- Scoped stalled-reopen fix `11caf1dc9f03d5ccf1d5f6d9539075e8fd208305`
  was cherry-picked without conflict as `c5a466b`. This preserves the combined
  history and the checklist cache hop; chart product sources are unchanged.
- Current production supplied/verified by release owner: Pages `alfa-traders/main`,
  https://alfa-trader.com, hotfix source `11caf1dc9f03d5ccf1d5f6d9539075e8fd208305`.
- Updated combined-release rollback: `437ac9f1-b3ff-41c0-8677-996c66c2c46e`,
  https://437ac9f1.alfa-traders.pages.dev. The release owner separately published
  only the portfolio wait hotfix; previous rollback was `72d8013c`.
  Release owner must re-check immediately
  before any eventual deployment.
- The live report was clarified: **Pozisyonu geri aç** waits indefinitely after
  confirmation, not creation of a new position. The release owner is diagnosing
  the request/auth lifecycle in the other worktree. The bounded-request client
  fix is integrated/tested locally. Later user clarification established that
  migration 019 was initially installed in the wrong Supabase project
  (`zvnjslmptwmnuhftgqsr`); live public config uses
  `fssrtlpjqbavzomynwmg`. After applying the complete migration in the correct
  project, the user explicitly confirmed the reopening succeeded. This is
  **user-confirmed success, not independently audited by an agent**. No agent
  used credentials or performed the real administrative write.
  **Chart publication is on hold** until successful combined QA and handoff.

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
- Cache graph now uses Charts CSS 92, mobile CSS 17, Charts JS 136, market data 17,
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
   16 and rail 60 in the initial fix, below flyout menus. Focused workspace then
   passed all 26 checks; the later full run exposed the cross-overlay defect
   below, so that initial z-index-only solution has been superseded.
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
- Subsequent combined nightly: **59/63 PASS, 4 FAIL, retried=0**,
  `.qa-reports/all-20261202-150203/summary.json`. Failures:
  `alfa-desk-pane-density`, `alfa-replay`, `alfa-replay-controls`,
  `alfa-replay-stepping`; all were real pointer interception, not data timeouts.

### After the scoped reopen fix

On product commit `c5a466b`, all runs were single-attempt:

- `node --test tests/*.test.mjs`: **1382/1382 PASS**, including stalled auth/POST,
  explicit server rejection, missing RPC, and successful write followed by
  unsuccessful reload (no stuck busy indicator).
- `portfolio-reopen.browser.mjs`: **PASS**, mocked stalled request/fake clock,
  422 and success paths; no production write.
- `portfolio-safety.browser.mjs`: **PASS**, no page errors.
- `portfolio-reopen-db.integration.mjs`: **PASS** against isolated PGlite.
- The full 63-entry nightly was started on `960dfc2`; only the scoped non-chart
  portfolio fix was integrated while it ran. Chart sources remain identical.
  Do not label that run an exact final-commit, all-file verification. Final
  portfolio source changes are covered by the complete unit and targeted
  portfolio runs above.

### Four chart failure disposition — 2026-12-03

- Surface: desktop/chart-first only. No portfolio, auth or phone product code
  changed in this correction.
- Root cause: globally raising the drawing rail above LWC's z-index-50 resize
  handles also placed it above the z-index-42 replay dock. Lowering pane captions
  to 16 separately let native resize handles cover collapsed-pane expand actions.
- Regression-first: added real pointer-hit assertions before replay Play and
  collapsed-pane Expand. Both failed before the correction; expand was blocked
  by LWC's native resize div, and Play by `.drawing-space`. Fresh DOM queries
  avoid measuring a detached caption while its pane is being resized.
- Fix: chart-first `.chart-panel` now creates its own z-index-0 stacking context;
  pane actions use 60 inside that context, rail 20 outside it, replay 42 above
  both. Native handles and labels no longer escape the chart. The workspace
  regression asserts both that context boundary and actual rail hit targets.
  No forced clicks or removed assertions.
- Focused single-attempt verification: **5/5 suites PASS**:
  `alfa-desk-pane-density`, `alfa-replay`, `alfa-replay-controls`,
  `alfa-replay-stepping`, `alfa-workspace`.
  Replay checks 10 consecutive manual candles and 20 playback candles at
  `15m`, `1h`, `4h`, with measured 1x medians 1021ms and 2x 520–523ms.
- Full nightly on corrected product `aeb1f0c`: **61/63 PASS, 2 FAIL,
  retried=0**, `.qa-reports/all-20261203-070705/summary.json`.
  Units **1382/1382 PASS**; all four formerly failing chart suites passed.
  Later merge `e7c250a` added only documentation/history, no product delta.
- The remaining failures were `alfa-ui-refactor-v2` (home hierarchy measured
  with only two of three nodes mounted) and `alfa-mobile-controls-fixes`
  (drawing readiness timeout). Both focused suites passed subsequently;
  that does not erase the failed full run.
- Test-only correction: mobile controls now supplies an explicit anonymous Auth
  stub rather than loading a real external SDK through its JSON catch-all.
  A new SDK-request assertion failed before that fixture correction and now
  passes. Home layout no longer swallows podcast readiness errors or relies
  on a fixed delay; it blocks service workers, requires the expected fixture
  title, and waits for the podcast to mount in its home slot before measuring.
  Original hierarchy and layout assertions remain intact, with extra missing
  node diagnostics. No product or Other tasks source changes.
- Both corrected focused suites passed, including all 15 mobile checks and all
  four home viewport sizes.
- Final complete nightly on frozen `4c3dd33`: **63/63 PASS, 0 FAIL,
  retried=0**, all attempts 1. Report:
  `.qa-reports/all-20261203-154656/summary.json`.
  Included unit run: **1382/1382 PASS**, none skipped or cancelled.
  Command: `powershell -NoProfile -ExecutionPolicy Bypass -File
  scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8788 -MaxAttempts 1
  -Shots .qa-reports/integration-4c3dd33-final`.
  Product sources are unchanged from `aeb1f0c`; subsequent commits preserve
  Other tasks history and adjust deterministic tests/documentation only.
- Targeted education, CRM, portfolio browser and isolated PGlite verification:
  **7/7 PASS, attempts=1**, `.qa-reports/integration-site-aeb1f0c/summary.json`.
- Push target authorized by user: `origin/integration/charts-site-20261202`,
  without force. No main merge/push or deployment is part of this handoff.
  The final documentation-only tip records this result; release owner must
  verify the remote SHA and current production rollback before publication.

## Remaining limitations

- Actual staging Auth/cloud sync remains unverified (`Invalid JWT` synthetic
  staging); mocked identities do not validate real login or cross-device sync.
- No production migration, portfolio mutation, live reversal, main merge,
  staging deployment or production deployment performed by this session.
  User subsequently authorized pushing only
  `origin/integration/charts-site-20261202` after full QA success: no force,
  no main push/merge, no deploy. The sole release owner has acknowledged this.
- Dependencies reported four high-severity audit findings during installation;
  no unrelated dependency upgrades or `audit fix --force` were applied.
- Exact broker spot-gold OHLC remains unavailable. `COMEX:GC1!` is an explicit
  futures alternative only; upstream availability/rate limits still apply.
- Live reopening is now user-confirmed after correcting the migration target,
  not independently audited by the agent. Timeout remains neither proof of
  cancellation nor a safe reason to retry an uncertain financial write
  automatically. Broader real Auth/cloud verification remains unestablished.
