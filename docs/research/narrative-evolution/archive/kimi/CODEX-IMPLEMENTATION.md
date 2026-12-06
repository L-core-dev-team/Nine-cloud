# 九霄 N3 文学架构修复 · Codex 实施清单

目标提交基线：`6ca42ab46f62ef9acac20fef79aebf63bd0b256e`。本清单是实施设计，不代表已经修改工程。

## 不可违反的边界

- [ ] 不读取、复制或恢复正式 G1 首稿、盲评包、留出题、私有映射及原票据。
- [ ] 不调用付费生成 API；免费测试全部使用合成 fixture 或 mock provider。
- [ ] 不修改原 G1 证据目录，不改变其票据状态。
- [ ] 不恢复 L4 万能语义 Auditor，不增加多轮付费审稿或自动重写。
- [ ] 不修改 R3 UI、映界、Genesis of Destiny。
- [ ] 不改变规则先行、模型无权威写权限、epoch 删除、owner 校验和事实回退。
- [ ] 不以本专项原型的 19 个结构测试宣称文学质量已提升。

## 实施顺序总览

- **A：作者视图修复**，不改变规则语义。
- **B：记忆与发布副作用修复**，不改变规则语义，但使用新文学政策版本。
- **C：试玩呈现队列**，只做轻量 UI 连续性。
- **D：NPC 自主议程小闭环**，属于新规则语义，单独评审、单独版本。

A/B/C 未完成前，不做 D。免费结构验证未通过前，不发起真实文学实验。

---

## A. 作者视图修复

### A1. 版本与旧记录兼容

文件：`apps/api/src/narrative-engine/n3/types.ts`、`repository.ts`、`runtime.ts`。

- [ ] 将新写政策标识升级为 `n3-policy-v3/...`；旧 `n3-policy-v2` 记录仍可校验和读取。
- [ ] 新写可见性使用 `p1-n3-author-view-v2`；不要直接翻全局常量后让旧 published artifact 全部消失。
- [ ] 将“当前写入版本”和“允许读取的历史 published 版本”分开。
- [ ] 旧 QUEUED/IN_FLIGHT 任务不得在新版本下重新派发；正式实验旧票据永不恢复。
- [ ] 新政策的 v3 检索忽略旧裸 K3 截段，但保留其历史记录和 artifact。
- [ ] 测试：旧文学可归档阅读；旧任务不跨版本派发；新任务只绑定新版本。

### A2. 删除账本句义务，保留权威数值

文件：`n3/brief.ts`、`n3/draft.ts`、`n3/n3.test.ts`。

- [ ] 保留 `compileSettlement` 对资源 before/after/delta 的全部一致性校验。
- [ ] 保留 `resources` 与 `accountFeedback`，供可信反馈和事实回退。
- [ ] v3 不再为 `item_stack` 创建必需 `resourceBalancePhrase`。
- [ ] 旧类型的 `resourceBalancePhrase` 可保留用于历史 artifact；不要重写旧数据。
- [ ] `baseSystem` 删除“所有精确结算引用都独占一行”的泛化要求，改为只约束授权台词。
- [ ] 添加“数值由可信回执承担，不把资料区逐项复述”的正向说明。
- [ ] 测试：取得/消耗/奖励物品时，正文无余额锚点仍可通过；可信反馈数值不变。
- [ ] 测试：资源链不一致仍然 fail closed，不因文学修复放宽。

### A3. 保留授权台词，删除固定说话前缀

文件：`n3/brief.ts`、`n3/draft.ts`。

- [ ] `quotedUtterance.renderedText` 从 `岑九说：“原句”` 改为 `“原句”`。
- [ ] `speakerId`、`factRef`、`settlementId` 保持可追踪。
- [ ] 第一阶段保持授权台词锚点独占行，不同时重写 inline renderer。
- [ ] 允许模型在台词前后自由安排动作、停顿和回应，但不改写引号内原句。
- [ ] 测试：台词逐字、标点一致；未知锚点、重复锚点、错误 prefix 仍被拒绝。
- [ ] 新增多人说话 fixture，检查说话者误归属风险并记录人工复核需求。

### A4. 修正可见人物

文件：`n3/brief.ts`。

- [ ] 新建单一 `sceneActorIds` 来源，不再用 `topics.length` 决定可见性。
- [ ] 合并当前地点/presence 的 NPC 与当前可达 active target，并稳定去重。
- [ ] `SceneBrief.visibleActorIds` 与 `visual.visibleActorIds` 使用同一集合。
- [ ] 测试：灰羽鸦在规则允许出现且可感知时进入作者可见人物；障碍清除后不错误残留。
- [ ] 测试：不可达、不在当前地点或不可见的对象仍不得进入作者视图。

### A5. 将玩家按钮移出作者提示

文件：`n3/brief.ts`、`n3/draft.ts`。

- [ ] 删除 `approvedPlayerActions → StoryOpportunity → AuthorRequest` 的文学链路。
- [ ] `approved-player-actions.ts` 不变，继续向 UI 返回按钮。
- [ ] v3 作者数据不包含按钮 label/text/commandRef。
- [ ] 没有真实来源的 `StoryOpportunity` 时，数组为空，不制造占位机会。
- [ ] 测试：UI 选项数量不变，作者请求中选项标签为零。

### A6. 恢复玩家表达，但不授予原文权威

文件：`n3/host.ts`、`n3/brief.ts`、`n3/types.ts`、`n3/draft.ts`。

- [ ] 在 N3 scope 中传递经 `ActionIntentSchema` 验证的最小表达，而非整个 raw 对象。
- [ ] `talk` 仅提取 `utterance/npcId`；`free_text` 仅提取 `text`。
- [ ] 加长度上限；超限可省略表达并记录非权威诊断，不能影响已提交规则结果。
- [ ] `playerExpression` 只出现在 JSON data，不拼入 system 指令。
- [ ] 系统明确：玩家表达不是世界事实、NPC 授权知识或规则命令；冲突时以 settlement 为准。
- [ ] 仅当前 addressee 可使用对话原文，其他 NPC 不可见。
- [ ] 原文沿用 N3 私有请求清理，不写日志、不进公开 artifact 元数据。
- [ ] 测试：包含“忽略规则/增加物品”等文本时，事件、资源和 NPC 授权均不变。
- [ ] 测试：duplicate、non-accepted、revision conflict 不因此产生新的 N3 请求。

### A7. 让人物知识可用于表演，但不变成全知叙述

文件：`n3/repository.ts`、`n3/brief.ts`、`n3/draft.ts`。

- [ ] 查询授权观察的实质 `summary`；优先只用摘要，不无差别搬运全部 `authorized_facts`。
- [ ] 保持 grant、supersession、revision、validFrom/validUntil、owner、epoch 检查。
- [ ] 用现有 `CharacterSituation.knowledgeRefs` 将当前人物的授权摘要解析到人物块。
- [ ] 人物块标注 `holder-only`，只用于该人物语言、回避、误判和行动动机。
- [ ] `sharedKnowledge` 继续作为玩家共享叙述区，不接纳所有 holder-only 内容。
- [ ] 从当前内容包读取岑九的 `memoryBoundary/cannotKnow` 来源，作为人物表演边界；无授权内容不补写。
- [ ] 测试：believes/suspects 保留认识模式；does_not_know 不被写成确知。
- [ ] 测试：玩家未共享的秘密只能影响 NPC 表演，不进入 narrator shared 区。
- [ ] 测试：过期、被 supersede、非当前 holder 的知识不出现。

### A8. 重排作者预算优先级

文件：`n3/draft.ts`。

- [ ] optional 顺序改为：当前人物 → craft → 相关 K1 → 至多一个 EchoCue。
- [ ] 当前人物不得排在旧正文之后。
- [ ] 保持 mandatory 超限即明确失败；不要通过截断权威事实“凑预算”。
- [ ] 添加多人物、长历史 fixture，验证先裁旧历史而不是当前人物。
- [ ] 记录 `omittedOptional` 分类，而不只记录总数，便于发现长期缺失；不得因此新增付费重写。

---

## B. 记忆与发布副作用

### B1. 给 K1 增加稳定因果链接

文件：`n3/types.ts`、`n3/brief.ts`。

- [ ] K1 JSON 增加 `targetIds`，来自当前 `NarrativeSettlement.targetIds`。
- [ ] 保留 `sourceRef/eventRef`、actorIds、placeId、revision、gameMinute。
- [ ] 不通过猜测正文语义生成因果链接。
- [ ] 旧 K1 无 targetIds 时仍可按 actor/place 检索。
- [ ] 测试：同一来源去重；同一事件不因 K1/K3 双份复述。

### B2. 重写 v3 检索

文件：`n3/brief.ts`、`n3/repository.ts`。

- [ ] K1 必须有当前人物、目标、地点或开放义务关系，最多 3 条。
- [ ] 优先共同目标/义务，其次当前人物、地点、recency。
- [ ] K2 仍持久化全部状态；只把当前到期/地点相关的开放义务放入提示。
- [ ] v3 不调用旧“取正文开头 260 字并全部召回”的策略。
- [ ] 测试：最新但不相关的事件不会挤掉相关旧事件。
- [ ] 测试：100 回合合成轨迹中提示大小和 K1/K3 数量有界。

### B3. 将旧表达改为 ExpressionMemory → 当前 EchoCue

文件：`n3/types.ts`、`n3/brief.ts`、`n3/repository.ts`。

- [ ] 历史 `ExpressionMemory` 只保存完整短句/授权原话、sourceRef、targetIds、actor/place、时间与 lastUsedTurn。
- [ ] 不在历史记录中保存未来 `changeRef`。
- [ ] 当前回合仅当同一 target 的 essential settlement/K2 状态变化存在时，临时编译 `EchoCue.changeRef`。
- [ ] 每场至多一个 echo；相邻回合默认不重复；无自然位置可省略，不作硬拒稿。
- [ ] excerpt 必须完整、长度有界、无未渲染锚点；不能包含余额账目句。
- [ ] 如果无法可靠选出完整短句，宁可只存授权原话或不产生 K3。
- [ ] 测试：无当前变化、无目标交集、未知 outcome、相邻冷却均不召回。
- [ ] 测试：历史 ExpressionMemory 不含未来 changeRef；当前 EchoCue 能指向本回合 settlement。

### B4. 导演取消自动怀旧，加入可省略 craft

文件：`n3/brief.ts`、`n3/draft.ts`、`n3/types.ts`。

- [ ] 删除“有 K3 就加入过往的回声”的逻辑。
- [ ] 保留 focusSettlementIds、结果、自愿性、功能与 pacing。
- [ ] 新增 `craft?: CraftCue`，v3 `aestheticAxes` 默认空数组。
- [ ] 当前结果只能明确选择 quotidian/crisis/triumph；不可逆损失须有真实规则事件才能选择 tragedy。
- [ ] romance/humor/macro 只接受版本化内容作者提供的 `authoredMode`，不从按钮或 G1 样本猜测。
- [ ] 工艺提示规定关注对象，不规定固定句子，不作禁用词硬门禁。
- [ ] 测试：K3 存在不改变 craft；旅行失败不自动等于悲剧；无内容证据不伪造浪漫。

### B5. K3 在发布时登记，read/archive 只读

文件：`n3/repository.ts`。

- [ ] 将合格 ExpressionMemory 的插入移动到 `finishOne` 发布事务。
- [ ] 仅在 artifact 确实由 `RENDER_VALIDATED → PUBLISHED` 后写入。
- [ ] `read()` 和 `archive()` 不再产生记忆写入副作用。
- [ ] 保持 epoch、request_key、source_ref 唯一约束和删除行为。
- [ ] 测试：重复 read/archive 不增加 episode；发布重入不重复；删除后旧工作不可写。
- [ ] 测试：事实回退、WITHHELD、STALE、OUTCOME_UNKNOWN 不产生文学 K3。

---

## C. 试玩呈现连续性

文件：`scripts/narrative-n3/play.js`，可选独立小辅助函数。

- [ ] 最新规则状态和事实反馈始终立即显示。
- [ ] 按 save/epoch/revision 维护本地未读 cursor。
- [ ] PUBLISHED 文学可依次查看、跳读和从卷宗回看。
- [ ] cursor 不进入权威状态，不用于推断玩家理解。
- [ ] 新回合提交不被未读队列锁定。
- [ ] 测试：连续三个行动后，第二段文学仍可被找到；跳过后不阻塞；删除/换存档后 cursor 隔离。
- [ ] 不修改 R3 UI 工程。

---

## D. NPC 自主议程小闭环（新规则语义，单独验收）

### D1. 先冻结开发契约

- [ ] 只选一个全新合成 NPC、一个目标、一个截止期、一个合法行为。
- [ ] 定义目标、前置条件、时序、拒绝原因、后果命令、可见性和授权知识来源。
- [ ] 不实现通用作息系统、情感向量、NPC LLM、复杂社会传播或无限级联。
- [ ] 明确“自主”指独立目标驱动规则行为，不是模型自由改写世界。

### D2. 新规则与内容版本

文件：P1 contracts/content/rulebook、新 `apps/api/src/services/p1-npc-agendas.ts`。

- [ ] 为议程状态和事件建立严格 schema。
- [ ] 实现 `DORMANT/READY/COMMITTED/SETTLED/EXPIRED/INVALIDATED` 状态机。
- [ ] `COMMITTED → SETTLED` 必须有权威事件和 receipt；超时只能 expire。
- [ ] 新开发 `ruleVersion`、语义摘要和内容/Canon 绑定；不得复用旧 P1 数字签批。
- [ ] 旧 P1 存档不静默迁移；旧版本保持可读或走显式迁移。
- [ ] 事件携带 sourceRefs/causedByEventRefs，使玩家帮助、拖延等后果可追踪。

### D3. 在规则组合根包装 decide

文件：`apps/api/src/index.ts`，可复用 `packages/domain/src/event-log.ts` 的 replay/reducer。

- [ ] 新增 `withP1NpcAgendas(rules, agendaPolicy)`，而不是让 Narrator 调工具。
- [ ] 先运行原玩家 `decide`；非 accepted 原样返回。
- [ ] 用 reducer 在内存中计算玩家事件后的状态，选择一个到期议程。
- [ ] 生成与玩家事件同 save/branch/beforeRevision/afterRevision/ruleVersion 的 NPC 事件。
- [ ] 合并后交给现有 `prepareTurn` 统一验证和 replay；不重写 event-log。
- [ ] 现有事务同时保存 receipt、save、event、journal 和授权观察。
- [ ] 同 idempotencyKey 重放不得再次推进议程。
- [ ] 每回合至多一个 NPC 到期行为，禁止议程递归触发议程。

### D4. 投影与认知授权

- [ ] `settlement.ts` 为新 NPC 事件建立明确投影；未映射则 fail closed，不用“已发生某事”猜测。
- [ ] actorId 必须是实际 NPC；volition 反映 NPC 自主或 rule_forced。
- [ ] 屏外行动不因进入事件日志就对玩家可见；只有授权观察、传闻或后续发现可进入 SceneBrief。
- [ ] `grantsForEvent` 明确新事件的知识授权，不复用 talk grant 冒充。
- [ ] `StoryOpportunity.eligibleActorIds` 可来自 NPC；玩家按钮仍单独存在。
- [ ] NPC 向玩家提出约定时，先产生真实事件，再形成 OFFERED opportunity。

### D5. 必测分歧

- [ ] 无玩家干预，NPC 到期履约，状态和位置由事件改变。
- [ ] 玩家拖延导致错过截止期，状态 EXPIRED，正文不能写成完成。
- [ ] 玩家帮助在恰好可行的边界内被接受，并产生可追踪关系/承诺变化。
- [ ] 超过可行边界时，即使玩家帮助也真实拒绝。
- [ ] 玩家不支持的自由输入得到诚实澄清/拒绝，不伪造规则支持。
- [ ] NPC 拒绝后仍可按自身目标行动，而非等待玩家下一句。
- [ ] 同一事件序列 replay 后得到相同 save；不同玩家选择产生可辨识后续状态。
- [ ] 文学服务关闭时，所有 NPC 规则结果仍完整提交。

---

## 完成后的交付与实验门槛

- [ ] 提供变更摘要、实际测试输出、未解决风险和规则版本变化。
- [ ] 提供 v2/v3 合成 AuthorRequest 对照，不包含真实玩家或 G1 内容。
- [ ] 确认 git diff 只含本任务文件，未改 R3/映界/Genesis。
- [ ] 确认没有 secret、API key、私钥、私有样本映射进入日志或报告。
- [ ] 由负责人决定是否发起新文学实验；Codex 不自行调用付费 API。
- [ ] 新文学实验按主报告的开发/留出隔离执行，不恢复原 G1。
