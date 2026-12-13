# Alfa TV-parity agent — mission, backlog and guardrails

This document is the brief for the `alfa-tv-parity` subagent
(`.opencode/agents/alfa-tv-parity.md`), which runs **every 2 hours** as a
background automation. Each run processes up to **five** backlog
micro-items sequentially. **Visual beautification comes first:** learn
TradingView's public visual design language — spacing rhythm, typography,
panel chrome (radius/border/shadow), icon presentation, and
hover/active/selected states — and inject small equivalent polish into
Alfa's chart UI, in `other-tasks` on `work/other-tasks`, tested in a real
browser, committed, pushed, and published to the **preview only**
(nominal capacity: up to 60 micro-items/day; realistically limited by
backlog size, test time and token budget). Functional parity (keyboard,
ARIA, sorting) is P2 and only leads a run when the visual queue is empty
or the item directly supports a visual state. Production is never touched
by these runs; it happens only on the product owner's explicit approval
in the main chat.

Manual trigger: `/tv-parity` (optionally with a focus area), or
pause/delete the recurring automation by asking in the main chat.

## Ground rules

- Run `scripts/alfa-preflight.ps1` first. Dirty tree with unrelated changes,
  stale tree that cannot sync cleanly, read-only or conflict states: stop
  and report, change nothing. If a previous run may still be active, end
  with `NOOP-BUSY` and change nothing.
- Verify before changing: absence must be proven in code and in the browser
  (`window.__alfaDebug`, DOM, screenshot). Already-done items get marked
  done with evidence, not reimplemented.
- **Beautify first:** before/after screenshots are mandatory for visual
  items. No provable visible gap → mark done/blocked; never ship invisible
  churn as "beautification".
- Up to five micro-items per run, processed sequentially; smallest safe
  diff per item, owning surface only. Shared-code changes require the full
  unit suite and a cross-surface risk note.
- CSS/JS changes bump cache versions (`tests/cache-busting.test.mjs`).
- Never copy TradingView proprietary assets/copy; borrow only public
  visual/interaction patterns and reimplement the effect in Alfa's palette
  (`--accent:#2962ff`, `--green:#26a69a`, `--red:#ef5350`).
- Never change `docs/alfa-qa-invariants.md` from these runs. A backlog
  item that conflicts with an invariant is marked blocked and reported.
- Report in Turkish, once per run: `Sonuç`, then one line per processed
  item (iş, kanıt, dosyalar, testler, preview URL/deployment, commit,
  risk). No safe item left: the single line `GÜVENLİ İŞ YOK`.

## Backlog

Verify current behavior first — some items may already be done.

### P1 — visual beautification (do these first)

- [ ] **Left rail polish round 2:** optical icon sizing, hover/active
  consistency, flyout panel border/shadow/radius. The rail stays fixed
  flush-left and is never draggable (invariant).
- [ ] **Watchlist polish:** row hover and active-symbol highlight, tabular
  figures for Son/Değ/Değ%, header/separator styling. Preserve the
  hover-reveal delete button and the no-star/no-sparkline invariants.
- [ ] **Indicators dialog polish round 2:** category-rail selected state,
  row hover, Add/“Grafikte” affordance, search-field styling; keep the
  monogram-tile + count pattern.
- [ ] **Legend & pane captions polish:** chip spacing/contrast and
  pane-title legibility over the chart; never repeat pane names in the
  upper legend (invariant).
- [ ] **Menus & popovers polish:** one shared panel chrome (radius,
  border, shadow, padding) for the range menu, chart-type panel and
  chart context menu.
- [ ] **Settings dialogs polish:** tab-rail selected state, section
  spacing, input focus rings, primary/secondary button hierarchy.
- [ ] **Drawing toolbar/dialog polish:** selection-toolbar icon buttons
  and drawing-settings header/tab visuals consistent with the desktop
  dialogs.

### P2 — functional parity (after the visual queue)

- [ ] **Watchlist column sorting:** click `Son` / `Değ` / `Değ%` headers to
  sort, with `aria-sort` state; sorting must not switch the active chart.
- [ ] **Indicators dialog keyboard flow:** search autofocus, ↑/↓ navigation,
  Enter adds the study, Esc closes and restores focus to the trigger.
- [ ] **Toolbar aria 1:** timeframe buttons expose a consistent
  selected/pressed state on desktop.
- [ ] **Toolbar aria 2:** chart-type and range buttons expose
  `aria-expanded` while their panels are open.
- [ ] **Toolbar aria 3:** alarm toggle exposes a consistent pressed state
  and title.
- [ ] **Chart settings tabs:** keyboard arrow navigation and focus
  management on desktop.
- [ ] **Drawing settings tabs:** keyboard arrow navigation and focus
  management on desktop.
- [ ] **Rail flyouts 1:** consistent `aria-expanded` open state and a
  visible active-tool affordance.
- [ ] **Rail flyouts 2:** focus returns to the triggering rail button when
  a flyout closes (Esc or click-outside).

### P3 — later

- [ ] Chart context menu keyboard navigation audit.
- [ ] Legend chip activation/focus audit on desktop.
- [ ] Multi-chart layout picker visual polish toward TradingView patterns
  (needs a design check first; skip if not small).

### Done

- [x] 2026-12-13 — Top toolbar polish (visual-first demo run): one 36px
  height / 8px radius rhythm across the symbol trigger, timeframes,
  chart-type, alarm and action tiles at ≥901px widths; timeframe buttons
  gained the hover fill their ID-scoped transparent background used to
  suppress (selected pill keeps its active colour on hover); chart-type
  and symbol triggers show `aria-expanded` active state; alarm became a
  square 36px icon tile like undo/redo/screenshot/layout. Chart-type
  panel stays fixed below its button (top 49.5px, left aligned, fully
  in viewport) and the wordy select stays hidden. Evidence:
  `.qa-reports/tv-parity/{before,after}-toolbar*.png` +
  `*-toolbar-measure.json` (heights 32/34/35/36px → all 36px, radii
  6/7/8px → all 8px, timeframe hover transparent → `rgb(26,29,35)`).
  `alfa-ux-corrections` PASS; `alfa-ux-eight` mobile-oval and
  `alfa-workspace` rail-favorites failures verified identical on clean
  HEAD (pre-existing); full unit 1470 pass / 1 known mentorship failure.
- [x] 2026-12-13 — Explorer keyboard flow (desktop): search autofocus (already
  present, verified in browser), ↑/↓ moves through rows with a `kb-active`
  highlight, Enter opens the focused/first row, Esc closes and returns focus
  to the top-left `#market-picker` trigger; add/favorite/close keep native
  Enter. Regression in `tests/browser/alfa-ux-corrections.browser.mjs`;
  evidence screenshots/DOM
  under `.qa-reports/tv-parity/`. Shipped as commit `6f80fa2`, preview
  deployment `b0ca8533`.
- [x] 2026-12-13 — Pair explorer cards with base/quote split and venue
  pills; indicator monogram tiles + category counts; rail gradient active
  states and tiled flyout icons (`d507fb3`, production `3ad1664`).
- [x] 2026-12-13 — Permanently expanded bottom-left ALFA CHARTS pill;
  named sharer badge on exported chart images (`d507fb3`).
- [x] 2026-12-13 — ★★★ high-impact news bubbles above the time axis with
  Turkish popover, bounded by the replay clock (`d507fb3`).
- [x] 2026-12-13 — Line-drawing text entry at the top-right end with a
  dedicated text-colour picker; magnet levels; double-click safety
  (`9b64330`, `02bea1b`).
