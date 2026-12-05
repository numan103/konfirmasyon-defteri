param(
  [Parameter(Mandatory = $true)][string]$SecretFile,
  [string]$Url = 'https://alfa-trader.com/api/ai?biasDaily=1',
  [switch]$Status
)
$ErrorActionPreference = 'Stop'
try {
  # Windows DPAPI: only the same Windows user can decrypt the stored key.
  $secure = Import-Clixml -LiteralPath $SecretFile
  $key = [System.Net.NetworkCredential]::new('', $secure).Password
  $headers = @{ 'x-bias-cron-secret' = $key }
  if ($Status) {
    $out = Invoke-RestMethod -Method Get -Uri ($Url + '&status=1') -Headers $headers -TimeoutSec 90
  } else {
    $out = Invoke-RestMethod -Method Post -Uri $Url -Headers $headers -TimeoutSec 90
  }
  $out | ConvertTo-Json -Depth 5 -Compress
  if (-not $out.ok) { exit 1 }
} catch {
  Write-Output 'BTC bias trigger failed. No credentials were logged.'
  exit 1
}
