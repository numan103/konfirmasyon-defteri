# Open an OpenCode session in one of the three canonical surface worktrees.
#
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-open.ps1 -Surface web
#   powershell -NoProfile -ExecutionPolicy Bypass -File scripts/alfa-open.ps1 -Surface mobile -Cli
#
# The desktop app is the default. -Cli uses the bundled opencode CLI and opens
# the terminal UI in the current terminal. -List prints the current state of all
# three worktrees without opening anything.

[CmdletBinding()]
param(
    [ValidateSet('web', 'mobile', 'other-tasks', 'list')]
    [string]$Surface = 'list',
    [switch]$Cli
)

$ErrorActionPreference = 'Stop'

$root = Split-Path (Split-Path $PSScriptRoot -Parent) -Parent
if (-not (Test-Path -LiteralPath $root)) {
    throw "Cannot resolve the worktree root from $PSScriptRoot"
}

$surfaces = [ordered]@{
    'web'         = Join-Path $root 'web'
    'mobile'      = Join-Path $root 'mobile'
    'other-tasks' = Join-Path $root 'other-tasks'
}

$desktop = Join-Path $env:LOCALAPPDATA 'Programs\@opencode-aidesktop\OpenCode.exe'
$cliPath = Join-Path $env:LOCALAPPDATA 'Programs\@opencode-aidesktop\resources\opencode-cli.exe'

if ($Surface -eq 'list') {
    foreach ($name in $surfaces.Keys) {
        $path = $surfaces[$name]
        $branch = if (Test-Path -LiteralPath $path) { (& git -C $path rev-parse --abbrev-ref HEAD 2>$null) } else { '(missing)' }
        $head = if (Test-Path -LiteralPath $path) { (& git -C $path rev-parse --short HEAD 2>$null) } else { '' }
        [pscustomobject]@{
            Surface  = $name
            Branch   = $branch
            Head     = $head
            Worktree = $path
        }
    }
    return
}

$target = $surfaces[$Surface]
if (-not (Test-Path -LiteralPath $target)) {
    throw "Surface '$Surface' is missing: $target"
}

if ($Cli) {
    if (-not (Test-Path -LiteralPath $cliPath)) { throw "OpenCode CLI not found: $cliPath" }
    & $cliPath $target
    exit $LASTEXITCODE
}

if (-not (Test-Path -LiteralPath $desktop)) { throw "OpenCode desktop app not found: $desktop" }
Start-Process -FilePath $desktop -ArgumentList @($target)
Write-Output "Opening OpenCode for '$Surface': $target"
