# test-verify-negative.ps1 —— 自检脚本的“负例测试”：证明坏环境确实会被发现
#
# 场景：
#   N1 版本错误（node 报 v22）                → node FAIL，退出码 1
#   N2 可疑模型（checkpoints 只有 4KB 文件）   → models FAIL
#   N3 未配置 GPU Python                      → python BLOCKED
#   N4 Full 模式缺 ImageMagick                → magick BLOCKED
#   N5 只有必需项 BLOCKED、无 FAIL             → Strict 退出码 2
#   N6 必需项被注入 SKIP                       → Strict 退出码 2
#   N7 必需项输出 UNKNOWN                      → Strict 退出码 2
#   N8 -Only 漏掉其他必需项                    → Strict 退出码 2
#   N9 -Only 空跑                              → Strict 退出码 2
#   P1 真实资源中心 Quick                     → 全 PASS，退出码 0
#
# 用法：.\test-verify-negative.ps1 -LabRoot <LAB_ROOT>
param(
  [Parameter(Mandatory = $true)][string]$LabRoot,
  [string]$ReportDirectory
)

$ErrorActionPreference = 'Continue'
$origComfyPy = $env:JX_COMFY_PY
$origComfyRoot = $env:JX_COMFY_ROOT
$verify = Join-Path $PSScriptRoot 'verify-environment.ps1'
$pwsh = (Get-Process -Id $PID).Path
$realPython = $env:JX_COMFY_PY
$failures = @()
$tmpBase = Join-Path (Resolve-Path -LiteralPath $LabRoot).Path ('Cache\verify-negative-' + [Guid]::NewGuid().ToString('N'))
New-Item -ItemType Directory -Path $tmpBase -ErrorAction Stop | Out-Null

function Invoke-Verify([string]$root, [string]$mode, [switch]$strict, [string]$only, [string]$fault) {
  $a = @('-NoProfile', '-ExecutionPolicy', 'Bypass', '-File', $verify, '-LabRoot', $root, '-Mode', $mode, '-Quiet')
  if ($strict) { $a += '-Strict' }
  if ($only) { $a += @('-Only', $only) }
  if ($fault) { $a += @('-FaultInjection', $fault) }
  $reportRoot = if ($ReportDirectory) { $ReportDirectory } else { $tmpBase }
  $rep = Join-Path $reportRoot ('neg-' + [Guid]::NewGuid().ToString('N') + '.json')
  $a += @('-ReportPath', $rep)
  & $pwsh @a | Out-Null
  $code = $LASTEXITCODE
  $json = if (Test-Path -LiteralPath $rep) { Get-Content -LiteralPath $rep -Raw | ConvertFrom-Json } else { $null }
  return [pscustomobject]@{ code = $code; report = $json }
}

function Check([string]$name, $cond, [string]$detail) {
  if ($cond) { Write-Host "[PASS] $name" -ForegroundColor Green }
  else { Write-Host "[FAIL] $name :: $detail" -ForegroundColor Red; $script:failures += $name }
}

function New-FakeLab([string]$root, [switch]$SkipImageMagick) {
  $dirs = 'Tools\Node','Tools\Image\ImageMagick','Models\checkpoints','Environments','Assets','Cache','Workspaces','Outputs','Management\Reports','Management\Scripts'
  if ($SkipImageMagick) { $dirs = $dirs | Where-Object { $_ -ne 'Tools\Image\ImageMagick' } }
  foreach ($d in $dirs) { New-Item -ItemType Directory -Force -Path (Join-Path $root $d) | Out-Null }
}

function State($report, [string]$id) {
  if (-not $report) { return 'NO_REPORT' }
  $c = $report.checks | Where-Object { $_.id -eq $id }
  if (-not $c) { return 'NOT_CHECKED' }
  return $c.status
}

function FailIds($report) {
  if (-not $report) { return 'NO_REPORT' }
  return (($report.checks | Where-Object { $_.status -eq 'FAIL' } | ForEach-Object { $_.id + '=' + $_.detail }) -join '; ')
}

# ---------- N1/N2/N3：故意坏掉的 node + 4KB 模型 + 无 GPU Python ----------
$tmp1 = Join-Path $tmpBase ("neg1-" + [guid]::NewGuid().ToString('N').Substring(0, 6))
New-FakeLab $tmp1
Set-Content -LiteralPath (Join-Path $tmp1 'Tools\Node\node.cmd') -Value '@echo v22.1.0' -Encoding ASCII
Set-Content -LiteralPath (Join-Path $tmp1 'Tools\Node\pnpm.cmd') -Value '@echo 11.19.0' -Encoding ASCII
Set-Content -LiteralPath (Join-Path $tmp1 'Tools\Node\git.cmd') -Value '@echo git version 2.0.0' -Encoding ASCII
[IO.File]::WriteAllBytes((Join-Path $tmp1 'Models\checkpoints\fake.safetensors'), (New-Object byte[] 4096))

Write-Host "`n===== N1/N2/N3 =====" -ForegroundColor Cyan
$env:JX_COMFY_PY = ''
$env:JX_COMFY_ROOT = ''
$r1 = Invoke-Verify $tmp1 'Quick' -strict
Check 'N1 node 版本错误被发现' ((State $r1.report 'node') -eq 'FAIL') "node=$(State $r1.report 'node')"
Check 'N2 可疑模型被发现' ((State $r1.report 'models') -eq 'FAIL') "models=$(State $r1.report 'models')"
Check 'N3 未配置 GPU Python 被标 BLOCKED' ((State $r1.report 'python') -eq 'BLOCKED') "python=$(State $r1.report 'python')"
Check '存在 FAIL 时退出码为 1' ($r1.code -eq 1) "code=$($r1.code)"

# ---------- N4：Full 模式缺 ImageMagick ----------
$tmp2 = Join-Path $tmpBase ("neg2-" + [guid]::NewGuid().ToString('N').Substring(0, 6))
New-FakeLab $tmp2 -SkipImageMagick
Write-Host "`n===== N4（Full，缺 magick） =====" -ForegroundColor Cyan
$r2 = Invoke-Verify $tmp2 'Full' -strict
Check 'N4 magick 被标 BLOCKED' ((State $r2.report 'magick') -eq 'BLOCKED') "magick=$(State $r2.report 'magick')"
Check 'N4 退出码非零' ($r2.code -ne 0) "code=$($r2.code)"

# ---------- N5：只有必需项 BLOCKED、无任何 FAIL → Strict 退出码 2 ----------
$tmp3 = Join-Path $tmpBase ("neg3-" + [guid]::NewGuid().ToString('N').Substring(0, 6))
New-FakeLab $tmp3
Set-Content -LiteralPath (Join-Path $tmp3 'Tools\Node\node.cmd') -Value '@echo v24.16.0' -Encoding ASCII
Set-Content -LiteralPath (Join-Path $tmp3 'Tools\Node\pnpm.cmd') -Value '@echo 11.19.0' -Encoding ASCII
Set-Content -LiteralPath (Join-Path $tmp3 'Tools\Node\git.cmd') -Value '@echo git version 2.0.0' -Encoding ASCII
$fs = [IO.File]::Open((Join-Path $tmp3 'Models\checkpoints\big.safetensors'), 'Create')
$fs.SetLength(1100MB); $fs.Close()

Write-Host "`n===== N5（仅 BLOCKED、无 FAIL） =====" -ForegroundColor Cyan
$env:JX_COMFY_PY = ''
$r3 = Invoke-Verify $tmp3 'Quick' -strict
Check 'N5 无 FAIL' ($r3.report.totals.FAIL -eq 0) (FailIds $r3.report)
Check 'N5 python BLOCKED' ((State $r3.report 'python') -eq 'BLOCKED') "python=$(State $r3.report 'python')"
Check 'N5 Strict 退出码=2' ($r3.code -eq 2) "code=$($r3.code)"

# ---------- N6/N7：必需项 SKIP / UNKNOWN 必须被 Strict 拒绝 ----------
Write-Host "`n===== N6/N7（必需项 SKIP/UNKNOWN） =====" -ForegroundColor Cyan
$r5 = Invoke-Verify $LabRoot 'Quick' -strict -fault 'SKIP'
Check 'N6 必需项 SKIP 被拒绝' ($r5.code -eq 2) "code=$($r5.code)，violations=$($r5.report.strictViolations -join ';')"
Check 'N6 报告记录 SKIP 违规' (($r5.report.strictViolations -join ';') -match 'node=SKIP') "violations=$($r5.report.strictViolations -join ';')"
$r6 = Invoke-Verify $LabRoot 'Quick' -strict -fault 'UNKNOWN'
Check 'N7 必需项 UNKNOWN 被拒绝' ($r6.code -eq 2) "code=$($r6.code)，violations=$($r6.report.strictViolations -join ';')"
Check 'N7 报告记录 UNKNOWN 违规' (($r6.report.strictViolations -join ';') -match 'node=UNKNOWN') "violations=$($r6.report.strictViolations -join ';')"

# ---------- N8/N9：-Only 漏掉必需项 / 空跑 必须被 Strict 拒绝 ----------
Write-Host "`n===== N8/N9（遗漏必需项/空跑） =====" -ForegroundColor Cyan
$r7 = Invoke-Verify $LabRoot 'Quick' -strict -only 'node'
Check 'N8 必需项遗漏被拒绝' ($r7.code -eq 2) "code=$($r7.code)，missing=$($r7.report.requiredMissing -join ',')"
Check 'N8 报告列出遗漏项' (($r7.report.requiredMissing -join ',') -match 'python') "missing=$($r7.report.requiredMissing -join ',')"
$r8 = Invoke-Verify $LabRoot 'Quick' -strict -only '__no_such_check__'
Check 'N9 空跑被拒绝' ($r8.code -eq 2) "code=$($r8.code)，total=$($r8.report.totals.total)"
Check 'N9 报告记录空跑' (($r8.report.strictViolations -join ';') -match '空跑') "violations=$($r8.report.strictViolations -join ';')"

# ---------- N10：版本字符串正确，工具却执行失败 ----------
Set-Content -LiteralPath (Join-Path $tmp3 'Tools\Node\node.cmd') -Value @('@echo v24.16.0', '@exit /b 1') -Encoding ASCII
$r10 = Invoke-Verify $tmp3 'Quick' -strict -only 'node'
Check 'N10 正常版本字符串不能掩盖非零退出' (($r10.code -eq 1) -and ((State $r10.report 'node') -eq 'FAIL')) "code=$($r10.code)"

# ---------- N11：渲染器返回 0 并打印成功标记，但没有本轮图像或模型 ----------
$realBlender = $env:JX_BLENDER
$realBlenderProbe = $env:JX_BLENDER_PROBE
try {
  $env:JX_BLENDER = Join-Path $tmp3 'fake-blender.cmd'
  $env:JX_BLENDER_PROBE = Join-Path $tmp3 'probe.py'
  Set-Content -LiteralPath $env:JX_BLENDER -Value '@echo JX_MESH {"engine":"CYCLES","devices":["GPU"],"png_bytes":16000,"glb_bytes":12000}' -Encoding ASCII
  Set-Content -LiteralPath $env:JX_BLENDER_PROBE -Value '# negative fixture' -Encoding ASCII
  $r11 = Invoke-Verify $tmp3 'Full' -only 'blender'
  Check 'N11 无本轮 PNG/GLB 的渲染回执被拒绝' (($r11.code -eq 1) -and ((State $r11.report 'blender') -eq 'FAIL')) "code=$($r11.code)"
} finally {
  $env:JX_BLENDER = $realBlender
  $env:JX_BLENDER_PROBE = $realBlenderProbe
}

# ---------- P1：真实环境正例 ----------
Write-Host "P1（真实资源中心 Quick）" -ForegroundColor Cyan
$env:JX_COMFY_PY = $realPython
$r4 = Invoke-Verify $LabRoot 'Quick' -strict
Check 'P1 退出码=0' ($r4.code -eq 0) "code=$($r4.code)，FAIL=$($r4.report.totals.FAIL)，BLOCKED=$($r4.report.totals.BLOCKED)"

$resolved = (Resolve-Path -LiteralPath $tmpBase).Path
$expected = Join-Path (Resolve-Path -LiteralPath $LabRoot).Path 'Cache'
if ([IO.Path]::GetDirectoryName($resolved) -ne $expected -or [IO.Path]::GetFileName($resolved) -notmatch '^verify-negative-[0-9a-f]{32}$') {
  throw "Unexpected temporary test location: $resolved"
}
Remove-Item -LiteralPath $resolved -Recurse -Force -ErrorAction Stop

Write-Host ""
if ($failures.Count -eq 0) { Write-Host "全部负例/正例测试通过" -ForegroundColor Green; exit 0 }
else { Write-Host "失败项: $($failures -join ', ')" -ForegroundColor Red; exit 1 }
