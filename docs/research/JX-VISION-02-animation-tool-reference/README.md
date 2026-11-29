# 九霄 JX-VISION-02 · 高级动画、程序化艺术与电影演出参考记录

- 日期：2026-11-28（会话日期）
- 类型：作者提供的外部参考及 GPT 技术分析归档；辅助研究，非正式方案、非执行命令、非技术选型批准。
- 适用范围：JX-VISION-02 UI、艺术、交互与全栈主线，供 R2 及后续阶段按需参考。
- 权威设计：[Claude 最终方案](../../design/JX-VISION-02/final/README.md)。
- 执行入口：[JX-VISION-02 执行台账](../../execution/JX-VISION-02/README.md)、[#127](https://github.com/L-core-dev-team/Nine-cloud/pull/127)。
- 原作者要求：本轮提供的材料和回答同步 GitHub；DeepSeek 执行提示词由作者另行发送，**不收入本记录**。
- 原始截图是作者从网上看到后转发的第三方文字图，来源账号和原始网页不明。下文保存完整人工转录，不转载截图二进制或宣称拥有原作者版权。工具分析与外部原文明确分开。
- 本记录不声称工具已安装、实验已运行或生产代码已修改。真实安装与测试结果由后续独立工具补充专项另行交付。

## 1. 作者提供的参考图：全文转录

作者附图并说：“刚刚在网上刷到的”。

> 为什么有些人用 Claude Code 做出来的视频堪比专业动画，而有些人做出来的只有几个方块和文字在屏幕上乱飞？其实，关键在于有没有给 AI 配备合适的工具。
>
> 这里给大家介绍 8 个非常有意思的代码创作工具。
>
> ① Three.js：负责三维场景。无论是地球、机械零件还是宇宙星系，都可以通过代码构建，还能控制灯光、镜头和粒子效果。
>
> ② Anime.js：负责动作编排，让文字、图形和各种物体按照指定节奏运动。
>
> ③ Tween.js：负责平滑过渡，让物体的移动、旋转和缩放变得更加自然。
>
> ④ Ammo.js：物理引擎，让虚拟物体拥有重力、碰撞、摩擦等物理效果，甚至可以模拟建筑坍塌。
>
> ⑤ TSL Textures：负责生成物体的表面纹理，比如金属的光泽、木头的纹路、岩石的粗糙感。
>
> ⑥ SuperCollider：通过代码合成声音，包括音乐、机械声、科幻音效等。
>
> ⑦ Remotion：通过代码制作视频，把不同画面、字幕、动画和声音按照时间轴组织起来。
>
> ⑧ FFmpeg：负责视频的合成、剪辑、压缩、转码和最终导出。
>
> 这 8 个工具组合起来，基本覆盖了从三维建模、动画制作、物理模拟到视频导出的整个流程。

以上是参考图转录，不是仓库的技术规范或已经验证的结论。

## 2. GPT 本轮技术分析（保留全部实质性回答，执行提示词除外）

### 2.1 工具与艺术质量

这张图对九霄确实有参考价值，尤其是即将进入的 **R2 天光艺术创作阶段**。

不过，它的核心观点只说对了一半：给 AI 配备优秀工具，能够显著提高创作上限，但专业级画面还取决于艺术指导、构图、材质、灯光、镜头语言、动画编排以及模型反复观察和修改实际渲染结果的能力。

九霄现在已经拥有 Blender、ComfyUI、CUDA、WebGPU、扫描材质和数学物理实验库，基础条件相当不错。这张图中真正值得关注的是我们是否还缺少**动画编排、程序化材质、声音合成和电影化演出制作**方面的工具。

### 2.2 八个工具对九霄的实际价值

| 工具 | 在九霄中的具体用途 | 推荐程度（研究判断） |
|---|---|---|
| [Three.js](https://threejs.org/) | 三维世界、实时光影、灵气粒子、镜头、天象 | 核心 |
| [Anime.js](https://animejs.com/) | 言落、文字演出、界面切换、连续动画编排 | 极高 |
| [Tween.js](https://github.com/tweenjs/tween.js/) | 镜头移动、物体运动、平滑过渡 | 高 |
| [Ammo.js](https://github.com/kripken/ammo.js/) | 重力、碰撞、落石、刚体物理 | 按需 |
| [TSL Textures](https://boytchev.github.io/tsl-textures/) | 动态玉石、青铜、灵纹、水面、程序化材质 | 极高 |
| [SuperCollider](https://supercollider.github.io/) | 原创音乐、天劫音效、灵力声场、声音合成 | 高 |
| [Remotion](https://www.remotion.dev/) | 游戏开场、剧情过场、突破演出、宣传片 | 极高 |
| [FFmpeg](https://ffmpeg.org/) | 视频合成、剪辑、压缩与导出 | 已有环境（据此前环境报告，非本轮本机核验） |

Anime.js 与 Tween.js 存在功能重叠，不一定需要同时引入。TSL Textures 是基于 Three.js TSL 的程序化纹理集合，可以利用 GPU 生成材质效果。

### 2.3 尤其值得关注的四种工具

**TSL Textures · 程序化艺术。** 不仅能补充现有扫描材质，还能创造现实中不存在的灵玉、法器、阵纹、流动能量与空间异象。[在线效果展示](https://boytchev.github.io/tsl-textures/)。

**Anime.js · 动态交互编排。** Claude 原方案中的言落、摘句为证、神识开启、镜头转换、卷宗展开，都可以受益于统一的动画时间轴。

**Remotion · 电影化演出。** 可以制作九霄开场动画、境界突破、天劫、宗门兴衰、世界历史演变以及游戏宣传片。本轮回答提到官方对个人及符合条件的三人以内小团队提供免费许可；这不是永久许可承诺，使用前应以实际团队资格和[现行许可](https://www.remotion.dev/license)为准。

**SuperCollider · 原创声音艺术。** 让声音不再局限于播放下载来的音频，而是可以利用数学函数、频谱、滤波、调制和随机过程生成独特的修仙世界声音。

此前回答中展示的在线示意图片只用于辅助理解，不是九霄原创资产，不转载入库。以上保留相应工具入口。

### 2.4 其他值得补充的候选工具

原图中的八个工具并不代表完整的现代数字艺术生产体系。

| 技术 | 用途 |
|---|---|
| GSAP | 复杂动效、镜头与时间轴编排 |
| Motion | React 界面与物理弹簧动画 |
| Rapier | Ammo.js 的候选替代物理引擎 |
| Web Audio API | 浏览器原生动态音频与空间声场 |
| Tone.js | 浏览器程序化音乐 |
| Rive | 可交互矢量动画及状态机 |
| Theatre.js | 三维动画、镜头与关键帧编辑 |
| Motion Canvas | 代码驱动的二维动画与视频 |
| Blender Geometry Nodes | 程序化地形、植被、建筑、器物 |
| Blender Animation Nodes / 原生动画系统 | 大规模参数化动画 |
| DaVinci Resolve / Fusion | 专业电影调色、合成及后期 |
| OpenColorIO | 统一色彩管理 |
| OpenEXR | 高动态范围图像及多通道渲染数据 |

其中 Rapier 可以作为浏览器物理引擎的候选，而 Web Audio API 本身就支持三维空间音频，不必在玩家浏览器中运行 SuperCollider。

补充官方入口（供执行时核验版本、许可证及兼容性）：

- [GSAP](https://gsap.com/) / [Motion](https://motion.dev/) / [Rapier](https://rapier.rs/)
- [Web Audio API](https://developer.mozilla.org/en-US/docs/Web/API/Web_Audio_API) / [Tone.js](https://tonejs.github.io/)
- [Rive](https://rive.app/) / [Theatre.js](https://www.theatrejs.com/) / [Motion Canvas](https://motioncanvas.io/)
- [Blender](https://www.blender.org/) / [Animation Nodes](https://github.com/JacquesLucke/animation_nodes)
- [DaVinci Resolve](https://www.blackmagicdesign.com/products/davinciresolve) / [OpenColorIO](https://opencolorio.org/) / [OpenEXR](https://openexr.com/)

### 2.5 九霄可参考的创作体系

**九霄 · 天光：统一艺术指导与权威世界状态。**

| 能力层 | 候选工具 |
|---|---|
| 三维世界 | Blender · Three.js |
| 数学物理 | CUDA · Rust · Shader |
| 动态材质 | TSL · PBR · ComfyUI |
| 物理模拟 | Rapier · 程序化物理 |
| 电影化交互 | Anime.js · GSAP |
| 原创声音 | SuperCollider · Web Audio |

上述能力共同服务两个输出方向：实时交互游戏（WebGPU、WebGL、DOM）和电影级离线演出（Cycles、Remotion、FFmpeg）。

例如，未来玩家突破境界时，可以由权威游戏事件触发天象变化，Three.js 渲染天地异象，TSL 生成动态灵纹，物理模拟驱动环境变化，Anime.js 编排镜头与文字，Web Audio 播放动态声场。

这些系统共同演出同一个事件，而不是各自播放毫无关联的特效。表现层不能擅自改变真实游戏事实或权威结算。

### 2.6 补充专项的定位（仅记录分析结论，不收入执行提示词）

这一次不是重新开展 E1 环境建设，而是针对相对薄弱的动画、声音和电影化演出能力进行小型补充。前一轮回答推荐由 DeepSeek V4.1 Flash 承担工具补充，最高思考强度；作者将另行向该模型提供完整执行提示词。

建议关注六类能力：程序化玉石/青铜/灵纹、电影镜头和多轨动画、言落/卷宗/神识交互、落石与自然物体运动、原创灵气/天象声效、短动画渲染和视频导出。它们是候选验证方向，不是强制安装全部工具的命令，不修改现有 R2 验收路线。

此前回答并未逐项核验本地机器的实际安装情况，因此不能断言哪些已经安装、哪些缺失。工具、版本、兼容性、许可和实际产物由补充专项独立核验；避免重复 #128、#131、#132 的有效工作。

## 3. 与已有成果的关系及协作边界

本轮作者已经明确：UI 与文学是两项独立任务；Claude 原定总体方案做得不错，后续是在其方案下实施，而不是重新制定方案。GPT 额度恢复后，先让其独立审查完 R1 再决定后续，不由辅助专项提前启动 R2。文学专项可以独立继续推进。

| 既有资源 | 定位 |
|---|---|
| [#124](https://github.com/L-core-dev-team/Nine-cloud/pull/124)、[#126](https://github.com/L-core-dev-team/Nine-cloud/pull/126) | Claude 原创方案、历史原型、视觉帧、实验脚本与最终设计；不因新增工具而淘汰或重做 |
| [#127](https://github.com/L-core-dev-team/Nine-cloud/pull/127) | R1 正式执行、独立终审及恢复；不得干扰 |
| [#128](https://github.com/L-core-dev-team/Nine-cloud/pull/128) | E1/E2 本地环境建设与验收，优先复用 |
| [#129](https://github.com/L-core-dev-team/Nine-cloud/pull/129) | JX-NARRATIVE 独立文学线，L0–L5 自行推进，不属于本工具研究 |
| [#130](https://github.com/L-core-dev-team/Nine-cloud/pull/130) | 玩法与世界演化研究，R4/R5 候选参考，不是正式 Canon |
| [#131](https://github.com/L-core-dev-team/Nine-cloud/pull/131) | R2 数学物理与图形预研，含成功与失败实验 |
| [#132](https://github.com/L-core-dev-team/Nine-cloud/pull/132) | R2 艺术资产储备、许可台账与样本 |

Claude 原有研究帧、实验源码和资产生产体系见 [前序原型](../../design/JX-VISION-02/claude-proposal/frames/)、[最终方案帧](../../design/JX-VISION-02/final/frames/)、[实验源码](../../design/JX-VISION-02/final/lab/)、[资产生产体系](../../design/JX-VISION-02/final/09-资产生产体系.md)。此前会话按变更文件清单统计的 53 份 WebP、6 个 HTML 页面、10 个 Python 实验脚本包括历史及失败原型，不等同正式合格资产；未提交的中间产物不在本记录确认范围内。

## 4. 归档口径

本文件保存的是用户转发文字图的完整转录、本轮 GPT 全部实质性工具分析和项目边界。原始截图、第三方展示图片、会话内交互式组件及 DeepSeek 完整提示词不复制入公开仓库。参考链接为工具项目入口；原回答中的会话引用标记不具有 GitHub 可移植性。

本记录独立于生产代码和正式方案，不创建新的总体设计或新的强制门禁，不代表新工具已经验收，不要求为了工具数量而牺牲艺术质量。后续真实工具成果应由其自身分支、实验、收据与许可台账证明。
