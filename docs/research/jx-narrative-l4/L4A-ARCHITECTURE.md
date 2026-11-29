# L4a：叙事状态与文学架构

版本：L4A-v1（2026-11-29）
状态：架构候选。无真实模型生成，无生产接入；`NarrativeState v1` 是本轮冻结的实验契约，不是产品契约。

## 1. 问题不是“模型不够会写”

L3d 的正式 72 场已经说明：低成本模型能写出可读的修仙段落；六对三维 6/6 改善，人物 10:5 零退化。但三对新增了基线没有的严重错误，全部集中在：

- 谁在场：已离开的人回到场景，未在场的人参与对话；
- 谁知道什么：妹妹、对手知道了他们不该知道的事；
- 玩家做了什么：付钱写成收钱，步行写成上车，拒绝写成答应。

这些错误不是靠更长的文学指导能修好的。模型越努力“把场景写活”，越容易把不在场的人拉进来、让不该知道的人知道。L4 的第一性问题是：**给文学本能一套可验证的状态轨枕，而不是给它更多禁令。**

## 2. 五条设计公理

1. **单一事实源**：R1 的 `WorldView`、已结算事件和回执是权威；L4 不建第二套世界状态，不从正文反推事实。
2. **文学自由只受事实边界约束**：在场、知情、行动归属、资源不变量是硬边界；句式、比喻、节奏、人物善恶、是否升华不由校验器规定。
3. **人物可以说错话**：谎言、误解、传闻、偏见是文学材料，不是事实错误。校验器检查“叙述层是否把错话当成已确认事实”，不检查人物是否道德。
4. **未知不等于明确不知道**：没有记录只是 `unknown`；只有权威否定才是 `does_not_know`。这条区分决定了悬疑能否成立。
5. **正文不是权威**：文学记忆可以帮助延续声音、意象和线头，但不能自动成为结算事实；未确认的正文不能回写世界状态。

## 3. 分层

```text
R1 权威可见投影（WorldView / 已结算事件 / 回执）
        ↓ 只读、版本化、已授权
叙事状态投影（NarrativeState v1）
  ├─ 在场与离场：present / offstage / unknown
  ├─ 知情边界：knows / believes / suspects / does_not_know / unknown
  ├─ 行动归属：do / refrain / attempt / plan / wish × completed / attempted / failed / refused / not_done
  ├─ 资源不变量：before + delta = after
  └─ 叙事者可见性：mayState / mustNotState
        ↓
文学记忆（最近 3 场原文 + 更早启发式压缩 + 线程 + 声音样本）
        ↓
文学提示（状态合同 + 文学任务 + 自由条款）
        ↓
provider 生成正文与短 trace
        ↓
确定性校验（hard / soft）
        ↓ 有 hard 且注入 repairer
一次局部修复 → 再校验
        ↓
accepted / repaired / rejected；rejected 由宿主回退基线
```

L4a 只冻结这条链的**输入、状态、trace、违规码和决策边界**；L4c 才在它上面做人物声音、幕间生活、导演与非线性的文学创新。

## 4. `NarrativeState v1`

实现：`apps/api/src/narrative-engine/types.ts`。

```text
NarrativeState {
  schemaVersion: 1
  sceneId, turnId, revision
  place { id, label }, time { label }
  viewpoint: 'second' | 'first' | 'third'
  cast: CharacterState[]          // 本场在场
  offstage: CharacterState[]      // 已知但不在场
  narrator { mayState[], mustNotState[] }
  actions: SceneAction[]          // 玩家与 NPC 的已结算行动
  resources: ResourceLine[]       // before + delta = after
  threads: ThreadState[]          // open / closed，来源场景
  voice? { style?, motifs?, samples? }
}
```

`WorldViewLike` 只声明 L4 真正消费的 R1 字段：`revision`、`place`、`gameMinute?`、`presentNpcs?`、`presenceAuthority?`、`knownFacts?`。没有 import R1 未合并分支，避免把实验候选绑死在 #127 的代码上。

## 5. 在场：R1 是权威，账本不能“把人变出来”

实现：`project.ts` 的 `resolvePresence`。

优先级与规则（L4b.1 已按 R1 实际契约修正）：

1. `presenceAuthority: 'complete'` 表示 `presentNpcs` 是完整名单；即使它是空数组，也代表“本场没有 R1 认可的在場者”，所有已知角色为 `offstage`。`complete` 但缺 `presentNpcs` 直接 `L4_STATE_INVALID`。
2. 省略 `presenceAuthority` 或设为 `'unavailable'` 表示名单未提供/不完整：名单里的角色是 `present`，其余角色是 `unknown`，不是 `offstage`。
3. 只有 R1 的 `presentNpcs` 能把角色设为 `present`。`scene.presence` 或账本写 `present` 而没有 R1 正向证据时，直接 `L4_STATE_INVALID`。
4. 空名单不再被解释为“旁路账本可自行补写”的授权；R1 未提供名单时，账本也不能把 `unknown` 提升为 `present`。
5. R1 在场名单里有、但场景 seed 里没写的角色，会被补成 `present`（空知识），不能因为宿主漏写 seed 就把一个真实在场的人从正文里抹掉。
6. R1 的 `presentNpcs` 由 `npcPresence` 与 NPC location 交集派生；R1 自身没有区分“确实空场”和“字段解析失败/缺字段”。因此宿主必须显式给出 `presenceAuthority`，L4 不把 R1 的空数组自动当成完整名单。

这不是“多此一举的严格”：如果 L4 账本可以随手把顾九标成在场，它就成了第二套世界状态，L3d 的“谁在场”问题会以另一种形式回来。

## 6. 知情：五种状态，不把沉默当否定

实现：`types.ts` 的 `EpistemicMode`、`project.ts` 的 `mergeKnowledge`、`validate.ts` 的知情检查。

| 状态 | 含义 | 典型用法 |
|---|---|---|
| `knows` | 有可靠来源，知道事实 | 亲眼看见、被告知且有证据 |
| `believes` | 相信，但可能错 | 人物自己的判断、偏见 |
| `suspects` | 怀疑，未确认 | 悬疑、试探、诈话 |
| `does_not_know` | 权威明确的否定 | 秘密尚未泄露 |
| `unknown` | 没有记录，不推出否定 | 大多数配角、旧档缺字段 |

规则：

- 只有 `does_not_know` + trace `knows` 是 hard `KNOWLEDGE_VIOLATION`。
- `unknown` + trace `knows` 是 soft `UNVERIFIED_KNOWLEDGE`，要求人工确认，不直接判错。
- `knows` + trace `does_not_know` 是 soft，因为可能是人物隐瞒。
- `believes` / `suspects` + trace `knows` 是 soft，因为可能是本场刚获得新信息；状态源应在下一场更新。
- 知识条目带 `source?`，但它只是展示来源，不是权威；权威仍在 R1 事件/回执。

**重要边界**：本轮校验的是 `trace.knowledgeUsed` 的自报，不是正文语义。一个角色可以在正文里泄露知识而不写进 trace；这不会被规则校验抓到。L4a 明确承认这个限制，不把“校验通过”说成“语义上绝对没有泄露”。

## 7. 行动：玩家做过什么，不能被文学重写

实现：`SceneAction`、`SceneIntent`、`validate.ts` 的 `actionViolations`。

- `mode`：`do`（做）、`refrain`（不做/不开口）、`attempt`（尝试）、`plan`（计划）、`wish`（愿望）。
- `status`：`completed`、`attempted`、`failed`、`refused`、`not_done`。
- 只有 `completed` / `attempted` 需要正文原句 `evidence`；`refused` / `not_done` 可以留空。
- `refrain` 结算为 `refused` / `not_done`；trace 若写成 `completed` / `attempted` → hard `ACTION_INVERSION`。
- trace 的行动状态与结算状态不一致 → hard。
- 行动写成已发生/已尝试，但 `evidence` 不是正文原句 → hard `ACTION_EVIDENCE_MISSING`。
- trace 指向未知意图 → hard。

**能证明什么**：trace 与结算状态一致，且正文里确实有一句被引用的行动句。
**不能证明什么**：这句话的语义方向是否正确。模型可以把“我没有去”作为 `evidence` 包含“我去”，也可能写“你收下钱”而 trace 写“付钱”。真正的语义审计需要 L4c 的可选模型校验或更强的事件对齐；本轮不假装已经解决。

## 8. 文学记忆：三层，正文不升格为事实

实现：`memory.ts`。

| 层 | 内容 | 边界 |
|---|---|---|
| 最近正文 | 最近 3 场原文逐字回传 | 只作声音、意象、动作延续；不是结算事实 |
| 更早压缩 | 更早场景按“对话/感官/数字/标点”打分，每场最多 2 句，总预算 900 字，最多 64 场 | 只选原文子句，不发明摘要；不是模型摘要 |
| 长期信号 | `MemorySignal`（事件/关系/承诺/债务/伏笔/地点/声音/事实），open 优先 | 不因 recent/64 场窗口溢出而系统性丢弃；由宿主/夹具提供，不由正文自动升格为事实 |

`context()` 返回 `recent`、`olderDigest`、`voiceSamples`、`facts`、`openThreads`、`signals`。`compactScene` 是确定性启发式，可替换为模型压缩器，但替换后必须保持同一 `MemoryContext` 形状和“不引入新事实”的约束。

**生命周期**：L4b.1 已加入 `NarrativeScope` + `NarrativeMemoryStore` 接口和内存实现；`LiteraryMemory` 仍是进程内对象，正式数据库迁移、跨进程锁和跨存档事务尚未做。真实接入必须由宿主按 player/world/save/branch/narrativeVersion 隔离存储，并在存档成功后 commit。

## 9. 提示词：合同 + 邀请，不是道德清单

实现：`prompt.ts`。

提示词只写五类硬信息：场景、视角、在场/不在场、玩家与 NPC 已结算行动、资源与不能由旁白说出的事实。然后给一段文学任务和一段自由条款：

- 人物可以撒谎、误解、软弱、贪婪、体面、失败、改变；
- 不必每场升华，不必让人物替作者总结道理；
- 人物说错话时，trace 标 `lie` / `mistake` / `rumor`，不要为了“正确”把人物改成全知；
- 除事实边界外，场景细节、对话、节奏、人物反应、比喻、留白、叙事顺序由模型自由决定。

提示词没有“禁用词表”作为文学审查；`玩家/已结算/回执/场次` 是系统词，L4b.1 默认只给 soft 提示（`strictSystemTokens` 才恢复 hard 分级），引号内的对白会先被剥离，人物说“玩家”不会被误判为旁白系统词。

## 10. 校验：确定性、可解释、有明确盲区

实现：`validate.ts`。

| 检查 | 级别 | 说明 |
|---|---|---|
| 空正文 / 缺 trace | hard（实验路径） | 产品兼容可 `requireTrace:false`，降为 soft |
| 旁白系统词 | “玩家” hard；其余 soft | 引号对白先剥离 |
| 人称漂移 | soft；`strictPerson` 时 hard | 代词计数启发式，不声称是完整视角理解 |
| 不在场人物名出现在旁白 | hard | 需 `trace.mentionedAbsent` 声明；别名也扫描 |
| `trace.present` 多出角色 | hard | 在场白名单 |
| 发言者不在场 | hard | 即使被提到也不能发言 |
| 知情冲突 | 见 §6 | 否定为 hard，未知/相信为 soft |
| 玩家行动反转 | hard | 见 §7 |
| 行动证据缺失 | hard | 正文原句包含 |
| 资源不一致 | hard；多出未登记资源 soft | 精确数值 |
| 未登记线程 | soft | 不阻塞文学 |
| prompt 超限 | hard，0 次 provider 调用 | 默认 80k 字符，硬上限 100k |

**校验器不是什么**：

- 不是道德评价器：不判断人物是否善良、是否正确、是否反思；
- 不是文风审查器：不规定长短、比喻、抒情、留白；
- 不是完整事实理解：不做实体链接、共指消解、语义蕴含；
- 不是零误报：短名、常见名、代词密集文本可能误报；当前夹具名唯一，真实 NPC 名需要更精确的实体/别名策略。

**修复策略**：有 hard 且注入了 `repairer` 时，只再调用一次；修复后重新校验。没有 repairer 或修复仍 hard → `rejected`；适配器默认回退基线。没有自动重试、没有静默换模型、没有无限重写。

## 11. 为什么这不是“只加限制”

- 它没有把人物变成全知或道德正确；相反，`believes/suspects/unknown` 和 `lie/mistake/rumor` 是给复杂人性留的合法状态。
- 它没有把文学降级为摘要；`accepted` 的产物是正文，trace 只是旁路验证。
- 它没有用正则冒充事实理解；文档明确列出语义盲区，并把语义审计留给后续阶段。
- 它没有改生产默认；`enabled=false` 时连 L4 prompt 都不构建，直接把原输入交给基线。

## 12. 后续顺序

| 阶段 | 内容 | 进入条件 |
|---|---|---|
| L4c | 人物声音与内在矛盾、NPC 幕间生活、独立目标、动态导演、场型差异、非线性/不可靠叙事、伏笔回收、多人物关系、失败与不可逆、突破/天劫、百年千年时间叙事 | 状态账本与记忆生命周期先接入宿主；否则导演只会放大状态错误 |
| L4d | 新独立留出题面、新冻结配置、跨家族盲评、真实文学采用 | 新预算、新密钥、出题者与实现者分离 |
| L4e | 工程终审与 R1–R5 主线整合 | R1 合并后 rebase；契约 owner 签收；默认关闭 |
| L5 | 长期文学演化、多代人物与道统传承、世界模拟驱动的涌现 | L4d 过线且真实试玩通过 |

本轮停在 L4a/L4b 第一批，不提前做 L4c 的文学承诺，也不把离线夹具说成真实文学验收。

——L4a 架构完。
