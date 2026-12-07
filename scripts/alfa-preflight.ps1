# Alfa Charts task-start freshness check.
#
# Default (read-only): reports whether this worktree contains origin/main.
# -Sync (safe update): when the worktree is clean, merges origin/main into the
# current work branch. It never discards work, never rewrites history and never
# pushes. A conflict aborts the merge and leaves the worktree exactly as it was.
#
# Exit codes:
#   0  up to date, or successfully synced
#   2  configuration / repository error
#   10 fetch failed
#   11 dirty worktree (work preserved, nothing synced)
#   12 read-only branch / detached HEAD (main, feature/*, fix/*, staging/*, ...)
#   13 origin remote mismatch
#   14 merge conflict (merge aborted, work preserved)
#   15 stale: behind origin/main, run again with -Sync

[CmdletBinding()]
param(
    [string]$RepoRoot = '',
    [switch]$Sync,
    [switch]$Json
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'alfa-common.ps1')

$result = [ordered]@{
    status          = 'unknown'
    surface         = 'shared'
    branch          = ''
    worktree        = ''
    head            = ''
    originMain      = ''
    upstream        = ''
    behindMain      = 0
    aheadMain       = 0
    aheadUpstream   = 0
    behindUpstream  = 0
    dirtyFiles      = @()
    synced          = $false
    message         = ''
}

function Complete-AlfaPreflight {
    param([int]$Code)
    $result | Add-Member -NotePropertyName exitCode -NotePropertyValue $Code -Force
    Write-AlfaResult -Result ([pscustomobject]$result) -Json:$Json
    exit $Code
}

try {
    if ([string]::IsNullOrWhiteSpace($RepoRoot)) {
        $RepoRoot = Get-AlfaRepoRoot
    }
    else {
        $RepoRoot = (Resolve-Path $RepoRoot).Path
    }
}
catch {
    $result.status = 'error'
    $result.message = "$($_.Exception.Message)"
    Complete-AlfaPreflight -Code 2
}

$result.worktree = $RepoRoot

# 1. Remote identity.
$remote = Get-AlfaRemoteUrl -Directory $RepoRoot
if ($remote -ne $script:AlfaExpectedRemote) {
    $result.status = 'remote-mismatch'
    $result.message = "origin is '$remote'; expected '$($script:AlfaExpectedRemote)'."
    Complete-AlfaPreflight -Code 13
}

# 2. Fetch so origin/main is current. Without a successful fetch we refuse to
#    declare the worktree fresh.
$fetch = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('fetch', '--prune', 'origin')
if ($fetch.Code -ne 0) {
    $result.status = 'fetch-failed'
    $result.message = 'git fetch --prune origin failed; read-only inspection only.'
    Complete-AlfaPreflight -Code 10
}

$branch = Get-AlfaBranch -Directory $RepoRoot
$result.branch = $branch
$result.surface = Get-AlfaSurface -Branch $branch
$result.head = (Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('rev-parse', 'HEAD')).Output.Trim()
$result.originMain = (Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('rev-parse', 'origin/main')).Output.Trim()
if ([string]::IsNullOrWhiteSpace($result.originMain)) {
    $result.status = 'error'
    $result.message = 'origin/main is missing after fetch.'
    Complete-AlfaPreflight -Code 2
}

# 3. Worktree hygiene. A dirty worktree belongs to another task/session.
$statusResult = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('status', '--porcelain')
$dirty = @($statusResult.Lines | Where-Object { -not [string]::IsNullOrWhiteSpace($_) })
if ($dirty.Count -gt 0) {
    $result.dirtyFiles = $dirty
    $result.status = 'dirty'
    $result.message = 'Uncommitted or untracked files exist. Work is preserved; nothing was synced.'
    Complete-AlfaPreflight -Code 11
}

# 4. Only the three work branches (or short-lived task/* branches) are writable.
$isAllowed = ($script:AlfaWorkBranches -contains $branch) -or ($branch -like 'task/*')
if (-not $isAllowed) {
    $result.status = 'read-only'
    $result.message = "Branch '$branch' is read-only for agents. Use work/web, work/mobile, work/other-tasks or task/*."
    Complete-AlfaPreflight -Code 12
}

# 5. Compare with origin/main and with the branch upstream.
$countMain = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('rev-list', '--left-right', '--count', 'HEAD...origin/main')
$parts = @($countMain.Output -split '\s+' | Where-Object { $_ -ne '' })
if ($countMain.Code -eq 0 -and $parts.Count -ge 2) {
    $result.aheadMain = [int]$parts[0]
    $result.behindMain = [int]$parts[1]
}

$upstreamResult = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}')
if ($upstreamResult.Code -eq 0 -and -not [string]::IsNullOrWhiteSpace($upstreamResult.Output)) {
    $result.upstream = $upstreamResult.Output.Trim()
    $countUpstream = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('rev-list', '--left-right', '--count', 'HEAD...@{u}')
    $uparts = @($countUpstream.Output -split '\s+' | Where-Object { $_ -ne '' })
    if ($countUpstream.Code -eq 0 -and $uparts.Count -ge 2) {
        $result.aheadUpstream = [int]$uparts[0]
        $result.behindUpstream = [int]$uparts[1]
    }
}

if ($result.behindMain -eq 0) {
    $result.status = 'ok'
    $result.message = 'Worktree contains the latest origin/main.'
    Complete-AlfaPreflight -Code 0
}

if (-not $Sync) {
    $result.status = 'stale'
    $result.message = "Behind origin/main by $($result.behindMain) commit(s). Re-run with -Sync while the worktree is clean."
    Complete-AlfaPreflight -Code 15
}

# 6. Safe sync. The merge is the only write. On conflict it is aborted so the
#    clean pre-sync state is restored.
if ($result.aheadMain -eq 0) {
    $mergeArgs = @('merge', '--ff-only', 'origin/main')
}
else {
    $mergeArgs = @('merge', '--no-edit', 'origin/main')
}
$merge = Invoke-AlfaGit -Directory $RepoRoot -GitArgs $mergeArgs
if ($merge.Code -ne 0) {
    $abort = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('merge', '--abort')
    $result.status = 'sync-conflict'
    $result.synced = $false
    $result.message = 'Merging origin/main conflicted; merge aborted and the clean worktree was preserved. Resolve manually in a dedicated task branch.'
    if ($abort.Code -ne 0) {
        $result.message += ' Warning: git merge --abort also reported an error; inspect git status before continuing.'
    }
    Complete-AlfaPreflight -Code 14
}

$result.synced = $true
$result.head = (Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('rev-parse', 'HEAD')).Output.Trim()
$countAfter = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('rev-list', '--left-right', '--count', 'HEAD...origin/main')
$afterParts = @($countAfter.Output -split '\s+' | Where-Object { $_ -ne '' })
if ($countAfter.Code -eq 0 -and $afterParts.Count -ge 2) {
    $result.aheadMain = [int]$afterParts[0]
    $result.behindMain = [int]$afterParts[1]
}
$upstreamAfter = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('rev-parse', '--abbrev-ref', '--symbolic-full-name', '@{u}')
if ($upstreamAfter.Code -eq 0 -and -not [string]::IsNullOrWhiteSpace($upstreamAfter.Output)) {
    $result.upstream = $upstreamAfter.Output.Trim()
    $countUpstreamAfter = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('rev-list', '--left-right', '--count', 'HEAD...@{u}')
    $upartsAfter = @($countUpstreamAfter.Output -split '\s+' | Where-Object { $_ -ne '' })
    if ($countUpstreamAfter.Code -eq 0 -and $upartsAfter.Count -ge 2) {
        $result.aheadUpstream = [int]$upartsAfter[0]
        $result.behindUpstream = [int]$upartsAfter[1]
    }
}
$result.status = 'synced'
$result.message = 'Merged origin/main into the work branch without rewriting history.'
if ($result.aheadUpstream -gt 0) {
    $result.message += " $($result.aheadUpstream) local commit(s) are not pushed yet; run a normal git push before integrating."
}
Complete-AlfaPreflight -Code 0
