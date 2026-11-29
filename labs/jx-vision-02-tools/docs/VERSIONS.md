# 版本与环境台账 · JX-VISION-02 动画工具

记录时间：2026-11-29（Asia/Shanghai）。所有数字来自本机实测，不引用旧报告。

## 1. 主机与运行时

| 项 | 值 |
|---|---|
| 操作系统 | Windows 11，NT 10.0.26300 |
| GPU | RTX 5090 Laptop，24463 MiB（渲染时未走 GPU，见下） |
| Node.js | v22.23.2（实际执行 `node` 的版本） |
| npm | 10.9.8 |
| Chromium | Playwright Chromium 1248（`chrome-win64`） |
| WebGL | ANGLE + SwiftShader（软件光栅化，`--use-angle=swiftshader`） |
| FFmpeg | 8.1.1-full_build-www.gyan.dev |
| Blender | 5.3.0（内置 Python 3.13.13） |
| OpenColorIO | 2.5.0（Blender 内置） |
| OpenImageIO | 3.1.16（Blender 内置） |
| 分析 Python | numpy 2.5.5 / scipy 1.18.1（声谱与包络） |
| D 盘剩余 | 101.32 GiB（任务开始时 103.72 GiB；全程 ≥100 GiB） |
| 实验依赖体积 | 111.8 MiB（`node_modules`，19 个包） |

说明：无头 Chromium 在本机回退到 SwiftShader，因此帧时间反映软件渲染，不代表 RTX 5090 的实时性能。Three.js 场景仍按 WebGL2 路径验证；TSL 编译、材质节点、InstancedMesh、阴影均正常。

## 2. npm 依赖（锁文件 `package-lock.json`）

| 包 | 版本 |
|---|---|
| three | 0.187.0 |
| tsl-textures | 3.0.5 |
| gsap | 3.15.1 |
| animejs | 4.5.0 |
| @tweenjs/tween.js | 25.0.0 |
| @dimforge/rapier3d-compat | 0.21.0 |
| @theatre/core | 0.7.2 |
| tone | 15.1.22 |
| node-web-audio-api | 2.3.0 |
| playwright-core | 1.63.0 |
| culori | 4.0.2 |

安装命令：`npm ci --registry https://registry.npmjs.org`。

## 3. 渲染参数

| 项 | 值 |
|---|---|
| 分辨率 | 1280×720（逐帧 PNG，deviceScaleFactor=1） |
| 帧率 | 24 fps |
| 编码 | libx264，preset slow，crf 16，yuv420p，`+faststart` |
| 色彩标记 | Chromium `--force-color-profile=srgb`；Three.js ACESFilmic + sRGB 输出 |
| 音频 | 48 kHz / 16-bit PCM / 双声道 |
| 捕获方式 | `page.evaluate(renderAt(t))` → 双 `requestAnimationFrame` → `page.screenshot` |

## 4. 产物哈希（SHA-256）

| 文件 | 字节 | SHA-256 |
|---|---|---|
| `artifacts/01-materials.mp4` | 4,542,253 | `f35dc1915383a7f2740ab35a99a4721aed528ddbe64446544f482647ea67f537` |
| `artifacts/02-cinematic.mp4` | 2,490,953 | `8090deb0692c33a1ebade5cdb8e88414d332a9fd5855d1e8600c65dce8856180` |
| `artifacts/03-ui-forms.mp4` | 1,811,872 | `321e5e4f042dbf3757f0e6ef25f0d727eb8d624e2dc9f3c8b1c6b0899bed666d` |
| `artifacts/04-rockfall.mp4` | 4,170,012 | `ef54e8139be7c25dd3b1e7c578237782abdf916479e01a461edf18367a70bfc6` |
| `artifacts/05-ui-sound-12s.mp4` | 2,107,257 | `3f478766c9ff5a7b272d84e23ddcfdac367c832ab44242c97718fbc1036917a3` |
| `artifacts/audio/jx-soundscape-24s.wav` | 4,608,044 | `8cb6e118500a6d5ac8ba4eec4a513867ef90c1caabc29710b2daf2d99476e7cc` |
| `artifacts/color/hdr-test.exr` | 21,743 | `1fc8baca7d62618e798ba785ebf01ebb9374dd19eebd52265e077a474972bfd0` |

关键帧与声谱图的哈希不逐一列出，可按需 `Get-FileHash` / `sha256sum` 复核。

## 5. 复现判据

1. `node src/render-verify.mjs` 输出两场景 `framesIdentical: true` 且 `mp4.identical: true`。
2. `node src/physics-sim.mjs` 输出 `determinism.identical: true`、`maxDelta: 0`。
3. `node src/render-all.mjs --assemble` 生成的哈希与本表一致（同机、同 Chromium、同 FFmpeg）。
4. 跨机复现时，哈希可能因 GPU/驱动、Chromium 版本、x264 构建不同而变化；逐帧 PNG 的 SHA 也不保证跨机一致。**可复现性承诺限定在“同机同版本”**，跨机应比较结构指标（帧数、时长、解码错误、PSNR）而非哈希。

## 6. 目录与磁盘

- 实验工程：`<JX_LAB>/Workspaces/Vision/jx-anim-tools`（不入库）
- 仓库工作树：`<repo worktree>`（本分支）
- 逐帧 PNG 位于实验工程 `out/<experiment>/frames/`，单次全量约 100–150 MB，已从仓库排除
- 交付产物约 19.8 MB（MP4 + WAV + EXR + JPG + PNG）

