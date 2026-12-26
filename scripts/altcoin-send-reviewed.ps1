param(
  [Parameter(Mandatory=$true)][string]$Scenario,
  [Parameter(Mandatory=$true)][string]$Caption,
  [Parameter(Mandatory=$true)][string]$Image,
  [string]$SecretFile = 'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-bias-cron-key.xml'
)
$ErrorActionPreference = 'Stop'
$secure = Import-Clixml -LiteralPath $SecretFile
$env:BIAS_CRON_SECRET = [System.Net.NetworkCredential]::new('', $secure).Password
try {
  & node scripts/altcoin-send-reviewed.mjs $Scenario $Caption $Image
  if ($LASTEXITCODE -ne 0) { throw 'Review/send failed or uncertain. Do not retry without investigation.' }
} finally {
  Remove-Item Env:BIAS_CRON_SECRET -ErrorAction SilentlyContinue
}
