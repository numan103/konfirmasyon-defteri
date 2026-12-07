# Alfa Charts Session Guide

**Last updated**: 7 December 2026

## Single Workspace Protocol

This workspace (`other-tasks`) is the **only** active development workspace for Alfa Charts. All development, QA, and integration happens here.

### Allowed Branches
- `work/web` - Desktop/tablet chart UX (passive/review only)
- `work/mobile` - Phone/landscape touch behavior (passive/review only)
- `work/other-tasks` - **ACTIVE** - All development occurs here
- `task/*` - Short-lived task branches (created from `origin/main`)
- `main` - Read-only for agents; updated only through `alfa-integrate.ps1`

### Prohibited Actions
- Never develop on `main`, `feature/*`, `fix/*`, `staging/*`, `integration/*`, `magazine-*`, or backup refs
- Never force push, branch delete, or rewrite history
- Never disturb another session's worktree

### Claim Mechanism
Shared files must be claimed before editing via `scripts/alfa-claim.ps1`:
```powershell
# Acquire a file
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action acquire -Path AGENTS.md -Purpose "task description"

# Release after task
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action release -Path AGENTS.md

# List claims
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action list
```

### Preflight & Sync
Run before any integration:
```powershell
# Check freshness
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1

# Sync with origin/main (if clean tree)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1 -Sync
```

### Integration Gate
Task branches merge into `main` through controlled workflow:
```powershell
# Dry-run test
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/other-tasks -DryRun

# Approved merge + test + push
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/other-tasks -Approve
```

### Test Gate
Baseline: 1426 tests, 1425 pass, 1 known failure (tolerable)
```powershell
node --test "tests/*.test.mjs"
```
Known failure: `mentorship-trades.test.mjs:376` - "plain chat and images without a leading pair never enter the trade feed" (documented & tolerable)

### QA Entrypoints

```powershell
# Web/desktop QA
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8787 -Unit

# Mobile/phone QA
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8787 -Unit

# Nightly runner
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8787

# Production smoke (opt-in)
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-smoke.ps1 -Url https://alfa-trader.com
```

### Release State
- `docs/alfa-charts-release-readiness.md` remains `BLOCKED / NO-GO` until user changes that gate
- Production deploy requires manual `wrangler pages deploy` after explicit approval
- Previous production rollback target after `f4deca3` is deployment `72ec943e-860a-411c-ad07-afca134af765` (`2069e94`)

### Known Traps (from invariants.md)
- Hidden duplicate selectors: always scope to visible menu/panel
- Palette drift from per-symbol/per-interval storage; keep global only
- Phone FAB brush is own drag handle; no separate grip; stay at least 44px
- Cache busting: CSS `?v=64` is current; bump on future CSS edits
- `isEmbed` plus `chart-first` breaks pane height; guard both sides
- `window.__alfaDebug` is source of truth for chart/drawing state assertions

### Worktrees
- `other-tasks` (active) - `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks`
- `web` (passive) - for reference only
- `mobile` (passive) - for reference only
- 35 WIP backup worktrees: `refs/backup/20261207/*`

### Session Claims
Each session has a `.session-claim` file (not shared state). Shared file claims live in `.claims/` directory and must be acquired via `alfa-claim.ps1`.

---