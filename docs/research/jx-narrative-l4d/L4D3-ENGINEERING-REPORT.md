# L4d.3 工程报告：最低成本多模型实验与真实运行准备

> 状态：**零成本工程准备完成，等待凭据与批准。** 没有 API Key，没有真实付费调用，没有正式生成结果，没有文学采用结论。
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

### 2.2 运行器

`l4d-runner.ts`：

- `L4dModel` 增加 `provider` 与 `budget`；
- 选项增加 `providerBudgets`、`auditorProvider`；
- 续跑时从 journal 的 calls 重建 provider 费用/调用数，避免新进程重置预算；
- 生成、repair、baseline、runtime auditor、evaluation auditor 的 `beginPhase` 都显式传 provider；
- journal binding 记录 provider、budget、reasoning/thinking/thinkingLevel 与 auditor 配置，防止续跑配置漂移；
- 正式门禁仍在首个网络请求前执行。

### 2.3 冻结门禁 v3

`l4d-gate.ts`：

- schema 升为 `jx-narrative-l4d-freeze-v3`；
- 模型与 auditor 增加 `provider`、`budget`、`reasoning/thinking/thinkingLevel`；
- 总预算支持 `totalCny:null + totalUnlimited:true`；阶段预算允许 `null`；
- 强制 M1=`openai`、M2=`deepseek`、auditor=`google`；
- M1/auditor 金额上限必须 >0 且 ≤5；M2 必须 `unlimited:true` 且 `maxCny:null`；
- provider 数必须为 3、只能一个 unlimited；Google 的 runtime+evaluation 阶段预算之和不得超过 ¥5；
- 模型/auditor 的 budget 必须与 provider 预算表一致；冻结配置与运行配置逐字段比较。

### 2.4 协议适配

`packages/domain/src/provider-protocol.ts`：

- `ProviderConfig` 增加 `reasoning`、`thinking`、`thinkingLevel`；
- OpenAI reasoning 使用 `reasoning_effort` + `max_completion_tokens`，省略 sampling；
- DeepSeek 使用 `thinking:{type}`；
- Gemini 使用 `generationConfig.thinkingConfig.thinkingLevel`；
- 输入参数做白名单校验，非法值抛 `INVALID_PROVIDER_PARAMETER`。

### 2.5 CLI 与准入

- `l4d-run.ts` 支持 `--max-cost UNLIMITED`、可选 `--generation-budget`、`--runtime-audit-budget`、`--evaluation-audit-budget`；从模型/auditor 配置提取 providerBudgets；auditor 带 provider。
- `l4d-audit.ts` 的 live 模式创建带 provider 的 ledger，同时受 CLI `--max-cost` 与 auditor provider cap 约束；V-final sealed 逻辑未放宽。
- 新增 `l4d-admission.ts`：
  - 默认只调官方模型列表接口，非生成式；
  - `--probe` 必须同时 `--allow-paid-probe`，只发合成短提示；
  - 报告只写 key 名称、是否存在、模型列表、目标模型是否存在、响应 SHA、价格快照；不写 Key；
  - 余额/免费额度无法读取时写 `UNKNOWN`。

### 2.6 凭据入口

新增 `scripts/l4d-credentials.ps1`：

- 隐藏输入三把 Key；支持单供应商接入；
- 只写入当前进程及子进程环境；
- 不写脚本、`.env`、永久环境变量、命令行参数、日志、Git；
- 子 shell 退出后清理；启动时先清除同名旧变量，避免继承脏凭据；
- 脚本本身不发送 API 请求。

## 3. 负例与测试

本地已验证：

- `tsc -p apps/api/tsconfig.json --noEmit` 通过；
- `vitest run src/narrative-engine/experiment`：**3 文件 / 39 测试通过**；
- `vitest run src/narrative-engine`：**16 文件 / 165 测试通过**；
- `vitest run packages/domain/src/provider-protocol.test.ts`：**3 测试通过**（OpenAI reasoning、DeepSeek thinking、Gemini thinkingLevel 请求形状）；
- 全 API 测试：**66 文件 / 594 通过 / 99 跳过**；修复了 provider 协议改动导致既有 Luna card 请求不再发送 `reasoning_effort:"none"` 的回归，保留原行为并允许显式覆盖；
- 零成本 mock 主实验 48 行、长局 72 行，总费用 0，`COMPLETE_UNREVIEWED`；
- `l4d:admission` 在无 Key 环境返回 `NO_CREDENTIALS`，不发起任何网络请求；报告不含 Key 值；
- 覆盖新增负例：
  - 缺少凭据：在首个 transport 前停止为 `L4D_PROVIDER_CREDENTIAL_MISSING`，行状态 `NOT_SENT`，调用记录为空，fetch 未被调用；
  - provider 金额上限独立生效；
  - DeepSeek unlimited 不花 OpenAI 预算；
  - provider 未配置时在 transport 前拒绝；
  - M1/auditor 超过 ¥5 被 gate 拒绝；
  - M2 非 unlimited 被 gate 拒绝；
  - Google 阶段预算之和超过 ¥5 被 gate 拒绝；
  - provider 预算表数量不足被 gate 拒绝；
  - 续跑 binding 包含预算与推理配置，漂移会被拒绝。

### 3.1 v3 冻结候选的“只缺批准”核验

在候选生成后，用正式 runner 的实际参数（同一 taskset、manifest、模型/auditor 配置、V 集、UNLIMITED 总预算、2.5+2.5 阶段预算、660 调用上限）对候选执行门禁，输出**恰好**为：

```text
L4D_FORMAL_GATE_REJECTED:FREEZE_STATUS,APPROVER_REQUIRED,APPROVAL_TIME_REQUIRED
```

没有出现 `AUDITOR_CONFIG`、`MODEL_CONFIG`、`PREREGISTRATION`、`RUNNER_SOURCE`、`TASKSET` 等其他漂移错误。这证明候选当前只缺“状态改为批准、批准者、批准时间”三项，模型、审计器、采样、预算、题面、预注册和代码哈希均已对齐。

该核验过程中 runner 在 gate 阶段退出，未读取 API Key、未发起任何网络请求、未产生费用。

**冻结候选的提交锚定规则**：候选必须生成于最终代码提交之后；任何后续 commit 都会改变 HEAD，使候选的 `code.commit` 失效。因此候选文件、其 SHA、字节数与最终 CI 结果记录在仓库外私有交接文件 `L4D3-FREEZE-CANDIDATE-HANDOFF.md`，不再写入本仓库的后续 commit。正式运行必须使用候选所锚定的那个 commit 的干净工作树。

尚未完成：全仓测试、真实 Key 准入、18 场先导、V-dev/V-final、正式 144 场。

## 4. 与正式实验科学性的关系

- 24 题、A/B/C 三臂、144 场主生成、18 场先导、P1/P2/P3、Holm、ITT、双独立评阅、评分冻结与揭盲规则全部保持。
- 模型替换已写入预注册 v3，旧 v2 原文存档保留；修订发生在任何正式数据之前。
- M1 与 M2 在同一实验内使用相同 A/B/C 条件；没有因为成本只削弱某一臂的审查、输出上限或采样条件。
- DeepSeek-only 扩展独立编号、独立统计，不能填补 OpenAI 或 Gemini 缺失造成的正式证据缺口。

## 5. 当前阻塞与下一步

**阻塞**：

- 无三把 API Key；未运行 `l4d:admission`。
- OpenAI/Gemini 实际余额、免费额度、计费状态未知；不得假设免费档可用。
- 未指定独立批准者、独立运行者、两名独立评阅者。
- `gemini-3.1-flash-lite` 的 V-dev hard precision ≥0.95、hard recall ≥0.90、hard false-positive rate ≤0.05 未测；不达标则停，不降标准。
- `gpt-6-luna` 的 `reasoning:"none"`、DeepSeek thinking 协议、Gemini thinkingLevel 均需真实准入确认。

**下一步**：

1. 独立批准者审阅 v3 预注册、成本表、模型/auditor 候选与冻结模板。
2. 用户运行 `scripts\l4d-credentials.ps1` 注入三把 Key（可只注入其中一把）。
3. 运行 `l4d:admission` 零成本模型列表核验；必要时再做一次合成短探测。
4. 用 V-dev 做 auditor 有限调试；不达标则报告失败。
5. 独立运行者构造并签署 v3 freeze，跑 18 场先导；校准后锁定正式预算。
6. 正式 144 场；V-final 只在冻结后 sealed 跑一次；评分冻结后揭盲。

## 6. 边界

- 不改 #127、Canon、正式游戏规则、生产数据库、生产默认配置。
- 不提前进入 L4e，不部署，不合并 main。
- 不把私有题面、V-final 正文、原始 journal、Key 或本机绝对路径写入公开包。
- 不重复已完成且证据仍有效的 L0–L4d.2 工作；旧 L4d.2 冻结候选 `c8a3059c...` 不适用于 L4d.3。
