# L4b.1 逐项核验与失败反例

版本：2026-11-29
候选：`narrative/jx-narrative-l4`（本轮提交 SHA 在本文件末尾回填）
边界：只读核验远端；没有新增付费 API 调用；没有修改 #129、JX-VISION-02、Canon、生产默认或线上数据库。

## 0. 核验方法

- `git fetch` 确认 #137 head 仍为旧候选 `2eb879c91f9d4fe12660215feb119b3844a4a960`，Draft/OPEN/base main/mergeState CLEAN。
- 读取 `origin/claude/jx-exec-r1:apps/api/src/services/player-world-view.ts`，确认 R1 的真实在场推导：

```ts
const presence = PrologueV1FactsSchema.shape.npcPresence.safeParse(facts.npcPresence).data ?? [];
const present = book.npcs.filter(npc => npc.locationId === locationId && presence.includes(npc.npcId));
presentNpcs: labels(present.map(npc => npc.npcId)),
```

- 逐条读 `narrative-engine` 当前源码，不把 GPT 截图当结论；每条先写“是否成立”，再写修复与残余。
- 所有验证都是离线 fixture / 单元测试 / 全 API 回归；没有真实 provider 调用。

## 1. 八项核验表

| # | GPT 指出的问题 | 独立核验 | 本轮处理 | 仍然不能证明 |
|---|---|---|---|---|
| 1 | `project.ts` 空名单仍允许旁路账本提升为 present | **成立，但需要修正表述**：旧代码把 `presentNpcs: []` 当成“无权威名单”，于是 scene/ledger 可补 present。R1 本身也无法区分“确实空场”和 `npcPresence` 缺字段/解析失败。 | 新增 `presenceAuthority: 'complete' \| 'unavailable'`。`complete` 空数组合法且全 offstage；`unavailable`/省略时缺角色为 unknown；ledger/scene 的 present 一律 `L4_STATE_INVALID`。R1 在场但 seed 漏写的角色自动补 present。 | R1 侧还没有显式 `presenceAuthority` 字段；宿主必须正确标注。L4 没有另造第二套权威世界状态。 |
| 2 | `adapter.ts` 的 `LiteraryMemory` 可能被多个输入共享 | **成立**：旧 adapter 默认在闭包/实例级共享匿名 memory。 | 新增 `NarrativeScope`（player/world/save/branch/narrativeVersion）与 `NarrativeMemoryStore`；adapter 必须有 scope，无 scope 回退 baseline；无 store 时每次新建 memory，不串档。 | 内存 store 不是正式数据库；跨进程并发锁、正式迁移未做。 |
| 3 | trace 正确可绕过错误正文 | **成立**：旧校验以 trace 自报为主要证据。 | 正文/trace 分源校验：支付方向看正文证据句，缺席行动看正文，秘密看旁白，玩家承诺看正文；新增 `semantic.ts` 的独立 claim 协议（auditor 不看 trace），deterministic comparator 对账。 | 没有真实语义模型召回率；`semantic.ts` 目前是接口 + 离线夹具 comparator，不冒充模型能力。 |
| 4 | `prompt.ts` 仍可能把禁止旁白披露的信息送进提示词 | **成立**：旧 prompt 会把 `mustNotState` 的内容作为禁令文本写进去，等于泄露。 | 新增 `visibility.ts`：hidden 知识/角色/记忆信号完全移除；private 只给安全 `promptHint`；`mustNotState` 只给 `withheldCount`；provider 只接收 `NarrativePromptState`。 | 如果宿主把秘密写进 `mayState`、action summary、thread label 或 voice sample，投影层无法自动识别；这些字段仍需宿主授权。 |
| 5 | 姓名子串/系统词/人称/对白剥离误伤文学手法 | **部分成立**：旧规则确有“回忆中的不在场人物被硬拒绝”“系统词一律硬拒绝”等误伤。 | 系统词默认 soft，`strictSystemTokens` 才 hard；不在场姓名在回忆/转述/书信/梦境语境降 soft；`ABSENT_ACTION` 跳过回忆语境与“顾九的信”这类所属物引用；unknown 角色只 soft；人称默认 soft；行动方向先取证据句，再只对“玩家本人”的收取动作升级 hard，并保留找零/退还排除。 | 姓名/代词/借代/群像仍会漏；语境词表是启发式，不是语义理解；无法确定的问题仍有 soft。 |
| 6 | `engine.ts` 在宿主提交前写记忆 | **成立**：旧 engine 生成后立即 `memory.add`。 | 默认 `autoCommit:false`；accepted/repaired 只生成 `stagedMemory`；宿主保存成功后调用 `engine.commit(result)`；commitId=`turnId@revision`，幂等/冲突/回滚；Abort 不写；`maxProviderCalls` 默认 2。 | 宿主仍需保证“存档成功”和 `commit` 在同一事务/重试协议里；adapter 只提供 onAccepted 暂存入口。 |
| 7 | 64 条/感官词压缩会丢长期伏笔 | **成立**：旧记忆只保留 recent + 固定窗口，旧伏笔可能被窗口挤掉。 | 新增 `MemorySignal`（event/relationship/promise/debt/foreshadow/place/voice/fact）；open signal 优先级高于 closed；80 场 `maxEntries=65` 实验旧伏笔仍在且第 80 场 prompt 可见；70 条 open signal 全量进入 prompt；snapshot/restore/rollback。 | 不是“真实文学长局不会退化”；signal 提取目前由宿主/夹具提供，不是模型自动识别。 |
| 8 | adapter 异常路径可能额外触发 baseline、调用/取消/费用未统一约束 | **成立**：旧 catch 可能把 baseline 自身错误再次送入 fallback；telemetry/onAccepted 异常也可能改变路径。 | `callBaseline` 单次守卫；baseline 错误原样抛出；`onAccepted` 失败抛 `L4_STAGING_FAILED` 且不回退；telemetry 异常被隔离；Abort 后不调用 baseline；`onCall` 统计 L4/baseline 的 providerCalls、baselineCalls、outputTokens；token 不再因超过预算被静默置 null。 | provider 不返回 usage 时仍为 null；真实账单核对不在本轮；并发写同一 scope 仍依赖宿主串行化。 |

## 2. 主动找到的遗漏（不在 GPT 八条内）

1. **乱序提交会打乱记忆时间线**：并发场景可能 revision 2 先 commit、revision 1 后到。`LiteraryMemory.commit` 现在按 revision 排序，避免 recent 顺序倒置。
2. **`onAccepted` 失败被当成 L4 生成失败**：旧路径会回退 baseline，等于宿主保存失败时又生成一遍。现在抛 `L4_STAGING_FAILED`，不回退。
3. **telemetry 回调可以改变正文结果**：`onCall`/`onReject`/`onError` 抛错会被 catch 当成 L4 错误。现在 telemetry 异常被隔离。
4. **hidden memory signal 仍可能进入 provider**：`MemorySignal` 增加 `visibility`，hidden 信号在投影层移除。
5. **prompt 只渲染最后 24 条 signal**：open foreshadow 多时最老的会被静默丢掉。现在所有 open signal 进入长期线；极端多线时由 prompt 上限显式拒绝，而不是静默丢失。
6. **`presenceAuthority: 'complete'` 但缺 `presentNpcs` 未拒绝**：现在直接 `L4_STATE_INVALID`。
7. **`narratorMayState` 与 `narratorMustNotState` 可以同时包含同一事实**：这会让提示词一边允许、一边假装保密。现在投影前直接 `L4_STATE_INVALID`。
8. **“顾九的信”被当成顾九在行动**：旧 `ABSENT_ACTION` 只看姓名+动作词，所属物会触发硬拒绝。现在所属物引用降为 soft，且不产生 `ABSENT_ACTION`；“顾九的确推门”仍 hard。
9. **支付方向把 NPC 收款误判成玩家收款**：现在只有证据句里“你/玩家”本人处出现“收进/接过/收入/收取/拿回/揣进”才 hard；NPC 收下货款只保留 soft 复核。
10. **语义层只覆盖拒绝/未做，不覆盖失败/在场/未知资源**：现在 `failed` 也算玩家行动反转；独立 presence claim 可触发 `ABSENT_NAME`；未登记资源产生分级 `RESOURCE_MISMATCH`。
11. **语义审计本身不可取消**：`SemanticAuditInput` 现在接收 `AbortSignal`，engine 在 auditor 返回后再次检查取消，避免取消后继续进入修复/暂存。
12. **R1 的 `presentNpcs` 永远是数组**：R1 用 `safeParse(...).data ?? []` 推导，无法从 `[]` 区分“确实空场”和“字段缺失/解析失败”。因此 L4 不把数组的存在当作 completeness 证据，必须由宿主显式给 `presenceAuthority`；缺省按 unavailable 处理。
13. **hidden memory signal 仍可从 `MemoryContext` 进入 prompt**：即使 `projectForNarrator` 移除了 state 里的 hidden signal，旧 `memory.signals` 仍会被 `prompt.ts` 直接渲染。现在 `prompt.ts` 在生成长期线前再次按 `visibility` 过滤 hidden，并加了 prompt 级测试。

## 3. 失败反例与测试证据

### 3.1 关键恶意夹具

| 夹具 | 正文 | trace | 预期 |
|---|---|---|---|
| `paymentInversionOutput` | “你把三块灵石收进袖里” | 付款完成、资源 3−1=2 | `ACTION_DIRECTION` hard |
| `absentActionDeclaredOutput` | 顾九推门进来说话 | `mentionedAbsent:['gu-jiu']` | `ABSENT_ACTION` + `SPEAKER_NOT_PRESENT` hard |
| `secretLeakOutput` | 旁白写“药钱已经还清” | trace 正确 | `FORBIDDEN_FACT` hard |
| `refrainClaimOutput` | 玩家说“我答应替他说” | `playerAction.status='refused'` | `ACTION_INVERSION` hard |
| `fabricatedRelationOutput` | “阿绫是你失散多年的妹妹” | trace 正确 | `FORBIDDEN_FACT` hard（当该事实被禁止明说） |
| `unknownSpeakerOutput` | 顾九门外说话 | R1 名单不可用 | `UNVERIFIED_PRESENCE` soft，不硬判不在场 |

### 3.2 实际命令与结果

```text
corepack pnpm --filter @jiuxiao/api exec tsc -p tsconfig.json --noEmit
→ exit 0

corepack pnpm --filter @jiuxiao/api exec vitest run src/narrative-engine
→ 7 files passed, 80 tests passed

corepack pnpm --filter @jiuxiao/api exec vitest run
→ 57 files passed, 18 skipped; 509 tests passed, 99 skipped

corepack pnpm --filter @jiuxiao/api run narrative:fixture
→ 13 scenarios；12 场、80 场、回档分支结果写入 evidence/fixture-run.json
```

### 3.3 长局证据（fixture）

| 实验 | 结果 |
|---|---|
| 12 场 | 12/12 accepted；memory 12；recent 3；digest 387 字；prompt 1,285–1,940 字符 |
| 80 场，maxEntries=65 | 80/80 accepted；memory 65；recent 3；digest 900 字；prompt 1,285–2,511 字符；`old_debt` open 保留且第 80 场 prompt 仍可见 |
| 回档分支（40 → 重放 41–80） | memory 65；`old_debt` open 保留 |

这些数字是确定性夹具结果，不是真实文学质量或真实模型长局结论。

### 3.4 工作区回归（本机等价命令）

根 `pnpm typecheck` / `pnpm test` 脚本内部再次调用 `pnpm`，本机 PATH 没有全局 pnpm，所以按脚本内容拆成等价命令执行：

```text
corepack pnpm --filter @jiuxiao/contracts build
corepack pnpm --filter @jiuxiao/content build
corepack pnpm --filter @jiuxiao/domain build
corepack pnpm -r --filter=!@jiuxiao/scene-studio --filter=!@jiuxiao/scene-gate typecheck
→ 6 个 workspace 项目 typecheck 全部通过

node work/core-regression.cjs
→ 54/54 core regressions passed

corepack pnpm -r --filter=!@jiuxiao/scene-studio --filter=!@jiuxiao/scene-gate test
→ apps/api 509 passed / 99 skipped；apps/web 319 passed；legacy work 54/54
```

这不等同于 CI 的 Ubuntu + PostgreSQL + 浏览器全链路；CI 仍以实际 workflow 为准。

## 4. 已知剩余缺陷（必须随候选一起报告）

1. **语义审计未接真实模型**：`semantic.ts` 的 auditor 接口没有默认实现；恶意夹具的 claims 是测试夹具，不是模型召回率。
2. **秘密匹配仍是文本级**：`FORBIDDEN_FACT` 抓显式原句，不抓隐喻/改写/暗示。
3. **缺席检测仍是姓名+动作词**：代词、借代、群像、门外声音仍可能漏；回忆语境可能被滥用。
4. **人称是计数启发式**：只适合实验门禁，不适合产品审查。
5. **R1 空名单语义未在 R1 侧解决**：L4 用 `presenceAuthority` 解释，R1 是否新增字段/由适配器判定尚未定。
6. **存储是接口+内存实现**：没有正式数据库迁移、跨进程锁、并发事务。
7. **没有真实 provider 费用/质量证据**：本轮 0 次付费调用；token 仅来自 provider 返回值。
8. **open signal 全量进 prompt**：极端多线会触发 `PROMPT_TOO_LARGE`；这是显式失败，不是静默丢弃，但 L4c 需要选线策略。
9. **文学自由仍受结构校验影响**：校验只应拦截世界状态错误；L4c 若发现合法文学手法被误伤，应通过新夹具和分级规则修正，不应靠关闭校验。

## 5. 候选

- 分支：`narrative/jx-narrative-l4`
- 旧 #137 head：`2eb879c91f9d4fe12660215feb119b3844a4a960`
- 本轮代码候选 SHA：`3989e5b09760143db1fd01dbf5b874b8bfccbf1d`
- 该 SHA 包含代码、测试、13 场景与 12/80/回档证据；本文件的 SHA 回填提交紧随其后，最终 PR head 以 GitHub #137 为准。
- 远端 PR：`https://github.com/L-core-dev-team/Nine-cloud/pull/137`

——L4b.1 核验完。
