# 工具矩阵 · JX-VISION-02 动画与电影演出

结论分四档：

- **采用**：本轮真实跑通，有产物或硬指标。
- **试验**：已安装并做过最小探测，但未成为主路线。
- **观察**：只做资料/许可证评估，或保留为后续候选，本轮不装。
- **不采用**：有明确理由（许可、维护、技术重叠、运行时不匹配）。

> 版本与许可的逐项台账见 `LICENSES.md` 与 `VERSIONS.md`。本表只回答“为什么”。

## 1. 实时渲染与程序化材质

| 工具 | 版本 | 许可 | 结论 | 依据 |
|---|---|---|---|---|
| Three.js | 0.187.0 | MIT | **采用** | `WebGPURenderer` 在无 WebGPU 时以 `forceWebGL: true` 回退 WebGL2；TSL 节点材质编译 53 ms 并成功出图；材质、电影、落石三场景共用 |
| TSL（Three Shading Language） | 随 r187 | MIT | **采用** | 玉的透射/清漆、青铜锈层、灵纹脉冲全部用节点表达；`three/tsl` 未导出 `atan2`，改用双参 `atan(y,x)` |
| TSL Textures | 3.0.5 | MIT | **试验** | 已安装并核对许可（生成图像可商用）；本轮纹理主要自写 TSL，未深度依赖其函数 |
| three-mesh-bvh | — | MIT | 观察 | 当前场景三角面 < 20 万，CPU 拾取与视锥剔除够用；等真实场景过百万面再评估 |
| postprocessing | — | MIT | 观察 | `RenderPipeline` + `bloom` 已满足本轮；引入额外后期栈会与 TSL 管线重复 |

## 2. 时间轴、动效与界面形态

| 工具 | 版本 | 许可 | 结论 | 依据 |
|---|---|---|---|---|
| GSAP | 3.15.1 | GreenSock Standard License（免费商用） | **采用** | 电影实验用五条独立轨道（cam / grade / title / endCard / fade），`timeline.seek(t)` 逐帧确定；硬切用 `set` 实现 |
| Anime.js | 4.5.0 | MIT | **采用** | 交互实验用 3749 个粒子 + 分段补间；实测 `createTimeline({autoplay:false}).seek(ms)` 帧精确：0/250/500/750/1000 ms 对应 x=0/25/50/75/100，stagger 值同步正确 |
| Tween.js | 25.0.0 | MIT | 观察 | 已安装，未用于成片；缺少时间轴编排与可回放 seek，单补间场景可替代 GSAP |
| Motion（motion.dev） | 14.x | MIT | 观察 | 与 GSAP 功能重叠；本轮未安装，避免多套动效运行时 |
| Theatre.js core | 0.7.2 | Apache-2.0 | 观察 | 已安装未接入；studio 为 AGPL-3.0，且离线成片不需要运行时关键帧编辑器 |
| Rive | runtime | MIT（编辑器订阅制） | **不采用** | runtime 开源，但导出无水印需付费订阅；本轮无预算，且 Canvas/TSL 已能覆盖 |
| Motion Canvas | 3.17.x | MIT | 观察 | 时间轴优先的 2D 视频框架；与现有 Canvas + Playwright + FFmpeg 管线重叠，暂不引入 |

## 3. 物理与自然运动

| 工具 | 版本 | 许可 | 结论 | 依据 |
|---|---|---|---|---|
| Rapier | `@dimforge/rapier3d-compat` 0.21.0 | Apache-2.0 | **采用** | 地形三角网格 + 360 个凸包刚体，120 Hz 定步长；静止率 97.8%，穿地采样 0，最小离地 +0.019 m；两次独立运行轨迹 SHA-256 完全一致 |
| Ammo.js | — | zlib | **不采用** | 上游维护停滞、npm 包装陈旧；与 Rapier 能力重叠且确定性/工具链更弱 |
| 自写解析落体 | — | — | 观察 | 单块抛物线可用；多体碰撞、堆叠、摩擦需要完整求解器，不值得自研 |

## 4. 声音

| 工具 | 版本 | 许可 | 结论 | 依据 |
|---|---|---|---|---|
| Web Audio API | W3C | 标准 | **采用** | 离线 `OfflineAudioContext` 合成 24s 母带；所有层可用振荡器、噪声、滤波器、卷积器表达 |
| node-web-audio-api | 2.3.0 | BSD-3-Clause | **采用** | Node 侧渲染 24s / 48 kHz / 双声道，并导出 5 条分轨；Rust 实现，无需浏览器 |
| Tone.js | 15.1.22 | MIT | 观察 | 已安装；适合浏览器运行时编排，但离线母带用原生 Web Audio 更可控，本轮未接入 |
| SuperCollider | 3.x | GPL-3.0 | **不采用** | 可 `scsynth -N` 非实时渲染，但会引入第二套音频栈与 GPL 运行时；项目目标运行时是 Web Audio，收益不抵复杂度 |
| 采样库 | — | — | 不采用 | 本轮明确“原创声效”，全部由振荡器 + 种子噪声合成，无采样版权问题 |

## 5. 视频合成与导出

| 工具 | 版本 | 许可 | 结论 | 依据 |
|---|---|---|---|---|
| Playwright Chromium | 1248 | Apache-2.0 | **采用** | `page.evaluate(renderAt)` + 双 rAF + `screenshot` 逐帧捕获；UI 场景 255 ms/帧，落石 427 ms/帧 |
| FFmpeg | 8.1.1 gyan full | GPL（构建） | **采用（工具）** | libx264 crf16 / yuv420p / faststart；`ffprobe` 验证；`-f null` 解码 0 错误；A/V 合流 |
| Remotion | 4.0.547 | Remotion License（个人/≤3 人免费） | 观察 | 许可可用，但需再装 React/Chromium 工具链（约 200 MB）；与现有逐帧管线重叠，本轮不装 |
| Motion Canvas | 3.17.x | MIT | 观察 | 同上，时间轴 2D 专用；若 R2 需要纯图形片头可再评估 |
| webm-muxer | — | MIT | 观察 | 浏览器内封装 WebM 的候选；本轮统一走 FFmpeg MP4，未接入 |

## 6. 色彩与 HDR

| 工具 | 版本 | 许可 | 结论 | 依据 |
|---|---|---|---|---|
| OpenColorIO | 2.5.0（Blender 内置） | BSD-3-Clause | **采用（核验）** | 加载 Blender `config.ocio`；Standard / AgX / Filmic 三视图对同一组线性色返回不同结果；4.0 高光 AgX→0.930、Standard→1.825 |
| OpenEXR / OpenImageIO | OIIO 3.1.16 | BSD-3 / Apache-2.0 | **采用（核验）** | 128×64 三通道 float EXR，6.0 高光写入读出误差 0；zip 压缩 21.7 KB |
| Blender | 5.3.0 | GPL-2.0-or-later | **采用（工具）** | 仅用于色彩/HDR 核验与后续资产预处理；不进入 Web 运行时，不产生 GPL 链接问题 |
| FFmpeg 色彩管理 | 8.1.1 | GPL | 观察 | 可做 LUT/tonemap，但本轮把色彩决策放在 OCIO，避免两套变换叠加 |

## 7. 其它候选（本轮不装，留档）

| 工具 | 许可 | 判断 |
|---|---|---|
| Blender MCP（`ahujasid/blender-mcp`） | MIT | 有价值：让代理直接驱动 Blender 做资产与镜头预演；本轮未验证，列入 R2 候选 |
| culori | MIT | 已安装未用；后续做调色板/色差计算比手写更稳 |
| `three-mesh-bvh` + `postprocessing` | MIT | 等真实场景规模上来再引入，避免现在增加依赖面 |
| Rive / Theatre studio | 订阅 / AGPL | 分别受付费与 AGPL 约束，不进入产品依赖 |

## 8. 选型结论（一句话版）

**实时画面用 Three.js r187 + TSL；作者时间轴用 GSAP，界面微动效可用 Anime.js（两者都可 seek）；物理用 Rapier 离线预计算；声音用 Web Audio（离线用 node-web-audio-api，运行时可用 Tone.js）；成片用 Playwright 逐帧 + FFmpeg；色彩交接用 OCIO/EXR；Remotion、Motion Canvas、Theatre、Rive 暂不进入主线。**

