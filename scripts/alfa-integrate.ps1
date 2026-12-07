# Controlled integration of a tested task branch into main.
#
# Safety properties:
#   * task worktree must be clean and pushed to origin,
#   * task branch must already contain origin/main (run alfa-preflight.ps1 -Sync),
#   * shared-file claims must belong to the task worktree,
#   * the task branch must pass the test gate,
#   * main worktree must be clean and must not have unpushed commits,
#   * the merge is staged with --no-commit, tested again, and only then committed,
#   * a conflict or failed test aborts the merge and preserves the pre-merge state,
#   * no force push and no production deploy.
#
# Exit codes: 0 success/nothing to do, 1 gate failure, 2 usage/approval missing, 3 state error, 4 push failed.

[CmdletBinding()]
param(
    [string]$TaskBranch = '',
    [string]$RepoRoot = '',
    [string]$ClaimsDir = '',
    [switch]$DryRun,
    [switch]$Approve,
    [switch]$NoPush,
    [switch]$SkipTests,
    [switch]$SkipClaimAudit,
    [switch]$Json
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'alfa-common.ps1')

$result = [ordered]@{
    status          = 'unknown'
    taskBranch      = ''
    taskCommit      = ''
    taskWorktree    = ''
    mainWorktree    = ''
    mainBefore      = ''
    mainAfter       = ''
    safetyRef       = ''
    testsTask       = $null
    testsMain       = $null
    claimFailures   = @()
    merged          = $false
    pushed          = $false
    dryRun          = [bool]$DryRun
    message         = ''
}

function Complete-AlfaIntegrate {
    param([int]$Code)
    $result | Add-Member -NotePropertyName exitCode -NotePropertyValue $Code -Force
    if ($Json) { [pscustomobject]$result | ConvertTo-Json -Depth 8 }
    else {
        foreach ($property in $result.GetEnumerator()) {
            $value = $property.Value
            if ($value -is [array]) {
                if ($value.Count -eq 0) { continue }
                Write-Output ("{0}: {1}" -f $property.Key, ($value -join ', '))
            }
            elseif ($null -ne $value -and "$value" -ne '' -and "$value" -ne 'False') {
                Write-Output ("{0}: {1}" -f $property.Key, $value)
            }
        }
    }
    exit $Code
}

try {
    if ([string]::IsNullOrWhiteSpace($RepoRoot)) { $RepoRoot = Get-AlfaRepoRoot }
    else { $RepoRoot = (Resolve-Path $RepoRoot).Path }
}
catch {
    $result.status = 'error'
    $result.message = "$($_.Exception.Message)"
    Complete-AlfaIntegrate -Code 3
}

if ([string]::IsNullOrWhiteSpace($TaskBranch)) { $TaskBranch = Get-AlfaBranch -Directory $RepoRoot }
$result.taskBranch = $TaskBranch

if ($TaskBranch -eq 'main' -or $TaskBranch -notmatch '^(work/(web|mobile|other-tasks)|task/.+)$') {
    $result.status = 'rejected'
    $result.message = "Task branch '$TaskBranch' is not an allowed integration source. Use work/* or task/*."
    Complete-AlfaIntegrate -Code 2
}

$remote = Get-AlfaRemoteUrl -Directory $RepoRoot
if ($remote -ne $script:AlfaExpectedRemote) {
    $result.status = 'remote-mismatch'
    $result.message = "origin is '$remote'; expected '$($script:AlfaExpectedRemote)'."
    Complete-AlfaIntegrate -Code 3
}

$fetch = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('fetch', '--prune', 'origin')
if ($fetch.Code -ne 0) {
    $result.status = 'fetch-failed'
    $result.message = 'git fetch --prune origin failed.'
    Complete-AlfaIntegrate -Code 3
}

$worktrees = Get-AlfaWorktrees -Directory $RepoRoot
$taskWt = $worktrees | Where-Object { $_.Branch -eq $TaskBranch } | Select-Object -First 1
if ($null -eq $taskWt) {
    $result.status = 'task-worktree-missing'
    $result.message = "Branch '$TaskBranch' is not checked out in any worktree. Check it out first."
    Complete-AlfaIntegrate -Code 3
}
$result.taskWorktree = $taskWt.Worktree

$taskStatus = Invoke-AlfaGit -Directory $taskWt.Worktree -GitArgs @('status', '--porcelain')
$taskDirty = @($taskStatus.Lines | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
if ($taskDirty.Count -gt 0) {
    $result.status = 'task-dirty'
    $result.message = 'Task worktree has uncommitted files; commit or preserve them first.'
    $result.claimFailures = $taskDirty
    Complete-AlfaIntegrate -Code 3
}

$taskSha = (Invoke-AlfaGit -Directory $taskWt.Worktree -GitArgs @('rev-parse', 'HEAD')).Output.Trim()
$result.taskCommit = $taskSha

$missingTaskDeps = @(Get-AlfaMissingDependencies -Directory $taskWt.Worktree)
if ($missingTaskDeps.Count -gt 0) {
    $result.status = 'task-dependencies-missing'
    $result.message = "Task worktree is missing node_modules packages: $($missingTaskDeps -join ', '). Run 'npm.cmd install' in $($taskWt.Worktree) and retry."
    Complete-AlfaIntegrate -Code 3
}

$containsMain = Invoke-AlfaGit -Directory $taskWt.Worktree -GitArgs @('merge-base', '--is-ancestor', 'origin/main', $TaskBranch)
if ($containsMain.Code -ne 0) {
    $result.status = 'task-stale'
    $result.message = 'Task branch does not contain origin/main. Run scripts/alfa-preflight.ps1 -Sync in that worktree first.'
    Complete-AlfaIntegrate -Code 3
}

$remoteTaskResult = Invoke-AlfaGit -Directory $taskWt.Worktree -GitArgs @('rev-parse', "origin/$TaskBranch")
if ($remoteTaskResult.Code -ne 0 -or $remoteTaskResult.Output.Trim() -ne $taskSha) {
    $result.status = 'task-unpushed'
    $result.message = "Task branch is not pushed to origin/$TaskBranch at $taskSha. Push it first with a normal (non-force) push."
    Complete-AlfaIntegrate -Code 3
}

# Shared-file ownership gate.
$claimFailures = @()
if (-not $SkipClaimAudit) {
    $claimsDirResolved = Get-AlfaClaimsDirectory -RepoRoot $RepoRoot -ClaimsDir $ClaimsDir
    $taskOwner = Get-AlfaClaimOwner -Directory $taskWt.Worktree
    $taskSession = if ($env:OPENCODE_SESSION_ID) { $env:OPENCODE_SESSION_ID } else { 'unknown' }
    $diffResult = Invoke-AlfaGit -Directory $taskWt.Worktree -GitArgs @('diff', '--name-only', "origin/main...$TaskBranch")
    foreach ($changed in @($diffResult.Lines | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })) {
        if (-not (Test-AlfaSharedPath -Path $changed)) { continue }
        $claimFile = Get-AlfaClaimPath -ClaimsDir $claimsDirResolved -Path $changed
        $claim = Read-AlfaClaim -File $claimFile
        if ($null -eq $claim) {
            $claimFailures += [pscustomobject]@{ path = $changed; reason = 'no claim' }
            continue
        }
        $sameOwner = ($claim.owner -eq $taskOwner)
        $sameSession = ($taskSession -ne 'unknown' -and $claim.session -eq $taskSession)
        if (-not ($sameOwner -or $sameSession)) {
            $claimFailures += [pscustomobject]@{ path = $changed; reason = "held by $($claim.owner)" }
        }
    }
}
$result.claimFailures = @($claimFailures)
if ($claimFailures.Count -gt 0) {
    $result.status = 'claim-conflict'
    $result.message = 'Shared files changed by the task are not owned by the task worktree. Resolve claims first.'
    Complete-AlfaIntegrate -Code 3
}

$testsTask = Invoke-AlfaTestGate -Directory $taskWt.Worktree -SkipTests:$SkipTests
$result.testsTask = [pscustomobject]@{
    passed = $testsTask.Passed
    skipped = $testsTask.Skipped
    tests = $testsTask.Tests
    pass = $testsTask.Pass
    fail = $testsTask.Fail
    knownFailureOnly = $testsTask.KnownFailureOnly
    failures = @($testsTask.Names)
}
if (-not $testsTask.Passed) {
    $result.status = 'tests-failed-task'
    $result.message = 'Task branch failed the test gate; main was not touched.'
    Complete-AlfaIntegrate -Code 1
}

$mainWt = $worktrees | Where-Object { $_.Branch -eq 'main' } | Select-Object -First 1
if ($null -eq $mainWt) {
    $result.status = 'main-worktree-missing'
    $result.message = 'No worktree has main checked out.'
    Complete-AlfaIntegrate -Code 3
}
$result.mainWorktree = $mainWt.Worktree

$missingMainDeps = @(Get-AlfaMissingDependencies -Directory $mainWt.Worktree)
if ($missingMainDeps.Count -gt 0) {
    $result.status = 'main-dependencies-missing'
    $result.message = "main worktree is missing node_modules packages: $($missingMainDeps -join ', '). Run 'npm.cmd install' in $($mainWt.Worktree), restore package-lock.json, and retry."
    Complete-AlfaIntegrate -Code 3
}

$mainStatus = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('status', '--porcelain')
$mainDirty = @($mainStatus.Lines | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
if ($mainDirty.Count -gt 0) {
    $result.status = 'main-dirty'
    $result.message = 'main worktree is not clean; integration is refused.'
    $result.claimFailures = $mainDirty
    Complete-AlfaIntegrate -Code 3
}

$mainSha = (Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('rev-parse', 'main')).Output.Trim()
$result.mainBefore = $mainSha
$originMainSha = (Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('rev-parse', 'origin/main')).Output.Trim()
$mainIsAncestor = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('merge-base', '--is-ancestor', $mainSha, $originMainSha)
if ($mainIsAncestor.Code -ne 0) {
    $result.status = 'main-ahead'
    $result.message = 'Local main has commits that are not on origin/main. Refusing to rewrite or force push.'
    Complete-AlfaIntegrate -Code 3
}
if ($mainSha -ne $originMainSha) {
    $ffMain = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('merge', '--ff-only', 'origin/main')
    if ($ffMain.Code -ne 0) {
        $result.status = 'main-ff-failed'
        $result.message = 'main could not fast-forward to origin/main.'
        Complete-AlfaIntegrate -Code 3
    }
    $mainSha = (Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('rev-parse', 'main')).Output.Trim()
    $result.mainBefore = $mainSha
}

$alreadyIntegrated = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('merge-base', '--is-ancestor', $TaskBranch, 'main')
if ($alreadyIntegrated.Code -eq 0) {
    $result.status = 'nothing-to-do'
    $result.mainAfter = $mainSha
    $result.message = "Task branch $TaskBranch is already contained in main."
    Complete-AlfaIntegrate -Code 0
}

if ($DryRun) {
    $result.status = 'dry-run'
    $result.message = "Plan is valid. main $mainSha would receive $TaskBranch $taskSha. Re-run with -Approve to merge and push."
    Complete-AlfaIntegrate -Code 0
}

if (-not $Approve) {
    $result.status = 'approval-required'
    $result.message = "Dry run passed. Re-run with -Approve to merge $TaskBranch into main and push (production is not deployed)."
    Complete-AlfaIntegrate -Code 2
}

$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
$slug = ($TaskBranch -replace '[^A-Za-z0-9]+', '-').Trim('-')
$safetyRef = "refs/alpha/integration/$stamp-$slug"
$safety = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('update-ref', $safetyRef, $mainSha)
if ($safety.Code -ne 0) {
    $result.status = 'safety-ref-failed'
    $result.message = "Could not create rollback ref $safetyRef."
    Complete-AlfaIntegrate -Code 3
}
$result.safetyRef = $safetyRef

$merge = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('merge', '--no-commit', '--no-ff', $TaskBranch)
if ($merge.Code -ne 0) {
    $abort = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('merge', '--abort')
    $result.status = 'merge-conflict'
    $result.message = "Merge conflicted; aborted. Rollback ref remains at $safetyRef."
    if ($abort.Code -ne 0) { $result.message += ' Warning: git merge --abort reported an error; inspect main manually.' }
    Complete-AlfaIntegrate -Code 1
}

$testsMain = Invoke-AlfaTestGate -Directory $mainWt.Worktree -SkipTests:$SkipTests
$result.testsMain = [pscustomobject]@{
    passed = $testsMain.Passed
    skipped = $testsMain.Skipped
    tests = $testsMain.Tests
    pass = $testsMain.Pass
    fail = $testsMain.Fail
    knownFailureOnly = $testsMain.KnownFailureOnly
    failures = @($testsMain.Names)
}
if (-not $testsMain.Passed) {
    $abort = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('merge', '--abort')
    $result.status = 'tests-failed-main'
    $result.message = "Staged merge failed the test gate and was aborted; main was not changed. Rollback ref: $safetyRef."
    if ($abort.Code -ne 0) { $result.message += ' Warning: git merge --abort reported an error; inspect main manually.' }
    Complete-AlfaIntegrate -Code 1
}

$commit = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('commit', '-m', "merge: integrate $TaskBranch ($($taskSha.Substring(0, 7)))")
if ($commit.Code -ne 0) {
    $abort = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('merge', '--abort')
    $result.status = 'commit-failed'
    $result.message = 'Merge commit failed; attempted to abort the staged merge.'
    if ($abort.Code -ne 0) { $result.message += ' Warning: inspect main manually.' }
    Complete-AlfaIntegrate -Code 3
}

$newMainSha = (Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('rev-parse', 'HEAD')).Output.Trim()
$result.mainAfter = $newMainSha
$result.merged = $true

if (-not $NoPush) {
    $push = Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('push', 'origin', 'main')
    if ($push.Code -ne 0) {
        $result.status = 'push-failed'
        $result.message = "main was committed locally at $newMainSha but the normal push failed. Retry: git -C `"$($mainWt.Worktree)`" push origin main"
        Complete-AlfaIntegrate -Code 4
    }
    $remoteAfter = (Invoke-AlfaGit -Directory $mainWt.Worktree -GitArgs @('rev-parse', 'origin/main')).Output.Trim()
    if ($remoteAfter -ne $newMainSha) {
        $result.status = 'push-verify-failed'
        $result.message = "origin/main is $remoteAfter after push; expected $newMainSha."
        Complete-AlfaIntegrate -Code 4
    }
    $result.pushed = $true
}

$result.status = 'integrated'
$result.message = "Integrated $TaskBranch into main. Production was not deployed (Cloudflare has no Git integration)."
Complete-AlfaIntegrate -Code 0
