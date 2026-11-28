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
