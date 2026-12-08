# Alfa Charts project rules

This repository is a static production site plus a large browser-test harness. Treat every change as user-facing and verify it before proposing it.

## Mandatory start protocol (blocking)

Run this before you read, edit, test, commit, or deploy anything. If any check fails, **stop and report**; do not continue on stale code.

**The live base is `origin/main`, not a fixed commit hash.** It moves whenever an approved task is integrated. Freshness is a live comparison, never a hard-coded SHA.

1. **Run the freshness gate.**
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1
   ```
   The script verifies that `origin` is `https://github.com/numan103/konfirmasyon-defteri`, fetches `origin`, checks the branch, and compares the worktree with `origin/main`.

   - Exit `0`: the worktree contains the latest `origin/main`; continue.
   - Exit `15` (`stale`, clean tree): run the safe sync, then continue.
     ```powershell
     powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1 -Sync
     ```
     `-Sync` merges `origin/main` into the current work branch without rewriting history. It refuses to run on a dirty tree.
   - Exit `11` (`dirty`): uncommitted work exists. **Preserve it and stop.** Do not stash, reset, clean, or switch branches. Report which session/worktree owns it.
   - Exit `12` (`read-only`): this is `main`, `feature/*`, `fix/*`, `staging/*`, `integration/*`, `magazine-*`, a backup ref, or a detached HEAD. Do not develop here; this worktree is read-only for the single-alfa-trader workspace. All development happens in `other-tasks`.
   - Exit `14` (`sync-conflict`): the merge was aborted and the clean pre-sync state was restored. Stop and resolve in a dedicated `task/*` branch.
   - Any other non-zero exit: stop and report the exact error.
2. **Check the surface and branch.**
   Allowed development branches: `work/web`, `work/mobile`, `work/other-tasks`, or a new short-lived `task/*` branch created from the current `origin/main`. `main` is read-only for agents and is updated only through `scripts/alfa-integrate.ps1`. Everything else is read-only. Do not continue work that was started on a read-only branch.
3. **Claim every shared file before editing it.**
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action acquire -Path index.html,AGENTS.md -Purpose "short task description"
   ```
   Claims live in one shared directory for all linked worktrees: `C:\Users\Pc\Documents\alfa-trader-worktrees\.claims` (override with `ALFA_CLAIMS_DIR`). The first worktree to acquire a path owns it; another worktree's acquire fails. Release after the task is integrated into `main` (or abandoned):
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action release -Path index.html,AGENTS.md
   ```
   Before committing shared files, audit them:
   ```powershell
   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-claim.ps1 -Action audit
   ```
   A per-worktree `.session-claim` file is **not** shared state and is not sufficient by itself. Use the claim script.
4. **Never disturb another session's work.**
   - Work only inside your own worktree. Never edit files through another worktree's path.
   - The worktree must be clean before you start. If it is not, another session has uncommitted work: stop and report.
   - Never run `git reset --hard`, `git clean`, `git checkout -- .`, `git stash drop`, force push, rewrite history, or delete a branch/worktree to "clean up".
5. **Test before you integrate, deploy only on approval.**
   - `node --test "tests/*.test.mjs"` is the baseline gate. The known pre-existing failure is documented in `SESSION.md`; do not add new failures or hide the existing one.
   - Run the surface-specific QA script from `## QA entrypoints` when the change affects UI.
   - A completed task is integrated into `main` only through the controlled workflow:
     ```powershell
     powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/<surface> -DryRun
     powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/<surface> -Approve
     ```
     The script requires a clean task worktree, a pushed task branch, a branch that already contains `origin/main`, valid shared-file claims, and a passing test gate. It stages the merge, tests again, then commits and pushes `main` with a normal (non-force) push. A conflict or failed test aborts the merge. Details: `docs/alfa-workflow.md`.
   - Pushing to `origin` never deploys: Cloudflare Pages has no Git integration. Production changes only through a manual `wrangler pages deploy --branch main` after explicit user approval.
   - Never deploy untested code. Report the exact commit, deployment ID, and the previous deployment ID used for rollback.
6. **Forbidden unless the user explicitly asks:** force push, branch deletion, production deploy, rewriting history.

## Non-negotiable rules

1. **Anonymous only.** Never use real user accounts, real order data, production writes, or credentials in tests.
2. **Release actions are permitted.** The user granted all tool permissions, including `git push`, merge, and `wrangler pages deploy`. Do not release as part of a routine QA loop unless the task requires it, and always report the exact target, commit, and rollback deployment.
3. **Test first.** For every bug found, add or update a deterministic regression test before changing product code.
4. **One surface at a time.** Web work owns desktop/tablet behavior; mobile work owns phone/landscape/touch behavior. If a fix touches shared code, call it out in the report instead of silently changing the other surface.
5. **Use isolated worktrees and shared claims** for parallel web/mobile agents. Never edit the same file from two agent sessions at once; `scripts/alfa-claim.ps1` is the shared lock across worktrees.
6. **Assert state, not screenshots alone.** Screenshots are evidence; DOM/state assertions are the contract.
7. **Keep release-readiness status honest.** `docs/alfa-charts-release-readiness.md` stays `BLOCKED / NO-GO` unless the user explicitly changes that gate.
8. **Freshness is dynamic.** The live base is whatever `origin/main` points to after a successful fetch. Never replace it with a hard-coded SHA.

## QA entrypoints

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-web.ps1 -Url http://127.0.0.1:8787 -Unit
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-mobile.ps1 -Url http://127.0.0.1:8787 -Unit
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-nightly.ps1 -Url http://127.0.0.1:8787
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-qa-smoke.ps1 -Url https://alfa-trader.com
```

Set `ALFA_PLAYWRIGHT` when Playwright is not installed locally. Do not run the production smoke suite automatically; it is opt-in.

Detailed invariants and known traps live in `docs/alfa-qa-invariants.md`. The operating loop is in `docs/alfa-qa-agent-playbook.md`.

## Definition of done

A change is done only when:

- the relevant QA surface passes with no retries,
- unit tests pass when code changed,
- a regression test covers the found bug,
- the final report lists files changed, tests run, and any risk,
- the working tree is left clean of temporary reports (`.qa-reports/` is ignored),
- any push/merge/deploy was reported with target, commit, and rollback.
