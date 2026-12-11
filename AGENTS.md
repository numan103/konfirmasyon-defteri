# Alfa Trader — Project Rules

## 1. Workspace

- All development takes place in the existing `other-tasks` workspace on `work/other-tasks`.
- Do not create additional worktrees, branches, agents or workspaces unless explicitly requested.
- The current integration base is `origin/main`, never a hard-coded commit.
- Preserve all existing user changes and working features.

## 2. Development and preflight

Run the existing freshness check at the beginning of a development task:

`powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-preflight.ps1`

Interpret the result as follows:

- Exit 0: Continue normally.
- Exit 11 (dirty): Inspect git status and targeted diffs. Preserve existing changes. Reading, editing, local testing and safe commits are permitted. Continue the existing task when changes are related.
- Exit 15 (stale): Inspect the situation. Synchronize safely only when the working tree is clean.
- Exit 12 (read-only): Do not edit product code outside the designated development workspace.
- Exit 14 (conflict): Preserve all work and investigate the conflict safely.

A dirty working tree is NOT a reason to stop development.

Preflight restrictions on syncing, integration and production deployment remain enforced. Do not bypass these restrictions.

If existing changes are unrelated or their ownership is uncertain, preserve them and avoid modifying or committing them without clarification.

Never use destructive Git commands, hard reset, git clean, force push or history rewriting.

## 3. File ownership

- Use existing shared-file claims when required by the integration workflow.
- Do not overwrite another active session's work.
- Claim conflicts must be investigated and safely resolved, not repeatedly reported without investigation.
- Release claims after successful integration or task abandonment.

## 4. Token efficiency

- Search for relevant functions before reading files.
- Never read the entire index.html unless genuinely necessary.
- Read only relevant line ranges and code blocks.
- Avoid scanning node_modules, backups, archives and old worktrees.
- Avoid reading unchanged files repeatedly.
- Do not scan the entire repository after context compaction.
- Use targeted tests during development and full regression tests before integration.
- Filter large command outputs.
- Avoid unnecessary subagents, lengthy plans and repetitive reports.
- Keep final reports concise.

## 5. Task execution

- Focus on the user's actual requested outcome.
- Complete related steps without stopping after each intermediate action.
- Investigate and resolve ordinary technical blockers safely.
- Do not claim success without executing and verifying the action.
- Distinguish code review from actual browser testing.
- Report genuine unresolved blockers with exact error messages.
- Never expose credentials, tokens or private user data.

Existing API calls and authorized service operations that do not require code changes may proceed independently of Git cleanliness.

For authorized Telegram deliveries, use the existing bot infrastructure. Verify the target, current logic and delivery result. Prevent duplicate messages. Do not create another bot.

## 6. Testing

- Preserve existing tests and security controls.
- Add regression coverage for confirmed bugs.
- Run relevant tests during development.
- Run the full baseline test suite before integration:

`node --test "tests/*.test.mjs"`

- Document known pre-existing failures separately.
- Use anonymous or synthetic accounts and data for tests.
- Never place real orders, execute payments or perform unauthorized production writes during testing.
- For UI changes, verify actual browser behavior on desktop and mobile.
- Use screenshots and DOM/state assertions.

Existing QA entrypoints:

- scripts/alfa-qa-web.ps1
- scripts/alfa-qa-mobile.ps1
- scripts/alfa-qa-nightly.ps1
- scripts/alfa-qa-smoke.ps1

Production smoke tests are opt-in.

## 7. Preview and production

- UI changes must be published to a separate preview for user review.
- Never deploy to production without explicit user approval.
- Preserve the existing main integration workflow:

`powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/other-tasks -DryRun`

`powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-integrate.ps1 -TaskBranch work/other-tasks -Approve`

- Integration requires a clean, tested and pushed task branch with valid claims.
- Use npx.cmd instead of npx.ps1 on Windows when execution policy blocks scripts.
- Preview deployments use the work/other-tasks branch.
- Production deployments use the main branch.
- Verify that approved preview files match production files.
- Preserve a known working rollback deployment.
- After deployment, verify actual live behavior.
- Do not change the release-readiness gate without explicit user approval.

## 8. Definition of done

The requested task is implemented and verified.

Report only:
- What changed.
- Tests and verification results.
- Commit and deployment details, if applicable.
- Remaining risks or blockers.

Do not start unrelated improvements.

The goal is a reliable, efficient development workflow, not additional workflow architecture.