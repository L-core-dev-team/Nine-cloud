# JX-VISION-02 · 动画、程序化材质与电影演出工具补充专项

状态：**实验完成 / Draft**。独立分支，不进入产品；等作者与 R1 终审结束后再决定是否吸收。

- 基线：`origin/main` @ `684aced9`
- 分支：`tools/jx-vision-02-animation-lab`
- 继承：PR #128（本地环境）、#131（R2 数学物理预研）、#132（艺术资产储备）
- 不触碰：PR #127–#132、正式 Canon、文学专项、产品代码
- 不合并、不部署、无付费操作

本专项回答一个问题：**在现有 Three.js / WebGL2 管线上，哪些动画、物理、声音与色彩工具值得进入 R2，哪些应该明确放弃，依据是什么。** 结论以六项可运行的最小验证和一份工具矩阵为准，不以“装了多少包”为准。

## 1. 六项验证与硬指标

| # | 能力 | 技术路线 | 产物 | 可核验指标 |
|---|---|---|---|---|
| 1 | 程序化玉石、青铜、动态灵纹 | Three.js r187 + TSL 节点材质；玉璧 `ExtrudeGeometry`、青铜鼎 `LatheGeometry` | `artifacts/01-materials.mp4` | 1280×720 / 24fps / 6.0s / 144 帧 / 4.54 MB；`ffmpeg -f null` 解码 0 错误 |
| 2 | 电影感镜头与多轨时间轴 | GSAP 3.15 时间轴，五条独立轨道（机位、调色、标题、尾卡、淡入淡出），五镜含一次硬切 | `artifacts/02-cinematic.mp4` | 10.0s / 240 帧 / 2.49 MB；逐帧 `seek` 渲染，无墙钟依赖 |
| 3 | 言落 / 卷宗 / 神识 交互动画 | Canvas 2D + Anime.js v4 时间轴（`seek(ms)` 已验证帧精确）；3749 个字形粒子 | `artifacts/03-ui-forms.mp4` | 12.0s / 288 帧 / 1.81 MB；三段各 4s |
| 4 | 落石与自然物体物理 | Rapier 0.21：地形三角网格 + 360 个凸包刚体，120 Hz 定步长，24 Hz 采样回放 | `artifacts/04-rockfall.mp4` | 10s 模拟 / 8s 回放 / 192 帧；静止率 97.8%；穿地采样 0；最小离地 +0.019 m；两次独立运行轨迹 SHA-256 完全一致 |
| 5 | 原创灵气 / 天象声效 | Web Audio（`node-web-audio-api`）纯合成：玉磬模态、青铜非谐分音、涡流带通扫频、棕噪雷声 + 卷积尾、风水环境床 | `artifacts/audio/jx-soundscape-24s.wav` + 5 条分轨 | 48 kHz / 16-bit / 24.0s；母带峰值 0.772、RMS 0.077；涡流 300→900 Hz 频带能量反转 14× |
| 6 | 可重复渲染与导出 | Playwright 逐帧截图 → FFmpeg libx264；同一 1s 窗口双跑对比 | `artifacts/05-ui-sound-12s.mp4` + 校验报告 | UI 与落石两场景：24 帧逐帧 SHA-256 全同，编码后 MP4 SHA-256 也全同 |

附加核验（不占六项名额）：Blender 5.3 内置 **OpenColorIO 2.5.0** 的 Standard / AgX / Filmic 视图变换，以及 **OpenEXR** 半浮点往返。EXR 6.0 高光往返误差 0；4.0 线性高光经 AgX 压到 0.930，而 Standard 为 1.825（已过 display-referred 1.0）。

## 2. 产物索引

| 文件 | 内容 |
|---|---|
| `artifacts/01-materials.mp4` | 玉璧 + 青铜鼎 + 石座，轨道镜头 6s |
| `artifacts/02-cinematic.mp4` | 夜景石灯五镜，含推、移、摇臂、硬切、拉远 |
| `artifacts/03-ui-forms.mp4` | 言字粒子归位 → 卷宗展开 → 神识径向场 |
| `artifacts/04-rockfall.mp4` | 360 块落石从山坡落下、碰撞、堆积 |
| `artifacts/05-ui-sound-12s.mp4` | 交互动画 + 原创声效的 A/V 合成 |
| `artifacts/audio/jx-soundscape-24s.wav` | 24s 声景母带（玉磬 / 青铜 / 涡流 / 雷 / 环境床） |
| `artifacts/audio/spectrogram.png` | 母带对数频谱图，可见分音横线与涡流斜扫 |
| `artifacts/color/hdr-test.exr` | 128×64 三通道 float EXR，含 6.0 高光 |
| `artifacts/stills/*.jpg` | 11 张关键帧，便于快速浏览 |
| `docs/EVIDENCE.md` | 哈希、测量值、复现判据 |
| `docs/TOOL-MATRIX.md` | 工具取舍矩阵（采用 / 试验 / 观察 / 不采用） |
| `docs/LICENSES.md` | 许可证台账与分发注意事项 |
| `docs/VERSIONS.md` | 版本、环境、磁盘与产物哈希 |
| `HANDOFF-R2-ANIM.md` | 给 R2 的一页接任索引 |

## 3. 复现

实验工程与仓库分离：仓库只保存源码、锁文件和产物，`node_modules` 与逐帧 PNG 不入库。

```bash
# 1. 依赖（Node 22+；本机实际用 v22.23.2 运行）
npm ci --registry https://registry.npmjs.org

# 2. 物理轨迹（确定性，必须先跑，render-physics 依赖 out/physics/traj.bin）
node src/physics-sim.mjs

# 3. 全部渲染（约 8–10 分钟，SwiftShader 软件 WebGL2）
node src/render-all.mjs

# 3b. 只重算清单，不重渲染
node src/render-all.mjs --assemble

# 4. 双跑一致性（各 24 帧，约 40 秒）
node src/render-verify.mjs

# 5. 声效（24s 母带 + 5 条分轨）
node src/audio-render.mjs

# 6. OCIO / EXR（用 Blender 自带 Python）
"$JX_BLENDER_ROOT/5.3/python/bin/python.exe" src/ocio-check.py
```

说明：

- `src/lib/browser.mjs` 默认寻找 `%LOCALAPPDATA%/ms-playwright/chromium-1248/chrome-win64/chrome.exe`；其他机器用 `JX_CHROME` 指向 Chromium/Chrome 可执行文件。
- 无 GPU 的 CI 也能跑：Chromium 以 `--use-angle=swiftshader --enable-unsafe-swiftshader` 启动，Three.js 用 `forceWebGL: true`。代价是 1280×720 下每帧约 0.26–0.68 s。
- 所有画面由 `renderAt(t)` 驱动，不用 `requestAnimationFrame` 累积时间；这是逐帧可复现的前提。
- `out/` 下逐帧 PNG 可随时删除，MP4、WAV、JSON 回执保留即可。

## 4. 源码结构

```text
src/
  lib/browser.mjs        静态服务器 + Chromium 启动
  lib/frames.mjs         逐帧捕获、x264 编码、ffprobe、解码校验、SHA-256
  lib/terrain.mjs        种子化 value noise / fBm / 地形高度
  lib/materials.js       TSL 玉、青铜、石、岩、松、天、地形材质
  materials.html         材质场景
  cinematic.html         GSAP 五轨时间轴与夜景五镜
  ui.html                言落 / 卷宗 / 神识（Canvas + Anime.js）
  physics.html           Rapier 轨迹回放（16 种凸包 + InstancedMesh）
  physics-sim.mjs        Node 侧物理模拟与双跑校验
  audio-render.mjs       Web Audio 离线合成、分轨、测量
  audio-analyze.py       频谱图与包络图
  ocio-check.py          OCIO 视图变换 + EXR 往返
  render-*.mjs           各实验的渲染入口
  render-all.mjs         总入口与清单
  render-verify.mjs      双跑一致性
```

## 5. 已知限制（不要当成最终美术）

- 材质实验是**技术验证**：玉偏深绿、灵纹略像孔雀石；青铜偏暖铜、锈迹较淡。参数已在 `lib/materials.js` 中集中，可继续调，但本轮不追求最终质感。
- 电影化场景是**夜景低照度测试**：地表细节少，松树为圆锥简化体，石灯是剪影加暖窗。镜头运动、硬切与多轨 `seek` 已验证，不代表最终场景。
- 交互三段是**形态探索**：字形粒子、卷宗纸纹、神识经络均为程序化绘制；没有接入真实 UI 组件与输入事件。
- 落石是**离线预计算回放**：Rapier 在 Node 侧跑，浏览器只读轨迹。实时物理、破坏、碎块二次断裂未做。
- 声效是**纯合成声景**：无采样、无录音；未做响度标准化（LUFS）与 5.1/空间音频。
- 渲染分辨率固定 1280×720；4K、景深、运动模糊、路径追踪未纳入本轮。

## 6. 与其它专项的边界

- 不重复 PR #131 的数学物理实验（大气、G-buffer 重打光、水体、地形、灵气场、闪电、HPC、镜头 CoC/超焦距/EV/阻尼）。
- 不重复 PR #132 的艺术资产储备索引。
- 不修改 PR #127–#132 的分支、工作树与审查任务。
- 文学专项（JX-NARRATIVE）与 R1 终审不受影响；本分支不合并、不部署。
