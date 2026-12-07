# Alfa Charts project rules

This repository is a static production site plus a large browser-test harness. Treat every change as user-facing and verify it before proposing it.

## Mandatory start protocol (blocking)

Run this before you read, edit, test, commit, or deploy anything. If any check fails, **stop and report**; do not continue on stale code.

1. **Verify the remote.**
   ```powershell
   git remote -v
   ```
   `origin` must be `https://github.com/numan103/konfirmasyon-defteri`. Any other remote is a misconfigured checkout.
2. **Fetch and record the starting point.**
   ```powershell
   git fetch --prune origin
   git status -sb
   git log -1 --format='%H %ad %s' --date=iso
   ```
   Never start feature work from an unfetched or unknown commit. If `fetch` fails, read-only inspection may continue; no new feature work.
3. **Check the live base.**
   Open `SESSION.md` and read the **Live base** commit. Then:
   ```powershell
   git merge-base --is-ancestor <live-base> HEAD
   ```
   Exit code `0` means the worktree contains production. Anything else means the worktree is stale: **do not develop here**. Create or switch to a worktree based on the live base instead.
4. **Check the surface and branch.**
   Allowed development branches: `work/web`, `work/mobile`, `work/other-tasks`, or a new short-lived branch explicitly created from the live base. `main`, `web-controls-sprint`, `feature/*`, `fix/*`, `integration/*`, `magazine-*`, `staging/*` and every `refs/backup/*` ref are **read-only**. Do not continue work that was started on them.
5. **Never disturb another session's work.**
   - Work only inside your own worktree. Never edit files through another worktree's path.
   - `git status --porcelain` must be clean before you start. If it is not, another session has uncommitted work: stop and report. Never run `git reset --hard`, `git clean`, `git checkout -- .`, `git stash drop`, or delete a branch to "clean up".
   - Before editing a shared file (`index.html`, `AGENTS.md`, `SESSION.md`, `package.json`, `package-lock.json`, `wrangler.toml`, `.github/workflows/*`, `supabase/site/*`), write your surface name and file list to `.session-claim` at the worktree root. Remove it when the work is committed. If a claim exists for a file, do not touch that file.
6. **Test before you propose, deploy only on approval.**
   - `node --test "tests/*.test.mjs"` is the baseline gate. The known pre-existing failure is documented in `SESSION.md`; do not add new failures.
   - Run the surface-specific QA script from `## QA entrypoints` when the change affects UI.
   - Pushing to `origin` never deploys: Cloudflare Pages has no Git integration. Production changes only through a manual `wrangler pages deploy` after explicit user approval.
   - Never deploy untested code. Report the exact commit, deployment ID, and the previous deployment ID used for rollback.
7. **Forbidden unless the user explicitly asks:** force push, branch deletion, production deploy, rewriting history.

## Non-negotiable rules

1. **Anonymous only.** Never use real user accounts, real order data, production writes, or credentials in tests.
2. **Release actions are permitted.** The user granted all tool permissions, including `git push`, merge, and `wrangler pages deploy`. Do not release as part of a routine QA loop unless the task requires it, and always report the exact target, commit, and rollback deployment.
3. **Test first.** For every bug found, add or update a deterministic regression test before changing product code.
4. **One surface at a time.** Web work owns desktop/tablet behavior; mobile work owns phone/landscape/touch behavior. If a fix touches shared code, call it out in the report instead of silently changing the other surface.
5. **Use isolated worktrees** for parallel web/mobile agents. Never edit the same file from two agent sessions at once.
6. **Assert state, not screenshots alone.** Screenshots are evidence; DOM/state assertions are the contract.
7. **Keep release-readiness status honest.** `docs/alfa-charts-release-readiness.md` stays `BLOCKED / NO-GO` unless the user explicitly changes that gate.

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
