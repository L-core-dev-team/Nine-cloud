param(
  [ValidateSet('fixture-n3','fixture-n1r','off')][string]$Mode = 'fixture-n3',
  [int]$Port = 19284,
  [int]$ApiPort = 19283
)

$ErrorActionPreference = 'Stop'
$env:JIUXIAO_NARRATIVE_N3 = $Mode
$env:N3_PLAY_PORT = [string]$Port
$env:N3_API_PORT = [string]$ApiPort
if (!$env:N3_TEST_DATABASE_URL) {
  $env:N3_TEST_DATABASE_URL = 'postgresql://postgres:n3local@127.0.0.1:15474/jiuxiao_n3_test'
}
$root = Resolve-Path (Join-Path $PSScriptRoot '../..')
if (!(Test-Path (Join-Path $root 'apps/api/dist/index.js'))) {
  throw 'Build @jiuxiao/api before starting the isolated host.'
}
node (Join-Path $PSScriptRoot 'play.mjs')
exit $LASTEXITCODE
