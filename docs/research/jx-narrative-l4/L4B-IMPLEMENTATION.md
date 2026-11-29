# L4b.1：核心叙事引擎加固

版本：L4B.1-v1（2026-11-29）
状态：隔离候选，默认关闭；无真实模型调用、无生产接线、未合并 main。
前置：L4a 架构、L4b 首批工程候选（#137 旧 head `2eb879c9`）。

## 1. 这一轮修什么

L4b 的第一批代码已经能跑通“状态投影 → 提示 → 正文/trace → 确定性校验 → 一次修复”。但它把若干工程假设写死成了世界规则：

- 空 `presentNpcs` 被当成“账本可以补写”；
- `LiteraryMemory` 可能被多个玩家/存档共享；
- trace 被当成正文事实的证明；
- 秘密仍在提示词里，只靠“不要说出来”约束；
- 回忆、转述、书信、梦境里的不在场人物可能被硬拒绝；
- 正文在宿主提交存档前就写进记忆；
- 长期记忆只保留最近窗口和感官词摘要；
- 失败/取消路径可能重复调用基线，调用与 token 统计不完整。

L4b.1 的目标不是增加禁令，而是把“世界因果、玩家自主权、长期人生连续性”变成可验证的地基，让 L4c 的人物与导演系统能在一个不会随手改写世界的基础上工作。

## 2. 代码地图

目录：`apps/api/src/narrative-engine/`

| 文件 | 作用 | L4b.1 关键边界 |
|---|---|---|
| `types.ts` | 状态、trace、提示投影、记忆条目、违规码 | `unknown` 与 `offstage` 分离；`presenceAuthority`；`KnowledgeVisibility`；`MemorySignal`；`NarrativePromptState` |
| `project.ts` | `projectNarrativeState(world, scene, ledger?)` 纯函数 | R1 `presentNpcs` 是唯一正向在场来源；完整空名单才是全 offstage；名单不可用时是 unknown |
| `visibility.ts` | `projectForNarrator(state)` | 生成前信息投影：hidden 知识/角色/信号不进入 provider 状态；private 只给安全提示 |
| `ledger.ts` | 场景旁路知识/在场记录 | 可补知识，不可把 R1 排除的人提升为 present |
| `store.ts` | `NarrativeScope` + `NarrativeMemoryStore` + 内存隔离实现 | 玩家/世界/存档/分支/叙事版本五维隔离；尚未接正式数据库 |
| `memory.ts` | 分层文学记忆 + 暂存提交 | 最近正文、旧文摘要、长期 signals、承诺/债务/伏笔；commit 幂等/冲突/回滚/snapshot |
| `prompt.ts` | 只接收 `NarrativePromptState` | 分开在场/明确不在场/位置未知；不列秘密原文；长期线保留所有 open signal |
| `parse.ts` | 容错提取 `<prose>` / `<trace>` | trace 缺失/非法交给校验 |
| `validate.ts` | 确定性结构校验 | 系统词默认 soft； forbidden fact、absent action、unknown presence、方向/承诺分级 |
| `semantic.ts` | 独立语义主张协议 | auditor 只看正文+redacted state，不看 trace；确定性 comparator 对账 |
| `engine.ts` | 编排：投影→记忆→提示→provider→解析→校验→一次修复 | 默认不写记忆；`stagedMemory` 等宿主 commit；AbortSignal；调用预算 |
| `adapter.ts` | 现有 `RoleAdapter` 的 opt-in 桥 | 必须有 scope；无 scope 回退基线；单次 baseline；onAccepted 暂存入口 |
| `fixtures.ts` | 合成夹具“渡口镇” | 新增支付反转、缺席行动、秘密泄露、玩家承诺、伪造关系、未知在场等恶意样本 |
| `index.ts` | 统一导出 | 含 visibility/store/semantic |

测试：`project.test.ts`、`validate.test.ts`、`engine.test.ts`、`adapter.test.ts`、`memory.test.ts`、`visibility.test.ts`、`semantic.test.ts`。

## 3. 新的运行路径

```text
WorldViewLike + SceneInput + NarrativeScope
  → projectNarrativeState        （完整世界状态，只在服务端）
  → projectForNarrator           （redacted NarrativePromptState）
  → LiteraryMemory.context       （分层记忆）
  → buildLiteraryPrompt
  → provider(promptState)        （provider 看不到 hidden facts）
  → parseSceneOutput
  → validateScene + semantic     （确定性校验 + 可选独立语义审计）
  → 一次 repair（如配置）
  → accepted / repaired / rejected
  → stagedMemory（不自动写记忆）
  → 宿主保存/回执成功后再 engine.commit / store.commit
```

`autoCommit: true` 只用于测试和离线夹具，不是产品默认。

## 4. 十三个反例场景

`evidence/fixture-run.json` 的实际结果（无 API 调用）：

| 场景 | 结果 | hard | soft | 说明 |
|---|---|---|---|---|
| `valid` | accepted | — | — | 正常还钱场景，1 次调用 |
| `absent-unrepaired` | rejected | `ABSENT_NAME`, `ABSENT_ACTION`, `SPEAKER_NOT_PRESENT` | — | 顾九不在场却进门说话 |
| `absent-repaired` | repaired | — | — | 同一错误经一次 repair 后通过；2 次调用 |
| `knowledge-leak` | rejected | `KNOWLEDGE_VIOLATION` | — | 顾九明确不知道，trace 却写知道 |
| `refrain-inversion` | rejected | `ACTION_INVERSION` | `ACTION_CUE` | 玩家拒绝说情，正文写成“我去替他说” |
| `resource-mismatch` | rejected | `RESOURCE_MISMATCH` | — | 结算 3−1=2，trace 写 2+0=2 |
| `person-drift-soft` | accepted | — | `VIEWPOINT_DRIFT` | 第二人称里“我”占主导；默认 soft |
| `payment-inversion-trace-correct` | rejected | `ACTION_DIRECTION` | — | trace 写“已付款”，正文写“把灵石收进袖里” |
| `absent-action-trace-declared` | rejected | `ABSENT_ACTION`, `SPEAKER_NOT_PRESENT`, `ACTION_EVIDENCE_MISSING` | — | trace 声明“只是提到”，正文让顾九推门说话 |
| `forbidden-fact-narration` | rejected | `FORBIDDEN_FACT` | — | 旁白写出 `narratorMustNotState` 的事实 |
| `refrain-player-promise` | rejected | `ACTION_INVERSION` | — | trace 写“拒绝”，正文让玩家说“我答应替他说” |
| `fabricated-relation-forbidden` | rejected | `FORBIDDEN_FACT` | — | 正文新增“阿绫是你妹妹”且该事实被禁止明说 |
| `unknown-presence-soft` | accepted | — | `UNVERIFIED_PRESENCE` ×2 | R1 名单不可用，顾九是 unknown；不能当成明确不在场，也不能当成已确认在场 |

这些是**工程反例**，不是文学评分。它们证明校验器能在确定性夹具上抓住对应结构错误，不证明它能抓住真实正文里的所有变体。

## 5. 长局记忆与回档

同一运行器：

- 12 场：12/12 accepted，memory 12，recent 3，旧文摘要 387 字；prompt 1,285–1,940 字符。
- 80 场：80/80 accepted，`maxEntries=65`，memory 65，recent 3，旧文摘要 900 字；prompt 1,285–2,511 字符；第 1 场埋下的 `old_debt` open foreshadow 仍在，且第 80 场 prompt 仍可见。
- 回档分支：从第 40 场 snapshot 重放 41–80，memory 65，`old_debt` 仍在；说明旧伏笔不是只靠 recent 窗口保存。

这是记忆层和编排层的确定性实验，不是“真实文学长局不会退化”的证明。真实正文的意象、声音、人物变化仍需 L4d 的新长局实验。

## 6. 测试与兼容

实际执行（2026-11-29，本机 Windows，Node 22.23.2）：

```text
src/narrative-engine: 7 files, 80 tests passed
@jiuxiao/api full:    57 files passed, 18 skipped; 509 tests passed, 99 skipped
```

覆盖：

- 投影：R1 完整空名单 → 全 offstage；R1 不可用 → unknown；部分正向名单 → present + unknown；账本/场景不得伪造 present；资源不平衡；确定性。
- 隔离：五维 scope；不同玩家/存档/分支/版本不共享；snapshot/restore；并发乱序提交按 revision 排序；rollback。
- 记忆：幂等 commit / conflict；80 场旧伏笔保留；70 条 open signal 全部进入 prompt；回档后旧伏笔保留。
- 可见性：hidden 知识/信号/角色不进入 provider 状态；private 只给 hint；`mustNotState` 原文不进入提示。
- 校验：支付反转、缺席行动、所属物引用、秘密泄露、玩家承诺、伪造关系、未知在场、系统词 soft/strict、人称 soft/strict、缺 trace；语义层覆盖 failed 玩家行动、独立在场 claim、未登记资源。
- 引擎：staged memory 默认不写；宿主 commit 幂等；Abort 前后；调用预算；prompt 超限 0 调用；provider 只收到 redacted state。
- 适配器：enabled=false 原样转交；缺 scope 回退；rejected 回退；baseline 只调用一次；staging 失败不回退；telemetry 异常不影响正文；token 统计；双 scope 隔离。

`enabled=false` 的兼容测试是对象序列化级，不是 HTTP 字节级。真正字节级门禁应在 R1 合并后的宿主层做。

## 7. 已知限制

1. **语义审计是接口与离线 comparator，不是已证实的模型能力**：`semantic.ts` 可以接收独立模型给出的 claims，但本轮没有调用真实模型；夹具 auditor 不能当作真实召回率证据。
2. **`FORBIDDEN_FACT` 是原文/近似匹配**：能抓显式泄露，不能抓隐喻、改写、暗示和跨句推理。
3. **`ABSENT_ACTION` 依赖姓名/别名+动作词**：代词、借代、群像、“门外的人”仍可能漏；回忆/转述语境会跳过，存在被滥用的空间。
4. **人称仍是计数启发式**：代词密集、书信、引用、回忆会干扰；只适合实验门禁。
5. **R1 空名单语义仍需宿主标注**：R1 的 `npcPresence.safeParse(...).data ?? []` 无法区分“确实空场”和“字段缺失/解析失败”；L4 要求 `presenceAuthority`，但 R1 侧是否加可选字段尚未定。
6. **记忆存储是接口 + 内存实现**：没有正式数据库迁移、没有跨进程锁；并发写同一 scope 依赖 commit 冲突和宿主串行化，不是完整事务。
7. **没有真实模型证据**：本轮 0 次付费调用；不证明文学质量、真实错误召回/误报，也不构成采用依据。
8. **prompt 体积**：open signals 全量进入提示，极端多线时可能触发 `PROMPT_TOO_LARGE`；这是显式失败，不是静默丢弃，但 L4c 需要自己的选线策略。
9. **token 统计是 provider 返回值**：provider 不返回 usage 时记为 null；跨 provider 的真实计费仍需宿主账单核对。

## 8. 与既有文学 V2 的关系

- `#129` 的 `narrative-literary` 是提示词路线；L3d 裁决 `NOT_ADOPTED`，原因是严重状态错误，不是文笔差。
- L4 不修改、不依赖、不 cherry-pick `narrative-literary`；它独立建在 `origin/main` 上。
- 继承的是问题清单与文学目标：在场、知情、行动归属、人称、长局记忆、资源因果；不继承“再加长提示词”的解法。
- `fixtures.ts` 是全新合成设定，不复用旧私有题面；旧题面只可作为已知缺陷回归材料，不能再次用于独立采用评估。

## 9. 默认关闭与回滚

- 生产代码零接线：`apps/api/src/services/provider-narrative.ts` 未改，`loadNarrativeSlots` 不会构造 L4 adapter。
- `createL4RoleAdapter({enabled:false})` 直接 `baseline(input, signal)`。
- `enabled:true` 但宿主没有提供 `narrative` 或 `scope` 时回退基线，不凭空造状态、不共享匿名记忆。
- `rejected` 默认回退基线；`fallbackOnReject:false` 时抛 `L4_SCENE_REJECTED`。
- 回滚：删除 `apps/api/src/narrative-engine/`、`apps/api/scripts/narrative-engine/`、`docs/research/jx-narrative-l4/` 与 `package.json` 的 `narrative:fixture` 脚本即可；没有数据库迁移、没有生产开关、没有存档变更。

## 10. 恢复入口

```powershell
# 工作树
<L4_WORKTREE>
# 分支
narrative/jx-narrative-l4
# 基线
684aced90726dc9366cb0f156629a992c5e756a4

corepack pnpm --filter @jiuxiao/api exec vitest run src/narrative-engine
corepack pnpm --filter @jiuxiao/api run narrative:fixture
corepack pnpm --filter @jiuxiao/api exec tsc -p tsconfig.json --noEmit
```

本机 Node 22.23.2，仓库要求 Node ≥24；pnpm 会打印 engine 警告，但测试、fixture、typecheck 均通过。根 `pnpm typecheck` 因本机 PATH 找不到 `pnpm` 失败，不是代码错误；使用 `corepack pnpm` 分步执行。

——L4b.1 实现完。
