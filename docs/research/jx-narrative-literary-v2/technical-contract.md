# V2 技术契约、回滚与 R1 接入

## 已实际接入的能力

- 开关：`NARRATIVE_LITERARY_PROFILE`。
- 缺省或 `off`：`literaryProviderAdapter` 直接返回原 `providerAdapter`，默认请求体与基线逐字节一致。
- `jx-v2`：只对 `story` 角色增加 `literary_guidance`；director、stateManager、archive 等仍走原适配器。
- 入口：现有 `loadNarrativeSlots`，没有第二套后端、没有新增模型请求、没有生产路由和数据库改动。
- 输出：沿用 legacy mode、四种现有协议、原 `maxOutputTokens`、原错误公开码与单次调用行为；不新增重试。
- 上下文上限：对包含指导的最终 prompt 再检查 100000 字符，超出时 `NARRATIVE_CONTEXT_TOO_LARGE`，不发送请求。

## 独立但尚未生产接入的能力

`apps/api/src/narrative-literary/continuity.ts` 是纯函数候选：

- 输入：宿主已经授权、结构化的 `AuthorizedMemoryEvent[]` 和当前地点。
- 输出：最近六条加最多四条旧的资源损失，按 id 正序，最多十条。
- 不做：不读数据库、不解析玩家或模型正文、不跨地点、不改 access/source、不恢复资源、不提交状态。

**集成条件**：R1 在 `narrative-memory-context` 或其新可见性投影契约中提供等价的授权查询；存储 owner 必须保持 owner/save 隔离。只把纯函数结果拼进 prompt 而不改存储查询，不能召回数据库里从未读出的旧事件。

## 酒馆与 R1 的最小适配契约

未来若接入 card 路径，宿主应提供：

```text
trustedHostInstruction: string
literaryProfile: 'off' | 'jx-v2'
sceneKind: host-derived enum
worldAndCardData: untrusted content
authorizedHistory: source/knowledge-scoped rows
playerAction: untrusted current input
```

文学指导只能加入 `trustedHostInstruction`，不得拼入玩家、角色卡或历史消息。保存、群聊严格多人、逐字归属、失败不部分写入、重放和旧键兼容均沿用宿主，不在适配器内另写一套。

## 文件交叉

本专项修改：

- `apps/api/src/services/provider-narrative.ts`
- `apps/api/src/narrative-literary/*`（新）
- `scripts/experiments/jx-literary-v2/*`（新）
- `docs/research/jx-narrative-literary-v1/*`（仅从 #122 继承，并移除本专项不纳入的画面链接）
- `docs/research/jx-narrative-literary-v2/*`（新）

与 #127 的文件交叉：上述运行时代码不在已核验的 R1 文件清单中。行为交叉仍存在：R1 修改 `apps/api/src/index.ts`、回合执行和叙述发布。最终 rebase/整合时必须确认它仍调用同一 `loadNarrativeSlots`，并复核最终 RoleInput 是否增加权威场景投影。

与 #119：不改 `card-import/context.ts`、`history-recall.ts`、`service.ts` 及其存储；酒馆路径未启用候选。保护关系靠现有 card 测试与后续适配回归，而非声称本专项已证明所有群聊行为。

与 #122：继承四份文学资料；V2 不删除 V1 的玩家自主、事实、代价和余波原则。

## 回滚

1. 不设置变量或设为 `off`，即恢复原适配器和请求体。
2. 删除 story slot 的 `jx-v2` 实验环境，不需要数据库回滚。
3. 若代码需整体撤回，还原 `apps/api/src/services/provider-narrative.ts` 并删除新目录即可；文档和离线实验可独立保留。
4. `continuity.ts` 未接入，无线上状态需要迁移。

## 离线验证入口

```powershell
corepack pnpm --dir <worktree> --filter @jiuxiao/contracts build
corepack pnpm --dir <worktree> --filter @jiuxiao/domain build
corepack pnpm --dir <worktree> --filter @jiuxiao/content build
corepack pnpm --dir <worktree> --filter @jiuxiao/api exec vitest run src/narrative-literary src/services/provider-narrative.test.ts
corepack pnpm --dir <worktree> --filter @jiuxiao/api typecheck
corepack pnpm --dir <worktree> --filter @jiuxiao/api build
node scripts/experiments/jx-literary-v2/offline-report.mjs
node scripts/experiments/jx-literary-v2/degradation-probes.mjs
node scripts/experiments/jx-literary-v2/live-runner.selftest.mjs
node scripts/experiments/jx-literary-v2/live-runner.mjs
```

最后一条默认只输出 `LIVE_NOT_RUN`，不会调用供应商。真实运行另有显式授权环境检查；本专项未执行。`live-runner.selftest.mjs` 用进程内供应商替身跑十个负例，不触网，见 `evidence/test-results.md` L3a 节。

## L3a 真实实验运行器契约（2026-11-29 修复）

`scripts/experiments/jx-literary-v2/live-runner.mjs` 的不变量，每条对应一个负例：

| 不变量 | 实现 | 负例击穿的错误实现 |
|---|---|---|
| 轨迹顺序 | 同一 (track, sample, arm) 内第 N 场只读第 1..N-1 场的已结算事实（产品 `npcMemories` 通道，窗口 6；摘要为"场次+事件+事实"，不含玩家意图）；`JX_LIVE_CONTEXT_MODE=prose` 是反事实通道 | 跨 arm / 跨 sample 继承、六个独立单场冒充连续实验 |
| 批次顺序 | pair-major：一对 (track, sample) 的六场×2 arm 共 12 次跑完再换下一对；顺序由账本哈希确定，续跑重放同一序列 | 所有轨迹第 1 场先跑，前 6 次不属于任何一对 |
| 一次调用 | 每个计划生成恰一次 fetch；已发出但无可用响应（网络/超时/HTTP/响应被拒）记 `OUTCOME_UNKNOWN` 并停机，绝不重发 | 失败后自动补发、144 次调用 |
| 预算 | 在 fetch 层解析**传输层实际要发的请求体**（含文学指导段）算 token 上界，输出上界 = `max_tokens + 推理预算`；累计到线即 `LIVE_BUDGET_STOP_BEFORE_CALL`；供应商未返回 usage 则 `LIVE_COST_UNKNOWN` 停止 | 只记录预算不执行、用未组装的输入估算、漏掉指导段与推理 token |
| 调用上限 | `JX_LIVE_MAX_CALLS` 与**跨续跑累计**的已发送数比较；超出在 fetch 层拦截并以 `pendingStop` 穿过传输层包装 | 只算本进程调用数，续跑后突破总上限 |
| 模型 | 响应 `model` 须与 `JX_LIVE_MODEL` 或 `JX_LIVE_MODEL_VERSION` **完全相等**，否则 `LIVE_MODEL_MISMATCH`；无 `model` 字段则 `LIVE_MODEL_UNVERIFIED`；另存 `system_fingerprint` | 前缀匹配冒充版本固定 |
| 推理参数 | `thinking:{type}` 与 `reasoning_effort` 由运行器写入真实请求体；关闭推理时输出 `completion_tokens` 不超 `max_tokens`，与共享传输层不变量相容 | 只解析环境变量、从不发送 |
| 条件绑定 | journal 顶层存 `binding`（账本 SHA、候选 SHA、模型、版本、价格、档位、上下文、推理、温度、token 估算比）；续跑不符即 `LIVE_CONFIG_DRIFT` | 续跑换模型/价格/上下文后静默继续 |
| 盲态 | 盲态 id 运行时随机生成；映射写入 `JX_LIVE_BLIND_KEY_PATH`，按解析后的绝对路径判定必须位于仓库外；日志与结果不含 arm/track/sample | `-x/-y` 后缀泄露 arm、字符串子串判断被 `dist/` 绕过 |
| 恢复 | `evidence/live-journal.json` 逐行 `CALLING → GENERATED/OUTCOME_UNKNOWN`；崩溃遗留的 `CALLING` 在恢复时记 `OUTCOME_UNKNOWN` 并停止，不补发；`NOT_SENT`（上限/预算拦截）可重跑；`OUTCOME_UNKNOWN` 需显式 `JX_LIVE_ACCEPT_UNKNOWN` | 结果未知时自动重发或自动跳过继续下一场 |
| 题面 | `frozen-holdout.json` 事件类型已对齐 `PROLOGUE_EVENT_TYPES`，`playerIntent`/`facts` 逐字未改；SHA 记入账本 | 用产品永远不会发出的事件测试场景选择 |

真实实验基线与产品基线的已知差异（必须随结果一起报告）：实验冻结 `outputMaxTokens=700`、`temperature=0.8`；`deployment/narrative.example.json` 为 `4096`、未设温度。700 是预算选择，测的是"约束预算下的文学指导"，不是产品默认条件。

## 实测预算

夹具 `daily-human/scene-2`：基线 605 字符，候选 966 字符，增加 361 字符（Kimi 原候选 +276；L2 修订核心与场景段后增加 85 字符）。`cl100k_base` 为 330→670（+340），`o200k_base` 为 255→499（+244）。这是本地编码器的输入预算比较，不是供应商账单，也不证明低成本模型收益。
