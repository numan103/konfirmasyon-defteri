# ALFA CHARTS — Replay / Paper / Strategy Lab UX polish

Date: 2026-11-28  
Status: **READY FOR REVIEW** — visual/interaction polish only. Release gate is unchanged: `BLOCKED / NO-GO`.  
Local verification origin: `http://127.0.0.1:8832` (`alfa-charts.html?debug=1`, anonymous Chrome/Playwright).

## Scope and guardrails

Improved the chart-first behavior of the three requested surfaces:

- Replay dock in desktop, phone and landscape.
- Paper Trading panel: size, collapse, resize, tab clarity.
- Strategy Lab: metrics-first, sticky section tabs, in-panel scrolling.

Deliberately unchanged:

- Trading logic, order/SL/TP/fill and performance calculations.
- `localStorage` / cloud storage contracts and Replay/Paper/Lab state semantics.
- Drawing, Watchlist, Alarm and Object Tree product behavior.
- `docs/alfa-charts-release-readiness.md` (`BLOCKED / NO-GO`).
- No staging rebuild, no production deploy, no push, no merge.

Shared CSS/JS was touched, but the only mobile drawing-related rule is a guard that raises `#mobile-draw-fab` while `body.replay-mode` is active so it cannot overlap the compact dock. Mobile QA passed.

## Findings and fixes

### 1. Replay dock consumed chart height

- **Finding:** The desktop dock reserved 55px by shrinking the chart, while phone/landscape wrapped into 182px/102px overlays that covered the market strip and drawing FAB.
- **Surface:** shared (desktop chart layout + mobile/landscape dock).
- **Root cause:** One wide flex row wrapped unpredictably and the desktop layout reserved dock height instead of overlaying it.
- **Regression test:** `tests/browser/alfa-ux-polish.browser.mjs:79` (desktop height), `:147` (no strip/FAB overlap), `:154` / `:158` (fold/unfold).
- **Fix:** `alfa-charts.html`, `assets/alfa-charts.css`, `assets/alfa-charts.mjs` — one compact desktop row; primary controls stay visible; secondary controls fold behind `#replay-more` on phone/landscape and render in a popover above the dock; exit replay resets the fold state.
- **Verification:** New UX suite PASS; `alfa-replay`, `alfa-replay-controls`, Web QA, Mobile QA and nightly all PASS.
- **Risk:** On desktop the dock is now a fixed 47px overlay over the full-height chart. The plot itself gained 56px of height, but the lowest strip of candles sits under the dock.

### 2. Paper panel competed with the plot

- **Finding:** The default panel was 680px wide and the Tester/Lab mode expanded it to 1180×684, covering most of the chart.
- **Surface:** web (desktop Paper panel; shared CSS).
- **Root cause:** A single wide panel tried to show every explanation and action at once.
- **Regression test:** `tests/browser/alfa-ux-polish.browser.mjs:92` (width), `:113` / `:116` (collapse toggles), `:119` (resize), `:135` (state unchanged).
- **Fix:** `assets/alfa-paper.mjs`, `assets/alfa-charts.css` — 520px default width, 38vh cap, 760px advanced cap, collapsible body with a permanent simulation badge, pointer/keyboard resize handle, and a collapsed `Nasıl çalışır?` details block.
- **Verification:** `alfa-paper`, `alfa-strategy`, `alfa-ux-polish`, Web QA and nightly PASS.
- **Risk:** The resize handle is new automation surface; keyboard support (`ArrowLeft` / `ArrowRight`) was added so it is not pointer-only.

### 3. Strategy Lab buried the useful content

- **Finding:** Lab opened at the top of a single long scroll with methodology and advanced filters before the results.
- **Surface:** web (Strategy Lab; shared CSS).
- **Root cause:** One continuous document had no section navigation and no scroll containment.
- **Regression test:** `tests/browser/alfa-ux-polish.browser.mjs:122` (panel width), `:126` (metrics before filters), `:127` (methodology collapsed), `:130` (sticky tabs), `:135` (state unchanged).
- **Fix:** `assets/alfa-lab.mjs`, `assets/alfa-charts.css` — sticky section tabs, nine metric cards first, scroll contained inside the panel, methodology and advanced filters collapsed, charts/trades/tools split into labeled sections.
- **Verification:** `alfa-lab`, `alfa-excursions`, `alfa-ux-polish`, Web QA and nightly PASS.
- **Risk:** Lab still occupies up to 760×522 on desktop. It no longer swallows the chart, but it cannot be fully chart-first while displaying the full study.

## Before / after screenshots

Screenshots were captured with the same deterministic harness as the measurements. Full captures are ignored under `.qa-reports/ux-polish/{before,after}`; the committed copies below are in `docs/ux-polish/`.

### Desktop 1440×900 — Replay

<table>
  <tr><th>Before</th><th>After</th></tr>
  <tr>
    <td><img src="ux-polish/desktop-replay-before.png" width="420" alt="Desktop replay dock before polish"></td>
    <td><img src="ux-polish/desktop-replay-after.png" width="420" alt="Desktop replay dock after polish"></td>
  </tr>
</table>

| Metric | Before | After |
|---|---:|---:|
| Chart rect | 1192×791 | 1192×846 |
| Plot canvas | 1122×762 | 1122×818 |
| Replay dock | 1440×55 | 1440×47 |
| Chart unobscured ratio | 1.000 | 0.944 |

The before layout reserved dock space by shrinking the chart; the after layout keeps the chart full-height and overlays the 47px dock. That is why the overlap ratio moves from `1.000` to `0.944` even though usable canvas height increases by 56px.

### Desktop 1440×900 — Paper Trading

<table>
  <tr><th>Before</th><th>After</th></tr>
  <tr>
    <td><img src="ux-polish/desktop-paper-before.png" width="420" alt="Paper panel before polish"></td>
    <td><img src="ux-polish/desktop-paper-after.png" width="420" alt="Paper panel after polish"></td>
  </tr>
</table>

| Metric | Before | After |
|---|---:|---:|
| Paper panel | 680×232 | 520×245 |
| Panel max-height budget | 46vh | 38vh |
| Plot canvas | 1122×762 | 1122×818 |
| Chart unobscured ratio | 0.890 | 0.874 |

The small ratio decrease is the same full-height-chart overlay effect described above; the panel is 160px narrower and the plot is 56px taller.

### Desktop 1440×900 — Strategy Lab

<table>
  <tr><th>Before</th><th>After</th></tr>
  <tr>
    <td><img src="ux-polish/desktop-lab-before.png" width="420" alt="Strategy Lab before polish"></td>
    <td><img src="ux-polish/desktop-lab-after.png" width="420" alt="Strategy Lab after polish"></td>
  </tr>
</table>

| Metric | Before | After |
|---|---:|---:|
| Lab panel | 1180×684 | 760×522 |
| Chart unobscured ratio | 0.312 | 0.671 |
| Plot canvas | 1122×762 | 1122×818 |
| Metric cards shown first | 9 (after long preamble) | 9 (immediately) |

### Phone 390×844 — Replay

<table>
  <tr><th>Before</th><th>After</th></tr>
  <tr>
    <td><img src="ux-polish/phone-replay-before.png" width="300" alt="Phone replay dock before polish"></td>
    <td><img src="ux-polish/phone-replay-after.png" width="300" alt="Phone replay dock after polish"></td>
  </tr>
</table>

| Metric | Before | After |
|---|---:|---:|
| Replay dock | 390×182 | 378×46 |
| Chart unobscured ratio | 0.768 | 0.931 |
| Secondary controls | In the wrapped row | Behind `#replay-more` |

### Landscape 844×390 — Replay

<table>
  <tr><th>Before</th><th>After</th></tr>
  <tr>
    <td><img src="ux-polish/landscape-replay-before.png" width="420" alt="Landscape replay dock before polish"></td>
    <td><img src="ux-polish/landscape-replay-after.png" width="420" alt="Landscape replay dock after polish"></td>
  </tr>
</table>

| Metric | Before | After |
|---|---:|---:|
| Replay dock | 844×102 | 832×46 |
| Chart unobscured ratio | 0.686 | 0.857 |

### Measurement method

The harness measured `#chart` and `#chart canvas` rectangles plus intersections with `#replay-bar`, `#paper-panel`, `#mobile-market-strip` and `#mobile-draw-fab`. `unobscuredRatio = (chartArea − overlayIntersectionArea) / chartArea`. The watchlist is a side panel and does not intersect the chart rect, so it is excluded from the ratio. Desktop before-state charts shrink to reserve the dock; after-state charts stay full-height. Raw data: `.qa-reports/ux-polish/before/measurements.json` and `.qa-reports/ux-polish/after/measurements.json`.

## Tests

All browser runs used `-MaxAttempts 1` (no retries).

| Check | Command / suite | Result |
|---|---|---|
| Unit | `node --test tests/*.test.mjs` | **1239 pass, 0 fail** |
| Cache versions | `node --test tests/cache-busting.test.mjs` | **1 pass, 0 fail** |
| New UX regression | `node tests/browser/alfa-ux-polish.browser.mjs` | `{"passed":true,"desktop":true,"phone":true,"landscape":true,"pageErrors":[]}` |
| Focused replay controls | `node tests/browser/alfa-replay-controls.browser.mjs` | PASS |
| Focused Paper | `node tests/browser/alfa-paper.browser.mjs` | PASS, `realOrderRequests:0` |
| Focused Strategy | `node tests/browser/alfa-strategy.browser.mjs` | PASS, `realOrderRequests:0`, `imageUploads:0` |
| Focused Lab | `node tests/browser/alfa-lab.browser.mjs` | PASS, `realOrderRequests:0`, `imageUploads:0` |
| Focused trust/touch | `node tests/browser/alfa-trust-touch.browser.mjs` | PASS, `result:"PASS"` |
| Web QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8832 -MaxAttempts 1` | **34/34 pass, 0 fail, retried=0** |
| Mobile QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8832 -MaxAttempts 1` | **10/10 pass, 0 fail, retried=0** |
| Full nightly | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8832 -MaxAttempts 1` | **45/45 pass, 0 fail, retried=0** |

QA reports:

- `.qa-reports/web-20261128-140258/`
- `.qa-reports/mobile-20261128-140800/`
- `.qa-reports/all-20261128-141011/`

The first full Web attempt hit a transient `alfa-replay-controls` boot timeout. Its `waitForFunction` call was passing `{ timeout }` as the page-function argument rather than as options; this was corrected to `null, { timeout: 60000 }`. No product behavior was changed to obtain PASS, and the final Web, Mobile and nightly runs were clean.

Two stale browser tests were aligned with intentional UX changes rather than weakening assertions:

- `tests/browser/alfa-strategy.browser.mjs` and `tests/browser/alfa-trust-touch.browser.mjs` now click the main Paper tab before the Paper subnav filter; the subnav is intentionally hidden while Tester/Lab is active.
- `tests/browser/alfa-trust-touch.browser.mjs` now opens `#replay-more` before clicking the folded `#paper-toggle` on phone.

## Commits

Base: `3abd8a9`.

| Commit | Description |
|---|---|
| `368ae0f` | `test(ux): add chart-first replay/paper/lab layout regressions` |
| `31d6a3f` | `fix(ux): compact chart-first replay dock on desktop and mobile` |
| `bbd442c` | `fix(ux): compact collapsible resizable paper panel` |
| `94c6595` | `fix(ux): tabbed scrollable strategy lab with metrics first` |
| `908a3b3` | `test(qa): align paper tabs and mobile replay controls` |

Final cache versions: CSS `?v=72`, entrypoint `alfa-charts.mjs?v=123`, `alfa-paper.mjs?v=9`, `alfa-lab.mjs?v=6`. `tests/cache-busting.test.mjs` guards the current and stale versions.

## Changed files

- `alfa-charts.html` — compact replay dock markup, primary/secondary groups, `#replay-more`, cache versions.
- `assets/alfa-charts.css` — replay dock, Paper panel/collapse/resize, Lab tabs/sections, mobile popover and FAB guard.
- `assets/alfa-charts.mjs` — `#replay-more` toggle, replay-exit reset, Paper module version.
- `assets/alfa-paper.mjs` — main/advanced tabs, collapsible body, resize handle, help details, Lab module version.
- `assets/alfa-lab.mjs` — sticky tabs, metrics-first layout, collapsed methodology/filters, scrollable sections.
- `scripts/alfa-qa-run.ps1` — registers `alfa-ux-polish` in Web QA.
- `tests/browser/alfa-ux-polish.browser.mjs` — new deterministic chart-first regression suite.
- `tests/browser/alfa-replay-controls.browser.mjs` — corrected wait options for slow deterministic boot.
- `tests/browser/alfa-strategy.browser.mjs`, `tests/browser/alfa-trust-touch.browser.mjs` — Paper tab and mobile replay-more selector alignment.
- `tests/cache-busting.test.mjs` — updated current/stale version guards.
- `docs/ux-polish/*.png` — committed before/after evidence.

No trading model, replay engine, order, SL/TP or analytics calculation files were modified.

## Remaining issues / risks

1. Desktop replay is an overlay: the bottom 47px of the plot is covered even though total canvas height increased. This is the intended chart-first tradeoff.
2. Lab still covers 760×522 at maximum size; the sticky tabs and internal scroll make all sections reachable, but it cannot be fully invisible while in use.
3. Phone/landscape secondary replay controls require `#replay-more`. External automation that clicks `#replay-prev`, `#replay-save`, `#paper-toggle` or `#replay-restart` directly must open the toggle first.
4. Shared CSS changes affect the mobile drawing FAB only while replay is active; this cross-surface risk was checked by Mobile QA and the landscape suite.
5. No push, merge, staging rebuild or production deploy was performed. Release readiness remains `BLOCKED / NO-GO`.

---

# UX Polish 2 — Drawing tools (desktop + mobile)

Date: 2026-11-28  
Status: **READY FOR REVIEW** — drawing UX/interaction polish only. Release gate is unchanged: `BLOCKED / NO-GO`.  
Base: `00a10f1`. Local verification origin: `http://127.0.0.1:8832` (`alfa-charts.html?debug=1`, anonymous Chrome/Playwright).

## Scope and guardrails

Made the drawing entry surfaces lighter and more chart-first while preserving the existing drawing engine and state contracts:

- Desktop: compact, scrollable, one-click favorites plus a smaller chart-first rail.
- Phone/landscape: favorites-first tool sheet, drill-down categories, no duplicated rail, dark-theme FAB, compact edit controls.
- Unchanged: select/draw/move/edit/copy/lock/hide/delete, favorite add/remove, last-used tool state, undo/redo, templates, object-tree/toolbar selection sync and persistence keys.
- Unchanged: `docs/alfa-charts-release-readiness.md` (`BLOCKED / NO-GO`).
- No staging rebuild, production deploy, push, merge, framework addition or drawing-engine rewrite.
- Shared shell CSS/JS was touched. Both surfaces were tested separately and the full nightly runner passed; cross-surface risks are listed below.

## Findings and fixes

### 4. Desktop favorites menu and rail covered the plot

- **Finding:** The favorites flyout was 272×553 and covered 14.92% of the chart; the rail was 518×48 and repeated tool entry paths.
- **Surface:** web (desktop drawing overlay; shared CSS).
- **Root cause:** The full editor flyout was the only favorites entry, and the rail rendered every tool at full size.
- **Regression test:** `tests/browser/alfa-drawing-ux.browser.mjs` (desktop rail, compact favorites, one-click selection/range/selection-toolbar preservation); evidence via `scripts/alfa-drawing-ux-evidence.mjs`.
- **Fix:** `assets/alfa-drawings.mjs`, `assets/alfa-charts.css`, `alfa-charts.html` — compact one-click favorites overlay, full editor still reachable from the star menu, global `alfa-drawings-favorites-changed` event, and smaller chart-first rail buttons.
- **Verification:** `alfa-drawing-ux` 8/8 PASS; Web QA 35/35 PASS; nightly 46/46 PASS.
- **Risk:** The favorites grid scrolls after its compact row budget. The editor path remains available, so favorite management is not lost.

### 5. Phone tools sheet repeated tools and buried favorites

- **Finding:** The phone sheet appended the desktop rail in addition to the generated category buttons: 8 duplicated rail buttons, 16 visible tool buttons, and favorites-first access was missing.
- **Surface:** mobile (phone/landscape drawing sheet; shared markup).
- **Root cause:** `#drawing-tools` was appended into the mobile sheet while categories were also generated, and favorites lived in a separate strip rather than leading the sheet.
- **Regression test:** `tests/browser/alfa-drawing-ux.browser.mjs` (favorites before categories, no duplicated rail, one-tap favorite arms tool and category icon); `tests/browser/alfa-mobile-shell.browser.mjs` (no duplicated rail/frequent tools).
- **Fix:** `alfa-charts.html`, `assets/alfa-charts.mjs`, `assets/alfa-charts.css` — persisted favorites render first from `drawings.favs`, categories are a drill-down that resets on every open, the duplicated rail append was removed, and favorite changes refresh the frequent grid via the shared event.
- **Verification:** `alfa-drawing-ux` 8/8 PASS; Mobile QA 11/11 PASS; `alfa-drawing-experience`, `alfa-mobile-drawing-pro`, `alfa-object-tree-actions` PASS.
- **Risk:** Group buttons still carry `data-tool` to mirror the armed icon. Automation selecting a concrete tool must scope to `:not([data-group])`; `tests/browser/alfa-drawings.browser.mjs` was aligned deliberately.

### 6. FAB and edit controls competed with the chart and watchlist

- **Finding:** The FAB used a light surface in the dark shell; the edit bar was 374×54 with visible labels, the hint covered the full width, and landscape watchlist could cover the FAB.
- **Surface:** shared (phone/landscape shell CSS and JS; checked by mobile QA).
- **Root cause:** The FAB/action styles predated the dark mobile shell, and the landscape watchlist started open by default.
- **Regression test:** `tests/browser/alfa-drawing-ux.browser.mjs` (dark/light FAB colors, no strip/watchlist overlap, compact edit bar with 44px targets, landscape access); `tests/browser/alfa-mobile-ux-batch.browser.mjs` (dark FAB).
- **Fix:** `assets/alfa-charts.css`, `assets/alfa-charts.mjs` — dark/light FAB palette, icon-only 44px edit buttons, short 200px hint above the edit bar, landscape watchlist hidden by default, and FAB/actions/hint hidden while the watchlist is open.
- **Verification:** Phone FAB `rgb(27,37,54)` / `rgb(219,230,248)` in dark mode and `rgb(247,249,252)` / `rgb(38,52,73)` after the 120ms color transition in light mode; all focused suites, Web QA, Mobile QA and nightly PASS.
- **Risk:** Landscape watchlist now starts closed. The existing watchlist toggle still opens it, and the FAB returns when it closes.

## Before / after screenshots

Captured with `scripts/alfa-drawing-ux-evidence.mjs`. Full captures are ignored under `.qa-reports/ux-polish2/{before,after}`; committed copies are in `docs/ux-polish/`.

### Desktop 1440×900 — favorites and rail

<table>
  <tr><th>Before</th><th>After</th></tr>
  <tr>
    <td><img src="ux-polish/drawing-desktop-favorites-before.png" width="420" alt="Desktop drawing favorites before polish"></td>
    <td><img src="ux-polish/drawing-desktop-favorites-after.png" width="420" alt="Desktop drawing favorites after polish"></td>
  </tr>
</table>

### Phone 390×844 — tool sheet

<table>
  <tr><th>Before</th><th>After</th></tr>
  <tr>
    <td><img src="ux-polish/drawing-phone-tools-before.png" width="300" alt="Phone drawing tools before polish"></td>
    <td><img src="ux-polish/drawing-phone-tools-after.png" width="300" alt="Phone drawing tools after polish"></td>
  </tr>
</table>

### Phone 390×844 — active edit controls

<table>
  <tr><th>Before</th><th>After</th></tr>
  <tr>
    <td><img src="ux-polish/drawing-phone-edit-before.png" width="300" alt="Phone drawing edit controls before polish"></td>
    <td><img src="ux-polish/drawing-phone-edit-after.png" width="300" alt="Phone drawing edit controls after polish"></td>
  </tr>
</table>

### Landscape 844×390 — tool sheet and FAB

<table>
  <tr><th>Before</th><th>After</th></tr>
  <tr>
    <td><img src="ux-polish/drawing-landscape-tools-before.png" width="420" alt="Landscape drawing tools before polish"></td>
    <td><img src="ux-polish/drawing-landscape-tools-after.png" width="420" alt="Landscape drawing tools after polish"></td>
  </tr>
</table>

### Measurements

| Metric | Before | After |
|---|---:|---:|
| Desktop favorites menu | 272×553 | 208×280 |
| Desktop menu chart coverage | 0.1492 | 0.0578 |
| Desktop rail | 518×48 | 490×46 |
| Phone tool sheet | 374×417 | 374×369 |
| Phone sheet chart coverage | 0.5207 | 0.4608 |
| Duplicated phone rail buttons | 8 | 0 |
| Visible phone tool buttons | 16 | 12 |
| Frequent/favorite tools shown first | 0 | 4 |
| FAB dark bg / fg | `rgba(255,255,255,0.96)` / `rgb(45,57,77)` | `rgb(27,37,54)` / `rgb(219,230,248)` |
| Phone edit actions | 374×54 | 336×50 |
| Phone edit chart coverage | 0.0779 | 0.0804 |
| Landscape edit chart coverage | 0.1547 | 0.0803 |

Coverage is `overlay ∩ chartArea / chartArea`. The small phone edit coverage increase is intentional: the hint is now visible but limited to 200px and positioned above the compact bar; all action buttons remain 44×44. Raw data: `.qa-reports/ux-polish2/before/measurements.json` and `.qa-reports/ux-polish2/after/measurements.json`.

## Tests

All browser runs used `-MaxAttempts 1` (no retries).

| Check | Command / suite | Result |
|---|---|---|
| Test-first red state | `1927b62` before product fix | Expected failure: `page.waitForSelector: Timeout 5000ms exceeded ... .tool-flyout.favorites-flyout` |
| Syntax | `node --check assets/alfa-charts.mjs`, `node --check assets/alfa-drawings.mjs` | PASS |
| Cache versions | `node --test tests/cache-busting.test.mjs` | 1 pass, 0 fail |
| New UX regression | `node tests/browser/alfa-drawing-ux.browser.mjs` | `{"passed":true,"tests":8,"pageErrors":[]}` |
| Drawing engine | `alfa-drawings` | PASS, 23 checks |
| Object tree | `alfa-object-tree-actions` | PASS, 9 checks |
| Focused drawing UX | `alfa-drawing-experience`, `alfa-mobile-drawing-pro` | PASS |
| Other focused suites | `alfa-workspace`, `alfa-ux-eight`, `alfa-replay-controls`, `alfa-ux-polish`, `alfa-mobile-shell`, `alfa-mobile-ux-batch` | PASS |
| Evidence capture | `node scripts/alfa-drawing-ux-evidence.mjs` | exit 0, 6 screenshots per phase + measurements |
| Unit | `node --test tests/*.test.mjs` (via nightly) | **1239 pass, 0 fail** |
| Web QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8832 -MaxAttempts 1` | **35/35 pass, 0 fail, retried=0** |
| Mobile QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8832 -MaxAttempts 1` | **11/11 pass, 0 fail, retried=0** |
| Full nightly | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8832 -MaxAttempts 1` | **46/46 pass, 0 fail, retried=0** |

QA reports:

- `.qa-reports/web-20261128-145140/`
- `.qa-reports/mobile-20261128-145703/`
- `.qa-reports/all-20261128-145915/`

Three focused browser runs initially timed out waiting for market data because they were launched in parallel. Sequential reruns passed; the final Web QA, Mobile QA and nightly runs were clean with zero retries. No failing test was deleted to obtain green.

Two stale test selectors/waits were aligned deliberately:

- `tests/browser/alfa-drawings.browser.mjs` now selects `#mobile-all-tools [data-tool="..."]:not([data-group])` because group buttons also carry `data-tool` for their mirrored icon.
- `tests/browser/alfa-drawing-ux.browser.mjs` waits 180ms after toggling `mobile-light` because button colors transition for 120ms.

## Commits

| Commit | Description |
|---|---|
| `1927b62` | `test(ux): add drawing UX regressions and evidence capture` |
| `3dd3fae` | `fix(ux): compact one-click desktop favorites overlay` |
| `28eacd7` | `fix(ux): streamline mobile drawing tools` |
| final docs commit | UX Polish 2 report and committed before/after screenshots |

Final cache versions: CSS `?v=74`, entrypoint `alfa-charts.mjs?v=125`, drawings import `alfa-drawings.mjs?v=25`. `tests/cache-busting.test.mjs` guards current and stale versions.

## Changed files

- `alfa-charts.html` — mobile frequent-tools markup, sheet root, cache versions.
- `assets/alfa-drawings.mjs` — compact desktop favorites overlay and global favorites event.
- `assets/alfa-charts.mjs` — mobile frequent tools, favorites event sync, sheet reset, FAB/edit sync, landscape watchlist default.
- `assets/alfa-charts.css` — favorites grid, dark/light FAB, watchlist-aware hiding, compact edit bar/hint, cache-busted styles.
- `scripts/alfa-qa-run.ps1` — registers `alfa-drawing-ux` in Web QA and Mobile QA.
- `tests/browser/alfa-drawing-ux.browser.mjs` — new deterministic desktop/mobile/landscape drawing UX suite.
- `scripts/alfa-drawing-ux-evidence.mjs` — before/after screenshots and layout measurements.
- `tests/browser/alfa-drawings.browser.mjs`, `tests/browser/alfa-mobile-shell.browser.mjs`, `tests/browser/alfa-mobile-ux-batch.browser.mjs` — stale selector/assertion alignment.
- `tests/cache-busting.test.mjs` — updated current/stale version guards.
- `docs/ux-polish/drawing-*.png` — committed before/after evidence.

No drawing-engine model, persistence key, order/trading or analytics calculation file was modified.

## Remaining issues / risks

1. Desktop favorites scroll after the compact row budget; the full editor remains reachable from the star menu.
2. Phone edit coverage rises marginally from 0.0779 to 0.0804 because the short hint is now visible; it is capped at 200px and does not overlap the 44px actions.
3. Landscape watchlist starts hidden. It can still be opened from the existing toggle; the FAB/actions/hint are hidden while it is open.
4. Group buttons mirror the armed tool via `data-tool`; automation must exclude `[data-group]` when selecting a concrete tool.
5. Shared CSS/JS changed the mobile shell. The risk was checked by Mobile QA, landscape suite and full nightly; all passed without retries.
6. No push, merge, staging rebuild or production deploy was performed. Release readiness remains `BLOCKED / NO-GO`.

# UX Polish 3 — Watchlist and symbol search (desktop + mobile)

Date: 2026-11-28  
Status: **READY FOR REVIEW** — watchlist/search UX polish only. Release gate is unchanged: `BLOCKED / NO-GO`.  
Base: detached `b821556`. Local verification origin: `http://127.0.0.1:8832` (`alfa-charts.html?debug=1`, anonymous Chrome/Playwright).

## Scope and guardrails

Made Watchlist and Symbol Search faster, simpler and chart-first without rewriting either engine:

- Desktop search: compact dialog, focused query, grouped venue/quote filters, quick access derived only from the active symbol and starred flags, separated symbol/venue/market columns, no unsupported source presented as supported, and modal close after selection.
- Desktop Watchlist: clearer title/list hierarchy, readable rows, active row state, separated star and row menu, secondary overflow for settings/import/export/share, and a narrower panel so the chart keeps more width.
- Phone/landscape: primary actions in the header, secondary actions in overflow, visible list switch and search controls with 44px targets, no overlap with the market strip, and sheet close after a symbol pick with timeframe unchanged.
- Unchanged: watchlist/search engines, providers, localStorage/cloud schemas, multi-chart pane rules, drawing/indicator symbol isolation, UX Polish 1/2 behavior and `docs/alfa-charts-release-readiness.md` (`BLOCKED / NO-GO`).
- No push, merge, staging rebuild, production deploy, framework addition or provider addition.
- Shared code touched: `assets/alfa-charts.mjs` closes the phone watchlist sheet after a pick, guarded by `isMobile`. This is called out as a cross-surface risk below.

## Findings and fixes

| Finding | Surface | Root cause | Fix |
|---|---|---|---|
| Search dialog was large (`618×657`), filters were ungrouped, and recents/favorites were not discoverable from existing data. Results did not visibly separate symbol, exchange and market. | web | Picker layout treated every control as primary and rendered quick access without a dedicated surface. | Compact `558×620` dialog with grouped `Filtreler / Borsa / Karşılık` controls, quick chips from active/starred symbols only, labeled result columns, and close-on-select. |
| Right panel consumed `248px`; title/list/symbol text was `12/10/11px`; four controls crowded each row; settings/import sat in the primary action strip. | web | Legacy panel width and flat action hierarchy predated the chart-first requirement. | `220px` panel, `14/11/12px` hierarchy, explicit active row, star + row menu only, and `#watch-more` overflow preserving all original IDs/features. |
| Phone sheet bottom `776` overlapped the market strip top `768` by `8px`; `#watch-list`/`#watch-filter` were hidden; a symbol pick left the sheet open. | mobile (shared `onSelect`) | Phone sheet offset and legacy hidden-control rules, plus a selection callback that never returned to the chart. | Sheet bottom `764`, overlap `0`, visible `44px` list/filter controls, and mobile-only sheet close after pick. Timeframe unchanged. |
| Landscape kept the sheet clear of the strip but hid list/filter controls. | mobile | The same legacy hidden-control rule applied to landscape. | Visible `44px` list/filter controls, no horizontal overflow, strip overlap still `0`. |
| Existing smoke suites still asserted the old `>=240px` panel width; transition/timing waits sampled intermediate frames under full-run load. | shared tests | Stale assertions and fixed sleeps, not product regressions. | Aligned width guards to `200–220px` and replaced fixed sleeps with settled-state waits. |

## Before / after screenshots

| Surface | Before | After |
|---|---|---|
| Desktop symbol search | <img src="ux-polish/watchlist-desktop-search-before.png" width="420" alt="Desktop symbol search before polish"> | <img src="ux-polish/watchlist-desktop-search-after.png" width="420" alt="Desktop symbol search after polish"> |
| Desktop Watchlist | <img src="ux-polish/watchlist-desktop-panel-before.png" width="420" alt="Desktop watchlist before polish"> | <img src="ux-polish/watchlist-desktop-panel-after.png" width="420" alt="Desktop watchlist after polish"> |
| Phone Watchlist | <img src="ux-polish/watchlist-phone-before.png" width="260" alt="Phone watchlist before polish"> | <img src="ux-polish/watchlist-phone-after.png" width="260" alt="Phone watchlist after polish"> |
| Landscape Watchlist | <img src="ux-polish/watchlist-landscape-before.png" width="420" alt="Landscape watchlist before polish"> | <img src="ux-polish/watchlist-landscape-after.png" width="420" alt="Landscape watchlist after polish"> |

## Measurements

| Metric | Before | After |
|---|---:|---:|
| Desktop search dialog | 618×657 | 558×620 |
| Desktop chart width | 1192px | 1220px |
| Desktop watchlist width | 248px | 220px |
| Desktop title / list / symbol font | 12 / 10 / 11px | 14 / 11 / 12px |
| Desktop row controls | `watch-row`, `watch-flag`, `watch-star`, `watch-remove` | `watch-row.watch-row-active`, `watch-star`, `watch-row-menu` |
| Quick chips offered | 0 | `BTCUSDT`, `ETHUSDT` |
| Grouped filters / labeled result columns | no / no | yes / yes |
| Phone sheet bottom vs strip top | 776 vs 768 (8px overlap) | 764 vs 768 (0px overlap) |
| Phone list / filter controls | hidden | 160×44 / 140×44 |
| Phone overflow control | absent | 44×44 |
| Landscape list / filter controls | hidden | 369×44 / 385×44 |
| Landscape strip overlap / horizontal overflow | 0 / 0 | 0 / 0 |

Desktop `stripOverlap: 900` in the raw evidence JSON is a measurement artifact because the desktop strip is `0×0`; it is intentionally ignored. Raw data: `.qa-reports/ux-polish3/before/measurements.json` and `.qa-reports/ux-polish3/after/measurements.json`.

## Tests

All final browser runs used `-MaxAttempts 1` (no retries).

| Check | Command / suite | Result |
|---|---|---|
| Test-first red state | `e27df77` before product fixes | Expected failures on the new UX assertions |
| Syntax | `node --check` for changed JS/test scripts | PASS |
| Cache versions | `node --test tests/cache-busting.test.mjs` | 1 pass, 0 fail |
| New UX regression | `node tests/browser/alfa-watchlist-ux.browser.mjs` | 7/7 PASS, `pageErrors: []` |
| Existing watchlist suites | `alfa-mobile-watchlist-pro`, `alfa-watchlist-tv`, `alfa-watchlist-flows` | PASS |
| Other focused suites | `alfa-workspace`, `alfa-mobile-shell`, `alfa-desktop-streamline` | PASS |
| Evidence capture | `node scripts/alfa-watchlist-ux-evidence.mjs` | exit 0, 4 screenshots per phase + measurements |
| Unit | `node --test tests/*.test.mjs` (via nightly) | **1239 pass, 0 fail** |
| Web QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8832 -Unit -MaxAttempts 1` | **37/37 pass, 0 fail, retried=0** |
| Mobile QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8832 -Unit -MaxAttempts 1` | **13/13 pass, 0 fail, retried=0** |
| Full nightly | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8832 -MaxAttempts 1` | **47/47 pass, 0 fail, retried=0** |

Final QA reports:

- `.qa-reports/web-20261128-155849/`
- `.qa-reports/mobile-20261128-161532/`
- `.qa-reports/all-20261128-161810/`

Intermediate full runs exposed three stale/timing-only issues: old panel-width assertions in `alfa-feature-discovery`, `alfa-trust-touch` and `alfa-capability-pwa`; a 180ms fixed wait in `alfa-drawing-ux`; and a price-scale measurement before 3D bars settled in `alfa-mobile-shell`. They were fixed in test-only commits. One `alfa-chart-time` embed timeout and one `alfa-watchlist-ux` data timeout passed on clean focused reruns and were absent from the final gates. No failing test was deleted to obtain green.

## Commits

| Commit | Description |
|---|---|
| `e27df77` | `test(ux): add watchlist and symbol search regressions` |
| `6c0ed2d` | `fix(ux): compact grouped chart-first symbol search` |
| `d3a86ad` | `fix(ux): chart-first desktop watchlist hierarchy and row actions` |
| `3af63d5` | `fix(ux): chart-first phone watchlist sheet and list controls` |
| `1d89d81` | `test(qa): align desktop smoke with chart-first watchlist width` |
| `2020754` | `test(qa): wait for settled FAB theme colors` |
| `7b19d37` | `test(qa): align mobile suites with chart-first watchlist width` |
| `8b61151` | `test(qa): wait for bars before price scale measurement` |
| final docs commit | UX Polish 3 report and committed before/after screenshots |

Final cache versions: CSS `?v=77`, entrypoint `alfa-charts.mjs?v=128`, watchlist import `alfa-watchlist.mjs?v=19`. `tests/cache-busting.test.mjs` guards current and stale versions.

## Changed files

- `alfa-charts.html` — watchlist/picker markup, overflow menu and cache versions.
- `assets/alfa-watchlist.mjs` — picker grouping/quick access, overflow menu, row menu and context actions.
- `assets/alfa-charts.css` — compact dialog/grouped filters, `220px` panel, row/overflow styling and phone/landscape sheet rules.
- `assets/alfa-charts.mjs` — watchlist import version and mobile-only sheet close after symbol pick.
- `scripts/alfa-qa-run.ps1` — registers `alfa-watchlist-ux` in Web QA and Mobile QA.
- `tests/browser/alfa-watchlist-ux.browser.mjs` — new deterministic 7-test desktop/phone/landscape suite.
- `scripts/alfa-watchlist-ux-evidence.mjs` — before/after screenshots and layout measurements.
- `tests/browser/alfa-mobile-watchlist-pro.browser.mjs`, `tests/browser/alfa-watchlist-tv.browser.mjs`, `tests/browser/alfa-workspace.browser.mjs` — stale selectors aligned to the overflow/row-menu redesign.
- `tests/browser/alfa-feature-discovery.browser.mjs`, `tests/browser/alfa-trust-touch.browser.mjs`, `tests/browser/alfa-capability-pwa.browser.mjs` — chart-first width assertions.
- `tests/browser/alfa-drawing-ux.browser.mjs`, `tests/browser/alfa-mobile-shell.browser.mjs` — settled-state waits under full-run load.
- `tests/cache-busting.test.mjs` — updated current/stale version guards.
- `docs/ux-polish/watchlist-*.png` — committed before/after evidence.

No watchlist/search engine, provider, localStorage/cloud schema, order or analytics calculation file was modified.

## Remaining issues / risks

1. `assets/alfa-charts.mjs` is shared code: the new `onSelect` close is guarded by `isMobile`, but it is exercised by all three final gates because desktop, phone and landscape use the same selection path.
2. Row flag and remove actions moved into the existing row/right-click menu. They remain reachable, but automation must use `[data-watch-action="flag"]` / `[data-watch-action="remove"]` instead of the removed row buttons.
3. Quick access is intentionally derived from active/starred state; no new recents key is persisted. A symbol that is neither active nor starred is not offered as a quick chip.
4. No push, merge, staging rebuild or production deploy was performed. Release readiness remains `BLOCKED / NO-GO`.

## Kısa Türkçe rapor

- **Bulgu:** Masaüstünde arama penceresi ve izleme paneli grafikten gereksiz yer alıyordu; telefonda liste sayfası çubuğu kapatıyor, liste/arama kontrolleri gizliydi.
- **Yüzey:** web + mobile; sembol seçimi geri çağrısı paylaşılan kodda.
- **Kök neden:** Eski panel genişliği ve düz aksiyon hiyerarşisi, telefon sayfası ofseti ve gizli kontrol kuralları.
- **Regresyon testi:** `tests/browser/alfa-watchlist-ux.browser.mjs` — 7/7 PASS.
- **Düzeltme:** `6c0ed2d`, `d3a86ad`, `3af63d5`; test hizalamaları `1d89d81`, `2020754`, `7b19d37`, `8b61151`.
- **Doğrulama:** Web QA 37/37, Mobile QA 13/13, nightly 47/47, unit 1239/1239; hepsi `MaxAttempts 1`, retry yok.
- **Risk:** Paylaşılan `onSelect` mobil kapanışı tüm gate’lerde doğrulandı; bayrak/silme artık satır menüsünde. Push, merge veya deploy yapılmadı; çıkış kapısı `BLOCKED / NO-GO`.

# UX Polish 4 — Local alarm creation and management (desktop + mobile)

Date: 2026-11-28  
Status: **READY FOR REVIEW** — local alarm UX polish only. Release gate is unchanged: `BLOCKED / NO-GO`.  
Base: detached `d5b9574` (UX Polish 3 complete). Local verification origin: `http://127.0.0.1:8832` (`alfa-charts.html?debug=1`, anonymous Chrome/Playwright).

## Scope and guardrails

Simplified local alarm creation/management without changing the alarm engine, storage schema or notification logic:

- Desktop: compact `580px` modal; primary symbol, condition, price, repeat and create; secondary sound, permission, Telegram, webhook, note, volume, test sound and percentage behind one advanced section; short visible local-scope warning; full trust text still available in a collapsed details block; clearer saved-list heading and grouped row actions.
- Mobile: basics first, advanced collapsible, `44×44` primary/row/footer targets, `16px` text inputs so focus does not zoom, price/create reachable in a keyboard-sized viewport, no portrait/landscape horizontal overflow, and no change to chart menu/FAB hit targets when the dialog closes.
- Preserved: all existing control IDs, `alfa-alarms:v1:*` / settings / history / mute keys, six condition values, sound/repeat options, notification API paths and Telegram/webhook error strings. `aria-describedby="alarm-scope"` remains on the form.
- Not performed: push, merge, staging rebuild, production deploy, framework/provider addition, push notification or external Telegram/webhook delivery.
- Shared code touched: `assets/alfa-charts.mjs` (dialog markup and manager wiring) and `assets/alfa-charts.css` (desktop + phone/landscape rules). This is called out as a cross-surface risk below; all three final gates cover it.

## Findings and fixes

| Finding | Surface | Root cause | Fix |
|---|---|---|---|
| Desktop dialog was `620×765`, the scope card occupied `191px`, and the create button sat at y`803`. | web | Every field was treated as primary in a flat form. | Primary-first `580×572` dialog with a `542×193` two-column primary grid; create moved to y`464`; scope card reduced to `75px`. |
| Sound, percentage, note, volume, test sound, Telegram, webhook and permission crowded the first screen. | web + mobile | Legacy fieldset layout exposed all secondary controls immediately. | One `#alarm-advanced` details section, closed by default; all original controls and option counts remain reachable after `#alarm-advanced-toggle`. |
| Phone create was at y`1367` and price at y`636`; landscape create was at y`1176` and price at y`461`. | mobile | Long trust card plus vertically stacked fields pushed primary actions far below the fold. | Phone create y`553` / price y`500`; landscape four-column grid with create y`346` / price y`296`; both remain inside the viewport. |
| Full scope text was visually heavy, but removing it would break the trust contract. | shared | The long explanation was rendered in full on first open. | Short visible warning (`Yalnızca bu sekme açıkken · 7/24 sunucu alarmı değildir`) plus `#alarm-scope-details` containing the unchanged full text; form still points to `#alarm-scope`. |
| Saved alarms had an unlabeled list and mixed inline actions. | web + mobile | No list hierarchy and no grouped action region. | `.alarm-list-head` with count/symbol, `.alarm-row` with metadata, and grouped edit/toggle/mute/test/delete buttons; phone/landscape row and footer targets are `44×44`. |
| Existing alarm suites required all advanced controls to be visible on open. | shared tests | Stale assertions from the pre-collapse layout, not product regressions. | Suites now open `#alarm-advanced` before interacting; trust text and control-count assertions were kept, not weakened. |
| Channel failures needed an anonymous, no-delivery proof. | shared tests | Earlier checks covered denied browser permission and absence of external writes, but not explicit error feedback. | New intercepted failure test asserts `Alarm webhook’u gönderilemedi` after a mocked `500`, and `Telegram alarmı için giriş gerekli` for the guest with no token; no real delivery request left the browser. |

## Before / after screenshots

| Surface | Before | After |
|---|---|---|
| Desktop alarm manager | <img src="ux-polish/alarm-desktop-before.png" width="420" alt="Desktop alarm dialog before polish"> | <img src="ux-polish/alarm-desktop-after.png" width="420" alt="Desktop alarm dialog after polish"> |
| Desktop advanced settings | not grouped | <img src="ux-polish/alarm-desktop-advanced-after.png" width="420" alt="Desktop advanced alarm settings after polish"> |
| Phone alarm manager | <img src="ux-polish/alarm-phone-before.png" width="260" alt="Phone alarm dialog before polish"> | <img src="ux-polish/alarm-phone-after.png" width="260" alt="Phone alarm dialog after polish"> |
| Phone advanced settings | not grouped | <img src="ux-polish/alarm-phone-advanced-after.png" width="260" alt="Phone advanced alarm settings after polish"> |
| Phone keyboard-sized viewport | create below the fold (y`1367`) | <img src="ux-polish/alarm-phone-keyboard-after.png" width="260" alt="Phone alarm price and create visible with keyboard-sized viewport"> |
| Landscape alarm manager | <img src="ux-polish/alarm-landscape-before.png" width="420" alt="Landscape alarm dialog before polish"> | <img src="ux-polish/alarm-landscape-after.png" width="420" alt="Landscape alarm dialog after polish"> |

## Measurements

| Metric | Before | After |
|---|---:|---:|
| Desktop dialog | 620×765 | 580×572 |
| Desktop create button y | 803 | 464 |
| Desktop scope card height | 191px | 75px |
| Phone price / create y | 636 / 1367 | 500 / 553 |
| Phone scope card height | 219px | 103px |
| Landscape price / create y | 461 / 1176 | 296 / 346 |
| Landscape scope card height | 157px | 92px |
| Advanced controls visible on open | 8 | 0 (8 reachable after toggle) |
| Phone text inputs | crowded small fields | 16px, no focus zoom |
| Phone advanced toggle / create | absent / 82×44 | 362×44 / 132×44 |
| Phone / landscape horizontal overflow | 0 / 0 | 0 / 0 |
| Chart menu and drawing FAB after dialog close | reachable | reachable, unchanged geometry |

Raw data: `.qa-reports/ux-polish4/before/measurements.json` and `.qa-reports/ux-polish4/after/measurements.json`. The keyboard-sized check uses a `390×480` viewport and asserts that price and create stay within it.

## Tests

All final browser runs used `-MaxAttempts 1` (no retries).

| Check | Command / suite | Result |
|---|---|---|
| Test-first red state | `5f63e48` before product fixes | Expected failure: `desktop: missing primary condition` |
| Syntax | `node --check` for changed JS/test scripts | PASS |
| Cache versions | `node --test tests/cache-busting.test.mjs` | PASS; CSS `?v=78`, entry `?v=129`, watchlist `?v=19` |
| New UX regression | `node tests/browser/alfa-alarm-ux.browser.mjs` | **8/8 PASS**, `pageErrors: []` |
| Evidence capture | `node scripts/alfa-alarm-ux-evidence.mjs` | exit 0, 4 screenshots per phase + measurements |
| Existing alarm suites | `alfa-alarm-management` 8/8, `alfa-workspace`, `alfa-chart-scope`, `alfa-mobile-alarm-trust` | PASS |
| Unit | `node --test tests/*.test.mjs` (via final gates) | **1239 pass, 0 fail** |
| Web QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8832 -Unit -MaxAttempts 1` | **38/38 pass, 0 fail, retried=0** |
| Mobile QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8832 -Unit -MaxAttempts 1` | **14/14 pass, 0 fail, retried=0** |
| Full nightly | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8832 -MaxAttempts 1` | **48/48 pass, 0 fail, retried=0** |

Final QA reports:

- `.qa-reports/web-20261128-171901/`
- `.qa-reports/mobile-20261128-172524/`
- `.qa-reports/all-20261128-172846/`

The new UX suite covers create, condition/price/repeat edit, enable/disable, delete, reload persistence, storage-failure rollback with no false success, open-tab scope text, denied notification permission, intercepted channel failures, desktop/mobile list parity, phone targets/keyboard access and landscape bounds. No failing test was deleted to obtain green.

## Commits

| Commit | Description |
|---|---|
| `5f63e48` | `test(ux): add alarm experience regressions` (red state) |
| `496e40a` | `fix(ux): compact primary-first alarm dialog with collapsed advanced` |
| `de64323` | `test(qa): align alarm suites with collapsed advanced settings` |
| `1630a23` | `test(qa): assert honest alarm channel failures` |
| final docs commit | UX Polish 4 report and committed before/after screenshots |

## Changed files

- `alfa-charts.html` — CSS/entrypoint cache versions.
- `assets/alfa-charts.mjs` — primary-first alarm dialog markup, grouped rows, advanced/trust collapse and permission wiring.
- `assets/alfa-charts.css` — compact desktop form, collapsed sections, list hierarchy and phone/landscape target rules.
- `scripts/alfa-qa-run.ps1` — registers `alfa-alarm-ux` in Web QA and Mobile QA.
- `tests/browser/alfa-alarm-ux.browser.mjs` — new deterministic 8-test desktop/phone/landscape suite.
- `scripts/alfa-alarm-ux-evidence.mjs` — before/after screenshots and layout measurements.
- `tests/browser/alfa-alarm-management.browser.mjs`, `tests/browser/alfa-workspace.browser.mjs`, `tests/browser/alfa-chart-scope.browser.mjs`, `tests/browser/alfa-mobile-alarm-trust.browser.mjs` — stale advanced-control assertions aligned without weakening trust checks.
- `tests/cache-busting.test.mjs` — updated current/stale version guards.
- `docs/ux-polish/alarm-*.png` — committed before/after evidence.

No alarm API, storage, notification engine, provider, order or analytics calculation file was modified.

## Remaining issues / risks

1. `assets/alfa-charts.mjs` and `assets/alfa-charts.css` are shared across surfaces. The compact dialog is exercised by desktop, phone and landscape in all three final gates, but it remains a cross-surface change.
2. Advanced controls now start inside `#alarm-advanced`; automation must open the details element before interacting. The full trust text remains present in `#alarm-scope-details` and is not removed.
3. No real Telegram or webhook delivery was performed. Guest/no-token and intercepted `500` error paths were asserted anonymously; external provider behavior is unchanged and unverified by design.
4. No push, merge, staging rebuild or production deploy was performed. Release readiness remains `BLOCKED / NO-GO`.

## Kısa Türkçe rapor

- **Bulgu:** Alarm penceresi tüm alanları aynı anda gösteriyordu; masaüstü gereksiz yere uzundu, telefonda ve yatay ekranda fiyat/oluştur aşağıda kalıyordu, güven metni alanı kaplıyordu ve liste/düzenleme ayrımı zayıftı.
- **Yüzey:** shared (web + mobile); anahtar dosyalar `assets/alfa-charts.mjs` ve `assets/alfa-charts.css`.
- **Kök neden:** Düz alan hiyerarşisi ve uzun kapsam kartı, ikincil ayarları birinci ekrana sıkıştırmıştı.
- **Regresyon testi:** `tests/browser/alfa-alarm-ux.browser.mjs` — 8/8 PASS; kırmızı durum `5f63e48`.
- **Düzeltme:** `496e40a` ürün değişikliği; `de64323` ve `1630a23` test hizalamaları/güçlendirmeleri.
- **Doğrulama:** Web QA 38/38, Mobile QA 14/14, nightly 48/48, unit 1239/1239; hepsi `MaxAttempts 1`, retry yok. Masaüstü penceresi `620×765 → 580×572`, oluşturma y`803 → 464`; telefon oluşturma y`1367 → 553`, yatay y`1176 → 346`.
- **Risk:** Paylaşılan kod tüm gate’lerde doğrulandı; dış Telegram/webhook gönderimi yapılmadı, yalnızca anonim hata yolları denendi. Push, merge veya deploy yapılmadı; çıkış kapısı `BLOCKED / NO-GO`.

---

# UX Polish 5 — Object Tree, Properties ve sağ panel

Status: **READY FOR REVIEW** — object-tree/properties/right-panel polish only. Release gate unchanged: `BLOCKED / NO-GO`.  
Base: detached `1ed2a72` (UX Polish 4 complete). Local verification origin: `http://127.0.0.1:8832` (`alfa-charts.html?debug=1`, anonymous Chrome/Playwright).

## Scope and guardrails

Simplified desktop and phone object management without touching the drawing engine, document schema, storage keys or replay/undo semantics:

- Object Tree: typed rows with separate name and type, explicit hidden/locked/grouped state badges, 40px desktop / 44px touch rows, grouped bulk controls with a readable selection summary, bounded scrollable list, stable top-of-list z-order hint.
- Properties: dedicated `#drawing-properties` section with a visual separator, type label, quick style fields first, one collapsed `#drawing-advanced` details block for fine style/templates/coordinates/risk, and per-object unsaved-form drafts so switching selection does not lose edits.
- Right panel: explicit `İzleme / Nesneler` mode switch. Objects mode hides alarm/data/script sections without changing chart width; every manager exit returns the panel to watch mode. Manager moved to the far right so `1132px` of the desktop chart stays visible.
- Preserved: every existing control ID, `alfa-drawings:v1:*` storage, global palette, per-symbol documents, Fibonacci template flow, right-click/star actions, keyboard shortcuts and all UX Polish 1–4 invariants.
- Not performed: push, merge, staging rebuild/deploy or production deploy. No real account/order data was used.
- Shared code touched: `assets/alfa-charts.mjs`, `assets/alfa-charts.css`, `assets/alfa-drawings.mjs`, `assets/alfa-object-tree.mjs`, `assets/alfa-right-panel.mjs` and `alfa-charts.html`. This is called out as a cross-surface risk; all three final gates cover it.

## Findings and fixes

| Finding | Surface | Root cause | Fix |
|---|---|---|---|
| Manager covered `330px` of the chart at x`850–1180` and mixed tree/form in one scroll surface. | web | Absolute overlay was anchored beside the right rail and had no mode concept. | Manager is `300px` at x`1132–1432`; chart stays visible to x`1132`; tree and properties are distinct sections inside the same scrollable sheet. |
| Rows showed only a name plus tiny icon buttons (`24×26` desktop, `28×44` touch), with hidden/locked only in `aria-label`. | web + mobile | One-line generic row rendered state implicitly. | Typed two-line rows, explicit `data-object-type`, `data-object-state`, visible Turkish type/state badges, `40px`/`44px` rows and `44×44` touch targets. |
| Six bulk icon buttons had no action metadata or readable state summary. | web + mobile | Static toolbar with only `id`/title. | `data-tree-action` on every bulk control, `data-tree-bulk-summary` on the live status, and a section hint for Ctrl/Shift selection. |
| Selecting a second object discarded unsaved style/coordinate edits from the first. | shared | The single shared form was repopulated from the document on every `updatePanel()`. | Per-object draft snapshots captured on selection change and restored on return; a successful apply clears that object’s draft and still produces one undo step. |
| All fine-style, template, coordinate and risk controls crowded the first properties screen; selected form extended to y`1222` outside the `y64–834` panel. | web + mobile | Every field was primary. | Primary quick style first, advanced controls behind closed `#drawing-advanced`; form remains reachable by scrolling inside the panel. |
| No clear right-panel hierarchy or return path from the manager. | web | Stacked sections plus a floating overlay only. | `İzleme / Nesneler` mode nav; objects mode hides other sections; `Grafiğe dön` and a hidden-attribute observer restore watch mode. |
| Existing suites expected advanced controls to be visible on open and clicked an already-open details toggle. | shared tests | Stale assertions from the pre-collapse layout, not product regressions. | Suites now open `#drawing-advanced` only when closed; all control-count, template, coordinate and trust assertions were kept. |

## Before / after screenshots

| Surface | Before | After |
|---|---|---|
| Desktop object tree | <img src="ux-polish/object-tree-desktop-before.png" width="420" alt="Desktop object tree before polish"> | <img src="ux-polish/object-tree-desktop-after.png" width="420" alt="Desktop object tree after polish"> |
| Desktop properties | <img src="ux-polish/properties-desktop-before.png" width="420" alt="Desktop properties before polish"> | <img src="ux-polish/properties-desktop-after.png" width="420" alt="Desktop properties after polish"> |
| Phone object tree | <img src="ux-polish/object-tree-phone-before.png" width="260" alt="Phone object tree before polish"> | <img src="ux-polish/object-tree-phone-after.png" width="260" alt="Phone object tree after polish"> |
| Landscape object tree | <img src="ux-polish/object-tree-landscape-before.png" width="420" alt="Landscape object tree before polish"> | <img src="ux-polish/object-tree-landscape-after.png" width="420" alt="Landscape object tree after polish"> |

## Measurements

| Metric | Before | After |
|---|---:|---:|
| Desktop manager x / width | 850 / 330px | 1132 / 300px |
| Desktop chart visible left of manager | 850px | 1132px |
| Desktop tree row height | 34px | 46px |
| Desktop row target minimum | 24×26px | 28×30px |
| Phone / landscape row target minimum | 28×44px | 44×44px |
| Typed / state-badged rows | 0 / 0 | 6 / 6 |
| Desktop tree scroll (client / content) | 238 / 238 | 278 / 311 |
| Phone tree scroll (client / content) | 321 / 334 | 270 / 346 |
| Landscape tree scroll (client / content) | 148 / 334 | 125 / 346 |
| No-selection properties panel | absent | `270×65` at y`590`, visually separated |
| Selected properties panel | form y`571–1222` (outside manager) | section y`590–937`, scrollable inside manager |
| Advanced controls visible on open | all | 0 until `#drawing-advanced` is opened |
| Right-panel modes | none | `İzleme / Nesneler`, chart width stays `1220px` |
| Horizontal overflow (desktop / phone / landscape) | 0 / 0 / 0 | 0 / 0 / 0 |

Raw data: `.qa-reports/ux-polish5/before/measurements.json` and `.qa-reports/ux-polish5/after/measurements.json`.

## Tests

All final browser runs used `-MaxAttempts 1` (no retries).

| Check | Command / suite | Result |
|---|---|---|
| Test-first red state | `728692a` before product fixes | Expected failure: missing `data-object-type` on tree rows |
| Syntax | `node --check` for changed JS/test scripts | PASS |
| Cache versions | `node --test tests/cache-busting.test.mjs` | PASS; CSS `?v=79`, entry `?v=130`, drawings `?v=26`, object tree `?v=3`, right panel `?v=5` |
| New UX regression | `node tests/browser/alfa-object-tree-ux.browser.mjs` | **11/11 PASS**, `pageErrors: []` |
| Evidence capture | `node scripts/alfa-object-tree-ux-evidence.mjs` | exit 0, 4 screenshots per phase + measurements |
| Existing focused suites | `alfa-object-tree-actions` 9/9, `alfa-drawings` 23/23, `alfa-right-panel-editor`, `alfa-mobile-drawing-pro` | PASS |
| Unit | `node --test tests/*.test.mjs` | **1239 pass, 0 fail** |
| Web QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8832 -Unit -MaxAttempts 1` | **39/39 pass, 0 fail, retried=0** |
| Mobile QA | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8832 -Unit -MaxAttempts 1` | **15/15 pass, 0 fail, retried=0** |
| Full nightly | `powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8832 -MaxAttempts 1` | **49/49 pass, 0 fail, retried=0** |

The first nightly attempt was interrupted by the background test server’s 3600s lifetime (`ERR_CONNECTION_REFUSED` after 34 packages); the server was restarted and the full nightly rerun passed 49/49 with no retries. Final QA reports: `.qa-reports/web-20261128-220654/`, `.qa-reports/mobile-20261128-221307/`, `.qa-reports/all-20261128-222242/`.

The new suite covers real drawing creation → tree row, chart/selected-state sync, row hide/lock/copy/delete with undo, multi-select bulk actions and z-order, type-specific properties, collapsed advanced, unsaved settings across selection changes, one undoable style commit plus reload persistence, long-list scrolling, panel mode/return, phone `44px` targets and landscape bounds. Symbol/interval scope and reload persistence are additionally covered by `alfa-drawings`. No failing test was deleted to obtain green.

## Commits

| Commit | Description |
|---|---|
| `728692a` | `test(ux): add object tree and properties regressions` (red state) |
| `0f12d6c` | `fix(ux): clarify object tree, properties and right panel modes` |
| `0689a49` | `test(ux): align manager suites with collapsed advanced settings` |
| `54600b9` | `test(ux): open advanced properties only when collapsed` |
| final docs commit | UX Polish 5 report and committed before/after screenshots |

## Changed files

- `alfa-charts.html` — mode nav, restructured manager/property markup, CSS/entrypoint cache versions.
- `assets/alfa-charts.css` — manager placement, typed rows, section separation, collapsed advanced, mode switching and phone/landscape target rules.
- `assets/alfa-charts.mjs` — right-panel `closeObjectTree` wiring and module versions.
- `assets/alfa-drawings.mjs` — per-object property drafts, type/status labels, field scoping and version bumps.
- `assets/alfa-object-tree.mjs` — typed/state rows, badges and bulk summary metadata.
- `assets/alfa-right-panel.mjs` — mode switch and manager-exit observer.
- `scripts/alfa-qa-run.ps1` — registers `alfa-object-tree-ux` in Web QA and Mobile QA.
- `tests/browser/alfa-object-tree-ux.browser.mjs` — new deterministic 11-test suite.
- `scripts/alfa-object-tree-ux-evidence.mjs` — before/after screenshots and measurements.
- `tests/browser/alfa-drawings.browser.mjs`, `tests/browser/alfa-mobile-drawing-pro.browser.mjs` — stale advanced-control interactions aligned without weakening assertions.
- `tests/cache-busting.test.mjs` — current/stale cache guards updated.
- `docs/ux-polish/object-tree-*.png`, `docs/ux-polish/properties-desktop-*.png` — committed before/after evidence.

No drawing engine, model, store, palette, alarm, replay or order file was modified.

## Remaining issues / risks

1. `assets/alfa-charts.mjs` and `assets/alfa-charts.css` are shared across surfaces. The manager and mode changes are exercised by desktop, phone and landscape in all three final gates, but remain cross-surface changes.
2. Fine style, templates, coordinates and advanced risk controls now start inside `#drawing-advanced`; automation and users must open the details element. The original controls and validation paths are unchanged.
3. Unsaved drafts live only in the current page session; a hard reload before `Tamam` still restores the persisted document. This is intentional and was not expanded into a new storage schema.
4. In objects mode the manager overlays the right-panel mode nav; `Grafiğe dön` is the visible return path and is wired to restore watch mode. Chart width does not change in either mode.
5. No push, merge, staging rebuild or production deploy was performed. Release readiness remains `BLOCKED / NO-GO`.

## Kısa Türkçe rapor

- **Bulgu:** Nesne ağacında tip/durum ayrımı yoktu, satır ve bulk hedefleri küçüktü, özellik formu ağaçla aynı yüzeyde taşıyordu ve sağ panelde net bir nesne/izleme geçişi yoktu.
- **Yüzey:** shared (web + mobile); ana dosyalar `assets/alfa-drawings.mjs`, `assets/alfa-object-tree.mjs`, `assets/alfa-right-panel.mjs`, `assets/alfa-charts.css`.
- **Kök neden:** Tek satırlık jenerik ağaç, tek paylaşımlı form ve yüzen panel modu olmayan sağ panel; seçim değişince form değerleri sıfırlanıyordu.
- **Regresyon testi:** `tests/browser/alfa-object-tree-ux.browser.mjs` — 11/11 PASS; kırmızı durum `728692a`.
- **Düzeltme:** `0f12d6c` ürün değişikliği; `0689a49` ve `54600b9` test hizalamaları.
- **Doğrulama:** Web QA 39/39, Mobile QA 15/15, nightly 49/49, unit 1239/1239; hepsi `MaxAttempts 1`, retry yok. Masaüstü paneli x`850 → 1132`, görünür grafik `850 → 1132px`; satır yüksekliği `34 → 46px`, dokunmatik hedefler `44×44`, tip/durum rozetleri `0 → 6`.
- **Risk:** Paylaşılan kod üç gate’te de doğrulandı; gelişmiş alanlar artık kapalı bir bölümde, seçim öncesi kaydedilmemiş form değerleri sayfa oturumuna özel. Push, merge veya deploy yapılmadı; çıkış kapısı `BLOCKED / NO-GO`.
