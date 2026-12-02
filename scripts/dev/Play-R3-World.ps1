param([switch]$Check,[switch]$StartOnly)
$ErrorActionPreference='Stop'
$project=(Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
$origin='http://127.0.0.1:15181'
$probe="$origin/tianguang/fidelity/scroll-study-phone.webp"
function Test-Ready { try { return (Invoke-WebRequest -UseBasicParsing -Method Head -Uri $probe -TimeoutSec 2).StatusCode -eq 200 } catch { return $false } }
if(!(Test-Ready)){
  if($Check){exit 1}
  $docker=Get-Command docker.exe -ErrorAction SilentlyContinue
  if(!$docker){$env:PATH="$env:LOCALAPPDATA/Programs/DockerDesktop/resources/bin;$env:PATH"}
  docker.exe info 2>$null | Out-Null
  if($LASTEXITCODE -ne 0){docker.exe desktop start --detach; if($LASTEXITCODE -ne 0){throw 'Docker Desktop failed to start'}}
  $limit=(Get-Date).AddMinutes(3)
  while($true){docker.exe info *> $null; if($LASTEXITCODE -eq 0){break}; if((Get-Date) -gt $limit){throw 'Docker Desktop did not become ready'}; Start-Sleep -Seconds 2}
  if(!(Get-Command pnpm.cmd -ErrorAction SilentlyContinue)){
    $runtime=Get-ChildItem 'C:/Program Files/WindowsApps/OpenAI.CodexPrimaryRuntime*/dependencies/bin/fallback/pnpm.cmd' -ErrorAction SilentlyContinue | Sort-Object LastWriteTime -Descending | Select-Object -First 1
    if(!$runtime){throw 'pnpm.cmd was not found'}
    $env:PATH="$($runtime.DirectoryName);$env:PATH"
  }
  $logs=Join-Path $project 'test-results/r3-host'
  $env:TEMP=Join-Path $logs 'tmp'
  $env:TMP=$env:TEMP
  [IO.Directory]::CreateDirectory($env:TEMP) | Out-Null
  [IO.Directory]::CreateDirectory($logs) | Out-Null
  $process=Start-Process -FilePath (Get-Command pnpm.cmd).Source -ArgumentList 'dev:tianguang','--r3' -WorkingDirectory $project -WindowStyle Hidden -RedirectStandardOutput "$logs/play.log" -RedirectStandardError "$logs/play.err" -PassThru
  $until=(Get-Date).AddMinutes(3)
  while(!(Test-Ready)){if($process.HasExited -or (Get-Date) -gt $until){throw "See $logs/play.err and play.log"}; Start-Sleep -Seconds 1}
}
if(!$Check -and !$StartOnly){ Start-Process "$origin/new?scene.tianguang=1" }
