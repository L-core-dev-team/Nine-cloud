# 九霄 JX-VISION-02 · 高级动画、程序化艺术与电影演出工具参考

> 归档日期：2026-11-28（会话日期）。性质：辅助研究参考，非正式设计方案、非依赖选型决定、非安装验收、非执行命令。
> 正式方案仍为 [Claude JX-VISION-02 final](../../design/JX-VISION-02/final/README.md)，执行状态以 [执行台账](../../execution/JX-VISION-02/README.md) 和 [PR #127](https://github.com/L-core-dev-team/Nine-cloud/pull/127) 为准。本文不修改正式方案、Canon、R1/R2 阶段准入或文学专项。

## 1. 作者提供的参考

作者原话：「刚刚在网上刷到的」。

作者附了一张网络图文截图，主题是为何使用 Claude Code 制作的动画质量差异很大，以及八种代码创作工具如何协作。原图作者、发布页面及转载许可未提供；本仓库公开，因此仅登记内容转述，不上传原截图，不声称来源作者或许可已核验。

截图观点与完整八项工具清单（按原顺序转述）：

1. Three.js：用代码构建地球、机械零件、宇宙星系等三维场景，控制灯光、镜头和粒子。
2. Anime.js：让文字、图形和物体按指定节奏运动，负责编排。
3. Tween.js：使物体平移、旋转、缩放等过渡自然平滑。
4. Ammo.js：模拟重力、碰撞、摩擦和诸如建筑坍塌的物理现象。
5. TSL Textures：生成金属、木纹、岩石等表面纹理。
6. SuperCollider：用代码合成音乐、机械声、科幻音效等。
7. Remotion：用代码制作视频，在时间轴中组织画面、字幕、动画和声音。
8. FFmpeg：视频合成、剪辑、压缩、转码和最终导出。

截图认为合适工具是专业动画与简单方块文字动画之间的重要区别，八项合用可覆盖三维建模、动画、物理和视频导出的流程。以下是 GPT 对该观点的独立分析，不把网络图文宣传判断当成验证结果。

## 2. GPT 分析：工具不是专业艺术的充分条件

截图的核心观点只说对了一半：优秀工具显著提高创作上限，但专业级画面还取决于艺术指导、构图、材质、灯光、镜头语言、动画编排，以及模型反复观察、修改实际渲染结果的能力。

九霄前期已经建立 Blender、ComfyUI、CUDA、WebGPU、扫描材质和数学物理实验储备。这里真正值得补足的是动画编排、程序化材质、声音合成、电影化演出。实际本机安装与兼容性状态未在本次归档中重新核验；已有环境报告的 PASS、PARTIAL、NOT RUN、BLOCKED 不得混淆。

### 八项工具及项目用途

| 工具 | 九霄用途 | GPT 推荐程度（非正式选型） |
|---|---|---|
| [Three.js](https://threejs.org/) | 三维世界、实时光影、灵气粒子、镜头、天象 | 核心候选 |
| [Anime.js](https://animejs.com/) | 言落、文字演出、界面切换、连续动画编排 | 极高 |
| [Tween.js](https://github.com/tweenjs/tween.js/) | 镜头移动、物体运动、平滑过渡 | 高 |
| [Ammo.js](https://github.com/kripken/ammo.js/) | 重力、碰撞、落石、刚体物理 | 按需 |
| [TSL Textures](https://boytchev.github.io/tsl-textures/) | 动态玉石、青铜、灵纹、水面、程序化材质 | 极高 |
| [SuperCollider](https://supercollider.github.io/) | 原创音乐、天劫音效、灵力声场、声音合成 | 高 |
| [Remotion](https://www.remotion.dev/) | 游戏开场、剧情过场、突破演出、宣传片 | 极高 |
| [FFmpeg](https://ffmpeg.org/) | 视频合成、剪辑、压缩与导出 | 既有环境报告记载已具备 |

Anime.js 与 Tween.js 功能重叠，不必同时引入。TSL Textures 是基于 Three.js TSL 的程序化纹理集合；具体 GPU 后端、Three.js 版本、材质许可和效果必须在使用时验证。

### 最值得关注的四种

- **TSL Textures**：补充扫描材质，创造现实中不存在的灵玉、法器、阵纹、流动能量和空间异象。官方在线效果：[展示页](https://boytchev.github.io/tsl-textures/)。
- **Anime.js**：统一动画时间轴，可用于言落、摘句为证、神识开启、镜头转换、卷宗展开，避免孤立的动画堆砌。
- **Remotion**：离线制作开场、突破、天劫、宗门兴衰、世界历史和宣传片；上一轮回答指出个人及符合条件的小团队可能享受免费许可，实际使用须以当时官方 [许可条款](https://www.remotion.dev/license) 为准，不把免费条件当成已核验项目授权。
- **SuperCollider**：通过数学函数、频谱、滤波、调制与随机过程生成原创声音，避免只能播放下载音效。并不要求玩家浏览器运行 SuperCollider。

原回答中的四组配图是对工具效果和界面的辅助参考，并非九霄产物或本地安装证据；这里保留官方网站入口，不转载未确认权利的示意图片。

### 补充候选工具

| 工具 | 用途 |
|---|---|
| [GSAP](https://gsap.com/) | 复杂动效、镜头与时间轴 |
| [Motion](https://motion.dev/) | React 界面与弹簧动画 |
| [Rapier](https://rapier.rs/) | Ammo.js 的候选替代物理引擎 |
| [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) | 浏览器动态音频及空间声场 |
| [Tone.js](https://tonejs.github.io/) | 浏览器程序化音乐 |
| [Rive](https://rive.app/) | 交互矢量动画及状态机 |
| [Theatre.js](https://www.theatrejs.com/) | 三维动画、镜头与关键帧 |
| [Motion Canvas](https://motioncanvas.io/) | 代码驱动二维动画及视频 |
| [Blender Geometry Nodes](https://docs.blender.org/manual/en/latest/modeling/geometry_nodes/index.html) | 程序化地形、植被、建筑、器物 |
| [Animation Nodes](https://animation-nodes.com/) / Blender 原生动画 | 参数化动画；扩展兼容性按需核查 |
| [DaVinci Resolve / Fusion](https://www.blackmagicdesign.com/products/davinciresolve) | 电影调色、合成与后期 |
| [OpenColorIO](https://opencolorio.org/) | 统一色彩管理 |
| [OpenEXR](https://openexr.com/) | HDR 图像、多通道渲染数据 |

Rapier 是候选而非强制替换。Web Audio API 支持空间音频，可将 SuperCollider 的离线原创音色与浏览器实时混音分工。各项目的授权、当前版本、软件兼容性需由实际选用者核验。这里的链接是参考入口，不是本轮重新联网核验的安装证明。

## 3. 九霄创作体系建议

统一艺术指导与权威世界状态 → 六类能力 → 实时可玩体验与离线电影演出：

| 能力 | 可选技术 |
|---|---|
| 三维世界 | Blender、Three.js |
| 数学物理 | CUDA、Rust、Shader |
| 动态材质 | TSL、PBR、ComfyUI |
| 物理模拟 | Rapier、程序化物理 |
| 电影化交互 | Anime.js、GSAP |
| 原创声音 | SuperCollider、Web Audio |

实时交互游戏采用适合实际需求的 WebGPU / WebGL / DOM 等；电影级离线演出可使用 Cycles / Remotion / FFmpeg。不能把离线视频合成工具当作实时游戏引擎。

举例：玩家突破境界时，权威游戏事件触发天象变化，Three.js 渲染天地异象，TSL 表现动态灵纹，物理模拟驱动环境变化，动画时间轴编排镜头与文字，Web Audio 表现动态声场。系统共同演出同一个事件，而非各自播放无关特效。不得由视觉层伪造未发生的游戏结果。

## 4. 与已有研究及两条正式主线的关系

- UI、艺术、玩法及全栈执行：继承 Claude 的 [最终方案](../../design/JX-VISION-02/final/README.md)；[PR #127](https://github.com/L-core-dev-team/Nine-cloud/pull/127) 的 R1 独立终审仍是当前断点，等作者查看终审结果再决定下一阶段。本参考不得启动 R2 正式开发。
- Claude 原有 [前序设计帧](../../design/JX-VISION-02/claude-proposal/frames)、[最终方案设计帧](../../design/JX-VISION-02/final/frames)、[实验源码](../../design/JX-VISION-02/final/lab) 和 [资产生产体系](../../design/JX-VISION-02/final/09-资产生产体系.md) 均应继承。前序核验统计 53 份 WebP、6 个 HTML 实验页面、10 个 Python 脚本，含历史原型与失败实验，不等于已验收正式资产。
- [#128 本地环境](https://github.com/L-core-dev-team/Nine-cloud/pull/128)、[#130 玩法研究](https://github.com/L-core-dev-team/Nine-cloud/pull/130)、[#131 数学物理预研](https://github.com/L-core-dev-team/Nine-cloud/pull/131)、[#132 艺术资产储备](https://github.com/L-core-dev-team/Nine-cloud/pull/132) 是独立成果，不要求重复建设，也不因此自动合并。
- [#129 JX-NARRATIVE](https://github.com/L-core-dev-team/Nine-cloud/pull/129) 是另一条独立文学主线，不受本参考约束，不需等待 R1 终审，可按自身 L0–L5 路线推进。不得把视觉工具研究混进文学实验。
- 本轮建议的补充研究只关注缺失的动画、材质、音频、物理及电影演出能力，不机械安装所有工具。具体 DeepSeek 执行提示词由作者单独发送，明确不存入 GitHub。
- 归档不授予新权限，不修改生产代码、规则、数据库、CI、部署、既有分支或正式文档入口；也不声称本机工具已安装或实际实验已完成。

## 5. 参考材料的状态

本文件记录作者提供的网络截图内容与 GPT 对该轮问题的分析、推荐和创作体系。未提供原网络链接，未确认原图授权，公开仓库不收录原图及此前答复中的第三方辅助图像。工具相关链接供后续实际使用时验证。正式实现者可自由评估、替换或不采用；不把本参考提升为制度或新的总体方案。
