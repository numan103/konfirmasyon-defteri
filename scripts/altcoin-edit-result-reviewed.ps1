param(
  [Parameter(Mandatory=$true)][string]$Receipt,
  [Parameter(Mandatory=$true)][string]$Caption,
  [Parameter(Mandatory=$true)][string]$Image,
  [Parameter(Mandatory=$true)][long]$MessageId,
  [string]$SecretFile = 'C:/Users/Pc/AppData/Local/Temp/opencode/alfa-bias-cron-key.xml'
)
$ErrorActionPreference = 'Stop'
$secure = Import-Clixml -LiteralPath $SecretFile
$env:BIAS_CRON_SECRET = [System.Net.NetworkCredential]::new('', $secure).Password
try {
  & node scripts/altcoin-edit-result-reviewed.mjs $Receipt $Caption $Image $MessageId
  if ($LASTEXITCODE -ne 0) { throw 'Result edit failed or uncertain. Do not retry without investigation.' }
} finally {
  Remove-Item Env:BIAS_CRON_SECRET -ErrorAction SilentlyContinue
}
