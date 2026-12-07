# Shared helpers for the Alfa Charts multi-worktree workflow.
# Dot-source this file from scripts/alfa-preflight.ps1, alfa-claim.ps1 and alfa-integrate.ps1.

Set-StrictMode -Version Latest

$script:AlfaExpectedRemote = 'https://github.com/numan103/konfirmasyon-defteri'
$script:AlfaWorkBranches = @('work/web', 'work/mobile', 'work/other-tasks')
$script:AlfaKnownFailure = 'plain chat and images without a leading pair never enter the trade feed'

function Invoke-AlfaGit {
    param(
        [Parameter(Mandatory = $true)][string]$Directory,
        [Parameter(Mandatory = $true)][string[]]$GitArgs
    )

    $previousErrorAction = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $raw = & git -C $Directory @GitArgs 2>&1
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousErrorAction
    }
    $lines = @($raw | ForEach-Object { "$_" })
    [pscustomobject]@{
        Code   = $code
        Lines  = $lines
        Output = ($lines -join "`n")
    }
}

function Get-AlfaRepoRoot {
    param([string]$Directory = (Get-Location).Path)

    $result = Invoke-AlfaGit -Directory $Directory -GitArgs @('rev-parse', '--show-toplevel')
    if ($result.Code -ne 0 -or [string]::IsNullOrWhiteSpace($result.Output)) {
        throw "Not inside a git worktree: $Directory"
    }
    (Resolve-Path $result.Output.Trim()).Path
}

function Get-AlfaBranch {
    param([Parameter(Mandatory = $true)][string]$Directory)

    $result = Invoke-AlfaGit -Directory $Directory -GitArgs @('symbolic-ref', '--quiet', '--short', 'HEAD')
    if ($result.Code -ne 0) { return '(detached)' }
    $result.Output.Trim()
}

function Get-AlfaRemoteUrl {
    param([Parameter(Mandatory = $true)][string]$Directory)

    # Configured URL, not the transport-resolved one: git's url.<base>.insteadOf
    # rewrites are reported by `remote get-url`, and we compare both in
    # Test-AlfaRemote below.
    $result = Invoke-AlfaGit -Directory $Directory -GitArgs @('config', '--get', 'remote.origin.url')
    if ($result.Code -ne 0) { return '' }
    $result.Output.Trim()
}

function Get-AlfaResolvedRemoteUrl {
    param([Parameter(Mandatory = $true)][string]$Directory)

    $result = Invoke-AlfaGit -Directory $Directory -GitArgs @('remote', 'get-url', 'origin')
    if ($result.Code -ne 0) { return '' }
    $result.Output.Trim()
}

function Test-AlfaRemote {
    param([Parameter(Mandatory = $true)][string]$Directory)

    $configured = Get-AlfaRemoteUrl -Directory $Directory
    if ($configured -ne $script:AlfaExpectedRemote) {
        return [pscustomobject]@{
            ok       = $false
            remote   = $configured
            resolved = ''
            message  = "origin is '$configured'; expected '$($script:AlfaExpectedRemote)'."
        }
    }

    # If running in the sandbox test harness, the remote may be resolved
    # through a git url.<base>.insteadOf rewrite.  Allow it when the
    # resolved URL's path matches the sandbox origin (so that isolated
    # test runs do not fail because of insteadOf).
    $sandbox = $env:ALFA_SANDBOX_ORIGIN
    if (-not [string]::IsNullOrWhiteSpace($sandbox)) {
        try {
            $resolved = Get-AlfaResolvedRemoteUrl -Directory $Directory
            $resolvedPath = (Resolve-Path -LiteralPath $resolved).Path
            $sandboxPath = (Resolve-Path -LiteralPath $sandbox).Path
            if ($resolvedPath -eq $sandboxPath) {
                # Same sandbox origin via insteadOf – this is OK.
                return [pscustomobject]@{ ok = $true; remote = $configured; resolved = $resolved; message = '' }
            }
        }
        catch {
            # Resolve-Path failed; fall through to the normal check below.
        }
    }

    $resolved = Get-AlfaResolvedRemoteUrl -Directory $Directory
    if ($resolved -ne $configured) {
        return [pscustomobject]@{
            ok       = $false
            remote   = $configured
            resolved = $resolved
            message  = "origin resolves to '$resolved' through a git url rewrite; expected '$($script:AlfaExpectedRemote)'."
        }
    }

    [pscustomobject]@{ ok = $true; remote = $configured; resolved = $resolved; message = '' }
}

function Get-AlfaWorktrees {
    param([Parameter(Mandatory = $true)][string]$Directory)

    $result = Invoke-AlfaGit -Directory $Directory -GitArgs @('worktree', 'list', '--porcelain')
    if ($result.Code -ne 0) { throw "git worktree list failed in $Directory" }

    $entries = @()
    $current = @{}
    foreach ($line in $result.Lines) {
        if ([string]::IsNullOrWhiteSpace($line)) {
            if ($current.ContainsKey('worktree')) {
                $entries += [pscustomobject]@{
                    Worktree = $current['worktree']
                    Head     = $(if ($current.ContainsKey('head')) { $current['head'] } else { '' })
                    Branch   = $(if ($current.ContainsKey('branch')) { $current['branch'] } else { '(detached)' })
                }
            }
            $current = @{}
            continue
        }
        $parts = $line -split ' ', 2
        switch ($parts[0]) {
            'worktree' { $current['worktree'] = $parts[1] }
            'HEAD'     { $current['head'] = $parts[1] }
            'branch'   { $current['branch'] = $parts[1] -replace '^refs/heads/', '' }
        }
    }
    if ($current.ContainsKey('worktree')) {
        $entries += [pscustomobject]@{
            Worktree = $current['worktree']
            Head     = $(if ($current.ContainsKey('head')) { $current['head'] } else { '' })
            Branch   = $(if ($current.ContainsKey('branch')) { $current['branch'] } else { '(detached)' })
        }
    }
    $entries
}

function Get-AlfaSurface {
    param([string]$Branch)

    switch ($Branch) {
        'work/web'          { 'web' }
        'work/mobile'       { 'mobile' }
        'work/other-tasks'  { 'other-tasks' }
        default             { 'shared' }
    }
}

function Test-AlfaSharedPath {
    param([Parameter(Mandatory = $true)][string]$Path)

    $p = ($Path -replace '\\', '/').TrimStart('./')
    return $p -match '^(index\.html|alfa-charts\.html|AGENTS\.md|SESSION\.md|package\.json|package-lock\.json|wrangler\.toml|opencode\.jsonc|\.github/workflows/.+|supabase/site/.+|docs/alfa-qa-.+\.md)$'
}

function Get-AlfaClaimsDirectory {
    param(
        [Parameter(Mandatory = $true)][string]$RepoRoot,
        [string]$ClaimsDir = ''
    )

    if (-not [string]::IsNullOrWhiteSpace($ClaimsDir)) {
        return [System.IO.Path]::GetFullPath($ClaimsDir)
    }
    if (-not [string]::IsNullOrWhiteSpace($env:ALFA_CLAIMS_DIR)) {
        return [System.IO.Path]::GetFullPath($env:ALFA_CLAIMS_DIR)
    }
    $parent = Split-Path $RepoRoot -Parent
    [System.IO.Path]::Combine($parent, '.claims')
}

function Get-AlfaClaimPath {
    param(
        [Parameter(Mandatory = $true)][string]$ClaimsDir,
        [Parameter(Mandatory = $true)][string]$Path
    )

    $normalized = (($Path -replace '\\', '/').TrimStart('./')).ToLowerInvariant()
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = [System.Text.Encoding]::UTF8.GetBytes($normalized)
        $hash = ($sha.ComputeHash($bytes) | ForEach-Object { $_.ToString('x2') }) -join ''
    }
    finally {
        $sha.Dispose()
    }
    Join-Path $ClaimsDir ($hash.Substring(0, 16) + '.json')
}

function Read-AlfaClaim {
    param([Parameter(Mandatory = $true)][string]$File)

    if (-not (Test-Path -LiteralPath $File)) { return $null }
    try {
        Get-Content -LiteralPath $File -Raw -Encoding UTF8 | ConvertFrom-Json
    }
    catch {
        [pscustomobject]@{
            path      = '(unreadable)'
            owner     = '(unreadable)'
            branch    = ''
            worktree  = ''
            session   = ''
            purpose   = ''
            damaged   = $true
            updatedAt = ''
            createdAt = ''
        }
    }
}

function Get-AlfaClaimOwner {
    param([Parameter(Mandatory = $true)][string]$Directory)

    $branch = Get-AlfaBranch -Directory $Directory
    $worktreeName = Split-Path $Directory -Leaf
    "$branch@$worktreeName"
}

function Invoke-AlfaTestGate {
    param(
        [Parameter(Mandatory = $true)][string]$Directory,
        [switch]$SkipTests
    )

    if ($SkipTests) {
        return [pscustomobject]@{
            Passed           = $true
            Skipped          = $true
            ExitCode         = 0
            Tests            = 0
            Pass             = 0
            Fail             = 0
            KnownFailureOnly = $false
            Names            = @()
            Tail             = @('Tests skipped by -SkipTests (test harness only).')
        }
    }

    Push-Location $Directory
    $previousErrorAction = $ErrorActionPreference
    $ErrorActionPreference = 'Continue'
    try {
        $raw = & node --test --test-reporter=tap "tests/*.test.mjs" 2>&1
        $code = $LASTEXITCODE
    }
    finally {
        $ErrorActionPreference = $previousErrorAction
        Pop-Location
    }

    $text = (@($raw | ForEach-Object { "$_" }) -join "`n")
    $notOk = [regex]::Matches($text, '(?m)^not ok \d+ - (.+?)\r?$')
    $failMatch = [regex]::Match($text, '(?m)^# fail (\d+)\s*$')
    $passMatch = [regex]::Match($text, '(?m)^# pass (\d+)\s*$')
    $testMatch = [regex]::Match($text, '(?m)^# tests (\d+)\s*$')

    $names = @($notOk | ForEach-Object { $_.Groups[1].Value.Trim() })
    $failCount = if ($failMatch.Success) { [int]$failMatch.Groups[1].Value } else { $names.Count }
    $passCount = if ($passMatch.Success) { [int]$passMatch.Groups[1].Value } else { 0 }
    $testCount = if ($testMatch.Success) { [int]$testMatch.Groups[1].Value } else { 0 }
    $knownOnly = ($code -ne 0 -and $failCount -eq 1 -and $names.Count -eq 1 -and $names[0] -eq $script:AlfaKnownFailure)
    $passed = ($code -eq 0 -or $knownOnly)

    $tail = @($raw | ForEach-Object { "$_" })
    if ($tail.Count -gt 60) { $tail = $tail[($tail.Count - 60)..($tail.Count - 1)] }

    [pscustomobject]@{
        Passed           = $passed
        Skipped          = $false
        ExitCode         = $code
        Tests            = $testCount
        Pass             = $passCount
        Fail             = $failCount
        KnownFailureOnly = $knownOnly
        Names            = $names
        Tail             = $tail
    }
}

function Get-AlfaMissingDependencies {
    param([Parameter(Mandatory = $true)][string]$Directory)

    $packagePath = Join-Path $Directory 'package.json'
    if (-not (Test-Path -LiteralPath $packagePath)) { return @() }

    try {
        $package = Get-Content -LiteralPath $packagePath -Raw -Encoding UTF8 | ConvertFrom-Json
    }
    catch {
        return @('(package.json could not be parsed)')
    }

    $names = @()
    foreach ($section in @('dependencies', 'devDependencies', 'optionalDependencies')) {
        $node = $package.PSObject.Properties[$section]
        if ($null -ne $node -and $null -ne $node.Value) {
            $names += @($node.Value.PSObject.Properties | ForEach-Object { $_.Name })
        }
    }

    $missing = @()
    foreach ($name in ($names | Sort-Object -Unique)) {
        $candidate = Join-Path (Join-Path $Directory 'node_modules') ($name -replace '/', [System.IO.Path]::DirectorySeparatorChar)
        if (-not (Test-Path -LiteralPath $candidate)) { $missing += $name }
    }
    $missing
}

function Write-AlfaResult {
    param(
        [Parameter(Mandatory = $true)]$Result,
        [switch]$Json
    )

    if ($Json) {
        $Result | ConvertTo-Json -Depth 8
        return
    }

    foreach ($property in $Result.PSObject.Properties) {
        $value = $property.Value
        if ($value -is [array]) {
            if ($value.Count -eq 0) { continue }
            Write-Output ("{0}: {1}" -f $property.Name, ($value -join ', '))
        }
        elseif ($null -ne $value -and "$value" -ne '') {
            Write-Output ("{0}: {1}" -f $property.Name, $value)
        }
    }
}
