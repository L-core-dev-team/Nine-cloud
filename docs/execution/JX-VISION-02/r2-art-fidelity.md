# 九霄 · 原作入境与潮痕

在候选工作树运行 `pnpm dev:tianguang`。本机 [进入真实行旅](http://127.0.0.1:15178/new?scene.tianguang=1)，或 [从原作手卷开始试读](http://127.0.0.1:15178/atelier/)。游戏内从「镜与声 → 画境」切换。展厅右下「画目」有全部六景，也可转入真实行旅。候选依赖本地 Docker Desktop 和项目已有的 pnpm 环境。

[看两条清障路线的有声实录](fidelity-evidence/walk-review.mp4) · [抵达渡口的同档三版](fidelity-evidence/arrival.jpg) · [三地点与三种屏宽](fidelity-evidence/three-sizes.jpg)

## 审画

| 画面 | 本轮处理 | 制作侧判断 |
| --- | --- | --- |
| [青绿手卷](fidelity-evidence/study-scroll.webp) | 从松、山、雾、水和舟的原绘制程序出图。题签、题印、竖排正文、输入和四个附页用浏览器排版。 | 松枝的横势将眼睛带向舟，右题与前景芦花给它围出空场。列为真实渡口的默认方向。 |
| [深蓝天光](fidelity-evidence/study-light.webp) | 保留船的极小尺度、暗水反射与一道橙色岸线。把时间分行、把文字落在水域下方。 | 大面积低对比暗部要在原尺寸看。固定的月牙属于原作构图。 |
| [字境](fidelity-evidence/study-words.webp) | 原程序用汉字绘山水。中央题句与输入句分开，朱字随键入内容排成路径。 | 选段可以聚焦和朗读。群山笔画作为一幅画提供整体替代说明。 |
| [神识所及](fidelity-evidence/study-field.webp) | 保留金环、蓝流、红色扰动与白色鸟点。对象名称可选读，窄屏另排。 | 桌面阅读层加入状态后，与附件的亮度结构匹配略降。神识只在试读中出现。 |
| [望气台](fidelity-evidence/study-dawn.webp) | 将右柱移回画内，调整河岸高度和暖金色分区，并恢复正文下方的木栏。实档单独运行原地形程序。 | 与附件差距最大。右岸水面仍更碎，太阳位置已对齐，木栏轮廓、岸边芦穗和天空高光仍有差异。 |
| [岑九交谈](fidelity-evidence/talk.webp) | 采用档案中的背侧身、竹篙和晨雾。实档清掉远侧疑似第二个人形与预绘鸟群。 | 人物、手和篙处于同一空间。附件 A06 是双帧，A07 是局部，不能把归档人物画稿登记为二者逐像素原件。 |

在同一份服务器投影上，比较 [冻结 A+](fidelity-evidence/a-plus.webp)、[原作入境](fidelity-evidence/fidelity.webp) 与 [潮痕](fidelity-evidence/afterlight.webp)。三张均为芦花渡 05:00、初始回合、近行机位。原作附件为酉初、固定正文和固定人物关系。它在作者本机审片页里另列，三版公平比较保留服务器时刻。旧前端的源文件与场景贴图逐项对应冻结提交，其游戏读取转到同一个隔离存档。[冻结识别记录](fidelity-evidence/baseline.json) · [各场面状态摘要](fidelity-evidence/same-state.json)

「潮痕」借用参考中的低地平线、细光带、小人物与前后景遮挡，在芦花渡用程序生成远山轮廓、河面高光和疏密不等的水纹。它保留了自由的暗水域，输入与路标更容易相互避让。但黎明时舟和落石偏小，默认采用手卷。望气台借前景木柱交代观察位置，折桂坪保留已有植物、木构与通路的空间关系。[实档望气台](fidelity-evidence/lookout.webp) · [实档折桂坪](fidelity-evidence/ridge.webp)

## 素材与运行边界

- 五种原作的绘制源在 [Claude 原型实验](../../design/JX-VISION-02/claude-proposal/lab/)。重绘工具从画景与界面的分界处导出，正文、按钮和交互使用 DOM。展厅固定选段作试读。真实行动仍由原游戏入口提交。
- 岑九画稿取自 [归档帧](../../design/JX-VISION-02/final/frames/talk.webp)。其文件 SHA-256 为 `01c83d057c0223389bee49fc7129faafafcff34a8b85410ff180655875428159`。归档清单在 A-talk-0515 项记录 SD 1.5、CreativeML OpenRAIL-M、seed 7 与 22 步。清单中的工作流产物哈希和 WebP 文件哈希分别保留。[工作流记录](../../design/JX-VISION-02/final/frames/manifest.json)
- 标题用 Zhi Mang Xing，正文用霞鹜文楷。两款字体取必要字集、使用独立内部名称，以 WOFF2 随附 OFL。源字体 SHA-256 分别以 `644e0cae`、`2d73eea9` 开头。[题签许可](../../../art/tianguang/atelier/OFL-Inscription.txt) · [正文许可](../../../art/tianguang/atelier/OFL-Passage.txt)
- 继承的三维机位、材质、人物基体及音效沿用 A+ 来源登记。候选层文件有字节数及 SHA-256，Vite 读取时核验。正式构建排除展厅、候选画稿与望气台 worker。[资产登记](../../../art/tianguang/manifest.json) · [前轮复核](revival-heritage.md)
- 实档根据地点、子地点、相机、在场 NPC、可见对象、已获事实及清障状态选景。晨间岑九近景限制在 04:45–06:15。远望时的天空用游戏太阳角驱动原型的辐亮度近似。手卷按昼夜选择绘景。「潮痕」的水纹、曝光和画面内光轴是艺术近似。神识流线是隔离的定帧研究。上述画面不提供流体数值解或新玩法。

## 制作与验证

第一轮和修订后的 1600×900 实拍均在作者本机保留。用原图全幅缩小至 192×108，按 24×12 个区块计算亮度 SSIM 后取均值。改动明显的望气台从 0.471 提高到 0.781。前四幅修订值依次为 0.944、0.942、0.889、0.948。原始颜色与文字字体都影响结果。对岑九双帧未计算这一指标。[计算口径及两轮结果](fidelity-evidence/fidelity-metrics.json)

- 实档包含抵达、交谈、观察、摘句、携证行动、清障、斗鸦、领奖、去折桂坪、卷宗与刷新。观察和斗鸦分别开局。录像按此顺序拼接，音轨来自游戏 Web Audio 主输出。原片保留在作者本机；仓库附较小的审片版。[录制与性能数据](fidelity-evidence/verification.json)
- 桌面 Edge 对 19 个场面、三个画境、三档视口采集 171 张全幅图。同一场面的状态哈希一致。窗口折返时，望气台保留已完成的位图直到下一张可绘制。实测图形设备丢失后，WebGPU 与 WebGL2 进入文字层分别用时约 1.9、6.9 毫秒。首入 1227 毫秒，系单机单次。独立 GPU 进程内存从约 84 MiB 到 921 MiB，未做峰值和长稳测试。
- 模拟小屏键盘时将编辑面收至 390×494，保留焦点，长输入能滚动，提交按钮命中。输入「去那边」得到真实追问且修订号未变。无绕行线索从台上折返，得到 RULE_ROAD_BLOCKED，地点仍是望气台。[补充交互记录](fidelity-evidence/interaction.json)
- 修订后的望气台在白与黑两端背景采集正文和控件文字。本次 394 个可见文本采样通过各自阈值。[分画境结果](fidelity-evidence/contrast.json)
- 复核入口为 `pnpm test:tianguang <输出目录>`。设置 `JX_REVIEW_BASELINE=1` 时需在 15176 启动冻结 A+。展厅使用 `node tests/e2e/fidelity-gallery.mjs <目录>`。附加测试 `tianguang-fidelity-proof.mjs` 与 `tianguang-lookout-readability.mjs` 使用 15179 的一次性 QA 服务。全部证据可用本地工具生成。

## 尚待验收

望气台的金色天空和稀疏木栏仍与作者原图有可见差距。折桂坪沿用 A+ 绘景，人物近景限于岑九的黎明镜头。更换机位、屏幕比例与游戏分支是三件不同的事。本轮核验了画境切换和刷新续玩；跨分支回档、NPC 离场全过程、系统软键盘、真实读屏及移动设备持续帧率尚未独立验收。归档、工作流和研究 PR 按本次使用项追溯，全部历史 ZIP、模型和历轮私有草稿尚无本轮逐项复签。艺术终审留给作者。
