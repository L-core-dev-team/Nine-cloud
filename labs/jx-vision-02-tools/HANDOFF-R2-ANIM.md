# R2 动画与电影演出 · 接任索引

> 给进入 R2 产品化的同学。先读 `README.md` 与 `docs/TOOL-MATRIX.md`；本页只留**决策、接口、风险、下一步**。
>
> 当前状态：实验完成，Draft 分支，**未合并、未部署**。R1 终审结束后由作者决定吸收范围。

## 1. 建议的 R2 技术栈（按层）

| 层 | 选择 | 理由 |
|---|---|---|
| 实时画面 | Three.js r187 + TSL，WebGPU 优先、WebGL2 回退 | 已有材质/地形/镜头三套验证；TSL 可把玉、青铜、灵纹做成节点而非贴图 |
| 作者时间轴 | GSAP 3.15 | 五轨（机位/调色/字幕/尾卡/淡出）已跑通；`seek` 可离线逐帧，也可实时播放 |
| 界面微动效 | Anime.js 4.5 | 已验证 `seek(ms)` 帧精确；适合言落、卷宗、神识这类 DOM/Canvas 形态 |
| 物理 | Rapier 0.21 | 360 凸包 + 地形三角网格，双跑轨迹完全一致；可烘焙，也可放 Worker |
| 声音 | 运行时 Web Audio / Tone.js；离线 node-web-audio-api | 同一套 Web Audio 语义；离线可出分轨，不引入第二套音频栈 |
| 成片 | Playwright Chromium + FFmpeg | 逐帧确定、可校验；1 秒窗口双跑帧与 MP4 哈希全同 |
| 色彩 | OCIO（AgX 为基准）+ OpenEXR 中间帧 | 4.0 高光 AgX→0.93、Standard→1.83；EXR 往返误差 0 |
| 资产 | Blender 5.3（预处理，不进运行时） | 几何、UV、材质烘焙、EXR 读写 |

## 2. 可直接复用的文件

| 需求 | 文件 | 说明 |
|---|---|---|
| 逐帧捕获 / 编码 / 回执 | `src/lib/frames.mjs` | `captureFrames`、`encodeVideo`、`probeVideo`、`decodeCheck`、`writeReceipt` |
| 静态服务器 + Chromium | `src/lib/browser.mjs` | SwiftShader 参数、`JX_CHROME` 覆盖、`openPage` |
| 确定性地形 | `src/lib/terrain.mjs` | 种子化 value noise / fBm / `terrainHeight` |
| 程序化材质 | `src/lib/materials.js` | 玉、青铜、石、岩、松、天、地形；参数集中 |
| 多轨镜头范例 | `src/cinematic.html` | 五轨 GSAP、五镜、硬切、标题/尾卡 |
| 界面形态范例 | `src/ui.html` | 3749 粒子归位、卷宗展开、神识径向场 |
| 物理模拟与回放 | `src/physics-sim.mjs`、`src/physics.html` | 网格布点、凸包、轨迹 bin、InstancedMesh |
| 原创声效 | `src/audio-render.mjs` | 模态/非谐/扫频/棕噪/卷积；母带 + 分轨 |
| 可重复性校验 | `src/render-verify.mjs` | 双跑逐帧 SHA 与 MP4 SHA |
| 一键渲染 | `src/render-all.mjs` | 全量或 `--assemble` 只出清单 |

## 3. 接入产品前的五个决策点

1. **时间轴归属**：镜头与调色由作者编辑，还是由程序按剧情驱动？若作者编辑，建议把 `cinematic.html` 的轨道抽成 JSON（或 Theatre 导出），运行时只读关键帧；若程序驱动，直接复用 GSAP 的 `progress`。
2. **物理是否实时**：本轮是“Node 烘焙 → 浏览器回放”。若玩法需要交互落石，把 Rapier 放 Web Worker，固定 1/60 步长，渲染插值；否则保持烘焙，最稳。
3. **音频栈只能有一套**：运行时统一 Web Audio（必要时 Tone.js 编排）；不要再引入 SuperCollider 或第二个原生音频服务。
4. **先定色彩 view**：AgX 还是 Standard，必须一次定死；材质、贴图、后期、UI 全部按同一 view 验收，否则“电影感”会在不同人屏幕上分裂。
5. **程序化优先、贴图克制**：玉/青铜/灵纹用 TSL 节点；贴图只做遮罩外增强，延续 PR #132 的 G-buffer 重打光原则，避免 AI 生成纹理直接上主表面。

## 4. 已知风险

- **性能数据不代表真机**：所有帧时间来自 SwiftShader 软件 WebGL2；RTX 5090 上的真实帧率、TSL 编译时间、阴影开销都要重测。
- **GSAP 许可是“免费商用标准许可”，不是 OSI 开源**；团队扩大或转售动画运行时时需复核。
- **Rive 导出付费、Remotion 超过 3 人付费**；本轮均未采用，R2 若要用先走预算。
- **跨机哈希不稳定**：同机同版本可复现；跨机请比较帧数、时长、解码错误、PSNR，不要比 SHA。
- **字体依赖**：交互实验用 Windows 自带 KaiTi；产品必须自带可商用中文字体，否则字形与断行会变。
- **物理初始重叠**：这是本轮踩过的最大坑；任何新落石/碎块场景，先做布点间距检查，再调 CCD。

## 5. 下一步（建议顺序）

1. 在真实 GPU 上重跑 `materials.html` 与 `cinematic.html`，记录帧时间、TSL 编译时间、画质差异。
2. 把电影镜头的相机轨道导出为 JSON，交给作者做可视化编辑；确定“作者时间轴”的产品形态。
3. 选一个真实场景，替换玉/青铜/灵纹材质，和 Canon 美术逐项对照（色相、粗糙度、灵纹频率）。
4. 决定落石是烘焙还是实时；若实时，先做 60 块级的 Worker 原型，再扩到 360。
5. 用 OCIO 固化 AgX 基线，出一张“同一 HDR 场景三 view”对比图给美术签收。
6. 声音先做三个交互事件（言落、卷宗、神识）的 1–2 s 短音效，验证与动画的同步，再谈 24 s 声景。

## 6. 不要做

- 不要重复 PR #131 的数学物理实验（大气、G-buffer 重打光、水体、地形、灵气场、闪电、HPC、镜头 CoC/超焦距/EV/阻尼）。
- 不要重复 PR #132 的艺术资产储备索引。
- 不要把实验工程的 `node_modules`、逐帧 PNG、本机绝对路径带进产品仓库。
- 不要在 R1 终审期间修改 PR #127–#132、正式 Canon 或文学专项。
- 不要把本轮材质/镜头当成最终美术；它们是**技术验证**，参数可调、观感可推翻。
