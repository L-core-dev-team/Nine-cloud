# L4d.0 真实实验准入审计

> 审计对象：`narrative/jx-narrative-l4c-integration` @ `164b6480` 加本轮 L4d 实验层。
> 审计目标：不是证明文学能力，而是确认“跑 A/B/C 真实实验”这件事本身是否有效、可记录、可停、可复现。
> 结论：**零成本演练可用；正式付费运行未获授权，仍有外部依赖缺口。**

## 1. 实际产品 baseline 是否复现

| 检查 | 结果 | 证据 |
|---|---|---|
| Arm A 是否走实际产品路径 | 是 | `l4d-runner.ts` 调用 `providerAdapter`，输入由 `buildBaselineRoleInput` 构造 |
| 输入是否产品 `story` RoleInput | 是 | `role:'story'`、`receipt`、`candidates.director`、`context.npcMemories/playerConditionLines/npcUtterances`、`maxOutputTokens` |
| 是否人为削弱 baseline | 未发现人为削弱 | A 不关闭产品 prompt；B/C 的额外能力来自 `NarrativeEngine`，不是把 A 的输入截短 |
| 事实覆盖守卫 | 有，且会停机 | `baselineCoverage` 要求每条 `narrator.mayState` 与玩家行动摘要出现在实际输入 JSON 中；缺失抛 `L4D_BASELINE_UNDERPOWERED` |
| 输出格式 | 已修正演练夹具 | 产品 baseline 返回纯正文；引擎返回 `<prose>/<trace>`。演练中 A 曾误收 XML 信封，已由 `l4d-mock.ts` 修复并加测试 |

**保留的真实差异**：A 是产品现有单次叙述路径，没有 trace、语义 auditor、repair、director、长期记忆；这正是 A 作为“实际产品 baseline”的定义。不能为了“公平”把 B/C 的能力塞进 A。

## 2. B/C/D 调用路径与消融

| 臂 | 实际路径 | director | memoryRecall | literaryAudit | semantic auditor | repair |
|---|---|---|---|---|---|---|
| A | `providerAdapter` | 否 | 否 | 否 | 否 | 否 |
| B | `NarrativeEngine` | 否 | 否 | 否 | 是 | 是（最多 1 次） |
| C | `NarrativeEngine` | 是 | 24 | 是 | 是 | 是（最多 1 次） |
| D1 | `NarrativeEngine` | 是 | 否 | 否 | 是 | 是 |
| D2 | `NarrativeEngine` | 否 | 24 | 否 | 是 | 是 |

- B/C 的 `strictSemantic`、`strictActionDirection`、`strictActionCues` 都显式为 `true`，不是默认值碰巧生效。
- `runtimeSemanticAuditor` 是独立模型调用，使用独立 recorder、独立凭据与独立费用账本。
- `attempts` 保存 initial / repair 两稿正文、trace、violations、outputTokens。
- `maxProviderCalls: 2`，即初始 1 次 + 最多 1 次 repair；没有额外重试。
- D1/D2 已定义但默认不进入正式主实验；只有 pilot 与预算允许才追加。

## 3. SemanticAuditor 独立性与可调用性

| 检查 | 结果 |
|---|---|
| 是否接收生成 trace | 否。`buildAuditorPrompt` 只接收 redacted `NarrativePromptState` 与正文 |
| 是否接收臂/模型/任务身份 | 否 |
| 是否独立计费 | 是，独立 `CallRecorder` 与 `evaluationAuditBudgetCny` |
| 输出是否结构化 | 是，严格 `claims` 字段校验；非法 JSON 抛 `L4D_AUDITOR_INVALID` |
| 是否被当成事实证据 | 否。它只产生 claims，再由权威 state + authoritative trace 比较；不是模型自报 trace |
| 验证集 | 24 条冻结用例，9 条真实硬违规 + 15 条合法/易误判表达；见 `L4D-AUDITOR-FREEZE.json` |

**已发现的必要修正**：`semantic.ts` 的关系 claim 先检查 `narrator.mayState`；授权关系不再误报 `UNVERIFIED_RELATION`。`mustNotState` 仍为硬禁止。

## 4. 记录完整性

每个 `L4dRow` 记录：

- `promptSha256` / `promptChars` / `outputChars` / `outputTokens`
- `output.prose` / `output.trace` / `output.raw`
- `attempts[]`（初始与修复前后正文、trace、violations、token）
- `violations`、`metrics`、`narrativeState`、`baselineInput`
- `calls[]` 与 `runtimeCalls[]`：实际请求体、请求 hash/字符数、HTTP 状态、延迟、servedModel、usage、缓存命中 token、推理 token、费用估算与实际 token 费用
- `evaluation`：独立 auditor claims、violations、hardCodes、调用记录、费用
- `memory`：before/after、recalled/deferred、mandatoryIds、budgetExceeded
- 长局额外 `memorySnapshot`

## 5. Provider / 模型 / 费用可追踪性

- 每次调用走 `createCallRecorder`；没有重试包装。
- `servedModel` 为空 → `MODEL_UNVERIFIED` 停机；与请求模型/声明版本不符 → `MODEL_MISMATCH` 停机。
- 生成、运行时 auditor、评测 auditor 三个账本分开累计；任一调用费用未知 → `COST_UNKNOWN` / `L4D_EVALUATION_COST_UNKNOWN` 停机。
- 预算门禁在请求前按实际请求体 + 输出上界估算；`NOT_SENT` 行保留，不会静默重发。
- 缓存命中按 `cacheHitTokens` 单独计价；无缓存价格时按普通输入价，不假装有折扣。
- 所有重试（如果未来由 provider 层引入）必须计入同一账本；当前实现没有额外重试。

## 6. Mandatory 记忆超预算

- `selectSignalsForRecall` 把开放高重要度债务/承诺和 host 标记的 mustRecall 视为强制召回；普通预算不能挤掉它们。
- 超预算时 `recallBudgetExceeded=true`，同时记录 `recallMandatoryIds`；不静默删除义务。
- 被 deferred 的信号仍留在记忆中，不丢信号；journal 记录 deferred 数量。
- 这是“诚实超预算”，不是“假装预算内”。

## 7. 长轨迹与多分支隔离

- 主实验每行新建 `LiteraryMemory`，样本、臂、模型之间不共享对象。
- 长局 memory key 为 `trackId|modelId|arm|branchId`；每轨迹、每臂、每分支独立。
- 断点恢复时从 journal 的 `memorySnapshot` 恢复该 key 的最新场景，并从既有正文重建 A 的近 6 场摘要通道；已用 12 场中断测试验证 scene 7 的 `memory.before=6`。
- 当前要求长局 `trackId` 唯一；多分支用不同 trackId + branchId 表达，避免恢复时按 trackId 取错分支。

## 8. 匿名化、评分冻结、揭盲

- `buildPacket` 按 `task|sample` 分组，臂标签逐场随机；正式 6 个候选（3 臂 × 2 模型）使用 A–F，不暴露 arm/model/task/row/blind id。
- 包内不含 `<prose>/<trace>` 信封；演练已检查。
- 映射文件必须在仓库外；评分文件必须在仓库外；`freezeScores` 要求至少 2 名 reviewer，且每人覆盖全部 unit/label。
- 评分冻结锁定 packet SHA + 每个 reviewer 文件 SHA；改分后揭盲直接拒绝。
- 揭盲才读取 blind key 并聚合 `byArm`。

## 9. L3 运行器复用与必须适配

| L3 组件 | 处理 |
|---|---|
| `providerAdapter` / `createProviderTransport` | 直接复用，作为 A 与 B/C 的统一传输层 |
| `LiteraryMemory` / `NarrativeEngine` | 直接复用，B/C/D 的生成与修复 |
| L3 的 live runner 思路 | 未直接复用；L4d 新 runner 记录 attempts、audit、memory snapshot、blind key |
| L3 的 blind packet / holdout freeze 思路 | 重写为 L4d packet/score lock，避免沿用旧私有题面 |
| L3 的 5 元授权 | **不继承**；本轮零付费 |

## 10. 准入结论与未完成项

**可以开始零成本演练与独立出题交接。不能开始正式付费运行。**

未完成/外部依赖：

- 独立新题面尚未提供；不得自己编写正式采用题。
- 真实 API Key、预算授权、独立 auditor 模型、两名独立评阅者、独立运行者均未提供。
- 提供商实时价格、模型可用性、缓存计费与额度限制尚未核验。
- 正式 pilot 尚未运行；平均 token 与修复率仍需用真实 pilot 校准。
- D1/D2 是否追加未定；长局 12/80/100+ 的真实题面与分级预算未定。
- #140 仍失败；#129 仍 `NOT_ADOPTED`；不得改写这些结论。

## 11. 本轮修复的实验有效性缺陷

1. 演练 A 输出混入引擎 XML 信封 → 修复 mock，A 只返回纯正文，并加测试。
2. 匿名包只支持 5 个标签，正式 6 候选出现无标签变体 → 扩展 A–Z，并拒绝超限。
3. 长局断点恢复会从空记忆继续 → 增加 `memorySnapshot` 恢复与 A 摘要重建，并用 12 场中断测试验证。
4. 运行时 auditor 费用未知未停机 → 增加 `L4D_AUDIT_COST_UNKNOWN`。
5. 评测 auditor 费用未知/HTTP 错误被当 0 → 增加 `L4D_EVALUATION_COST_UNKNOWN`。
6. 预算停机行未保存调用记录 → 补 `row.calls` 与 `finishedAt`。
7. 评分冻结未检查覆盖完整性与 reviewer 数量 → 增加至少 2 人、全 unit/label 覆盖检查。
8. 揭盲按 rowId 查 blind key 导致 `byArm` 为空 → 改为按 blindId 建索引。
9. 缓存命中 token 未参与计价 → 增加可选缓存价并按命中数拆分。
