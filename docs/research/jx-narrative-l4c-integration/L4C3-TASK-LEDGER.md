# L4c.3 T1–T14 最终处理清单

原则：保留任务目标，不机械保留前任实施方法。任务目标仍有效但实现路径错误时，重构；目标本身建立在错误假设上时，淘汰或降级为待验证。

| # | 原任务目标 | 最终处置 | 实际落点 | 验证／剩余 |
| --- | --- | --- | --- | --- |
| T1 | 动态线索召回接入 `LiteraryMemory.context()`，默认 off | **已实现（候选）** | `memory.ts`：`MemoryContextOptions.recall`；`literary-director.ts`：`selectSignalsForRecall`；`engine.ts`：`memoryRecall` 开关 | 80/100 场测试通过；prompt 字符上限未做真实模型长跑 |
| T2 | agenda 落 store、挂世界时钟、回档一致 | **部分实现** | `memory.ts`：`stageAgendas/stepOffstage/snapshot/restore/rollbackTo`；`literary-director.ts`：`stepOffstage` | 快照恢复、回档过滤、确定性步进已测；真实世界时钟接入仍是宿主依赖 |
| T3 | `MemorySignal` 增加版本标签，旧数据可读 | **部分实现** | `types.ts`：`versionOf?`、`interactionCount?`、`tier?` | 类型与存储兼容已做；同一事实多版本的查询／合并策略未做，不自动合并 |
| T4 | 引文／材料分节、`mentionedAbsent` 分节声明、书信降级 | **合并到既有机制，未新增解析器** | `types.ts`：`entities` 的 `lifecycle`；`validate.ts`：`mentionedAbsent` 与记忆语境降级；`prompt.ts`：明确不在场者可被回忆／转述／写信 | 既有 S1/S2 类样本由 `mentionedAbsent` 承担；没有实现材料分节解析器，避免过度工程 |
| T5 | `SemanticAuditor` 接独立模型抽取付／收方向 | **保留接口，未接真实模型** | `semantic.ts`：`SemanticAuditor`、`SemanticClaim.frame/volition`；`engine.ts`：`semanticAuditor` | 本轮零付费调用；不能报召回率；L4d 外部依赖 |
| T6 | voice 样本事件驱动更新 | **部分保留，未实现自动演化** | `memory.ts`：`voiceSamples` 仍来自 commit 的 `styleNotes` | 没有可靠“事件触发”证据，不做随机漂移；L4d 可做受控实验 |
| T7 | `sceneType` 注册表（软提示词典） | **融合进导演，不单独建注册表** | `l4c3-literary-system.ts`：`SCENE_TYPE_WEIGHTS` + `sceneType` 弱权重 | 场型不是硬模板；未知 sceneType 不影响运行 |
| T8 | soft 审阅队列，soft 不自动杀稿 | **已实现（无 UI 队列）** | `l4c3-audit.ts`：全部 `soft` + `hardBlocked:false`；`engine.ts`：`literaryAudit` 输出 `NARRATIVE_REVIEW` | 无人工审阅 UI；队列本身属宿主 |
| T9 | `compileSceneIntent` 接入 engine 生成前生命周期 | **已实现，接口名重构** | `engine.ts`：`director` 开关 + `prepare` 内部编译 + `buildLiteraryPrompt({director})` | 旧文档的 `preparePromptDirective()` 不存在，未伪造；测试覆盖 prompt 注入边界 |
| T10 | 生成后独立语义审查钩子与单句修复 | **部分实现：审查钩子；单句修复不做** | `engine.ts`：`validateOutput` 接 `semanticAuditor` + `literaryAudit`；`semantic.ts`：frame 降级 | 没有 span 对齐，不能可靠做“单句 mask 重填”；整段 repair 仍受 hard 校验 |
| T11 | `evolveMemoryHierarchy` 接 turn commit，dormant 移出 prompt | **部分实现：层级与强制召回；未做自动 turn 调度** | `l4c3-literary-system.ts`：`evolveMemoryHierarchy`、`effectiveSignalTier`；`literary-director.ts`：dormant 可延迟、义务强制召回 | `memoryRecall` 开启时 dormant 不召回；默认关闭时保留旧行为；没有自动 cron／turn hook |
| T12 | `voice-dna.json` 人物声纹表 | **淘汰独立文件，融合既有 `voice.samples`** | `types.ts`：`voice.samples`；`memory.ts`：样本去重保留最近 4 条 | 不新建 JSON schema，避免与既有 voice 重复；人物声纹质量未做盲评 |
| T13 | 多版本历史档案查询接口 | **降级为字段与未来工作** | `types.ts`：`versionOf?` | 没有 UI／API；不得把“字段存在”说成查询已完成 |
| T14 | 《天机阁问心局》三分支状态机校验 | **淘汰出主系统** | 作品保留在 `works-original` | 该作品大量替玩家行动，不能作为交互通过证据；状态机属另一个产品层，非本轮 L4 引擎 |

## 一、被合并的重复建设

- T7 的“场型注册表”与 T9 的“场景意图编译”合并：场型权重进入编译器，不单独维护词典。
- T11 的“分层记忆”与 T1 的“动态召回”合并：层级只决定是否召回／延迟，不另建第二套 memory store。
- T12 的“voice-dna”与既有 `voice.samples` 合并：不新增平行人物声音数据源。
- T10 的“独立语义审查”与既有 `SemanticAuditor` 合并：只扩展 claim frame，不新建第二个 auditor 接口。

## 二、被淘汰的实现方法

- `candidates[0]` 固定查表；
- 硬编码 `sensoryPool`；
- `playerActionSummary` 拼进系统目标；
- 正则／固定词表作为 hard 事实门禁；
- `forbiddenPhrases` 文风硬拒绝；
- 无作用 `interactionCount`；
- `preparePromptDirective()` 这种不存在的接口；
- 无 span 对齐的“单句 mask 重填”；
- 8B/14B“1200 字最佳注意力区间”作为既定结论；
- 把《天机阁问心局》的分支小说当交互验证。

## 三、仍未完成的外部依赖

1. 真实语义模型 auditor 与召回率／误报率评测；
2. 宿主世界时钟与 agenda 的真实调度；
3. UI 层 soft 审阅队列；
4. 多版本档案查询 API；
5. 人物声音事件驱动更新的可靠触发器；
6. L4d 的独立出题、冻结、盲评与付费授权。

——T1–T14 处理清单完。
