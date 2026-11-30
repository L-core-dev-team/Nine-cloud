# L4c.3 统一文学系统设计

## 一、总原则

### 1. 权威世界状态与文学状态分离

R1/回执层拥有：地点、在场、行动是否成功、资源收支、时间、规则结算、人物生死。文学层只能消费这些结果的投影，不能反向写回。

`NarrativeState` 是叙事投影，不是第二套世界账本。新增字段只有三类：

- `environmentAnchors`：宿主已授权的可见环境事实；
- `pendingEvents`：宿主已经知道存在的世界机会；
- `recentBeats`／`worldMinute`：编辑历史与时钟，不产生事实。

`compileSceneIntent` 的输出带 `directiveBoundary: 'data_only'`，提示词明确写“导演参考只是编辑建议，不是世界事实”。如果直接把它当世界结算，就是错误接入。

### 2. 文学导演不是第二套规则引擎

导演只做四件事：

1. 发现叙事机会（场型、节奏、未结线、幕间活动）；
2. 组织材料（授权感官锚点、人物声音、长期信号）；
3. 提供表达建议（soft）；
4. 明确“不写什么”的边界（不新增结算、不替玩家决定、不泄露秘密）。

它不做：命中判定、资源加减、生死裁定、位置变更、任务完成判定。那些仍归 R1/回执。

### 3. 默认关闭，候选接入

`NarrativeEngineOptions` 新增：

```ts
director?: boolean;                    // 默认 false
memoryRecall?: { budget?: number };   // 默认 undefined（全量旧行为）
literaryAudit?: boolean;              // 默认 false
```

不开启时，prompt 与旧版一致；这是“默认关闭时原有行为不退化”的工程保证。L4d 中才按消融组开启。

## 二、数据流

```text
R1 WorldView + SceneInput + 回执
        │
        ├─ projectNarrativeState() ── 权威投影 ──> NarrativeState
        │                                      ├─ cast/offstage/unknown
        │                                      ├─ actions/resources/threads
        │                                      ├─ environmentAnchors/pendingEvents
        │                                      └─ narrator.mayState/mustNotState
        │
        ├─ LiteraryMemory.context(threads, { recall? })
        │       ├─ recent / olderDigest
        │       ├─ signals（可预算召回）
        │       └─ deferredSignals（永不丢失，附原因）
        │
        ├─ compileSceneIntent(sceneDirectorStateFromState(state))  [可选]
        │       ├─ 六场型打分（事件/行动/地点/时间/人物/线头/重复惩罚）
        │       ├─ 授权感官锚点（只取 host 提供且地点匹配）
        │       └─ soft 风格建议 + 自主权边界
        │
        ├─ buildLiteraryPrompt({ state, memory, director? })
        │       └─ 导演段标注“非世界事实”；玩家原文不进入导演目标
        │
        ├─ Provider（一次；必要时一次局部 repair）
        │
        ├─ validateScene()  ── hard：事实/在场/行动/资源/trace
        ├─ compareSemanticClaims() ── 独立 auditor；frame 参与降级
        └─ auditNarrativeSurface() ── soft review；永不 hard
```

## 三、场景意图编译

### 输入

`SceneCompilerInput`：

- `worldMinute`、`placeId/placeLabel`、`sceneType`；
- `presentNpcIds`；
- `recentBeats`（最近编辑历史，不是世界事实）；
- `playerActions`：只含 `intentId/mode/status/volition`，**不含玩家自由文本**；
- `pendingEvents`：`kind/participantIds/placeId/dueMinute/stakes`；
- `environmentAnchors`：`text/source/placeId/visible`；
- `memorySignals`：只使用未隐藏、未关闭的叙事线。

### 打分

六个场型 `stillness / vitality / uncanny / crisis / triumph / epic` 全部参与评分，不使用“候选表第一个”。

- 事件类型：冲突偏 crisis，仪式偏 epic，社交偏 vitality，谜团偏 uncanny，丧失偏 stillness，行旅偏 vitality/epic，发现偏 uncanny/epic；
- 时效：过期或 180 分钟内的事件权重更高，远期事件降权；
- 参与者：与在场人物相交的事件权重更高；
- 玩家已结算行动：refrain 偏 stillness，plan/wish 偏 uncanny，失败/尝试偏 crisis，完成偏 vitality/triumph；
- 地点锚点：只根据授权可见文本做粗分类，不生成文本；
- 人物数量：多人偏 vitality，单人偏 stillness/uncanny，空场偏 stillness；
- 时间：清晨/白天/夜晚只做弱权重；宿主没有 `worldMinute` 时不做时间权重，**不假设正午**，也不因缺失时钟编造时效；
- 重复惩罚：最近一次 -3，连续两次再 -4，连续三次再 -6。惩罚不是禁令，高权重事件仍可改写结果。

同分按固定 `BEAT_ORDER` 决胜，保证可复现，不是随机采样。输出同时保留全部 `alternatives` 和每项分数／理由，便于 L4d 审计“为什么选这一拍”。

### 感官锚点

`environmentAnchors` 只接受 `source: observed | settled | authorized`，过滤 `visible === false` 与地点不匹配项，去重后最多 3 条。

没有锚点时，`sensoryAnchors` 为空，`sensoryPolicy` 明确写“不要虚构融雪、羊油、雷云、血腥气或护山大阵”。这是硬边界：不能因为场型是“静”就虚构融雪，不能因为场型是“危机”就虚构护山大阵。

### 玩家输入边界

`compileSceneIntent` 的输入类型没有 `playerActionSummary`。旧 `l4c2` 适配器的该字段被保留只为兼容，**函数体忽略它**。

导演目标只使用地点、场型、事件类别、动作模式/状态，不拼接玩家原句。玩家的原句仍会作为数据出现在 `【玩家这一场真正做的】` 中，这是权威回执的呈现，不是系统指令。两者边界不同。

## 四、人物、知识、谎言与视角

### 1. 四种东西必须分开

- 世界真实：只有 R1/Canon 能确认；
- 人物知道：`KnowledgeEntry.mode = knows`；
- 人物相信/怀疑：`believes/suspects`；
- 人物说出的内容：`trace.speaking.mode = truth | lie | mistake | rumor`。

`validate.ts` 的 `FORBIDDEN_FACT` 仍对旁白直述做 hard；若同一句落在回忆/转述/梦境语境，降为 soft，要求按来源复核。引号内对白本来就不进入旁白扫描。

`compareSemanticClaims` 新增 `SemanticClaim.frame` 与 `volition`：

- frame 不是 `narration` 时，presence/action/speech 主张跳过 hard 比较；
- knowledge 在对话/回忆/传闻中只产生 soft `KNOWLEDGE_VIOLATION`；
- forbidden/relation 在非旁白框架下降为 soft；
- `volition: 'rule_forced'` 的玩家身体行动不作为“玩家自愿”反推；
- 独立 auditor 仍不看 trace，避免用 trace 自证。

这是“有限语义审查”，不是完整语义理解。真实召回率必须等独立模型接入后测。

### 2. 生死与特殊存在

`EntityLifecycle` 是独立于 `presence` 的字段：`alive/dead/undead/spirit/unknown`。

- `presence` 只回答“在不在场”；
- `lifecycle` 回答“是否还能做活人行动”；
- 亡魂、复活、规则强制、回忆、书信、梦境、幻觉必须由宿主明确授权，不能由审计器凭字符串猜测。

`auditNarrativeSurface` 只在 `frame === 'narration'` 时对死亡人物的主动动作发 soft review；对话、回忆、梦、书信、传闻、幻觉不触发。它仍不是 hard gate。

## 五、记忆

### 1. 分层

- 最近正文：`recentScenes`（默认 3）逐字保留；
- 长期摘要：`olderDigest` 只抽取原文句子，不生成新事实；
- 关键事实：`factLabels`；
- 未结线程：`openThreads`；
- 长期信号：`MemorySignal`，可带 `importance/symbolicToken/placeId/versionOf/tier/interactionCount`。

### 2. 义务保护

`selectSignalsForRecall`：

- hidden 永不召回；
- closed 默认可延迟；
- 开放的高重要度债务/承诺（importance ≥ 4）以及宿主标记 `currentRelevance ≥ 4` 的信号是 **mandatory**：普通预算装不下时宁可超出，也不静默丢弃；
- 普通信号按 owner 在场、地点、任务关键词、importance、aging、currentRelevance、symbolicToken、有限 interactionCount 打分；
- budget 是总名额的上限；mandatory 数量本身超过 budget 时才允许超出，不会在 mandatory 之外再额外塞满普通名额；
- 超出预算或 dormant 的进入 `deferredSignals`，附原因，永不删除；
- 所有输入信号在 recalled/deferred 中恰好出现一次。

### 3. 生命周期不是删除

`evolveMemoryHierarchy`：

- 0–3 场：active；
- 有象征 token 且 ≤40 场：echo；
- 开放高重要度债务/承诺：至少 skeletal，永不 dormant；
- 高重要度或当前相关性 ≥3：skeletal；
- 其余：dormant，但仍留在存储中，可由地点/人物/任务触发再召回。

`interactionCount` 现在在每次同一信号被 commit 时真实递增，并以封顶的对数项参与召回打分；它只是“线索仍然活着”的弱证据，不得压过义务或场景事实。

### 4. 幕间人生

`OffstageAgenda` 带 `startMinute/endMinute/dependsOn/status/revision`。`LiteraryMemory.stageAgendas()` 与 `stepOffstage(worldMinute)`：

- 只由宿主时钟推进，不自己造时钟；
- 依赖失败会 blocked，依赖完成才 start，过 endMinute 才 done；
- 快照包含 agendas，回档时按 revision 过滤；
- 事件是 trace/传闻/书信的素材，不直接进入正文。

## 六、审计与修复

### hard 层

`validateScene` 继续负责：

- 空正文、缺 trace；
- 系统词；
- 被禁止旁白事实（语境降级只对记忆/转述，不取消直述 hard）；
- 人称漂移；
- 不在场人物动作；
- trace 在场/发言/知情/玩家行动状态/资源/线程；
- 行动方向、负向意图、证据原句。

### soft 层

`auditNarrativeSurface` 只返回 `severity: 'soft'`：

- 玩家自主权候选（区分规则强制）；
- 秘密词候选（区分 frame）；
- 死亡人物动作候选（只对 narration）；
- 文风建议（固定对照、停顿句式、抽象大词堆叠）。

`hardBlocked: false` 是类型层面的承诺。调用方不能把它当 validator；它只用于审阅队列、编辑提示或 L4d 统计。

### 修复

现有 `repairer` 只在 hard violation 时触发一次。L4c.3 没有实现“按句 mask 重填”，因为：

- 当前 provider 接口是整段输入/输出；
- 没有可靠的 span 对齐；
- 局部修复可能引入新矛盾，必须重新跑完整 hard 校验。

因此把“局部修复”列为 L4d 的外部依赖与待验证项，不用伪实现冒充。

## 七、事务、存档与失败

- `LiteraryMemory.commit` 保持幂等：同 commitId 重复为 duplicate，同 turn/revision 不同内容为 conflict，不覆盖；
- 条目按 revision 排序，不按完成顺序；
- `rollbackTo` 同时清理 entries/signals/agendas；
- `InMemoryNarrativeMemoryStore` 以 `playerId/worldId/saveId/branchId/narrativeVersion` 为 key，隔离多玩家、多存档、多分支；
- 快照恢复不共享可变对象；
- provider 失败/取消/审计中止不 stage、不 commit；
- repair 最多一次，受 `maxProviderCalls` 限制。

## 八、成本与调用

本轮没有真实付费 API。可离线统计：

- `metrics.promptChars`：实际 prompt 字符数；
- `metrics.recalledSignals/deferredSignals`：召回预算效果；
- `metrics.directorBeat`：场型；
- `providerCalls`、`outputTokens`：引擎已有；
- 未测：真实延迟、真实 token 计费、8B/14B 质量。

L4d 才允许做真实调用；本轮只能给预算模型，不能报实际费用。

## 九、与 L4b.1 的关系

保留 L4b.1 的：

- `LiteraryMemory` staged commit；
- `projectNarrativeState` 的权威投影；
- `validateScene` 的 hard 边界；
- `SemanticAuditor` 独立模型接口；
- `NarrativeMemoryStore` scope 隔离。

重构的：

- L4c.1 的 recall/offstage 从纯函数接入 memory；
- L4c.2 的 director/audit/memory 三个原型拆成 L4c.3 模块，旧文件变兼容层。

没有改 R1 结算、生产默认、数据库、部署。

——L4c.3 系统设计完。
