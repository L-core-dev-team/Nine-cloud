# L4d.3 工程报告：最低成本多模型实验与真实运行准备

> 状态：**真实准入与跨 journal 预算修复完成；auditor 供应商凭据 401 阻塞正式实验。** OpenAI 与 DeepSeek 已完成模型列表和合成短探测；Gemini 未通过认证。没有正式生成结果，没有文学采用结论。
> 本报告只记录工程事实；模型能力、auditor 准确率、文学质量和预算实测都要等真实准入与先导，不得把“测试通过”当作实验成功。

## 1. 本轮裁决与模型槽位

作者已取消 Claude / Anthropic API 依赖，改用三个实际可用的供应商：

| 槽位 | 模型 | 协议 | 角色 | 金额上限 |
|---|---|---|---|---|
| M1 | `gpt-6-luna` | `openai-chat` | 低成本跨模型对照 | ¥5 |
| M2 | `deepseek-flash`（`DeepSeek-V4.1-Flash-1017`） | `openai-chat` | 主力文学生成 | UNLIMITED |
| Auditor | `gemini-3.1-flash-lite` | `gemini-content` | 独立语义审查 | ¥5 |

- M1 不是 Claude Opus 5.5 的等价替代；正式外推边界是“OpenAI 低成本模型 vs DeepSeek Flash”。
- DeepSeek Pro 只作同家族能力上限研究，不能当作跨家族泛化。
- 价格与备选见 `L4D-MODEL-CANDIDATES.json`、`L4D-AUDITOR-CANDIDATE.json`；预算与可行规模见 `L4D-COST-BUDGET.md`。

## 2. 已完成的工程改动

### 2.1 分供应商预算账本

`l4d-recording.ts`：

- 每条调用记录新增 `provider`；
- 共享 ledger 新增 `providers` 映射，每个 provider 有 `maxCny`、`maxCalls`、`unlimited`、`spentCny`、`sentCalls`；
- 请求发送前依次检查：阶段金额、provider 金额、全局金额、provider 调用数、阶段调用数、全局调用数；
- 新增错误码：
  - `L4D_PROVIDER_BUDGET_STOP_BEFORE_CALL:<provider>`
  - `L4D_PROVIDER_CALL_STOP_BEFORE_CALL:<provider>`
  - `L4D_PROVIDER_UNCONFIGURED:<provider>`
- 成功调用同时累加全局与 provider 费用；`NOT_SENT` 不累加已发送调用数。

### 2.2 跨 journal/跨进程预算账本

新增 `l4d-spend-ledger.ts` 与 `l4d:ledger` CLI：

- 正式运行必须传仓库外 `--spend-ledger`；先导、正式、V-dev/V-final 与续跑共享同一累计金额；
- 发送前按实际序列化请求体 + `maxOutputTokens` 预留最坏估算；
- 响应后按 usage 结算；`OUTCOME_UNKNOWN` / transport error 按预留上限计入已花费与 `unknownCny`；
- 文件锁 + 原子替换，防止并发进程同时读取旧余额；
- 崩溃留下的 reservation 会阻止下一次运行，必须 `reconcile`，不能删账本重置；
- 实际结算或外部补记超过 provider/total 上限时写入 `breaches`，并阻止同进程后续预留与下一次运行；不能静默超限；
- caps 不一致直接拒绝；provider 之间不共享额度；
- 2026-11-30 的 OpenAI/DeepSeek 合成探测费用已作为 opening spend 写入账本。

### 2.3 运行器

`l4d-runner.ts`：

- `L4dModel` 增加 `provider` 与 `budget`；
- 选项增加 `providerBudgets`、`auditorProvider`；
- 续跑时从 journal 的 calls 重建 provider 费用/调用数，避免新进程重置预算；
- 生成、repair、baseline、runtime auditor、evaluation auditor 的 `beginPhase` 都显式传 provider；
- journal binding 记录 provider、budget、reasoning/thinking/thinkingLevel 与 auditor 配置，防止续跑配置漂移；
- 正式门禁仍在首个网络请求前执行。

### 2.4 冻结门禁 v3

`l4d-gate.ts`：

- schema 升为 `jx-narrative-l4d-freeze-v3`；
- 模型与 auditor 增加 `provider`、`budget`、`reasoning/thinking/thinkingLevel`；
- 总预算支持 `totalCny:null + totalUnlimited:true`；阶段预算允许 `null`；
- 强制 M1=`openai`、M2=`deepseek`、auditor=`google`；
- M1/auditor 金额上限必须 >0 且 ≤5；M2 必须 `unlimited:true` 且 `maxCny:null`；
- provider 数必须为 3、只能一个 unlimited；Google 的 runtime+evaluation 阶段预算之和不得超过 ¥5；
- 模型/auditor 的 budget 必须与 provider 预算表一致；冻结配置与运行配置逐字段比较。

### 2.5 协议适配

`packages/domain/src/provider-protocol.ts`：

- `ProviderConfig` 增加 `reasoning`、`thinking`、`thinkingLevel`；
- OpenAI reasoning 使用 `reasoning_effort` + `max_completion_tokens`，省略 sampling；
- DeepSeek 使用 `thinking:{type}`；
- Gemini 使用 `generationConfig.thinkingConfig.thinkingLevel`；
- 输入参数做白名单校验，非法值抛 `INVALID_PROVIDER_PARAMETER`。

### 2.6 CLI 与准入

- `l4d-run.ts` 支持 `--max-cost UNLIMITED`、可选 `--generation-budget`、`--runtime-audit-budget`、`--evaluation-audit-budget`；从模型/auditor 配置提取 providerBudgets；auditor 带 provider。
- `l4d-audit.ts` 的 live 模式创建带 provider 的 ledger，同时受 CLI `--max-cost` 与 auditor provider cap 约束；V-final sealed 逻辑未放宽。
- 新增 `l4d-admission.ts`：
  - 默认只调官方模型列表接口，非生成式；
  - `--probe` 必须同时 `--allow-paid-probe`，只发合成短提示；
  - 报告只写 key 名称、是否存在、模型列表、目标模型是否存在、响应 SHA、价格快照；不写 Key；
  - 余额/免费额度无法读取时写 `UNKNOWN`。

### 2.7 凭据入口

新增 `scripts/l4d-credentials.ps1`：

- 隐藏输入三把 Key；支持单供应商接入；
- 只写入当前进程及子进程环境；
- 不写脚本、`.env`、永久环境变量、命令行参数、日志、Git；
- 子 shell 退出后清理；启动时先清除同名旧变量，避免继承脏凭据；
- 脚本本身不发送 API 请求。

## 3. 负例与测试

本地已验证：

- `tsc -p apps/api/tsconfig.json --noEmit` 通过；
- `vitest run apps/api/src/narrative-engine/experiment`：**4 文件 / 48 测试通过**（含新增 7 个 spend-ledger 测试与 2 个 recorder 集成测试）；
- `vitest run src/narrative-engine`：**17 文件 / 174 测试通过**；
- `vitest run packages/domain/src/provider-protocol.test.ts`：**3 测试通过**（OpenAI reasoning、DeepSeek thinking、Gemini thinkingLevel 请求形状）；
- 全 API 测试：**67 文件 / 601 通过 / 99 跳过**；修复了 provider 协议改动导致既有 Luna card 请求不再发送 `reasoning_effort:"none"` 的回归，保留原行为并允许显式覆盖；
- 零成本 mock 主实验 48 行、长局 72 行，总费用 0，`COMPLETE_UNREVIEWED`；
- 2026-11-30 真实准入：OpenAI/DeepSeek 模型列表 HTTP 200，合成短探测 `PROBE_OK`；Gemini HTTP 401，未生成、未发私有材料；
- 覆盖新增负例：
  - 缺少凭据：在首个 transport 前停止为 `L4D_PROVIDER_CREDENTIAL_MISSING`，行状态 `NOT_SENT`，调用记录为空，fetch 未被调用；
  - provider 金额上限独立生效；
  - DeepSeek unlimited 不花 OpenAI 预算；
  - provider 未配置时在 transport 前拒绝；
  - 跨 journal 账本预留在进程重启后仍保留，未结算 reservation 阻止下一次运行；
  - 未知结果按预留上限计入 `spentCny`/`unknownCny`，不能静默恢复额度；
  - 账本 caps 漂移拒绝启动；
  - M1/auditor 超过 ¥5 被 gate 拒绝；
  - M2 非 unlimited 被 gate 拒绝；
  - Google 阶段预算之和超过 ¥5 被 gate 拒绝；
  - provider 预算表数量不足被 gate 拒绝；
  - 续跑 binding 包含预算与推理配置，漂移会被拒绝。

### 3.1 v3 冻结候选的“只缺批准”核验（历史）

在 `4c53276c` 候选上，用正式 runner 的实际参数（同一 taskset、manifest、模型/auditor 配置、V 集、UNLIMITED 总预算、2.5+2.5 阶段预算、660 调用上限）执行门禁，输出**恰好**为：

```text
L4D_FORMAL_GATE_REJECTED:FREEZE_STATUS,APPROVER_REQUIRED,APPROVAL_TIME_REQUIRED
```

没有出现 `AUDITOR_CONFIG`、`MODEL_CONFIG`、`PREREGISTRATION`、`RUNNER_SOURCE`、`TASKSET` 等其他漂移错误。该结果证明**当时**只缺“状态改为批准、批准者、批准时间”三项。

跨 journal 账本加入后，`l4d-gate.ts` 的 runner source 列表已变化，旧候选 `36866b...` 不再适用；必须在新的最终代码提交后重建候选、重算 SHA、重跑门禁。不得拿历史门禁结果替代新候选。

**冻结候选的提交锚定规则**：候选必须生成于最终代码提交之后；任何后续 commit 都会改变 HEAD，使候选的 `code.commit` 失效。因此候选文件、其 SHA、字节数与最终 CI 结果记录在仓库外私有交接文件 `L4D3-FREEZE-CANDIDATE-HANDOFF.md`，不再写入本仓库的后续 commit。正式运行必须使用候选所锚定的那个 commit 的干净工作树。

尚未完成：新候选重建、V-dev/V-final、18 场先导、正式 144 场；Gemini auditor 凭据 401 是当前硬阻塞。

## 4. 与正式实验科学性的关系

- 24 题、A/B/C 三臂、144 场主生成、18 场先导、P1/P2/P3、Holm、ITT、双独立评阅、评分冻结与揭盲规则全部保持。
- 模型替换已写入预注册 v3，旧 v2 原文存档保留；修订发生在任何正式数据之前。
- M1 与 M2 在同一实验内使用相同 A/B/C 条件；没有因为成本只削弱某一臂的审查、输出上限或采样条件。
- DeepSeek-only 扩展独立编号、独立统计，不能填补 OpenAI 或 Gemini 缺失造成的正式证据缺口。

## 5. 当前阻塞与下一步

**阻塞**：

- **Gemini 凭据 401**：`gemini-3.1-flash-lite` 不可用，V-dev/V-final 与正式 auditor 链阻塞；不得降低阈值或用 DeepSeek 自审冒充。
- 新 commit 的冻结候选尚未重建；旧 `4c53276c` 候选和 `36866b...` SHA 已因 runner source 变化失效。
- 未指定独立运行者；当前会话参与候选实现，不能冒充独立运行者。
- 未指定两名独立文学评阅者。
- OpenAI 实际余额、Gemini 实际余额/免费额度仍未知；DeepSeek 余额查询为 ¥59.48。
- `gpt-6-luna` 与 `deepseek-flash` 已通过合成短探测，但正式 18 场、144 场尚未运行。

**下一步**：

1. 项目负责人换用可用的 Gemini API Key，或明确批准替代独立 auditor；在该供应商恢复前只做 DeepSeek-only 独立编号探索。
2. 在本轮代码提交后重建 freeze 候选，登记 `approvedBy=刘佑林`，由独立运行者填写 operator 与重算文件 SHA。
3. 运行 V-dev 有限调试；冻结 auditor 配置后 V-final 一次性验证。
4. 独立运行者执行 18 场先导与 144 场正式主实验；每批都用同一 `--spend-ledger`。
5. 评分冻结后由两名独立评阅者盲评，停止在独立文学盲评入口。

## 6. 边界

- 不改 #127、Canon、正式游戏规则、生产数据库、生产默认配置。
- 不提前进入 L4e，不部署，不合并 main。
- 不把私有题面、V-final 正文、原始 journal、Key 或本机绝对路径写入公开包。
- 不重复已完成且证据仍有效的 L0–L4d.2 工作；旧 L4d.2 冻结候选 `c8a3059c...` 不适用于 L4d.3。

## 7. L4d.5 增量（2026-11-30）

### 7.1 Prompt 与 trace 的 ID 契约缺口

E4a 真实 DeepSeek 试跑发现：生成 prompt 只显示玩家行动的中文摘要、资源的中文标签，却要求 trace 填 `intentId` / 资源 `id`。模型无法知道真实 ID，只能写中文名称，导致 `ACTION_INVERSION`、`RESOURCE_MISMATCH` 等硬拒绝；这不是文学失败，而是 prompt 契约缺口。

修复：

- `prompt.ts` 在玩家/NPC 行动前显示 `[intentId]`，在资源前显示 `（resourceId）`；
- 明确要求 trace 的 `intentId` 与资源 `id` 逐字使用上方 ID，不得翻译或用名称代替；
- 新增 `prompt.test.ts` 断言 ID 可见；
- `l4d-audit.ts` 兼容 `L4D-AUDITOR-CANDIDATE.json` 的 `auditor` 嵌套结构，避免 live audit 读到空配置。

该修复改变 prompt 与 runner source，旧的 `b2a0aa...` 候选（锚定 `6e0e108c`）因此失效；必须在新 commit 上重建候选，不能把旧 SHA 带入正式实验。

### 7.2 Hydrogen 准入与预算

- 更正 Key 认证通过；中国大陆出口返回 HTTP 400 `FAILED_PRECONDITION: User location is not supported for the API use.`；未取得模型元数据或生成结果。
- Hydrogen paid tier USD 1.50 / 7.50 / 0.075 per Mtok，折 CNY 10.062 / 50.31 / 0.5031；原 288 次审查在 ¥5 下不可行。
- 预算缩减、追加预算或暂停尚未由负责人选择；预注册未批准任何缩减。

### 7.3 当前边界

- 正式实验仍为 0/18、0/144；V-dev/V-final 未运行；V-final seal 未消耗。
- E4a 是 `adoptionEligible=false` 的探索研究，使用既有 8 轨/50 场，不是 80+ 长局，也没有 Gemini auditor。
- 任何 E1–E6 结果都不能替代正式采用证据；E7 必须等待支持地区的 Hydrogen 准入与预算裁决。
