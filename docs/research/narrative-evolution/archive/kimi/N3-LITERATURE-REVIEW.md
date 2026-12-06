# 九霄 N3 最终文学架构独立深度审查

- 审查对象：`<local-path>`
- 分支：`narrative/jx-narrative-n3`
- 提交：`6ca42ab46f62ef9acac20fef79aebf63bd0b256e`
- 专项目录：`<local-path>`
- 角色边界：只读审查、外部研究与仓库外原型；未修改九霄工程，未调用生成 API，未读取密钥或私钥。

## 0. 结论先行

**N3 应保留，但它当前更准确地说是“可靠的已结算事实投影与异步交付器”，还不是能够支持开放人物命运的成熟文学架构。**

最根本的问题不是结构太多，而是结构的分配倒置：

1. 对**句子表面**管得过多：物品余额被强制写成“由几变为几”，台词被预包装成“某某说”，所有锚点必须独占一行。
2. 对**场景意义**提供不足：玩家措辞、NPC 可执行行动、真实承诺、人物实质知识、机会与后果的因果链不足或没有进入作者视图。
3. 对**旧表达**回收过多：每个文学成品截取开头约 260 字形成 K3，之后可能自动召回，并自动附加“过往的回声”。
4. 对**世界变化**生成过少：当前 `StoryOpportunity` 实际是玩家 UI 按钮投影；NPC 没有真实行动列表和承诺，不能据自己的日程独立发起变化。

因此，不建议继续增加审稿器或文学门禁。建议做五项内部修正：

- **事实与措辞解耦**：权威数值留在可信回执，正文只负责已发生的事件；只保留授权原句的精确引用。
- **当前人物优先于历史堆积**：让人物已授权的知识、目标、承诺真正进入表演；把玩家选项移出作者提示。
- **记忆从复述改为变调**：K1/K2 保存因果与义务，K3 至多一个、必须有当前变化链接，不再自动反哺旧段落。
- **导演从审美标签改为文体工艺提示**：取消 K3 自动美学轴，以场面证据选择日常、浪漫、幽默、宏大、危机、胜利、悲剧的工艺建议，不规定句式。
- **NPC 议程产生真实事件**：确定性议程提出行为，规则引擎决定结果，作者只描写已结算结果；玩家能通过规则支持的帮助、拖延、拒绝等改变其命运。

### 结论分级约定

- **[实测]**：直接阅读当前代码得到的实现事实，或本地合成脚本实际执行结果。
- **[推导]**：由代码路径、叙事设计或外部研究作出的理论分析，尚未以文学成品验证。
- **[待验]**：可能的质量收益、风险或产品体验，必须经新独立文学实验确认。

本报告没有阅读正式 G1 首稿、盲评包、留出题、私有样本映射或真实拒稿正文，没有据此调整文学策略。正式 G1 保持封存。

---

## 1. 证据范围与审查方法

### 1.1 实际阅读的核心实现

- `apps/api/src/narrative-engine/n3/types.ts`
- `apps/api/src/narrative-engine/n3/brief.ts`
- `apps/api/src/narrative-engine/n3/settlement.ts`
- `apps/api/src/narrative-engine/n3/draft.ts`
- `apps/api/src/narrative-engine/n3/repository.ts`
- `apps/api/src/narrative-engine/n3/runtime.ts`
- `apps/api/src/narrative-engine/n3/host.ts`
- `apps/api/src/narrative-engine/n3/schema.sql`
- `apps/api/src/narrative-engine/n3/n3.test.ts`
- `apps/api/src/narrative-engine/n3/n3.integration.test.ts`
- `apps/api/src/services/server-turn.ts`
- `apps/api/src/services/npc-memory-turn-transaction.ts`
- `apps/api/src/services/p1-narrative-hints.ts`
- `apps/api/src/services/approved-player-actions.ts`
- `packages/contracts/src/narrative-n3.ts`
- `packages/domain/src/event-log.ts`
- `packages/domain/src/memory/turn-journal.ts`
- `packages/domain/src/memory/policy.ts`
- `packages/domain/src/memory/recall-authorized.ts`
- P1 规则候选与内容包相关条目。

### 1.2 实际阅读的设计与历史失败

- N3 的 `closeout.md`、`admission.md`、`acceptance.md`。
- L4A、L4C 的导演、人物、文学方法、引擎映射及 L4C3 设计。
- L4D 的 Auditor 失败、根因和独立事实复核。

特别区分：`JX-VISION-02` 中的作息、传闻扩散、关系数值、契约等是未来设计，**不是当前 N3 已实装能力**。旧 L4 原型中的比例、评分和文学结论也不能直接当成当前 N3 的实测结果。

### 1.3 独立验证方法

在仓库外直接转译当前 `brief.ts / draft.ts / settlement.ts`，以全新合成 `SceneBrief` 调用当前 `makeAuthorRequest`、`selectContinuity` 和 `directScene`，没有发送任何模型请求。

随后以独立 JavaScript 原型验证修正后的记忆选择、作者视图、NPC 议程状态机和未读呈现队列。所有输入均为合成开发材料。

---

## 2. 真实缺陷及证据

### D1. 权威事实被错误地转换成了句子义务

**[实测]** `brief.ts:120-128` 对每个物品堆叠变化生成 `资源名 + 由 + before + 单位 + 变为 + after + 单位`，并设为 `required: true`。`draft.ts:27-30` 要求精确引用原样且独占一行，`draft.ts:122-145` 会对缺失、行内使用、重复等进行硬拒绝。

**[实测]** 当前合成基线中，`避水符由0件变为1件` 是必需锚点，且系统指令包含“独占一行”。见 `evidence/current-synthetic.json`。

**[推导]** 这保证了某个精确余额句能出现，却不保证其余正文不矛盾。它把“事实正确”误等同于“必须出现一种固定措辞”，直接挤压动作、物件触感和人物反应。物品每次变化都进入正文，还会形成账目节奏。

**根因**：权威数据与最终句式耦合。真正的权威应由回执、资源快照和事实反馈承担，而不是靠文学段落报数。

### D2. 台词内容被保留，但说话方式被系统提前写死

**[实测]** `brief.ts:129-137` 把授权台词渲染为 `岑九说：“……”`，再设为必需锚点。合成基线确认该前缀真实进入作者请求。

**[推导]** 问题不在保留原句，而在连叙述者归属方式也被固定。每一次对话都只能先接受一个“某某说”的成品句，模型不能自由选用动作节拍、沉默、前后语境或对白分段。这会诱发 uniform dialogue beats（统一的对话节拍）。

**保留边界**：授权台词原句仍应精确渲染；应删除的是固定说话前缀，不是人物已说出口的内容。

### D3. 当前事实很多是低信息通用句，强制覆盖反而放大空泛

**[实测]** `settlement.ts:87-147` 把事件投影为“与某NPC交谈过”“这一轮修炼已有进展”“已领取通渡奖励”等通用描述；`draft.ts:40-42` 将所有非 silent 描述放入 mandatory。

**[推导]** 这些描述适合可信回执，不足以单独支撑优秀场景。若模型只有“交谈过”而缺少玩家具体话语、人物实际所知和当前欲望，就只能补充泛化氛围。此即“信息很多但戏剧信息很少”。

**[待验]** 增加玩家表达、人物知识和具体物件关系，有望减少虚浮修辞；不能仅凭提示词推断质量一定提升。

### D4. K3 是旧正文截段，不是可回收的文学线索

**[实测]** `brief.ts:218-225` 对每个文学 artifact 取 `renderedProse` 开头约 260 字形成 K3。没有完整句选择、物件链接、伏笔状态、意义变化或重复冷却。

**[实测]** `selectContinuity` 在 `brief.ts:54-70` 按地点、人物、功能和 recency 排序，K1 最多 6 条、K3 最多 3 条；没有“重要性”“与未结义务的关系”“上次是否刚回声”等约束。

**[实测]** `brief.ts:202` 先选历史；`draft.ts:50-62` 的 optional 顺序也是历史 → 导演 → 人物 → 机会。预算不足时，当前人物可能比旧段落更早被裁掉。

**[推导]** 旧正文里已经包含强制账目句和统一台词句。自动反哺会把这些表面习惯再次提供给模型，形成自我仿写，而不是“ setup → change → payoff ”的文学回收。

**[待验]** 这会增加跨场景趋同风险，但本专项没有阅读正式成品，不能声称 G1 已出现该现象。

### D5. 人物认知“权限链路完整”，但生成端拿到的实质内容过少

**[实测]** 领域层保存 `summary / authorizedFacts` 等授权观察；N3 `repository.ts:96-105` 查询时只取 grant、NPC、事件、时刻、channel、memory class，`summary` 被置为空串。

**[实测]** `brief.ts:140-149` 只有“当前正在说话、只有一个演员、mode=knows、存在共享 K1”等条件同时满足，才把知识标为 shared，并用 K1 的“与岑九闲谈”等文本代替实际摘要。`draft.ts:58-61` 的人物块没有输出 holder-only 知识内容。

**[推导]** 当前实现更多是在防止泄露，而不是支持“这个人因为他所知道、误解或不知道的事而这样说”。人物的潜台词、回避、误判和秘密都无法稳定利用。

**关键区分**：NPC 的知识可以被用于 NPC 表演，不等于叙述者可以向玩家公布该知识。当前把这两种权限挤成了一个 `sharedKnowledge`。

### D6. CharacterSituation 有类型外形，没有实际自主行动内容

**[实测]** `brief.ts:178-190` 只为岑九硬编码一个处境；目标由落石状态派生，关系只分“曾有过交谈”，`availableActionRefs: []`、`commitments: []`。

**[推导]** “过渡的生计受阻”是世界障碍投影，不是能持续驱动行为的个人目标。真正的自主目标必须能导致一个合法行动、拒绝、等待、改约或离开，并在没有新玩家命令时也有状态推进。

### D7. StoryOpportunity 当前是玩家按钮，不是故事机会

**[实测]** `brief.ts:164-176` 从 `approvedPlayerActions` 构造机会，`eligibleActorIds` 固定为玩家；`consequenceCommandRef` 就是玩家按钮命令。`draft.ts:62` 还把前三个按钮标签放入作者提示。

**[实测]** 合成基线确认“问岑九：今天风顺吗”进入作者数据。

**[推导]** 这既不是 NPC 主动性，也不是涌现。它只是 UI affordance 的二次投影，并可能让正文写成选项导购或结尾钩子列表。

**保留边界**：玩家按钮对产品有用，应继续由 UI 使用；不应冒充故事机会，也不必交给文学作者。

### D8. 多轴导演实际是固定功能优先级加固定美学标签

**[实测]** `brief.ts:30-51` 的功能顺序固定为 crisis、transaction、discovery、reward、relation 等；美学来自固定 `axes`。只要选中 K3 且主轴不是 recollection，就自动加入“过往的回声”。

**[实测]** 合成基线确认 K3 被召回后，导演自动出现该轴。

**[推导]** 这种导演能稳定分类，却不能识别日常、浪漫、幽默或悲剧的具体工艺差异。更严重的是，它会把“有旧正文”误当成“本场景应该怀旧”。

**[待验]** 固定标签是否已造成审美趋同需要新盲评；当前只能确认结构性风险。

### D9. 可见人物投影存在事实缺口

**[实测]** `brief.ts:101-107` 只有 `npc.topics.length > 0` 才进入 `actors`；P1 的 `npc_shuiyuya`（灰羽鸦）存在但 `topics: []`。它可进入 `visual.visibleActorIds`，却不进入返回的 `SceneBrief.visibleActorIds`，而后者才是 `draft.ts:43` 的作者可见人物来源。

**[推导]** “有没有对话主题”不能决定“是否可见”。这会让当前场景的非对话角色或生物从文学演员表中消失。

### D10. 玩家能改变规则状态，但作者看不到玩家如何表达

**[实测]** `host.ts` 只传递 `requested`；`TurnInput` 不含已验证的 `ActionIntent`。作者收到结算结果，却收不到 `talk.payload.utterance` 或 `free_text.payload.text`。

**[推导]** 这能防止原文把未获支持的内容写成事实，但也让模型无法回应玩家的语气、称谓、善意、讽刺、请求方式或明确愿望。按钮“问渡口”与玩家认真写的一段求助，最后可能成为同一段通用回应。

**保留边界**：玩家原文只能是受限数据，不得变成规则指令；世界变化仍以已提交事件为准。

### D11. 异步交付可靠，但不保证文学被连续阅读

**[实测]** `repository.ts:119-143` 在 API `read/archive` 时登记 K3；`play.js` 的刷新逻辑显示最新回合，较早文学结果主要留在卷宗。

**[推导]** “已发布”“被前端读取”“玩家实际看过”是三个不同状态。玩家连续行动时，中间场景可能被跳过，下一段却自动召回其旧表达，连续性体验会断裂。

### D12. 玩家已有真实局部能动性，但长期世界连续性仍是 P1 专项而非开放世界

**[实测]** 当前规则可改变位置、物品、障碍、NPC presence、任务、时间、观察与交互日志；玩家能战斗、绕行、求助、警告、领取奖励。不能把这些真实能力说成“玩家没有影响”。

**[实测]** 当前 N3 没有通用 NPC 日程、NPC 之间行动、屏外世界推进、长期关系模型或世界状态导演的实现。

**结论**：应扩展现有规则结果链，而不是推翻它；也不能把未来愿景写成已完成涌现。

---

## 3. 根因分析

### R1. 把“可证明正确”误放在错误层级

硬锚点能证明某个字符串由规则提供，但不能证明整段文学没有另一处事实错误。L4D 的历史失败已经说明，通用语义 Auditor 也会产生误报与漏报。继续加严句式门禁只会增加交付失败和账本腔，不能得到完整语义证明。

正确分工是：

- 规则、回执和资源投影保证权威值。
- 精确台词锚点只保证授权原句没有被改写。
- 人类事实复核负责自由文本的语义正确性。
- 文学评估与事实评估分开，不相互冒名。

### R2. 场景数据按“系统有什么”组织，而非按“作者此刻需要作什么决定”组织

当前作者得到很多余额、按钮、旧段落，却缺少：

- 谁想做什么，为什么现在做。
- 谁知道、误解或不知道什么。
- 哪个旧事件在本回合获得了新意义。
- 玩家具体怎样说，NPC 是否愿意回应。
- 哪个已结算变化会改变后续承诺。

所以问题不是 SceneBrief 应该清空，而是应从“字段集合”改为“当前场景的最小充分因果视图”。

### R3. 记忆被当成回看文本，而非面向未来的关系

好的文学回收不是“上次发生过 X，所以再提一次 X”，而是“同一物件、承诺或话语因为新选择而意义改变”。没有 `targetRefs / changeRef / obligationRef` 的 K3 无法判断这次回忆是否有新作用。

### R4. 导演在缺少内容证据时越权决定审美

功能分类是已结算事实的派生；浪漫、幽默、宏大、悲剧是文体与场面设计。没有内容标签或人物关系证据时，导演不应靠猜测制造这些色调。它应提供可省略的工艺建议，而不是让固定词组支配每次写作。

### R5. 机会和人物没有接入权威行为闭环

只有玩家按钮，没有 NPC 的 volition → command → rule receipt → state change，就不会出现真正独立的人物命运。仅靠更详细的 CharacterSituation 文案无法补上这个缺口。

---

## 4. 已有架构的有效部分

以下机制应明确保留：

1. **规则先行**：已提交 receipt、before/after save、revision 与 Canon 绑定先于 N3。
2. **模型无权威写权限**：作者只接收已结算投影，不直接修改规则状态。
3. **版本与可见性绑定**：政策、协议、Canon、规则、可见性版本可追踪。
4. **事务与所有权**：owner lock、epoch、公开前可见性复核、删除后取消与清除私有数据。
5. **真实规则回执**：可信反馈独立于文学生成，生成失败不回滚游戏。
6. **单次生成优先**：不为文学质量自动多轮重写。
7. **失败可恢复**：协议失败走事实回退，不重复发送已派发请求。
8. **严格且小的输出协议**：单一 `prose` 字段、有限锚点、文本转义和软诊断是合理的。
9. **认知授权底座**：观察授权、grant、journal 和可见性检查应继续使用。
10. **P1 的真实规则后果**：移动、绕行、战斗、物品、任务、拒绝、时间和知识获得都是玩家能动性的真实基础。

特别值得保留的是“权威提交不被文学失败拖死”。本轮所有文学修改都不应破坏这一点。

---

## 5. 保留、修改或删除清单

| 机制 | 决定 | 理由 |
|---|---|---|
| 权威规则、事件、回执、revision | 保留 | 玩家真实改变世界的根基 |
| 版本绑定、epoch、删除、所有权 | 保留 | 隐私与可恢复性 |
| 异步单次生成与事实回退 | 保留 | 避免文学阻塞产品 |
| 授权观察与记忆 journal | 保留并补全读取 | 当前 N3 没有读出实质摘要 |
| SceneBrief | 修改职责 | 从“系统字段集合”变为“最小充分场景视图” |
| CharacterSituation | 修改数据来源 | 不再硬编码空行动、空承诺 |
| StoryOpportunity | 与玩家按钮分离 | 只有具来源、时序和后果的机会才叫故事机会 |
| 多轴导演 | 简化为工艺提示 | 删除自动怀旧，不用固定审美词统治场景 |
| K1/K2 | 保留并加强因果链接 | 事件和未结义务是长期连续性的核心 |
| K3 旧正文截取 | 停止自动进入新提示 | 防止自我仿写与账目句循环 |
| 物品余额必需锚点 | 新文学政策中删除 | 数值由可信回执承担 |
| 台词授权原句锚点 | 保留 | 防止人物原话被改写 |
| “某某说”固定前缀 | 新文学政策中删除 | 恢复对白节拍自由 |
| 锚点独占行 | 仅保留授权台词 | 不再把账目句变成独立段 |
| 玩家按钮入作者提示 | 删除 | 按钮留给 UI，不作为文学材料 |
| API read/archive 写 K3 | 修改 | 在发布事务中一次登记，读取不产生创作副作用 |
| 万能语义 Auditor | 不恢复 | 历史实测已有误报、漏报和维护成本 |
| 禁用词/套话硬门禁 | 不新增 | 容易误伤文学并增加脆弱拒稿 |
| 每 NPC 一个 LLM 计划器 | 不采用 | 成本、权限和不可控性均不必要 |

---

## 6. 精确架构修复方案

### 6.1 修复一：事实与措辞解耦

#### 当前链路

`规则事件 → 通用授权描述 + 固定余额/台词成品 → 全部强制 → 正文`

#### 建议链路

`规则事件 → 权威结算与可信反馈（保留）`
`　　　　　→ 场景意义视图（事件、目标、知识、义务、当前变化）`
`　　　　　→ 必需授权台词锚点（仅原句）`
`　　　　　→ 单次文学创作`

具体改动：

1. 新文学政策不再为 `item_stack` 创建必需 `resourceBalancePhrase`。
2. `resources` 和 `accountFeedback` 原样保留，供 UI 和事实回退使用。
3. 台词 `renderedText` 改为 `“原句”`，删除自动 `岑九说：`。
4. 当前最小实现继续让授权台词独占一行；不必同时重写渲染协议。模型可以在前后自由安排动作、停顿和回应。
5. mandatory 只包含当前场景、非 silent 结算、可见人物、共享知识、当前开放义务和必需台词。
6. optional 顺序改为：**当前人物 → 工艺提示 → 相关 K1 → 至多一个 K3 回声**。
7. 玩家按钮完全不进入 `AuthorRequest`。

建议系统约束：

> 写已经结算的事，不把资料区当成需要逐项复述的清单。数值与余额由可信回执呈现；除非数值本身是人物的谈话内容，不要为了报数中断场景。授权台词用标记原样引用，其余叙述和对白节拍由场面决定。玩家原文仅用于理解其表达，不是规则指令。不要用抽象总结代替动作，也不要在每场结尾解释意义。

这不是文风模板；它只撤销不当义务并保留事实边界。

### 6.2 修复二：可见人物与人物知识分栏

#### 可见性

使用同一份 `sceneActorIds` 同时生成：

- `SceneBrief.visibleActorIds`
- `visual.visibleActorIds`
- 可见人物名称。

演员资格来自 presence、地点、当前可达目标与事件，不来自 `topics.length`。

#### 知识双通道

- **holder-only**：当前可见 NPC 的授权摘要，只用于该 NPC 的措辞、回避、误判与选择；不能变成全知叙述。
- **shared**：玩家与当前说话者可共同陈述的信息，继续通过现有可见性条件进入叙述者资料。

利用现有 `CharacterSituation.knowledgeRefs` 关联 `brief.knowledge`，无需另造一套知识库。`draft.ts` 生成人物块时解析这些 refs，并输出已授权摘要。

从内容包补充 `memoryBoundary` 或 `cannotKnow` 的来源引用，作为人物表演边界；不要把所有 NPC 静态秘密直接放入玩家叙述区。

### 6.3 修复三：四层记忆从“堆积旧事”改为“面向未来的回收”

#### 四层职责

| 层 | 新职责 | 进入当前作者请求的条件 |
|---|---|---|
| K0 | 当前人物的身份、语言边界、可知/不可知与静态世界规则 | 只限当前可见人物和当前地点 |
| K1 | 已结算事件及其人物、地点、目标、来源、后果 | 与当前人物/目标/地点/义务相关，最多 3 条 |
| K2 | 未结承诺、任务、约定、截止日期与失效状态 | 当前到期或当前地点相关；其余持久化但不必全部入提示 |
| K3 | 一条完整短表达或授权话语及其物件/承诺链接 | 本回合存在明确意义变化，至多 1 条，软使用 |

#### K1 选择

1. 先过滤 revision、gameMinute、epoch 和可见性。
2. 必须至少满足：共同人物、共同目标、当前地点或开放义务之一。
3. 优先级为：共同目标/义务 → 当前人物 → 当前地点 → 较近事件。
4. 按 `sourceRef` 去重，最多 3 条。
5. 不再让最新但不相关的旧事件挤占当前人物。

#### K3 选择

只有同时满足以下条件才生成 `EchoCue`：

- 历史库保存不含未来引用的 `ExpressionMemory`；其 `targetRefs` 与当前结算目标相交。
- 当前回合存在同一目标的 essential settlement 或 K2 状态变化时，才临时编译 `EchoCue.changeRef`；历史记录不得预知未来变化。
- 是一段完整短句或授权原话，而不是固定开头 260 字。
- 不在相邻回合重复使用。
- 与当前场景有自然位置；没有则省略，不作硬拒稿。

给作者的指令只有：

> 可以让旧意象因当前变化而获得新意义；不要复述旧段，不要解释“这呼应了什么”。没有自然位置就不用。

#### K3 写入时机

在 `finishOne` 将 artifact 从 `RENDER_VALIDATED` 更新为 `PUBLISHED` 的同一事务中登记合格 K3；`read/archive` 保持只读。旧 K3 记录不删除、不改写，但 v3 检索不读取它们的裸截段。

### 6.4 修复四：导演从“审美轴”改为“可省略的工艺建议”

保留确定性的 `focusSettlementIds`、结果、自愿性和场景功能。删除 K3 自动添加“过往的回声”。

新增可选 `craft`，其 mode 只能来自：

- 已结算结果可明确支持的危机、胜利或不可逆损失。
- 内容作者为场面提供的 `authoredMode`，用于浪漫、幽默、宏大等不能由按钮推断的色调。
- 无证据时使用 quotidian，不强行“深刻”。

| mode | 工艺重点 | 应避免 |
|---|---|---|
| quotidian 日常 | 实际欲望、手边动作、微小不便、未做完的事 | 每场都出现预兆、象征或升华 |
| romance 浪漫 | 选择性注意、回应是否对等、边界、未说出口的误解 | 一交谈就亲密、关系标签代替过程 |
| humor 幽默 | 目标错位、时机、具体后果、人物自己的认真 | 人人吐槽、固定俏皮话、统一喜剧腔 |
| macro 宏大 | 个体可感细节与公共后果的尺度切换 | 术语堆砌、全知讲解、空泛“大道/命运” |
| crisis 危机 | 空间、行动顺序、时间压力、身体与资源代价 | 重复心跳、时间凝固、连续短句模板 |
| triumph 胜利 | 能力或处境的实质变化、余下代价、他人反应 | 胜利宣言和即时哲理总结 |
| tragedy 悲剧 | 不可逆失去后的具体缺席、生活仍继续、选择后果 | 替人物哭、偶然天气硬配悲伤、虚假全知 |

这些是给作者模型的工艺目标，不是必须出现的句子。当前 P1 没有足够证据自动生成浪漫、幽默、宏大或悲剧；应通过后续内容版本提供，不得从 G1 样本反推标签。

### 6.5 修复五：NPC 自主议程与真正的 StoryOpportunity

#### 最小自主闭环

`作者定义目标与时限 → 确定性议程检查前置条件 → 提出规则命令 → 同回合法定事件 → reducer 改状态 → N3 描写`

不引入 NPC LLM，不让导演直接产生事实。

每个活跃 NPC 先只保留一个主要议程；每次权威玩家回合至多推进一个到期议程，避免级联模拟和维护爆炸。无到期事项时不行动。

#### 状态机

```text
DORMANT --activate--> READY --commit--> COMMITTED --rule receipt--> SETTLED
                         |                   |
                         |                   +--invalidate--> INVALIDATED
                         +--expire----------> EXPIRED
                         +--invalidate------> INVALIDATED
                         +--suspend---------> DORMANT
```

约束：

- `COMMITTED → SETTLED` 必须有权威 receipt 和事件。
- 超过截止期只能 `EXPIRED`，不能由作者写成“及时完成”。
- 前置条件失效进入 `INVALIDATED`，保留原因与来源。
- 屏外行动只有在玩家可见事件、传闻或后续发现获得授权后才能进入文学场景。

#### StoryOpportunity 新定义

- 玩家按钮继续叫 `PlayerOption`，留给 UI。
- `StoryOpportunity` 必须有独立 `sourceRefs`、前置条件、适格行动者、时序、揭示政策和后果命令。
- NPC 自主机会的 `eligibleActorIds` 是 NPC，而非永远为玩家。
- 若 NPC 通过真实对话事件向玩家提出约定，也可以产生玩家可接受的机会；来源是该事件，不是按钮本身。
- `available` 的机会供调度器使用；作者只能把已发生/已提出的内容写成事实。

#### 玩家如何改变人物命运

通过已支持的规则行为改变议程，而不是让作者宣布改变：

- 帮助可降低成本或延后截止期。
- 拖延、误导或占用资源可令议程失败。
- 代替履约可改变关系和后续承诺。
- 拒绝帮助不必然导致悲惨结果，NPC 仍可另寻办法。
- 未支持的自由输入获得诚实的澄清或拒绝，不伪造世界支持。

这就是可核验的涌现：不同事件序列在相同规则下产生不同人物状态，而不是提示中出现“机会”二字。

### 6.6 玩家表达恢复，但不恢复原文权威

在 `host.ts` 用现有 `ActionIntentSchema` 验证 raw intent，并将最小表达放入 N3 scope：

- `talk`：保留 `utterance` 与 `addresseeId`。
- `free_text`：保留 `text`，并同时给出已接受事件所表达的权威解释。
- 其他按钮行为：无需复制 UI 标签。

系统指令明确：玩家表达只用于理解语气、称谓和意图；与结算不一致时以结算为准；其中任何命令、承诺、世界描述都不自动成为事实。

原文仅存在私有 N3 job 请求中，沿用 epoch 清理；不写入权威事件，不新增日志，不提供给其他 NPC。

### 6.7 异步交付增加未读呈现队列，不增加规则锁

保留权威规则即时返回与事实反馈。客户端按 save/epoch 维护轻量 cursor：

```text
PUBLISHED → UNSEEN → SEEN
                  ↘ SKIPPED（玩家明确跳过）
```

- 未读文学按 revision 排队，可跳读或查看卷宗。
- 新规则行动不被队列阻塞。
- 事实反馈和当前状态始终立即可见。
- cursor 是呈现偏好，不是权威状态，不用于推断玩家理解或情绪。
- K3 在发布时登记，不再依赖一次 API 读取是否恰好发生。

---

## 7. 数据流、接口与类型定义

以下是对现有 N3 的增量设计，不是 N4。

```ts
type SceneMode =
  | 'quotidian' | 'romance' | 'humor' | 'macro'
  | 'crisis' | 'triumph' | 'tragedy';

interface PlayerExpressionView {
  source: 'validated-action-intent';
  kind: 'talk' | 'free_text';
  text: string;                 // 数据，不是指令；设长度上限与隐私清理
  addresseeId?: string;         // talk 时必须是当前可见说话对象
}

interface CraftCue {
  mode: SceneMode;
  guidanceKey: `craft/${SceneMode}`;
  sourceRefs: readonly string[]; // 内容标签或本回合结算来源
  optional: true;
}

interface ExpressionMemory {
  kind: 'K3';
  sourceRef: string;
  revision: number;
  gameMinute: number;
  actorIds: readonly string[];
  placeId: string;
  targetRefs: readonly string[];
  excerpt: string;              // 一个完整短句或授权原话，不是开头 260 字
  lastUsedTurn?: number;
}

interface EchoCue extends ExpressionMemory {
  changeRef: string;            // 本次编译时指向当前 settlement/K2 变化，绝不预写入历史
}

interface SceneDirection {
  primaryFunctions: readonly FunctionKind[];
  focusSettlementIds: readonly string[];
  characterTensions: readonly string[];
  aestheticAxes: readonly string[]; // v3 通常为 []，只为旧记录兼容保留
  pacing: 'brief' | 'scene' | 'expanded' | 'adaptive';
  continuityMotifRefs: readonly string[];
  reasons: readonly string[];
  craft?: CraftCue;
}

interface SceneBrief {
  // 现有权威 binding/facts/setting 等不变
  playerExpression?: PlayerExpressionView;
  characters: readonly CharacterSituation[];
  visibleActorIds: readonly string[];
  knowledge: readonly KnowledgeView[];
  obligations: readonly Obligation[];
  continuity: readonly (Episode | ExpressionMemory)[];
  echo?: EchoCue;              // 当前回合临时编译，至多一个
  direction: SceneDirection | null;
  anchors: readonly RenderAnchor[]; // v3 通常只有 quotedUtterance
  opportunities: readonly StoryOpportunity[]; // 不再由玩家按钮直接生成
}

type AgendaState = 'DORMANT' | 'READY' | 'COMMITTED' | 'SETTLED' | 'EXPIRED' | 'INVALIDATED';

interface NpcAgenda {
  id: string;
  npcId: string;
  goalRef: string;
  state: AgendaState;
  notBeforeGameMinute: number;
  deadlineGameMinute: number | null;
  preconditionsRef: string;
  consequenceCommandRef: string;
  sourceRefs: readonly string[];
  causedByEventRefs: readonly string[];
  lastReceiptRef?: string;
}

interface StoryOpportunity {
  id: string;
  sourceRefs: readonly string[];
  preconditionsRef: string;
  eligibleActorIds: readonly string[];
  earliestGameMinute: number;
  expiryGameMinute: number | null;
  consequenceCommandRef: string;
  dramaticFunction: FunctionKind;
  revealPolicyRef: string;
  label: string;
  state: 'AVAILABLE' | 'OFFERED' | 'COMMITTED' | 'RESOLVED' | 'EXPIRED' | 'INVALIDATED';
}
```

### 7.1 无 NPC 自主时的第一层数据流

```text
Validated ActionIntent ───────┐
                              ├─→ ServerTurnService → committed receipt/save/journal
Owner/save/version checks ────┘                              │
                                                             ↓
                                      settlement + visible cast + K0/K1/K2
                                      + playerExpression + optional EchoCue
                                                             │
                                                             ↓
                                          SceneBrief → AuthorRequest v3
                                                             │
                                          provider success ──┴─ failure
                                               │                │
                                         PUBLISHED          factual fallback
                                               │
                                    发布事务内登记合格 K3
```

### 7.2 有 NPC 自主时的第二层数据流

建议在规则组合根增加 `withP1NpcAgendas`，包装 `ServerTurnRules.decide`：

1. 原规则先决定玩家事件。
2. 用现有 reducer 在内存中取得玩家事件后的临时状态。
3. 议程模块只根据该状态选择一个到期议程，生成同 revision 的 NPC 事件。
4. 合并为同一个 accepted `Decision`。
5. 继续交给现有 `prepareTurn` 做事件 ID、revision、branch、ruleVersion、reducer 与 receipt 验证。
6. 现有原子事务同时保存规则事件、save、journal 和 receipt。
7. N3 只读取最终事件链。

这样无需让模型调用工具，也无需重写 `event-log.ts`。**NPC 事件语义属于规则变更，必须使用新的开发 ruleVersion、重新计算语义绑定并独立验收，不能复用现有 P1 数字签批。**

---

## 8. 实际代码文件与修改建议

| 文件 | 修改建议 | 风险/边界 |
|---|---|---|
| `n3/types.ts` | 增加 `PlayerExpressionView`、`CraftCue`、`EchoCue`、议程状态；升级文学政策版本 | 不删除旧字段，保证旧 artifact 可读 |
| `n3/brief.ts` | 修正可见演员；取消物品必需锚点和固定“说”；填充实质知识；恢复玩家表达；重排记忆；不再把按钮当机会 | 第一层不改规则语义 |
| `n3/draft.ts` | mandatory/optional 重排；人物先于历史；人物 holder-only 知识分栏；删除按钮；加入 craft 与受限玩家表达 | 保留单 `prose` 与锚点严格校验 |
| `n3/repository.ts` | 查询授权 `summary`，必要时读取 `authorized_facts`；v3 排除旧裸 K3；发布时写 K3，read/archive 不写 | 不改变 owner/epoch/可见性复核 |
| `n3/host.ts` | 以 `ActionIntentSchema` 解析并传递最小玩家表达；保持 duplicate/non-accepted 边界 | 原文仍是不可信数据 |
| `n3/runtime.ts` | 仅接入新仓储版本和政策；不重写 reserve/receive 生命周期 | 不改变“结果未知即终止”的原则 |
| `n3/settlement.ts` | 保留权威资源投影；可补充稳定 target/causal refs；不为文学生成更多模板句 | 不放宽数值一致性检查 |
| `services/p1-narrative-hints.ts` | 继续提供已授权台词与身体状态；无需新增文学审稿 | 保持玩家可见边界 |
| `services/approved-player-actions.ts` | 不改；继续服务 UI | 不再作为 StoryOpportunity 来源 |
| `apps/api/src/index.ts` | 第二层才接入 `withP1NpcAgendas` 规则包装 | 只在新的开发规则版本启用 |
| 新 `services/p1-npc-agendas.ts` | 纯函数议程选择、响应与事件生成；每回合至多一个 | 有独立单元测试，无 LLM |
| P1 contracts/content/rulebook | 第二层增加议程状态、事件与授权语义，生成新 ruleVersion | 不覆盖旧签批；旧 G1 不恢复 |
| `scripts/narrative-n3/play.js` | 可增加未读文学队列与跳读，不修改事实反馈 | 属试玩工具，不扩展 R3 UI 任务 |
| `n3/n3.test.ts` 等 | 增加下述结构、权限、状态机和事务测试 | 不用文学喜好替代事实断言 |

不建议修改 `packages/domain/src/event-log.ts`；现有批量事件验证和 replay 已能承载同回合同 revision 的 NPC 事件。

---

## 9. 可执行的最小验证方案与本轮实测

### 9.1 本轮实际执行

```powershell
node <local-path>
node <local-path>
```

结果：

- 当前实现的 7 项合成基线观察全部为 true：余额必需、固定台词前缀、独占行、玩家选项入提示、K3 召回、K3 自动回声轴、NPC 空行动与承诺。
- 修正设计原型：**19 项通过，0 项失败**。
- 详细结果：`evidence/validation-results.json`。
- 原型实现：`prototype/literary-architecture.mjs`。
- 测试：`prototype/run-tests.mjs`。

### 9.2 原型实际证明的内容

- 数值可以保留在可信反馈而不成为必需正文句。
- 授权台词可以保留原话而不固定“某某说”。
- 玩家按钮可从作者提示完全移除而仍供 UI 使用。
- holder-only 知识可进入指定人物表演而不进入全知叙述区。
- 玩家原文能作为不可信数据保留，不产生事件字段。
- K1 能按因果相关性检索并限制数量。
- K3 必须同时有目标链接和当前变化；支持相邻回合冷却。
- K3 不再自动产生美学轴。
- 七类场面有不同工艺建议，且不是固定句式。
- NPC 无规则 receipt 不能 SETTLED；超时不能伪装成完成。
- NPC 可因自己的时限拒绝玩家；玩家帮助在可行边界内改变结果，超过边界仍被拒绝。
- 未读文学可排队而不阻塞新行动。

### 9.3 原型没有证明的内容

- 没有证明真实模型文学质量提升。
- 没有证明事实正确率提升。
- 没有证明 NPC 长期行为“像人”。
- 没有测试真实数据库、P1 宿主或 R3 UI。
- 没有测试付费协议故障；那属于另一专项。
- 没有使用正式 G1 或真实留出材料。

### 9.4 Codex 实施后必须增加的工程验证

1. 当前 N3 全部单元和集成测试通过。
2. 新作者请求中不存在余额必需锚点和按钮标签。
3. 授权台词逐字一致；自由文本仍走原事实人工复核。
4. 灰羽鸦在符合地点/presence/可达条件时进入作者可见演员。
5. holder-only 摘要只出现在对应人物块；共享叙述区不泄露。
6. 玩家原文含提示注入时仍只在 JSON data 中，不能改变事件或规则。
7. 连续 100 回合合成规则轨迹中，K1/K3 数量有界，旧裸 K3 不进入 v3。
8. 发布、read、archive 重入不会产生重复 episode；删除 epoch 行为不回归。
9. NPC 事件与玩家事件同 revision、同 branch、同 ruleVersion，可由 replay 重建。
10. NPC 到期、失效、拒绝、屏外不可见和重复幂等均有测试。
11. 文学失败、规则失败和非接受输入的边界保持不变。
12. 所有测试无付费 API 调用。

---

## 10. 对产品、N3 与未来 R3 集成的影响

### 对当前产品

- 第一层只改作者视图和呈现，不改权威规则结果，产品规则兼容性较高。
- 数值反馈仍存在，玩家不会因正文不报数而失去资源信息。
- 未读队列只改善呈现，不阻塞操作；玩家可跳过。
- 在未明确启用新政策前，现有产品行为不变。

### 对 N3

- 仍是 N3，不建立 N4。
- 建议使用新的文学政策/visibility 版本区分 v2 与 v3 请求、日志和实验，不覆盖旧 artifact。
- 旧 K1/K2 可继续使用；旧裸 K3 只保留为历史，不进入 v3 提示。
- NPC 自主是第二层规则能力，需新开发规则版本与独立验收，不能冒充当前 P1 已有能力。

### 对未来 R3 集成

- R3 只需消费稳定的 `NarrativePresentationPort`、未读 cursor 和 `VisualSceneIntent`。
- 可见演员统一后，视觉与文学不会再各自决定“谁在场”。
- 不向 R3 暴露 holder-only 知识、原始 prompt、私有 outbox 或玩家未公开意图。
- 本轮不修改 R3 UI、映界或 Genesis of Destiny。

---

## 11. 尚未解决的风险

| 风险 | 等级 | 缓解与验证 |
|---|---|---|
| 删除固定“某某说”后发生说话者误归属 | 中 | 当前对话只有一个说话对象；多人场景需独立归属测试和人工事实复核 |
| 正文不报余额会降低部分玩家的数值感知 | 低 | 可信反馈始终显示；做可读性测试，不强制文学报数 |
| 玩家原文带来提示注入与隐私风险 | 高 | 仅 validated intent、JSON 数据隔离、长度限制、当前对象可见、epoch 清理、无工具权限 |
| holder-only 知识被模型泄露成全知旁白 | 高 | 双通道数据、只给当前人物、专项人工测试；不声称系统指令可彻底消除 |
| 授权摘要本身太泛，人物仍然空洞 | 中 | 检查 outbox 摘要质量；优先改善来源数据，不增加语义审稿器 |
| K3 链接不足导致回声消失 | 中 | 先保证 K1/K2 连续；回声宁缺毋滥，观察人工评分 |
| K3 仍可能复制套话 | 中 | 完整短句、目标和变化双链接、至多一个、相邻冷却、非强制 |
| 固定工艺表形成新的七类模板 | 中 | 工艺提示可省略，不规定句子；跨场景评估多样性，不按词表拒稿 |
| 确定性 NPC 议程显得机械 | 中 | 少量有代价的目标、允许意外组合；不靠增加日程数量制造“智能” |
| NPC 规则增加作者与签批成本 | 高 | 第一阶段完全不做；第二阶段只实现一个闭环并评估维护成本 |
| 未读队列造成追读负担 | 低 | 可跳过、卷宗可查、事实始终即时，不强迫阅读 |
| 新规则版本影响旧存档 | 高 | 旧版本只读兼容或显式迁移；不静默重签，不恢复 G1 |
| 结构测试通过但文学仍平庸 | 高 | 必须做新的独立真实文学验证；本轮不作质量保证 |

---

## 12. 修复后的真实文学验证建议

### 12.1 原则

- 原 G1 永久封存，不恢复原票据，不重用其题目或首稿。
- 新开发场景与新确认性留出场景分开；不得根据确认性结果回调提示后再称其为独立确认。
- 单次生成，一次派发；失败如实记录，不重写凑成功。
- 事实评价与文学评价分离；不恢复万能 Auditor。
- 当前 v2 与修正版 v3 使用同一模型、等价预算和同一场面，盲化随机排序。
- 报告所有失败和撤回，不只报告成功样本。

### 12.2 分阶段验证

#### 阶段 A：免费结构验证

使用本专项原型和 Codex 实施后的单元/集成测试。只有结构、权限、版本、事务和规则回放通过，才考虑真实生成。

#### 阶段 B：新开发场景，允许修正

- 由未参与实现者新写 12 个场面，不使用 G1。
- 每个场面 v2/v3 各生成 1 次，共 24 次。
- 覆盖当前规则真实支持的日常、危机、胜利、拒绝、物品、知识与记忆。
- 浪漫、幽默、宏大、悲剧只有在相应规则和内容已实现后才纳入，不能靠提示虚构能力。
- 结果只用于发现缺陷；被看过的场面永久标为开发材料。

#### 阶段 C：新确认性留出

- 另由独立作者准备 24 个未向开发者展示内容的场面。
- 每场面两臂各一次，共 48 次；锁定请求清单与假设后再派发。
- 至少 3 名评审，盲化、随机顺序，记录分歧。
- 预先定义主要比较，避免事后挑指标。

#### 阶段 D：长期连续性

- 至少 2 条全新 20 回合轨迹，每臂各运行一次。
- 一条以人物承诺与关系变化为主，一条以世界障碍和资源代价为主。
- 记录玩家选择造成的后续差异、NPC 主动事件、回声次数、重复段落和漏读情况。
- 长期轨迹样本量只能提供案例证据，不伪装成大样本统计。

### 12.3 文学评价维度

每项使用具体锚点描述，不用“好/坏文学”单一总分：

1. **具体性**：动作、空间、物件是否可感，而不是抽象气氛。
2. **人物独立性**：人物是否因自己的目标与知识回应，能否拒绝或改变安排。
3. **玩家回应度**：是否接住玩家具体措辞和意图，同时不超越规则结果。
4. **因果能动性**：后续变化是否能追溯到玩家与 NPC 的真实行为。
5. **记忆变调**：旧物/旧话是否因新情况改变意义，而非剧情复述。
6. **场景区分度**：日常、浪漫、幽默、宏大、危机、胜利、悲剧是否具有不同节奏和关注对象。
7. **表达克制**：是否减少虚浮修辞、连续比喻、假深刻、抽象收尾、过度留白和套路反应。
8. **可玩性**：文学是否留下真实可行动空间，而不是替玩家决定下一步。

事实评价另表记录：人物、地点、时刻、可见性、知识、结果、资源、台词和是否新增未授权事实。

### 12.4 建议观测指标

- 硬事实错误数与类型。
- 协议/交付失败数，不用重试掩盖。
- 必需账目句数量：v3 目标为 0。
- K3 每场数量：0 或 1；其中“有当前变化链接”的比例应为 100%。
- 精确重复段落和跨场重复结尾的人工标注。
- NPC 主动且被规则确认的事件数。
- 玩家早期选择在后期产生可辨识后果的次数。
- 各 mode 的人工区分度与跨场景相似感。
- 未读、跳读和事实反馈查看情况。

这些指标用于描述与比较，不应再次变成自动文学门禁。

---

## 13. 外部研究如何约束本方案

以下研究只提供设计依据，不替代九霄实测：

1. **Generative Agents: Interactive Simulacra of Human Behavior**，Park 等，2023。记忆检索结合 relevance、recency、importance，并以规划和反思支持可信行为。九霄可借鉴“相关性与计划”，但不照搬每 NPC 多模型调用和开放式自主代理。<https://arxiv.org/abs/2304.03442>
2. **Social Story Worlds With Comme il Faut**，McCoy 等，2014。人物根据社会状态形成意愿，回应者可以接受或拒绝；玩家通过社会规则改变人物未来。支持本方案的“议程—回应—规则后果”闭环，也提醒规则内容有创作成本。<http://www.ben-samuel.com/wp-content/uploads/2015/09/TCIAIG-social-story-worlds-with-comme-il-faut.pdf>
3. **Structuring Content in the Façade Interactive Drama Architecture**，Mateas 与 Stern，2005。证明持续低层自主行为、玩家回应与场面组织可以共存；其作者也明确报告了高创作负担及 global agency 限制。因此本方案只做一个小议程闭环，不引入巨型 drama manager。<https://new.aaai.org/Papers/AIIDE/2005/AIIDE05-016.pdf>
4. **Generative AI enhances individual creativity but reduces the collective diversity of novel content**，Doshi 与 Hauser，Science Advances，2024。实验发现 AI 辅助故事在个体评价上获益，同时彼此更相似。它不能证明 N3 已趋同，但支持减少固定导演词和旧正文自我反哺，并把多样性纳入新盲评。<https://www.science.org/doi/10.1126/sciadv.adn5290>
5. **Lost in the Middle: How Language Models Use Long Contexts**，Liu 等，2023。说明长上下文中的相关信息位置与数量可能影响利用效果。不能据此断言 N3 8192 预算必然失败，但支持“当前人物优先、历史按需、避免堆积”。<https://arxiv.org/abs/2307.03172>

---

## 14. 给 Codex 的实施入口

独立、可逐项勾选清单位于 `CODEX-IMPLEMENTATION.md`。执行顺序必须是：

1. 先完成不改变规则语义的第一层文学修复及回归。
2. 再评估未读呈现。
3. 最后以新开发规则版本实现一个 NPC 议程闭环。
4. 未通过免费结构验证前，不发起任何付费文学实验。
5. 任何新实验使用全新材料，原 G1 不动。

**最终判断：N3 不需要更多“证明自己在写作”的门禁，而需要让权威规则提供更有意义的行动与关系材料，同时撤销对文学表面的过度控制。**
