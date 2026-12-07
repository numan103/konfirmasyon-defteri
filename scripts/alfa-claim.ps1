# Cross-worktree shared-file ownership.
#
# All linked worktrees of this repository share one claims directory:
#   C:\Users\Pc\Documents\alfa-trader-worktrees\.claims
# (override with ALFA_CLAIMS_DIR or -ClaimsDir).
#
# A claim is an atomic JSON file keyed by the repository-relative path. The
# first worktree to acquire it owns it until it releases it. This is shared
# state, unlike a per-worktree .session-claim file.
#
# Exit codes: 0 success, 1 ownership/permission failure, 2 usage error.

[CmdletBinding()]
param(
    [ValidateSet('acquire', 'release', 'release-all', 'list', 'audit')]
    [string]$Action = 'list',
    [string[]]$Path = @(),
    [string]$Purpose = '',
    [string]$Owner = '',
    [string]$Session = '',
    [string]$ClaimsDir = '',
    [string]$RepoRoot = '',
    [switch]$Force,
    [switch]$Json
)

$ErrorActionPreference = 'Stop'
. (Join-Path $PSScriptRoot 'alfa-common.ps1')

# -File argument passing keeps "a,b" as one token on Windows PowerShell.
# Normalize repeated/comma-separated values so both call styles work.
$Path = @($Path | ForEach-Object { $_ -split ',' } | ForEach-Object { $_.Trim() } | Where-Object { $_ -ne '' })

function Write-AlfaClaimOutput {
    param($Value, [int]$Code)
    if ($Json) {
        $Value | ConvertTo-Json -Depth 8
    }
    else {
        if ($Value -is [array]) {
            if ($Value.Count -eq 0) { Write-Output 'No claims.' }
            else { $Value | Format-Table -AutoSize | Out-String | Write-Output }
        }
        elseif ($Value -is [string]) { Write-Output $Value }
        else {
            foreach ($property in $Value.PSObject.Properties) {
                if ($null -ne $property.Value -and "$($property.Value)" -ne '') {
                    if ($property.Value -is [array]) {
                        $items = @($property.Value | ForEach-Object {
                            if ($_ -is [pscustomobject] -and $_.PSObject.Properties['error']) { "$($_.path): $($_.error)" }
                            elseif ($_ -is [pscustomobject] -and $_.PSObject.Properties['reason']) { "$($_.path): $($_.reason)" }
                            elseif ($_ -is [pscustomobject] -and $_.PSObject.Properties['path']) { $_.path }
                            else { "$_" }
                        })
                        if ($items.Count -gt 0) {
                            Write-Output ("{0}: {1}" -f $property.Name, ($items -join ', '))
                        }
                    }
                    else {
                        Write-Output ("{0}: {1}" -f $property.Name, $property.Value)
                    }
                }
            }
        }
    }
    exit $Code
}

function ConvertTo-AlfaClaimPath {
    param([string]$Value)
    if ([System.IO.Path]::IsPathRooted($Value)) {
        throw "Claim paths must be repository-relative, not absolute: $Value"
    }
    $normalized = ($Value -replace '\\', '/').TrimStart('./')
    if ([string]::IsNullOrWhiteSpace($normalized) -or $normalized -match '(^|/)\.\.(/|$)') {
        throw "Invalid claim path: $Value"
    }
    $normalized
}

function New-AlfaClaimObject {
    param(
        [string]$RepositoryPath,
        [string]$ClaimOwner,
        [string]$ClaimSession,
        [string]$ClaimPurpose,
        [string]$CreatedAt,
        $Directory
    )
    [ordered]@{
        path      = $RepositoryPath
        owner     = $ClaimOwner
        branch    = Get-AlfaBranch -Directory $Directory
        worktree  = $Directory
        session   = $ClaimSession
        purpose   = $ClaimPurpose
        createdAt = $CreatedAt
        updatedAt = (Get-Date).ToUniversalTime().ToString('o')
    }
}

$utf8NoBom = New-Object System.Text.UTF8Encoding($false)

try {
    if ([string]::IsNullOrWhiteSpace($RepoRoot)) { $RepoRoot = Get-AlfaRepoRoot }
    else { $RepoRoot = (Resolve-Path $RepoRoot).Path }
}
catch {
    Write-AlfaClaimOutput -Value ([pscustomobject]@{ ok = $false; error = "$($_.Exception.Message)" }) -Code 2
}

$claimsDir = Get-AlfaClaimsDirectory -RepoRoot $RepoRoot -ClaimsDir $ClaimsDir
if (-not (Test-Path -LiteralPath $claimsDir)) {
    New-Item -ItemType Directory -Path $claimsDir -Force | Out-Null
}

if ([string]::IsNullOrWhiteSpace($Owner)) { $Owner = Get-AlfaClaimOwner -Directory $RepoRoot }
if ([string]::IsNullOrWhiteSpace($Session)) {
    $Session = if ($env:OPENCODE_SESSION_ID) { $env:OPENCODE_SESSION_ID } else { 'unknown' }
}

switch ($Action) {
    'list' {
        $items = @()
        Get-ChildItem -LiteralPath $claimsDir -Filter '*.json' -File -ErrorAction SilentlyContinue | ForEach-Object {
            $claim = Read-AlfaClaim -File $_.FullName
            if ($null -eq $claim) { return }
            $ageHours = $null
            try {
                $updated = [datetime]::Parse($claim.updatedAt).ToUniversalTime()
                $ageHours = [math]::Round(((Get-Date).ToUniversalTime() - $updated).TotalHours, 1)
            }
            catch { }
            $stale = $false
            if ($claim.worktree -and -not (Test-Path -LiteralPath $claim.worktree)) { $stale = $true }
            if ($null -ne $ageHours -and $ageHours -gt 24) { $stale = $true }
            $items += [pscustomobject]@{
                path      = $claim.path
                owner     = $claim.owner
                branch    = $claim.branch
                session   = $claim.session
                ageHours  = $ageHours
                stale     = $stale
                purpose   = $claim.purpose
                worktree  = $claim.worktree
            }
        }
        Write-AlfaClaimOutput -Value ([pscustomobject]@{
            ok        = $true
            claimsDir = $claimsDir
            owner     = $Owner
            session   = $Session
            claims    = @($items)
        }) -Code 0
    }

    'acquire' {
        if ($Path.Count -eq 0) {
            Write-AlfaClaimOutput -Value ([pscustomobject]@{ ok = $false; error = 'acquire needs -Path.' }) -Code 2
        }

        $acquired = @()
        $createdFiles = @()
        $failures = @()
        foreach ($item in $Path) {
            try { $relative = ConvertTo-AlfaClaimPath -Value $item }
            catch {
                $failures += [pscustomobject]@{ path = $item; error = "$($_.Exception.Message)" }
                continue
            }
            $file = Get-AlfaClaimPath -ClaimsDir $claimsDir -Path $relative
            $existing = Read-AlfaClaim -File $file
            if ($null -ne $existing) {
                $sameOwner = ($existing.owner -eq $Owner)
                if (-not $sameOwner -and -not $Force) {
                    $failures += [pscustomobject]@{
                        path   = $relative
                        error  = "Held by $($existing.owner) (session $($existing.session), branch $($existing.branch))."
                        holder = $existing
                    }
                    continue
                }
                $claim = New-AlfaClaimObject -RepositoryPath $relative -ClaimOwner $Owner -ClaimSession $Session -ClaimPurpose $Purpose -CreatedAt $existing.createdAt -Directory $RepoRoot
                [System.IO.File]::WriteAllText($file, ($claim | ConvertTo-Json -Depth 6), $utf8NoBom)
                $acquired += [pscustomobject]@{ path = $relative; refreshed = $true }
                continue
            }

            $claim = New-AlfaClaimObject -RepositoryPath $relative -ClaimOwner $Owner -ClaimSession $Session -ClaimPurpose $Purpose -CreatedAt ((Get-Date).ToUniversalTime().ToString('o')) -Directory $RepoRoot
            try {
                $stream = [System.IO.File]::Open($file, [System.IO.FileMode]::CreateNew, [System.IO.FileAccess]::Write, [System.IO.FileShare]::None)
                try {
                    $bytes = $utf8NoBom.GetBytes(($claim | ConvertTo-Json -Depth 6))
                    $stream.Write($bytes, 0, $bytes.Length)
                }
                finally { $stream.Dispose() }
                $createdFiles += $file
                $acquired += [pscustomobject]@{ path = $relative; refreshed = $false }
            }
            catch [System.IO.IOException] {
                $race = Read-AlfaClaim -File $file
                $failures += [pscustomobject]@{
                    path  = $relative
                    error = "Lost an atomic claim race to $($race.owner)."
                    holder = $race
                }
            }
        }

        if ($failures.Count -gt 0) {
            foreach ($file in $createdFiles) {
                try { Remove-Item -LiteralPath $file -Force -ErrorAction Stop } catch { }
            }
            Write-AlfaClaimOutput -Value ([pscustomobject]@{
                ok        = $false
                claimsDir = $claimsDir
                owner     = $Owner
                acquired  = @()
                failures  = @($failures)
            }) -Code 1
        }

        Write-AlfaClaimOutput -Value ([pscustomobject]@{
            ok        = $true
            claimsDir = $claimsDir
            owner     = $Owner
            acquired  = @($acquired)
        }) -Code 0
    }

    'release' {
        if ($Path.Count -eq 0) {
            Write-AlfaClaimOutput -Value ([pscustomobject]@{ ok = $false; error = 'release needs -Path (or use release-all).' }) -Code 2
        }
        $released = @()
        $failures = @()
        foreach ($item in $Path) {
            try { $relative = ConvertTo-AlfaClaimPath -Value $item }
            catch {
                $failures += [pscustomobject]@{ path = $item; error = "$($_.Exception.Message)" }
                continue
            }
            $file = Get-AlfaClaimPath -ClaimsDir $claimsDir -Path $relative
            $existing = Read-AlfaClaim -File $file
            if ($null -eq $existing) {
                $failures += [pscustomobject]@{ path = $relative; error = 'No claim exists.' }
                continue
            }
            $sameOwner = ($existing.owner -eq $Owner)
            if (-not $sameOwner -and -not $Force) {
                $failures += [pscustomobject]@{ path = $relative; error = "Owned by $($existing.owner), not $Owner." }
                continue
            }
            Remove-Item -LiteralPath $file -Force
            $released += $relative
        }
        if ($failures.Count -gt 0) {
            Write-AlfaClaimOutput -Value ([pscustomobject]@{ ok = $false; claimsDir = $claimsDir; released = @($released); failures = @($failures) }) -Code 1
        }
        Write-AlfaClaimOutput -Value ([pscustomobject]@{ ok = $true; claimsDir = $claimsDir; released = @($released) }) -Code 0
    }

    'release-all' {
        $released = @()
        $skipped = @()
        Get-ChildItem -LiteralPath $claimsDir -Filter '*.json' -File -ErrorAction SilentlyContinue | ForEach-Object {
            $claim = Read-AlfaClaim -File $_.FullName
            if ($null -eq $claim) { return }
            $sameOwner = ($claim.owner -eq $Owner)
            if (-not $sameOwner -and -not $Force) {
                $skipped += $claim.path
                return
            }
            Remove-Item -LiteralPath $_.FullName -Force
            $released += $claim.path
        }
        Write-AlfaClaimOutput -Value ([pscustomobject]@{ ok = $true; claimsDir = $claimsDir; released = @($released); skipped = @($skipped) }) -Code 0
    }

    'audit' {
        $candidates = @()
        if ($Path.Count -gt 0) {
            foreach ($item in $Path) { $candidates += (ConvertTo-AlfaClaimPath -Value $item) }
        }
        else {
            $status = Invoke-AlfaGit -Directory $RepoRoot -GitArgs @('status', '--porcelain')
            if ($status.Code -ne 0) {
                Write-AlfaClaimOutput -Value ([pscustomobject]@{ ok = $false; error = 'git status failed.' }) -Code 2
            }
            foreach ($line in $status.Lines) {
                if ([string]::IsNullOrWhiteSpace($line) -or $line.Length -lt 4) { continue }
                $candidate = ($line.Substring(3) -replace '\\', '/')
                if (Test-AlfaSharedPath -Path $candidate) { $candidates += $candidate }
            }
        }

        $candidates = @($candidates | Sort-Object -Unique)
        $unclaimed = @()
        $foreign = @()
        foreach ($relative in $candidates) {
            $file = Get-AlfaClaimPath -ClaimsDir $claimsDir -Path $relative
            $claim = Read-AlfaClaim -File $file
            if ($null -eq $claim) {
                $unclaimed += $relative
                continue
            }
            $sameOwner = ($claim.owner -eq $Owner)
            if (-not $sameOwner) {
                $foreign += [pscustomobject]@{ path = $relative; holder = $claim.owner; branch = $claim.branch }
            }
        }

        $ok = ($unclaimed.Count -eq 0 -and $foreign.Count -eq 0)
        Write-AlfaClaimOutput -Value ([pscustomobject]@{
            ok         = $ok
            claimsDir  = $claimsDir
            owner      = $Owner
            checked    = @($candidates)
            unclaimed  = @($unclaimed)
            foreign    = @($foreign)
        }) -Code $(if ($ok) { 0 } else { 1 })
    }
}
