#Requires -Version 7.0
<#
.SYNOPSIS
  One-shot L4d.3 credential launcher.

.DESCRIPTION
  Reads up to three API keys with hidden prompts, places them only in this
  process and the child shell it starts, then removes them when the child exits.
  It never writes keys to disk, .env, command-line arguments, logs or Git.

  By default all three are requested. Use -OpenAI, -DeepSeek or -Gemini to
  request only one provider; press Enter to skip any requested key.
#>
[CmdletBinding()]
param(
  [switch]$OpenAI,
  [switch]$DeepSeek,
  [switch]$Gemini,
  [string]$SessionCommand = ''
)

$ErrorActionPreference = 'Stop'
$envNames = [ordered]@{
  OpenAI = 'NARRATIVE_KEY_L4D_M1'
  DeepSeek = 'NARRATIVE_KEY_L4D_M2'
  Gemini = 'NARRATIVE_KEY_L4D_AUDITOR'
}
$selected = @()
if ($OpenAI) { $selected += 'OpenAI' }
if ($DeepSeek) { $selected += 'DeepSeek' }
if ($Gemini) { $selected += 'Gemini' }
if ($selected.Count -eq 0) { $selected = @('OpenAI', 'DeepSeek', 'Gemini') }

function Read-L4dSecret([string]$Label) {
  $secure = Read-Host -Prompt $Label -AsSecureString
  if ($null -eq $secure -or $secure.Length -eq 0) { return $null }
  $bstr = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
  try { return [Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr) }
  finally { [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr) }
}

Write-Host 'L4d.3 credential launcher: input is hidden; keys are not written to disk.' -ForegroundColor Cyan
Write-Host 'Press Enter to skip a provider. Nothing is sent to any API by this script.' -ForegroundColor DarkGray
foreach ($name in $envNames.Values) { Remove-Item -Path "Env:$name" -ErrorAction SilentlyContinue }
foreach ($provider in $selected) {
  $name = $envNames[$provider]
  $value = Read-L4dSecret "$provider API key ($name)"
  if ([string]::IsNullOrWhiteSpace($value)) {
    Write-Host "  $provider skipped." -ForegroundColor Yellow
    continue
  }
  Set-Item -Path "Env:$name" -Value $value
  $value = $null
  Write-Host "  $provider loaded into this process." -ForegroundColor Green
}

$banner = @'
Write-Host ''
Write-Host 'L4d.3 credential session active. Keys exist only in this process tree.' -ForegroundColor Cyan
Write-Host 'Zero-cost admission check:' -ForegroundColor Gray
Write-Host '  pnpm --filter @jiuxiao/api l4d:admission -- --out D:\jx-narrative-l4d-run-input-20261130\admission-report.json' -ForegroundColor Gray
Write-Host 'Paid probe is NOT enabled by that command. It requires --probe and --allow-paid-probe.' -ForegroundColor Yellow
Write-Host 'Type exit to close this session; the launcher then removes its temporary environment.' -ForegroundColor DarkGray
Write-Host ''
'@

try {
  $command = if ([string]::IsNullOrWhiteSpace($SessionCommand)) { $banner } else { "$SessionCommand`n$banner" }
  & pwsh -NoLogo -NoProfile -NoExit -Command $command
}
finally {
  foreach ($name in $envNames.Values) { Remove-Item -Path "Env:$name" -ErrorAction SilentlyContinue }
  Write-Host 'Credential session ended; temporary environment cleared.' -ForegroundColor DarkGray
}
