# L4d.3 交接：独立运行者与独立批准者入口

> 接收对象：独立运行者 / 独立批准者 / 两名独立文学评阅者。实现方已完成工程准备与真实准入；不冒充独立审查员，不代表正式实验已运行。
> 先读 [`L4D3-ENGINEERING-REPORT.md`](L4D3-ENGINEERING-REPORT.md)、[`L4D-RUNBOOK.md`](L4D-RUNBOOK.md)、[`L4D-COST-BUDGET.md`](L4D-COST-BUDGET.md)。

## 1. 当前状态

- 仓库：`https://github.com/L-core-dev-team/Nine-cloud`
- PR：`https://github.com/L-core-dev-team/Nine-cloud/pull/142`
- 分支：`narrative/jx-narrative-l4d`；Draft，未合并 main。
- 本地工作树：`D:\Nine-cloud-wt\jx-narrative-l4d`
- 私有输入：`D:\jx-narrative-l4d-run-input-20261130\`
- 独立题库：`D:\jx-narrative-l4d-holdout-20261130\`
- 正式付费运行：**未发生**；已完成 OpenAI/DeepSeek 合成短探测与模型列表核验。Gemini 凭据返回 401，审计链阻塞。
- 跨 journal 账本已建立：`D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json`；opening spend 已包含两次合成探测。
- L4d.3 改动已通过本地 typecheck、4 文件 / 46 项 experiment 测试、17 文件 / 172 项 narrative 测试与全 API 67 文件 / 601 通过 / 99 跳过；提交/CI 以 PR 最新记录为准，不以本文件的手写 SHA 为准。

## 2. 模型与预算（已由项目负责人书面授权）

| 槽位 | 模型 | Provider | 上限 |
|---|---|---|---|
| M1 | `gpt-6-luna` | OpenAI | **¥5** |
| M2 | `deepseek-flash`（`DeepSeek-V4.1-Flash-1017`） | DeepSeek | **UNLIMITED**（仍有调用上限） |
| Auditor | `gemini-3.1-flash-lite` | Google | **¥5** |

- OpenAI + Gemini 合计上限 **¥10**；不得跨供应商挪用。
- Claude / Anthropic 已取消；M1 不是 Claude Opus 5.5 等价替代。
- 正式主实验 144 场、最多 144 repair、288 次审查、总调用上限 660；先导 18 场。
- 详细估算见成本表：正式最坏约 ¥8.85；A+B 的 OpenAI+Gemini 约 ¥6.13。

## 3. 运行前必须由独立方完成

1. **独立批准者**：审阅并签署 v3 freeze；`approvedBy` 不得等于 `operator`；记录批准时间。
2. **独立运行者**：在干净工作树、最终 commit 上执行；不得由候选实现者代跑后自称独立。
3. **三把 Key**：只经 `scripts\l4d-credentials.ps1` 注入；不写 `.env`、永久环境变量、命令行参数、日志、GitHub 或报告。
4. **预算书面授权**：OpenAI ¥5、Gemini ¥5、DeepSeek UNLIMITED；先导/正式/扩展分批批准。项目负责人已于 2026-11-30 授权，回执见仓库外 `L4D3-BUDGET-AUTHORIZATION-20261130.md`。
5. **两名独立文学评阅者**：不同模型家族；GLM 5.4 已参与出题，不担任本轮正式盲评；参与 L4c 创作/候选融合/题面设计的会话不得冒充独立盲评。
6. **Auditor 能力准入**：先 V-dev 有限调试；冻结配置后 V-final 只正式跑一次。最低成本 Gemini 不达标时报告失败，不降低阈值。

## 4. 凭据输入（一次性）

在仓库根目录运行：

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
.\scripts\l4d-credentials.ps1
```

- 依次隐藏输入 OpenAI `NARRATIVE_KEY_L4D_M1`、DeepSeek `NARRATIVE_KEY_L4D_M2`、Gemini `NARRATIVE_KEY_L4D_AUDITOR`。
- 回车可跳过；单独接入用 `-OpenAI` / `-DeepSeek` / `-Gemini`。
- 脚本只设置当前进程与子进程环境；退出子 shell 后清理。脚本不发送任何 API 请求。
- 不把 Key 粘贴到聊天、Issue、PR、CI secret 日志或 `.env`。

## 5. 零成本准入

在凭据会话内：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:admission -- `
  --out D:\jx-narrative-l4d-admission-20261130\admission-report.json
```

- 默认只调用官方模型列表接口，不生成 token；报告记录 key 名称与是否存在，不记录 Key。
- 余额/免费额度/计费状态无法读取时写 `UNKNOWN`；不得编造。
- 付费短探测必须同时 `--probe --allow-paid-probe`；只发合成 `{"ok":true}`，每候选最多 1 次、单次 ≤¥0.1；不得用私有题面。
- Gemini 免费档不得接收私有材料；免费档只允许脱敏合成夹具。

**2026-11-30 实际结果**：

| 供应商 | 模型列表 | 合成探测 | 处理 |
|---|---|---|---|
| OpenAI | HTTP 200，`gpt-6-luna` 在列 | `PROBE_OK`，served `gpt-6-luna` | 可进入先导 |
| DeepSeek | HTTP 200，`deepseek-flash` 在列 | `PROBE_OK`，served `deepseek-flash` | 可进入先导；余额 ¥59.48 |
| Google | HTTP 401 `UNAUTHENTICATED` | `PROVIDER_UNAVAILABLE` | **硬阻塞**；需换有效 Key |

正式运行必须使用跨 journal 账本：

```powershell
& '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-spend-ledger.ts' show `
  --path D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json
```

先导、正式、V-dev/V-final 与续跑都传同一个 `--spend-ledger`。存在未结算 reservation 时不得删账本，先 `reconcile`。

## 6. 先导与正式

- 先导：3 道备用题 × 3 臂 × 2 模型 = 18 场；只校准 token、repair 率、延迟、失败率；不使用正式 24 题。
- 正式：24 题 × 3 臂 × 2 模型 = 144 场；A/B/C 定义不变；ITT、P1/P2/P3、Holm、双评阅与冻结揭盲不变。
- 先导/正式都必须先用 v3 freeze；命令形状见 `L4D-RUNBOOK.md` §6。
- `--max-cost UNLIMITED` 只表示总金额不限；M1/Gemini 的 ¥5 provider cap 与 660 调用上限仍强制。

## 7. 硬停止条件

- `L4D_FORMAL_GATE_REQUIRED` / `L4D_FORMAL_GATE_REJECTED`：freeze 不完整或漂移；不得绕过。
- `L4D_SPEND_LEDGER_REQUIRED` / `L4D_SPEND_LEDGER_CAPS_MISMATCH` / `L4D_SPEND_LEDGER_OPEN_RESERVATIONS`：共享账本缺失、caps 漂移或存在未结算预留；停止，不得删账本重置。
- `MODEL_MISMATCH` / `MODEL_UNVERIFIED` / `COST_UNKNOWN` / `PROVIDER_INVALID`：停止整批，不重试。
- `L4D_PROVIDER_CREDENTIAL_MISSING`：对应 Key 缺失；行状态 `NOT_SENT`，未发送；补 Key 后新开一轮。
- `L4D_PROVIDER_BUDGET_STOP_BEFORE_CALL:<provider>` / `L4D_PROVIDER_CALL_STOP_BEFORE_CALL:<provider>`：provider 预算/调用门禁拦截，未发送；补授权或缩计划后新开一轮。
- `OUTCOME_UNKNOWN` / `CALLING`：可能已发送，不得自动重发；核对 provider 账单后再决定。
- V-final receipt 已存在：拒绝重跑；不得删 receipt 伪装第一次。
- 任何 80+ 长局：没有真实连续题线，不得用 8×50 拼接/复制/夹具冒充。

## 8. 验收与恢复入口

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
& '.\node_modules\.bin\tsc.cmd' -p 'apps\api\tsconfig.json' --noEmit
& '.\node_modules\.bin\vitest.CMD' run src/narrative-engine/experiment --reporter=dot
```

- 工程报告：`docs/research/jx-narrative-l4d/L4D3-ENGINEERING-REPORT.md`
- 运行手册：`docs/research/jx-narrative-l4d/L4D-RUNBOOK.md`
- 预注册：`docs/research/jx-narrative-l4d/L4D-PREREGISTRATION.md`
- 成本：`docs/research/jx-narrative-l4d/L4D-COST-BUDGET.md`
- 扩展：`docs/research/jx-narrative-l4d/L4D-DEEPSEEK-EXTENSION-PLAN.md`
- 模板：`docs/research/jx-narrative-l4d/L4D-FORMAL-CONFIG-TEMPLATE.json`

当前停在 **READY_FOR_AUDITOR_CREDENTIAL / READY_FOR_INDEPENDENT_RUNNER**。正式付费实验未开始；Gemini 401 未解决，独立运行者未指定。

## 9. 本轮冻结事实（2026-11-30）

- 代码提交以 PR #142 的最终 head 为准；候选必须锚定该 head，生成后不得再提交任何改动。
- v3 冻结候选：仓库外私有文件 `L4D3-FREEZE-CANDIDATE.json`；`36866b...` 是 `4c53276c` 的历史候选。跨 journal 账本加入后 runner source 已变化，必须在新的最终 commit 上重建候选并重算 SHA。
- 历史候选为 `CANDIDATE_NOT_APPROVED` 时，门禁实测只报 `FREEZE_STATUS,APPROVER_REQUIRED,APPROVAL_TIME_REQUIRED`；该结果只证明旧 head 的模型、审计器、预注册、题面与旧 runner 对齐，不能用于新 head。
- 旧 L4d.2 候选 `c8a3059c...` 只适用于旧 head，不得用于本提交。
