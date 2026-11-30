# 天光画板制作与复核

玩家入口使用仓库内已烘焙的素材，见[试玩说明](../../docs/execution/JX-VISION-02/r2-tianguang.md)。重制时准备 #132 资产库，设置 `JX_ART_RESERVE` 指向含 `01_PBR_Textures` 与 `02_HDRI` 的根目录。单独准备工作目录存放 EXR、真值 PNG、测量图与局部增强候选。环境为 Blender 5.3、Cycles OptiX、FFmpeg、Python 3.11（NumPy、Pillow、OpenEXR、OpenCV，增强另需 requests）。复用已有模型与扫描缓存。

1. 在仓库根目录运行 `pnpm install --frozen-lockfile`、`pnpm --filter @jiuxiao/world build`。创建空工作目录，将其路径记为 PowerShell 变量 `$out`，运行 `node art/tianguang/sun-table.mjs $out` 与 `py -3.11 art/tianguang/sky.py $out`。
2. 在下列示例中将 `$blender` 设为本机 Blender 程序路径。机位、原点、相机传感器、太阳钟和单位见 render.py、valley.py 与导出的 camera.json。arrival 是原始几何；cleared 移动断石。两处状态共用同一摄影机定义。完整图与通道存在工作目录中。
3. 运行烘焙、打包和摘要步骤。人物与鸦群输出为遮挡感知的透明层；交谈另有一张反打近景。公开包中仅列入 manifest 声明并验证摘要的文件。

```powershell
$base = @('--background','--python-exit-code','1','--python','art/tianguang/render.py','--','--scratch',$out)
foreach ($state in 'arrival','cleared') {
  $places = if ($state -eq 'arrival') {'loc_luhuadu,loc_wangqitai,loc_zheguiping'} else {'loc_luhuadu,loc_wangqitai'}
  & $blender @base --mode plates --places $places --state $state --width 1280 --samples 24
  foreach ($pass in 'lights','twilight') {
    & $blender @base --mode $pass --places $places --state $state --width 640 --samples 10
  }
}
& $blender @base --mode character --places loc_luhuadu --width 1280 --samples 24
& $blender @base --mode portrait --places loc_luhuadu --cameras interaction --width 960 --samples 36
& $blender @base --mode flock --places loc_luhuadu,loc_wangqitai --width 1280 --samples 24
& $blender @base --mode truth --width 640 --samples 24
py -3.11 art/tianguang/pack.py $out
py -3.11 art/tianguang/pack.py $out --state cleared
py -3.11 art/tianguang/sound/prepare.py $env:JX_ART_RESERVE
py -3.11 art/tianguang/provenance.py $out $env:JX_ART_RESERVE
```

每个 Blender 命令需成功退出后再打包。地貌、机位及随机种固定；GPU 驱动、降噪器版本与采样数可影响再生成像素摘要。运行包中的摘要指本次提交的派生图。岑九的头部网格已随制作源提供。如需重新裁取，从 [MPFB 固定提交的 base.obj](https://github.com/makehumancommunity/mpfb2/blob/d9648f3257a0b9712281d466245f30d656250154/src/mpfb/data/3dobjs/base.obj) 取原件，运行 `py -3.11 art/tianguang/prepare-head.py <base.obj>`，脚本先核对源 SHA-256。OBJ 头与[上游许可](https://github.com/makehumancommunity/mpfb2/blob/d9648f3257a0b9712281d466245f30d656250154/LICENSE.md)声明基础资产使用 CC0。其余扫描输入列于 [manifest](manifest.json)，环境声源、许可及摘要在 [sound/sources.json](runtime/sound/sources.json)。

**数值复核。** 启用本机硬件加速 Chromium（可设 `PLAYWRIGHT_BROWSER_EXECUTABLE`），将 `$lab` 指向 #131 固定提交的 `labs/jx-vision-02`。对三地四镜分别运行下列命令。采集器载入正式着色器；色差计算将实际图和真值解码到线性 sRGB，再转换至 CIE Lab。按帧保留全图、低亮度四分位和高亮度十分位的中位数、p95。

```powershell
$place = 'loc_wangqitai'
$camera = 'detail'
$cap = Join-Path $out "x3/$place/$camera"
node scripts/tianguang/x3-capture.mjs $cap $place $camera actual
py -3.11 scripts/tianguang/compare-light.py $lab (Join-Path $out 'truth') $cap
```

独立 GPU 耗时及进程显存用同一采集命令末尾分别加 `T1` 或 `T2`，每一档用新的输出目录。可选 X1(b) 使用本地 ComfyUI 与已有 SDXL、深度 ControlNet，启动服务后运行 `py -3.11 art/tianguang/enhance.py $out`。其产物存放于 `x1b`。实际游戏截图与两条清障路径用 `pnpm test:tianguang <独立证据目录>`，随后运行 `py -3.11 scripts/tianguang/contrast.py <同一证据目录>`。录像的浏览器画面与游戏音频以 walk.json 中的 audioOffsetMs 对齐。
