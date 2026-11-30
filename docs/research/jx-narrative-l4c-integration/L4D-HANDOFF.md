# L4D 交接：L4c.3 集成候选

状态：**L4c.3 工程候选已完成；停在 L4d 正式出题与真实付费实验入口。** 未合并 main、未部署、未启用生产默认、未发起真实付费 API 调用。

## 一、精确恢复点

| 项 | 值 |
| --- | --- |
| 仓库 | `https://github.com/L-core-dev-team/Nine-cloud` |
| 分支 | `narrative/jx-narrative-l4c-integration` |
| 工作树 | `D:\Nine-cloud-wt\jx-narrative-l4c-integration` |
| 代码冻结 SHA | `43e361927e7d33f4f07999b71ed4cd7235835b89` |
| 该 SHA 的基线祖先 | `53a6e3100d8f45743bae6c0aaf2bb83b8a742877`（#140 head；不是直接父提交） |
| Draft PR | `https://github.com/L-core-dev-team/Nine-cloud/pull/141` |
| PR base | `narrative/jx-narrative-l4c-gemini`（stacked on #140） |
| PR head | 初始为 `43e361927e7d33f4f07999b71ed4cd7235835b89`；本交接文档随后续提交更新 |
| 恢复命令 | `git fetch origin && git switch narrative/jx-narrative-l4c-integration && git reset --hard 43e361927e7d33f4f07999b71ed4cd7235835b89` |

**注意**：`43e36192` 是代码与验证文档的冻结点；`L4D-HANDOFF.md` 本身在后续文档提交中。要完整恢复“代码 + 交接”，以 PR #141 当前 head 为准；要复现代码验证，用 `43e36192`。

## 二、本 PR 的实际范围

- 基于 #137 → L4c.1 → #140 的线性提交链，集成分支从 `53a6e310` 起，不复制代码。
- 28 个文件、3,084 行新增、346 行删除（`git diff --shortstat 53a6e310..43e36192`）。
- 未修改 #129、#135、#140 的远端内容；未合并/关闭其他 PR。
- 未触碰 `D:\九霄 WEB`、R1–R5、JX-VISION-02、Canon、数据库、部署。

## 三、已保留

- #137 / L4b.1 的叙事状态投影、可见性、事务隔离、确定性校验。
- L4c.1 的五篇原创作品、`selectSignalsForRecall`、`stepOffstage`、`OffstageAgenda`、人物五账与声音原则。
- L4c.2 的四篇原创、两篇重构、开放文学宪章、场型/感官/审计/记忆的问题意识。
- #135 的十篇原创（九篇独立 +《不许死》六场连续）、逐篇编辑档案、人物五入口、术法五次变形、旧物四次生命、选择状态组合；原文与 git 历史保留在 `narrative/jx-original-reserve` @ `04d6956069c35089514be6ece0f7521af655eb7f`，未复制全文进本分支。
- GLM 的编辑与事实核验方法；MiMo 的内敛、人物命运、时间与幕间；Gemini 的宏大、浪漫、幽默、胜利、修仙物理与开放文学思想。
- #129 的 `NOT_ADOPTED` 冻结历史；旧题面、旧正文、揭盲映射未被复用。

## 四、已融合

- L4c.1 的召回/幕间接入 `LiteraryMemory`，但默认关闭。
- L4c.2 的场型思想进入 `compileSceneIntent` 的六场型打分，不再使用固定转移表。
- 文风提醒进入 `styleAdvisories` 与 `style_advisory`，不做硬禁词。
- 人物声音进入既有 `voice.samples`，不新建 `voice-dna.json`。
- 多版本信号进入 `versionOf` 字段，不自动合并。
- 秘密/知情/谎言/传闻进入 `frame` + `SemanticClaim` 降级，不新建第二套 auditor。

## 五、已重构

- `compileSceneIntent()`：六场型全量评分，使用事件类型/时效/参与者、动作模式/状态、授权锚点、人物数量、时间、重复惩罚；同分固定排序。
- `sensoryPool` → `environmentAnchors` + `sensoryPolicy`；无锚点明确禁止虚构。
- 玩家原句 → 只保留已结算 `intentId/mode/status/volition`；旧 `playerActionSummary` 被忽略。
- 正则硬审计 → `auditNarrativeSurface`，全部 soft、`hardBlocked:false`、`semanticModelUsed:false`。
- `evolveMemoryHierarchy()` → open obligation 保护、`currentRelevance`、`tierReason`、`mustRecall`。
- `selectSignalsForRecall()` → mandatory 义务、budget 总名额、`deferredSignals` 原因、`interactionCount` 封顶参与打分。
- `engine.ts` → `director`、`memoryRecall`、`literaryAudit` 三个默认关闭开关 + local metrics。

## 六、已淘汰

- `candidates[0]` 固定场型查表。
- 硬编码 `sensoryPool`。
- 把 `playerActionSummary` 拼进系统目标。
- 正则/固定词表作为 hard 事实门禁。
- `forbiddenPhrases` 文风硬拒绝。
- 无作用的 `interactionCount` 声明。
- `preparePromptDirective()` 这种不存在的接口。
- 无 span 对齐的“单句 mask 重填”。
- 8B/14B“1200 字最佳注意力区间”作为既定结论。
- 把《天机阁问心局》的分支小说当交互文学通过证据；T14 三分支状态机不进入主系统。

## 七、已实际验证

- 工作区 typecheck：6 个包通过（排除 scene）。
- `@jiuxiao/api build`：通过。
- 全 API vitest：**63 files / 555 tests passed，18 files / 99 integration tests skipped**（无测试库环境）。
- narrative-engine：**13 files / 126 tests passed**。
- `narrative:fixture`：13 场景；12 场 accepted 12 / memorySize 12；80 场 accepted 80 / memorySize 65；40 场分支重放保留旧伏笔。
- 覆盖：场型动态选择、重复惩罚、授权感官、无锚点禁止虚构、玩家原文不进入导演目标、80/100/120 场记忆、义务召回、interactionCount、agenda 快照/回档、多玩家/多存档/分支隔离、并发冲突、乱序 revision、回档、repair 引入新 hard、合法谎言/传闻/回忆/梦境/强制行动、默认关闭不退化。
- #140 CI 失败已核验：`verify` 在旧 `l4c2-director-enhancements.ts` 第 64、67 行 `TS2322` 失败（run `46366911943`）；本分支兼容层已消除该错误，但 **#140 本身仍未修复**。

## 八、尚未验证

1. 真实语义 auditor 的召回率/误报率；测试替身不能证明语义准确性。
2. 真实 8B/14B 文学质量、请求体、采样参数、成本与盲评。
3. 1200 字/1200 token 的“最佳注意力区间”——没有实验证据，不作为结论。
4. 按 span 的单句局部修复；只保留整段 repair，修复后重跑 hard 校验。
5. 真实宿主世界时钟与 agenda 调度；当前只在 `LiteraryMemory` 内测。
6. 真实多玩家数据库事务；只测内存 store。
7. 作品层面的产品文学质量；本轮是机制候选，不是质量达标声明。

## 九、仍存在的缺陷

- `auditNarrativeSurface` 仍是正则/分句 bounded check，不是完整语义校验；frame 分类也会被复杂引号/嵌套叙述误判。
- `looksQuoted` 用 `indexOf(sentence)`，重复句可能定位到第一次出现；仅影响 soft 分类。
- `compileSceneIntent` 的锚点权重用关键词粗分类（雷/血/阵/市/雪等），不是语义理解；它只影响场型建议，不产生世界事实。
- `selectSignalsForRecall` 的 mandatory 可以超过 budget；若宿主把大量信号标成 `currentRelevance=4`，prompt 仍可能过长，需宿主侧上限。
- `memoryRecall` 的 `taskKeywords` 来自 scene.task 的粗分词，不是完整语义检索。
- `project.ts` 只投影 `CharacterSeed.lifecycle`；宿主若在 `CharacterState` 上另带 lifecycle，需要在投影前放入 seed。
- `metrics` 只统计初始 prompt，不统计 repair 后的最终 prompt。
- #140 仍是失败状态；本 PR 的 base 是 #140 分支，若 #140 被重写/关闭，本 PR 的 base 需要重定向。
- Qwen 在仓库中没有可独立核验的专属代码/作品；本台账不冒充已继承。

## 十、外部依赖与阻塞

1. **L4d 独立出题者**：不得由 L4c.3 实现者兼任。
2. **L4d 独立盲评者 2 名**：不得由实现者/出题者兼任。
3. **独立运行者**：负责冻结、随机顺序、密钥与账单。
4. **预算审批**：本轮零付费；L4d 的 provider 单价、repair 率、评审成本需另批。
5. **真实语义 auditor**：独立模型与独立账单；不能与生成模型共用同一调用预算。
6. **宿主世界时钟/存档接口**：agenda 与多玩家事务的真实接入点。
7. **#140 处置**：本 PR stacked 在其上；#140 的 CI 失败与采用状态由原作者/维护者处理，本 PR 不代改。

## 十一、L4d 入口

已写 `L4D-EXPERIMENT.md`，最低 A/B/C：

- A：实际产品基线；
- B：叙事状态 + 可见性 + 事实校验；
- C：B + 文学导演 + 人物机制 + 长期正文记忆。

可选 D1/D2 拆分导演与记忆。实验前必须冻结代码、题面、模型、采样参数、上下文和评价标准；独立出题、独立盲评；不得复用 #129 旧留出题。

**成本估计（不是账单）**：

- 24 题 × 3 臂 × 2 模型 = 144 场；每场 1 次主生成 + 最多 1 次 repair → 144–288 次调用；
- 输入约 0.3–1.1M tokens，输出约 0.17–0.52M tokens（按每场 1,200–1,800 输出、1,500–4,000 输入估算）；
- 未拿到 provider 报价前，不写“总费用 X 元”；
- 若加 D1/D2，调用量再增加约 67%。

## 十二、禁区

- 不进入付费实验；
- 不启用生产默认；
- 不合并 main；
- 不部署；
- 不修改 #129/#135/#140 的远端内容；
- 不把《神识捕风录》的飞升骗局、天道收割、信息/能量相等写成 Canon；
- 不把 1200 字/1200 token 当科学结论；
- 不把本轮文档/测试通过数当产品文学质量；
- 不上传私有题面、旧实验正文、揭盲映射、journal、API Key 或个人资料。

## 十三、下一步（L4d 负责人）

1. 确认 #140 与本 PR #141 的 base 关系。
2. 指定独立出题者、盲评者、运行者、预算审批者。
3. 冻结 `43e36192` 或 PR head，写 `L4D-FREEZE.json`。
4. 编写新留出题，做 A/B/C（可选 D1/D2）。
5. 先跑小规模 pilot，确认硬错误、调用量、评审一致性，再扩到正式样本。
6. 报告硬指标、文学盲评、成本/延迟、失败样本；不达采用线就保留为候选。

——L4D 交接完。
