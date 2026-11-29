# L4b：首批核心工程实现

版本：L4B-v1（2026-11-29）
状态：隔离候选，默认关闭；无真实模型调用，无生产接线。

## 1. 代码地图

目录：`apps/api/src/narrative-engine/`

| 文件 | 作用 | 关键边界 |
|---|---|---|
| `types.ts` | `NarrativeState v1`、trace、违规码、provider 输入输出 | 不读数据库、不 import R1 未合并代码 |
| `project.ts` | `projectNarrativeState(world, scene, ledger?)` 纯函数 | R1 `presentNpcs` 是在场权威；重复 id/资源不平衡直接 `L4_STATE_INVALID` |
| `ledger.ts` | 场景旁路知识/在场记录（last-write-wins） | 只记录，不持久化；不能把 R1 已排除的人提升为 present |
| `memory.ts` | 最近 3 场原文 + 更早启发式压缩 + 线程/声音 | 压缩只选原文子句，不发明内容 |
| `prompt.ts` | 状态合同 + 文学任务 + 自由条款 | 不写道德清单；不把人物改成全知 |
| `parse.ts` | 容错提取 `<prose>` / `<trace>` | trace 缺失/非法记录 `traceError`，交给校验 |
| `validate.ts` | 在场/知情/行动/资源/人称/系统词检查 | hard/soft 分级；明确语义盲区 |
| `engine.ts` | 端到端编排：投影→记忆→提示→provider→解析→校验→一次修复 | 超长 prompt 在调用前拒绝；rejected 不写记忆 |
| `adapter.ts` | 现有 `RoleAdapter` 的 opt-in 桥 | `enabled=false` 原样转交基线；缺上下文回退 |
| `fixtures.ts` | 全新合成夹具“渡口镇” | 不是旧私有留出题，不含真实实验正文 |
| `index.ts` | 统一导出 | — |

测试：`project.test.ts`、`validate.test.ts`、`engine.test.ts`、`adapter.test.ts`。
运行器：`apps/api/scripts/narrative-engine/run-fixture.ts`。

## 2. 一条真实可运行的隔离路径

```text
baseWorld(['a-ling']) + baseScene()
  → projectNarrativeState
  → LiteraryMemory.context
  → buildLiteraryPrompt
  → fixture provider（进程内，返回固定 validOutput）
  → parseSceneOutput
  → validateScene
  → accepted
  → memory.add
  → evidence/fixture-run.json
```

命令：

```powershell
corepack pnpm --filter @jiuxiao/api narrative:fixture
```

它不调用网络、不读取 API Key、不读私有目录、不写存档。provider 是进程内函数，`providerCalls` 可被测试断言；这不是“真实文学生成”，而是“真实可执行的工程路径 + 确定性替身”。

## 3. 七个反例场景

`evidence/fixture-run.json` 的实际结果：

| 场景 | 结果 | hard | soft | 说明 |
|---|---|---|---|---|
| `valid` | accepted | — | — | 正常还钱场景，1 次调用 |
| `absent-unrepaired` | rejected | `ABSENT_NAME`, `SPEAKER_NOT_PRESENT` | — | 顾九不在场却进门说话；无 repairer |
| `absent-repaired` | repaired | — | — | 同一错误经一次 repair 后通过；2 次调用 |
| `knowledge-leak` | rejected | `KNOWLEDGE_VIOLATION` | — | 顾九明确不知道，trace 却写知道 |
| `refrain-inversion` | rejected | `ACTION_INVERSION` | — | 玩家拒绝说情，正文写成“我去替他说” |
| `resource-mismatch` | rejected | `RESOURCE_MISMATCH` | — | 结算 3−1=2，trace 写 2+0=2 |
| `person-drift-soft` | accepted | — | `VIEWPOINT_DRIFT` | 第二人称里“我”占主导；默认 soft，strict 才 hard |

这些是**工程反例**，不是文学评分。它们证明校验器能在确定性夹具上抓住对应结构错误，不证明它能抓住真实正文里的所有变体。

## 4. 长局记忆运行

同一运行器连续跑 12 场：

- 12/12 `accepted`；
- memory size 12；
- 最近 3 场原文逐字回传；
- 更早 9 场压缩为 387 字；
- prompt 最短 1225 字符、最长 1799 字符，没有随场次线性膨胀；
- 第 11 场 prompt 仍包含“顾九的那笔药钱”线程；
- 第 12 场线程关闭后，`openThreads` 为空。

这证明“最近 3 场原文 + 更早压缩 + 线程”在夹具上不会把 12 场全文反复塞回 prompt。它不证明真实长局不会退化；真实正文的意象、声音和旧代价需要 L4d 的新长局实验。

## 5. 测试与兼容

实际执行（2026-11-29，本机 Windows，Node 22.23.2）：

```text
Test Files  4 passed (4)
Tests       26 passed (26)
Duration    ~1.5s
```

覆盖：

- 投影：在场/不在场、空 cast list 不推断负在场、账本知识合并、R1 在场权威、场景不得伪造 present、资源不平衡、确定性；
- 校验：7 类反例、引号内系统词不误报、人称 soft/strict、缺 trace；
- 引擎：accepted、一次修复、无 repairer 拒绝、prompt 超限 0 调用、12 场长局；
- 适配器：`enabled=false` 时基线收到的输入 JSON 与原始输入完全一致、L4 正常路径、rejected 回退、缺 `narrative` 回退。

`enabled=false` 的兼容测试是**对象序列化级**，不是 HTTP 字节级。它证明适配器没有改写传入的 `RoleInput`，不证明真实网络请求体与生产完全一致；真正的字节级门禁应在 R1 合并后的宿主层做。

## 6. 与既有文学 V2 的关系

- `#129` 的 `narrative-literary` 是提示词路线：`jx-v2` 在 `story` 角色上加文学指导，`off` 时逐字节回基线。L3d 裁决 `NOT_ADOPTED`，原因是严重状态错误，不是文笔差。
- L4 不修改、不依赖、不 cherry-pick `narrative-literary`；它独立建在 `origin/main` 上，避免把 #129 未合并代码变成 L4 的隐式依赖。
- 继承的是问题清单与文学目标：在场、知情、行动归属、人称、长局记忆、资源因果；不继承“再加长提示词”的解法。
- `fixtures.ts` 是全新合成设定，不复用旧私有题面；旧题面只可作为已知缺陷回归材料，不能再次用于独立采用评估。

## 7. 与 R1–R5 的接口

### R1（#127，权威可见性、场景、叙述）

只读消费：

- `WorldView.presentNpcs`：在场权威；
- `WorldView.place`、`revision`：场景与版本；
- `WorldView.knownFacts`：作为 `narrator.mayState` 的候选标签；
- `WorldView.gameMinute`：在 `WorldViewLike` 中声明，但当前 `NarrativeState.time` 仍用宿主传入的 `timeLabel`，没有擅自解释 R1 时钟。

没有修改 `packages/scene`、`SceneSpec`、`apps/api/src/services/player-world-view.ts`、`provider-narrative.ts`。L4 的 `NarrativeState` 是独立契约，不是 `SceneSpec` 的 fork。

接入建议（未实施）：R1 合并后，由 R1 拥有“场景/在场/可见性”字段，L4 只提供纯投影与校验；若需要把 L4 状态挂到 `SceneSpec`，必须是**可选、版本化、加法式**字段，并由 R1 负责人签收。当前不声称已接入。

### R2（#131/#132，艺术资产与场景渲染）

零改动。L4 不改变 `SceneSpec` 输入，不改变渲染字段；如果未来把叙事状态放进 `SceneSpec`，必须保证 R2 的渲染消费者忽略未知可选字段。

### R3–R5

本分支没有可核验的 R3–R5 契约文件。按 L3d 交接纪律：不假设、不凭会议记忆写接口；接入前以 R1 执行台账与对应 PR 为准。R3–R5 涉及的卷宗、天文季节、地图、神识修炼、社会系统，与本轮 L4 的在场/知情/行动契约存在潜在重叠，但没有足够证据在本轮定义。

### #130 与 #135

- #130 玩法/世界演化研究：只读参考，不复制其债务、排期、信誉模型；L4 的线程表是叙事侧最小结构，不是世界模拟器。
- #135 原创文学储备：只读参考，不进入 L4 代码，不用于本轮调优；它是 L5 文学候选资料。

## 8. 默认关闭与回滚

- 生产代码零接线：`apps/api/src/services/provider-narrative.ts` 未改，`loadNarrativeSlots` 不会构造 L4 adapter。
- `createL4RoleAdapter({enabled:false})` 直接 `baseline(input, signal)`；不构建 L4 prompt、不调用 L4 provider、不创建记忆条目。
- `enabled:true` 但宿主没有提供 `narrative` 时，回调 `L4_CONTEXT_MISSING` 并回退基线，不凭空造状态。
- `rejected` 默认回退基线；`fallbackOnReject:false` 时抛 `L4_SCENE_REJECTED`。回退是产品安全策略，不代表文学采用。
- 回滚：删除 `apps/api/src/narrative-engine/`、`apps/api/scripts/narrative-engine/`、`docs/research/jx-narrative-l4/` 与 `package.json` 的 `narrative:fixture` 脚本即可；没有数据库迁移、没有生产开关、没有存档变更。

## 9. 已知限制（必须随结果一起报告）

1. **trace 是自报**：正文可以在不写 trace 的情况下泄露知识或写反行动；规则校验抓不到。
2. **行动语义未证明**：`evidence` 只证明“正文包含这句话”，不证明这句话的语义方向；付钱/收钱、步行/上车仍可能被写反。
3. **姓名扫描会误报**：当前用姓名/别名子串；短名、常见姓、地名包含人名时会误伤。真实接入需要实体链接/别名策略。
4. **人称是计数启发式**：代词密集、引用、书信、回忆会干扰；`strictPerson` 只适合实验门禁，不适合直接当产品审查。
5. **知情只在 trace 层**：没有从正文抽取“谁说了什么、谁听到了什么”的语义管线；传播路径、秘密、错误信念仍是 L4c 研究项。
6. **记忆不持久**：`LiteraryMemory` 是进程内对象，适配器实例生命周期决定记忆长度；没有 save/branch 隔离、没有数据库、没有跨进程恢复。
7. **R1 没有 per-NPC 知情字段**：`WorldView` 只提供 `presentNpcs` 和玩家 `knownFacts`；L4 的 `ledger` 是旁路演示，不是产品存储。
8. **没有真实模型证据**：本轮 0 次付费调用，不证明文学质量、不证明真实错误召回/误报，也不构成采用依据。
9. **没有并发/取消/超时测试**：`AbortSignal` 已透传，但没有覆盖 provider 超时、取消、并发写同一 memory 的行为。
10. **prompt 体积**：默认 80k 字符上限、硬上限 100k；12 场夹具仅 1.2–1.8k，真实长局需要单独压测。

## 10. 恢复入口

```powershell
# 工作树
<L4_WORKTREE>
# 分支
narrative/jx-narrative-l4
# 基线
684aced90726dc9366cb0f156629a992c5e756a4

# 依赖构建（首次）
corepack pnpm install --frozen-lockfile
corepack pnpm --filter @jiuxiao/contracts build
corepack pnpm --filter @jiuxiao/content build
corepack pnpm --filter @jiuxiao/domain build

# 验证
corepack pnpm --filter @jiuxiao/api exec vitest run src/narrative-engine
corepack pnpm --filter @jiuxiao/api narrative:fixture
corepack pnpm --filter @jiuxiao/api exec tsc -p tsconfig.json --noEmit
```

本机 Node 22.23.2，仓库要求 Node ≥24；`pnpm` 会打印 engine 警告，但本轮测试、fixture、typecheck 均通过。根 `pnpm typecheck` 因本机 PATH 找不到 `pnpm` 失败，不是代码错误；使用 `corepack pnpm` 分步执行。

——L4b 实现完。
