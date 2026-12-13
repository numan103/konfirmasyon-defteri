# Alfa TV-parity agent — mission, backlog and guardrails

This document is the brief for the `alfa-tv-parity` subagent
(`.opencode/agents/alfa-tv-parity.md`), which runs **every 2 hours** as a
background automation. Each run processes up to **five** backlog
micro-items sequentially toward TradingView-like interaction patterns,
implements each safe fix in the `other-tasks` worktree on
`work/other-tasks`, tests it in a real browser, commits and pushes it, and
publishes it to the **preview only** (nominal capacity: up to 60
micro-items/day; realistically limited by backlog size, test time and
token budget). Production is never touched by these runs; it happens only
on the product owner's explicit approval in the main chat.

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
- Up to five micro-items per run, processed sequentially; smallest safe
  diff per item, owning surface only. Shared-code changes require the full
  unit suite and a cross-surface risk note.
- CSS/JS changes bump cache versions (`tests/cache-busting.test.mjs`).
- Never copy TradingView proprietary assets/copy; borrow only public
  interaction patterns.
- Never change `docs/alfa-qa-invariants.md` from these runs. A backlog
  item that conflicts with an invariant is marked blocked and reported.
- Report in Turkish, once per run: `Sonuç`, then one line per processed
  item (iş, kanıt, dosyalar, testler, preview URL/deployment, commit,
  risk). No safe item left: the single line `GÜVENLİ İŞ YOK`.

## Backlog

Verify current behavior first — some items may already be done.

### P1 — next candidates

- [ ] **Watchlist column sorting:** click `Son` / `Değ` / `Değ%` headers to
  sort, with `aria-sort` state; sorting must not switch the active chart.
- [ ] **Indicators dialog keyboard flow:** search autofocus, ↑/↓ navigation,
  Enter adds the study, Esc closes and restores focus to the trigger.

### P2 — consistency audits (fix only proven gaps)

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

- [x] 2026-12-13 — Explorer keyboard flow (desktop): search autofocus (already
  present, verified in browser), ↑/↓ moves through rows with a `kb-active`
  highlight, Enter opens the focused/first row, Esc closes and returns focus
  to the top-left `#market-picker` trigger; add/favorite/close keep native
  Enter. Regression in `tests/browser/alfa-ux-corrections.browser.mjs`;
  evidence screenshots/DOM under `.qa-reports/tv-parity/`. Shipped as commit
  `6f80fa2`, preview deployment `b0ca8533`.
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
