# Alfa TV-parity agent — mission, backlog and guardrails

This document is the brief for the `alfa-tv-parity` subagent
(`.opencode/agents/alfa-tv-parity.md`), which runs **once a day** as a
background automation. Each run picks at most **one** small chart-UI
improvement toward TradingView-like interaction patterns, implements it in
the `other-tasks` worktree on `work/other-tasks`, tests it in a real
browser, and publishes it to the **preview only**. Production is never
touched by the daily loop; it happens only on the product owner's explicit
approval in the main chat.

Manual trigger: `/tv-parity` (optionally with a focus area), or pause/delete
the daily automation by asking in the main chat.

## Ground rules

- Run `scripts/alfa-preflight.ps1` first. Dirty tree with unrelated changes,
  stale tree that cannot sync cleanly, read-only or conflict states: stop
  and report, change nothing.
- Verify before changing: absence must be proven in code and in the browser
  (`window.__alfaDebug`, DOM, screenshot). Already-done items get marked
  done with evidence, not reimplemented.
- One item per run, smallest safe diff, owning surface only. Shared-code
  changes require the full unit suite and a cross-surface risk note.
- CSS/JS changes bump cache versions (`tests/cache-busting.test.mjs`).
- Never copy TradingView proprietary assets/copy; borrow only public
  interaction patterns.
- Never change `docs/alfa-qa-invariants.md` from the daily loop. A backlog
  item that conflicts with an invariant is marked blocked and reported.
- Report in Turkish: `Sonuç`, iş, dosyalar, test sonuçları, preview
  URL/deployment, commit, risk.

## Backlog

Verify current behavior first — some items may already be done.

### P1 — next candidates

- [ ] **Watchlist column sorting:** click `Son` / `Değ` / `Değ%` headers to
  sort, with `aria-sort` state; sorting must not switch the active chart.
- [ ] **Indicators dialog keyboard flow:** search autofocus, ↑/↓ navigation,
  Enter adds the study, Esc closes and restores focus to the trigger.

### P2 — consistency audits (fix only proven gaps)

- [ ] Top toolbar buttons (`timeframe`, chart type, range, alarm) expose
  consistent `aria-pressed` / `aria-expanded` / selected states.
- [ ] Drawing/chart settings dialog tabs: keyboard arrow navigation and
  focus management on desktop.
- [ ] Rail flyouts: consistent open state (`aria-expanded`), visible active
  tool affordance, focus return on close.

### P3 — later

- [ ] Chart context menu keyboard navigation audit.
- [ ] Multi-chart layout picker visual polish toward TradingView patterns.

### Done

- [x] 2026-12-13 — Explorer keyboard flow (desktop): search autofocus (already
  present, verified in browser), ↑/↓ moves through rows with a `kb-active`
  highlight, Enter opens the focused/first row, Esc closes and returns focus
  to the top-left `#market-picker` trigger; add/favorite/close keep native
  Enter. Regression in `tests/browser/alfa-ux-corrections.browser.mjs`;
  evidence screenshots/DOM under `.qa-reports/tv-parity/`.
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
