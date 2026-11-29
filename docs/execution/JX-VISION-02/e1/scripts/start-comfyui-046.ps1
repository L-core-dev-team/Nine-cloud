param(
    [Parameter(Mandatory = $true)][string]$LabRoot,
    [Parameter(Mandatory = $true)][string]$ComfyPython,
    [int]$Port = 8189,
    [int]$TimeoutSeconds = 180
)

$ErrorActionPreference = 'Stop'
$comfyRoot = Join-Path $LabRoot 'Tools\AI\ComfyUI\ComfyUI-0.46.0'
$mainPy = Join-Path $comfyRoot 'main.py'
$vendor = Join-Path $comfyRoot 'vendor'
$cfg = Join-Path $comfyRoot 'extra_model_paths.yaml'
$logs = Join-Path $LabRoot 'Management\Logs'
$outLog = Join-Path $logs 'comfyui-046.out.log'
$errLog = Join-Path $logs 'comfyui-046.err.log'
$url = "http://127.0.0.1:$Port"

foreach ($p in @($mainPy, $vendor, $cfg, $ComfyPython)) {
    if (-not (Test-Path -LiteralPath $p)) { throw "missing: $p" }
}
New-Item -ItemType Directory -Force -Path $logs | Out-Null

function Get-Stats {
    try { return Invoke-RestMethod -Uri "$url/system_stats" -TimeoutSec 5 } catch { return $null }
}

$stats = Get-Stats
if ($stats) {
    Write-Output "already-running port=$Port version=$($stats.system.comfyui_version)"
    exit 0
}

$oldPythonPath = $env:PYTHONPATH
$env:PYTHONPATH = $vendor
try {
    $args = @(
        $mainPy,
        '--listen', '127.0.0.1',
        '--port', "$Port",
        '--extra-model-paths-config', $cfg,
        '--output-directory', (Join-Path $LabRoot 'Outputs\ComfyUI-0.46'),
        '--input-directory', (Join-Path $LabRoot 'Workspaces\AI-Art\inputs')
    )
    $proc = Start-Process -FilePath $ComfyPython -ArgumentList $args `
        -WorkingDirectory $comfyRoot -WindowStyle Hidden `
        -RedirectStandardOutput $outLog -RedirectStandardError $errLog -PassThru
}
finally {
    $env:PYTHONPATH = $oldPythonPath
}

$deadline = (Get-Date).AddSeconds($TimeoutSeconds)
do {
    Start-Sleep -Seconds 3
    if ($proc.HasExited) { throw "ComfyUI exited code=$($proc.ExitCode); see $errLog" }
    $stats = Get-Stats
} while (-not $stats -and (Get-Date) -lt $deadline)

if (-not $stats) { throw "ComfyUI not ready within ${TimeoutSeconds}s; pid=$($proc.Id); see $errLog" }

Write-Output "started pid=$($proc.Id) port=$Port version=$($stats.system.comfyui_version) vram=$($stats.devices[0].vram_total) url=$url"
