# L4c 接口映射、合法样本与工程接续任务

状态：L4c 工程交接候选。把 `L4C-DIRECTOR.md`／`L4C-CHARACTERS.md` 的文学机制映射到 #137 已冻结的叙事引擎接口（`apps/api/src/narrative-engine/`），给出最小原型（`literary-director.ts`）与交给 DeepSeek/Codex 的实现任务。**本目录不改任何既有引擎文件**；原型为纯函数新增文件，可独立验证、独立删除。

## 一、设计→接口映射总表

| 文学机制 | 已有接口 | 缺口 | 落点 |
| --- | --- | --- | --- |
| 场景意图构造 | `SceneInput.task / sceneType / intent / actions` | sceneType 无注册表 | T7 |
| 人物秘密表演 | `KnowledgeEntry.promptHint`、`visibility:'hidden'`、`narrator.mustNotState` | —（够用，见 §三 S4） | 用法示范 |
| 多版本记忆 | `MemorySignal(kind:'fact', ownerNpcId)` | 无版本标签，两条版本会互相覆盖语义 | T3 |
| 幕间人生 | `offstage/unknown` 分区、`MemorySignal` 留痕 | 无 agenda 表示与调度 | T2（原型已给） |
| 动态线索召回 | `LiteraryMemory.context()` 全量回传 signals | 开放线多时 prompt 爆炸，无选线策略 | T1（原型已给） |
| 人物声音演化 | `voice.style / motifs / samples` | 无更新规则 | T6 |
| 关系演化 | `MemorySignal(kind:'relationship')` | 无五账表示 | T2/T3 附带 |
| 不可靠叙述 | `trace.speaking: truth\|lie\|mistake\|rumor` | 档案/书信体的引用与在场检查误伤 | T4 |
| 行动方向语义 | `SemanticAuditor` + `compareSemanticClaims` | 未接真实模型，付/收方向未验证 | T5 |
| soft 处置 | `Violation` hard/soft 分级 | soft 无审阅通道 | T8 |

## 二、五篇作品的取样映射（文学信号→引擎字段）

| 作品 | MemorySignal 取样 | 说明 |
| --- | --- | --- |
| 《残灯录》 | `promise:sig_ledger("名册照着清点人数", open)`；`debt:sig_oillamp("灯油账", open, ownerNpcId:shen)`；`fact:sig_roster127("名册127人与碑121人之差", ownerNpcId:shen, visibility:'private')` | 隐藏承诺 `fact_promise_mother` 走 `visibility:'hidden'`+`promptHint:"他对这笔账的态度过于熟练"` |
| 《断水》 | 每份材料一条 `fact` 带不同 `ownerNpcId`（贺朝雨/戒律堂/闻砚/器物志），永不合并；`foreshadow:sig_swordcase("剑鞘与'早归'字条", open)` | 尾声作者镜头处 `narratorMayState` 提升：真相解禁后方可明说 |
| 《天劫在城外三十里》 | `promise:sig_noodles("回来吃面", open→closed(不兑现)）`；`place:sig_wutong("文昌巷旧槐位置")`；`fact:sig_arrayeye("阵眼钥匙归城里", public)` | 心魔=未兑现承诺的具象化；半回收（"面就坨了"）合法 |
| 《鞋样子》 | `promise:sig_return("等我结丹就回来", open→烂尾）`；`foreshadow:sig_shoepattern("鞋样子·四十二双", open)`；`relationship:sig_gap("元和十七年冷战八年")` | 书信=不在场人物的合法出场方式 |
| 《焚稿》 | 两条 `fact` 同事件不同版本（水缸版/转进版）+ `voice` 样本随版本漂移 | 记忆版本以声音为传感器 |

## 三、合法样本清单（供校验器夹具化；文学侧已声明，工程侧负责转夹具）

接任约定（L4C-HANDOFF §7 共同裁决）：**误伤修校验，不修文学**。以下样本均为合法文学手法，预期校验行为如下：

| # | 样本 | 手法 | 预期 | 若现状误伤 |
| --- | --- | --- | --- | --- |
| S1 | 《断水》材料二（档案腔）点名收禁中的郁小冬等"不在场者" | 制度文本引用 | soft `ABSENT_NAME` 或经 `mentionedAbsent` 声明后放行 | T4：按材料分节声明；引文内实体降级 |
| S2 | 《鞋样子》书信中双方互称（收信人不在场） | 书信体 | `sceneType:'书信'` 下收/发信人视作话语参与方 | T4：epistolary 降级路径 |
| S3 | 《焚稿》卫沉舟水缸版与转进版并存 | 记忆偏差 | 两版本各为 `fact`，trace 标 `truth`/`mistake`；不得 hard | T3 |
| S4 | 《残灯录》"他点的什么头，守到今天" | 秘密表演 | 不触发 `FORBIDDEN_FACT`（未确认承诺内容） | 语义审计提取 claim 时不得升格为事实 |
| S5 | 《断水》尾声作者镜头明说雪夜真相 | 解禁后确认 | 对应场景 `narratorMayState` 已含该事实；允许 | 无需改 |

## 四、最小原型（已实现并验证）

`apps/api/src/narrative-engine/literary-director.ts`，纯函数、零依赖于 IO：

1. **`selectSignalsForRecall(signals, context)`** —— 动态线索召回。按"在场 owner／地点／任务关键词／kind／到期升值"打分，预算内 top-k 召回，其余 `deferred` 并附原因；**hidden 信号永远不进召回**（直接 deferred）；任何信号不丢失。直接回答 L4C-HANDOFF §5.5 的"极端多线时的选线策略"。
2. **`stepOffstage(agendas, worldMinute)`** —— 幕间人生步进器。agenda（生计/关系/私愿线）带时间窗与依赖，随世界时间确定性推进，产出幕间事件（供宿主渲染为痕迹/传闻）。回答"没有已证实的人物独立生活模拟器"的表示与调度缺口。

测试：`literary-director.test.ts`（vitest），覆盖打分、预算、hidden 排除、到期升值、确定性排序、agenda 激活/完成/依赖失败/事件上限。全量 `vitest run src/narrative-engine` 与 `tsc --noEmit` 在本分支通过，证据见 `L4C-REPORT.md`。

**原型明确没做**：不落库、不接宿主、不改 `LiteraryMemory` 内部、不碰 adapter/engine/validate、不做真实模型调用。

## 五、交给 DeepSeek/Codex 的工程任务

| # | 任务 | 验收 | 禁区 |
| --- | --- | --- | --- |
| T1 | 把 `selectSignalsForRecall` 接入 `LiteraryMemory.context()`（可选开关，默认 off） | 80 场长局实验：open 伏笔零丢失、prompt 字符数有上限报告 | 不改变 staged/commit 语义 |
| T2 | agenda 落 `NarrativeMemoryStore`（scope 内），`stepOffstage` 挂世界时钟 | 回档后 agenda 状态一致；跨存档隔离 | 不写正式数据库 |
| T3 | `MemorySignal` 增加版本标签（如 `versionOf`） | S3 夹具通过；旧数据可读 | 不自动合并版本 |
| T4 | 校验器引文/材料分节处理：`mentionedAbsent` 分节声明、引文内实体降级 | S1/S2 夹具由误伤转放行；既有 13 场景回归零破坏 | 不关掉缺席检查 |
| T5 | `SemanticAuditor` 接独立模型抽取行动方向（付/收） | 真实调用前不得报召回率；接上后报告误报/漏报 | auditor 不看 trace |
| T6 | voice 样本事件驱动更新（触发器见 `L4C-CHARACTERS.md` §五） | 声音漂移只在事件后发生 | 不随机改写 |
| T7 | `sceneType` 注册表（软提示词典） | 新增场型走注册表 | 不做硬模板 |
| T8 | soft 审阅队列：soft 不自动杀稿，进人工/独立审阅 | 抽样审阅记录 | hard 边界不动 |

## 六、边界

- 本文件与原型不含真实付费 API 调用；不冒充产品生成结果；#129 冻结实验未触碰。
- 新增世界事实均为候选（见各作品头注），不进 Canon、不进生产默认、不合并 main。
- 旧留出题未用于本轮任何验证；L4c 自评不构成采用声明。

——L4c 接口映射完。
