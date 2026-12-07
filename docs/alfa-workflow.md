# Alfa Charts worktree workflow

This document is the operating manual for the three surface worktrees. `AGENTS.md` is the blocking policy; this file explains how the automation implements it.

## Principles

1. **`origin/main` is the live base.** It is a moving ref, not a fixed SHA. `SESSION.md` may show a snapshot, but the preflight script is the source of truth.
2. **`main` is read-only for agents.** Only `scripts/alfa-integrate.ps1` may update it, and only after the gates below pass.
3. **Never destroy work.** No force push, no branch/worktree deletion, no `reset --hard`, no `git clean`, no `checkout -- .`, no `stash drop`.
4. **Preserve dirty trees.** A dirty worktree is someone else's WIP. The sync script refuses to touch it.
5. **Production is manual.** `git push` does not deploy; Cloudflare Pages has no Git integration. A production deploy needs a separate, explicit user approval.
6. **The known mentorship failure stays visible.** The test gate tolerates exactly one known failure and rejects everything else.

## Worktrees

| Surface | Path | Branch |
|---|---|---|
| Web | `C:\Users\Pc\Documents\alfa-trader-worktrees\web` | `work/web` |
| Mobile | `C:\Users\Pc\Documents\alfa-trader-worktrees\mobile` | `work/mobile` |
| Other tasks | `C:\Users\Pc\Documents\alfa-trader-worktrees\other-tasks` | `work/other-tasks` |
| Control / integration checkout | `C:\Users\Pc\Documents\Default Project\repo-konfirmasyon` | `main` (read-only) |

All worktrees share the same Git object database and refs. Each surface has its own index and working tree.

## Starting a task

```powershell
cd C:\Users\Pc\Documents\alfa-trader-worktrees\web
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1
```

Interpretation:

| Exit | Meaning | Action |
|---|---|---|
| `0` | Worktree contains `origin/main` | Continue. |
| `15` | Clean but behind `origin/main` | Run the same command with `-Sync`. |
| `11` | Dirty worktree | Stop. Preserve the WIP and report. Do not stash/reset/clean. |
| `12` | `main`, `feature/*`, `fix/*`, `staging/*`, `integration/*`, `magazine-*`, detached HEAD, ... | Stop. Open the owning surface worktree. |
| `14` | Sync merge conflicted and was aborted | Stop. Resolve in a dedicated `task/*` branch. |
| `10` | Fetch failed | Read-only inspection only. |
| `13` | `origin` is wrong | Fix the checkout; do not develop. |

Safe sync:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1 -Sync
```

`-Sync` merges `origin/main` into the current work branch. It uses `--ff-only` when possible and a normal merge when the branch already has local commits. It never rewrites history and never pushes. On conflict it runs `git merge --abort` and exits `14`.

## Shared file claims

A per-worktree `.session-claim` file is not shared state. The real lock is one claims directory outside the worktrees:

```text
C:\Users\Pc\Documents\alfa-trader-worktrees\.claims
```

Override it with `ALFA_CLAIMS_DIR` or `-ClaimsDir`.

```powershell
# Claim files before editing them.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 `
  -Action acquire -Path index.html,AGENTS.md -Purpose "mobile nav fix"

# Show all claims and their owners.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action list

# Verify that every changed shared file is owned by this worktree.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action audit

# Release after integration (or when abandoning the task).
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 `
  -Action release -Path index.html,AGENTS.md
```

Mechanics:

- Each path becomes one JSON file named from the SHA-256 of the normalized repository-relative path.
- Acquisition uses `FileMode.CreateNew` (`CreateNew` is atomic on Windows), so two worktrees cannot both win.
- The owner defaults to `<branch>@<worktree-folder>`, for example `work/web@web`.
- A different owner gets `exit 1` and the holder's branch/session in the error.
- `-Force` is an explicit owner-approved takeover, not a routine flag.
- `list` marks claims `stale` when the owning worktree path no longer exists or the claim is older than 24 hours. Stale claims are never deleted automatically.
- The session id is stored for traceability, not used as an authorization bypass.

Shared paths covered by `audit` and the integration gate:

`index.html`, `alfa-charts.html`, `AGENTS.md`, `SESSION.md`, `package.json`, `package-lock.json`, `wrangler.toml`, `opencode.jsonc`, `.github/workflows/*`, `supabase/site/*`, `docs/alfa-qa-*.md`.

## Task lifecycle

```text
preflight (check)
   |
   +-- stale? -> preflight -Sync
   |
claim shared files
   |
edit + test
   |
commit + normal push
   |
preflight -Sync (pick up any main movement)
   |
integrate -DryRun
   |
integrate -Approve
   |
other surfaces: preflight -Sync
```

### 1. Prepare

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1 -Sync
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action acquire -Path index.html -Purpose "..."
```

### 2. Work and test

```powershell
node --test "tests/*.test.mjs"
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8787 -Unit
```

Use the QA script that owns the surface. Do not run the production smoke automatically; it is opt-in.

### 3. Commit and push

```powershell
git add ...
git commit -m "..."
git push
```

No force push. The task branch must be at the same commit as its `origin/` upstream before integration.

### 4. Dry-run integration

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/web -DryRun
```

`-DryRun` performs every check, including the test gate, but does not touch `main`. Exit `0` with `status: dry-run` means the plan is valid.

### 5. Approved integration

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/web -Approve
```

What the script does:

1. Verifies the remote and fetches `origin`.
2. Finds the task worktree and requires a clean tree.
3. Requires the task branch to contain `origin/main`.
4. Requires the task branch to be pushed to `origin/<branch>`.
5. Audits shared-file claims for every changed shared file.
6. Runs the test gate on the task worktree.
7. Finds the `main` worktree, requires it clean and not ahead of `origin/main`, and fast-forwards it to `origin/main` if needed.
8. Creates a rollback ref: `refs/alpha/integration/<timestamp>-<branch>`.
9. Merges the task branch with `--no-commit --no-ff`.
10. Runs the test gate again on the staged merge.
11. Commits only after the tests pass.
12. Pushes `main` with a normal push and verifies `origin/main`.
13. Reports commit ids, safety ref, tests, and push state.

On conflict or test failure the merge is aborted. `main` stays at its previous commit and the safety ref remains for inspection.

Production deploy is not part of integration. After integration, the user can decide separately whether to deploy.

### 6. Bring the other surfaces forward

```powershell
cd C:\Users\Pc\Documents\alfa-trader-worktrees\mobile
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1 -Sync
```

Repeat for `web` and `other-tasks`. Each surface merges the new `origin/main` into its own work branch. Nothing is lost; the task branches keep their own commits.

## Test gate

The gate runs:

```powershell
node --test --test-reporter=tap "tests/*.test.mjs"
```

Current baseline: **1426 tests, 1425 pass, 1 fail.**

The only tolerated failure is:

```text
plain chat and images without a leading pair never enter the trade feed
tests/mentorship-trades.test.mjs
```

Any other failure blocks integration. The gate never hides or rewrites the known failure; it reports `knownFailureOnly: true` in its result.

## Opening OpenCode sessions

OpenCode must be started in one of the three surface folders, not in the control checkout.

Desktop app: **Open project** and choose the exact path. CLI: the bundled CLI accepts a directory argument.

```powershell
# Show branch/head for all three surfaces.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-open.ps1 -Surface list

# Desktop app.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-open.ps1 -Surface web

# Terminal UI.
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-open.ps1 -Surface mobile -Cli
```

Convenience launchers in `C:\Users\Pc\Documents\alfa-trader-worktrees\`:

```text
open-web-cli.cmd
open-mobile-cli.cmd
open-other-tasks-cli.cmd
```

The control checkout is additionally guarded: `%REPO%\.opencode\opencode.json` denies `edit`, `git commit`, `git merge`, `git push`, `git reset`, `git clean`, `git stash`, `git checkout`, and `git worktree` in that project. The guard file is local and untracked; it is listed in `.git/info/exclude` so it does not make `main` dirty. The guard does not affect the three surface worktrees.

## Troubleshooting

| Symptom | Cause | Safe response |
|---|---|---|
| `status: dirty` | Uncommitted/untracked files | Stop and report. Do not stash/reset/clean. |
| `status: read-only` | Opened `main` or an archived branch | Switch to a surface worktree; do not develop there. |
| `status: task-stale` | Task branch does not contain current `origin/main` | Run `alfa-preflight.ps1 -Sync` in the task worktree. |
| `status: task-unpushed` | Local task commit not on `origin` | Normal `git push`, then retry. |
| `status: claim-conflict` | Shared file claimed by another worktree | Wait or coordinate with the owner; never force. |
| `status: main-ahead` | Local `main` has unpushed commits | Inspect manually; do not force push. |
| `status: tests-failed-task` | New test failure on the task branch | Fix the task; `main` was not touched. |
| `status: tests-failed-main` | Merge conflicts with `main` behavior | Staged merge was aborted; inspect and fix in the task branch. |
| `status: merge-conflict` | Text conflict | Merge was aborted; resolve in a `task/*` branch. |

## Rollback

Every integration creates a ref:

```powershell
git show-ref | Select-String 'refs/alpha/integration'
```

If the merged commit must be undone, use a normal revert or create a new commit that restores the old tree. Do not force push `main`. The original pre-merge commit is available from the safety ref and from `refs/backup/20261207/*`.
