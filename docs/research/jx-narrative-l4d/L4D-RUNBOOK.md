# L4d.5 运行手册（v3.2）

> 当前只允许真实准入、工程准备与经批准的受控实验。正式模式必须在首个网络请求前同时具备：独立题面与 manifest、v3 冻结清单、冻结文件 SHA、三把 API Key、书面预算授权、独立运行者、独立批准者、独立 auditor 配置、跨 journal 预算账本、支持地区的 Hydrogen 准入证据、预算裁决。缺一项即停。
> 本手册不含题面正文、V-final 正文、臂映射、密钥或原始 journal。
> Claude / Anthropic 已从本轮移除；M1 是 OpenAI `gpt-6-luna`，不是 Claude 等价替代。
> 2026-11-30 L4d.5 发现：OpenAI / DeepSeek 有效；更正后的 Gemini Key **认证通过**，但官方 API 从中国大陆出口返回 HTTP 400 `FAILED_PRECONDITION: User location is not supported for the API use.`。这不是 Key 无效，也不能靠改 Header 修复。必须从 Google 支持的地区取得真实 `gemini-4-hydrogen` 元数据与付费探测；不得用代理、VPN、第三方 HY 服务或伪造地区证据绕过。

## 0. 环境

- Windows PowerShell 7；工作树：`D:\Nine-cloud-wt\jx-narrative-l4d`。
- 使用 Node **24**，与 CI 一致：
  ```powershell
  $env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
  node -v   # 期望 v24.x
  ```
- 若 `pnpm` 因 junction 触发清理询问，改用已安装的 `node_modules\.bin\tsx.CMD` / `vitest.CMD`；不要为了跑命令重建依赖或改动其他工作树。
- Key 只经 `scripts\l4d-credentials.ps1` 注入当前进程；不写命令行、仓库、`.env`、永久环境变量、日志或报告。

## 1. 零成本回归

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH

& '.\node_modules\.bin\tsc.cmd' -p 'apps\api\tsconfig.json' --noEmit
& '.\node_modules\.bin\vitest.CMD' run src/narrative-engine/experiment --reporter=dot

& '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-taskset.ts' `
  --validate 'D:\jx-narrative-l4d-run-input-20261130\taskset.json' --mode formal
& '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-taskset.ts' `
  --validate 'D:\jx-narrative-l4d-run-input-20261130\reserve-tasks.json' --mode pilot
```

期望：typecheck 通过；experiment 3 文件全部通过；formal 24 / pilot 3 均 `VALID`。

零成本 mock（输出必须仓库外）：

```powershell
& '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-run.ts' `
  --mock --mode main --out 'D:\jx-l4d-rehearsal\l4d-3-main' --operator zero-cost-rehearsal
& '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-run.ts' `
  --mock --mode long --scenes 12 --out 'D:\jx-l4d-rehearsal\l4d-3-long' --operator zero-cost-rehearsal
```

## 2. 凭据入口

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
.\scripts\l4d-credentials.ps1
```

- 默认依次请求 OpenAI、DeepSeek、Gemini 三把 Key；输入不回显；回车可跳过。
- 只设置当前 PowerShell 进程及其子进程的环境变量；退出子 shell 后清理。
- 单独接入：`.\scripts\l4d-credentials.ps1 -OpenAI`、`-DeepSeek` 或 `-Gemini`。
- 不把 Key 粘贴到聊天、命令行参数、`.env`、系统环境变量、GitHub Actions 或报告中。
- 脚本本身不发送任何 API 请求。

## 2.1 跨 journal 预算账本（正式运行必需）

单次 `journal.json` 的预算只覆盖当前批次，不能阻止先导、正式与审计各自重新获得额度。正式运行新增仓库外共享账本：

```powershell
$ledger = 'D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json'
# 首次由批准后的运行者创建；已创建时 init 只校验 caps，不重置账本
& '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-spend-ledger.ts' init `
  --path $ledger --openai-cap 5 --google-cap 5 --deepseek-cap UNLIMITED --total UNLIMITED `
  --openai-spent 0.000040248 --deepseek-spent 0.0002334384
# 查看累计与预留
& '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-spend-ledger.ts' show --path $ledger
```

- 每次 provider 请求先在账本中预留最坏估算；响应后结算实际 usage，若结果未知则按预留上限记为 `unknown` 已花费。
- 进程崩溃留下的 reservation 会阻止下一次运行；先运行 `reconcile --path $ledger`，把未知预留转为已花费，禁止直接删账本重跑。
- 实际结算或外部补记超过 provider/total 上限时，账本写入 `breaches` 并立即阻止同一进程的后续预留与下一次运行；先人工检查，不能删账本掩盖。
- `--spend-ledger` 是 formal / pilot / long 与 `l4d:audit --live` 的必填参数；缺失即 `L4D_SPEND_LEDGER_REQUIRED`。
- 共享账本只约束本项目发出的请求；供应商实际账单、税费、汇率和并发侧扣费仍以 provider 为准。

## 3. 零成本准入（拿到 Key 后）

在凭据会话中执行：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:admission -- `
  --out D:\jx-narrative-l4d-admission-20261130\admission-report.json
```

默认只调用：

- OpenAI `GET https://api.openai.com/v1/models`
- DeepSeek `GET https://api.deepseek.com/models`
- Gemini `GET https://generativelanguage.googleapis.com/v1beta/models`

报告只记录 key 名称、是否出现、模型列表、目标模型是否存在、响应 SHA、价格快照；不记录 Key 值。余额、免费额度、计费状态若官方接口无法读取，报告写 `UNKNOWN`，不得编造。

**付费短探测**只在必要时，且必须同时给出两个开关：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:admission -- `
  --probe --allow-paid-probe --probe-max-cost 0.1 `
  --out D:\jx-narrative-l4d-admission-20261130\admission-probe.json
```

- 只发合成短提示 `{"ok":true}`，不发私有题面、V-final 或正式正文。
- 每个候选最多 1 次、单次预算上限 0.1 CNY；不得用它反复试探余额。
- Gemini 免费档不得接收私有材料；免费档只允许脱敏合成夹具，且需单独同意。

### 3.1 2026-11-30 本机真实准入记录

| 供应商 | 模型列表 | 合成探测 | 结果 |
|---|---|---|---|
| OpenAI | HTTP 200，`gpt-6-luna` 在列 | `PROBE_OK`，served `gpt-6-luna` | 可用；费用约 ¥0.000040248 |
| DeepSeek | HTTP 200，`deepseek-flash` / `deepseek-v4-pro` 在列 | `PROBE_OK`，served `deepseek-flash` | 可用；账户余额 ¥59.48；费用约 ¥0.0002334384 |
| Google 旧 Key | HTTP 401 `UNAUTHENTICATED` | `PROVIDER_UNAVAILABLE` | 旧 Key 转录错误；不能作为当前结论 |
| Google 更正 Key | 未取得（HTTP 400 地区拒绝） | 未发送 | 认证通过；`FAILED_PRECONDITION: User location is not supported for the API use.` |

旧 Key 的错误原文是 `API key not valid` / `ACCESS_TOKEN_TYPE_UNSUPPORTED`；更正 Key 的错误已变为地区 `FAILED_PRECONDITION`。在支持地区取得真实 Hydrogen 证据前，不得用 DeepSeek 自审冒充独立语义证据，也不得降低 auditor 阈值。

### 3.2 Hydrogen 专用准入顺序

1. 在支持地区的官方网络出口，设置 `NARRATIVE_KEY_L4D_AUDITOR`。
2. `GET https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen`，Header `x-goog-api-key`；期望 HTTP 200，模型名为 `models/gemini-4-hydrogen`。
3. 只有第 2 步通过，才允许一次最小付费 `generateContent`；记录 HTTP 状态、served model、usage、费用与响应 SHA，不记录 Key。
4. 若返回 400 地区错误，立即停止；不得换代理、换第三方服务、换免费档或改报成功。
5. Hydrogen 的 ¥5 预算不足以覆盖原 288 次审查；在预算裁决与预注册修订完成前，不得跑正式 24 题。

## 4. 语义 auditor：内置夹具 vs 独立 V 集

内置夹具只做工程回归：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- `
  --out D:\jx-l4d-private\auditor-builtin-l4d3.json
```

V-dev（有限调试；输出仓库外）：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- `
  --cases D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-dev.json `
  --subset dev --live `
  --config docs/research/jx-narrative-l4d/L4D-AUDITOR-CANDIDATE.json `
  --spend-ledger D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json `
  --max-cost 1 --out D:\jx-l4d-private\auditor-vdev-l4d3-01.json
```

V-final（配置冻结后一次性；`--sealed` + 仓库外 receipt；receipt 已存在会拒绝）：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- `
  --cases D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-final.json `
  --subset final --sealed `
  --seal-receipt D:\jx-l4d-private\vfinal-seal-l4d3-01.json `
  --live --config docs/research/jx-narrative-l4d\L4D-AUDITOR-CANDIDATE.json `
  --spend-ledger D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json `
  --max-cost 1 --out D:\jx-l4d-private\auditor-vfinal-l4d3-01.json
```

- auditor 只收到 redacted state + prose，不收到 trace、臂、模型身份或 expected。
- V-final 正确标签不发送给 auditor；不得用 V-final 反复调参后宣称独立验证。
- 若最低成本 Gemini 达不到预注册准入阈值，报告失败并停；不得降低标准、不得用 DeepSeek 自审冒充。

## 5. 构造 v3 freeze

模板：`docs/research/jx-narrative-l4d/L4D-FORMAL-CONFIG-TEMPLATE.json`（`status=DRAFT_TEMPLATE`，不可直接跑）。

1. 复制模板到仓库外私有路径，填所有 `<...>`：最终代码 commit（40 位）、预注册 v3 SHA、runner source SHA、canonical taskset SHA、时间、operator、独立 approver。
2. 由独立运行者在干净工作树、最终 commit 上计算并写入 `tasksetFileSha256`、`tasksetCanonicalSha256`、`tasksetManifestSha256`、V-dev/V-final raw SHA；不得手填猜测。
3. `approvedBy` 必须存在且与 `operator` 不同；`status` 改为 `FROZEN_BEFORE_LIVE`；`runMode`/`experimentKind` 与要跑的模式一致。
4. 记录模板旧版本、修订原因、新 SHA；把最终 freeze 放仓库外，计算其文件字节 SHA 并离线钉住。
5. `git status --porcelain` 必须为空，否则 gate 拒绝。

`freeze-sha` 是**文件字节的 SHA-256**，不是 git commit；两者都要冻结。正式命令用 `--freeze-sha` 传入。

## 6. 正式主实验（未授权前禁止）

前置：freeze 已由独立批准者签署；题面/manifest/V 集在仓库外；三把 Key 已由凭据脚本注入；预算书面批准；pilot 已校准；工作树干净；独立运行者执行。

命令形状（预算以最终批准为准）：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:run -- `
  --freeze D:\jx-l4d-private\L4D-FREEZE-v3.json `
  --freeze-sha <FROZEN_FILE_SHA256> `
  --spend-ledger D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json `
  --taskset D:\jx-narrative-l4d-run-input-20261130\taskset.json `
  --taskset-manifest D:\jx-l4d-private\taskset-manifest.json `
  --models docs/research/jx-narrative-l4d\L4D-MODEL-CANDIDATES.json `
  --auditor-config docs/research/jx-narrative-l4d\L4D-AUDITOR-CANDIDATE.json `
  --vdev D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-dev.json `
  --vfinal D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-final.json `
  --out D:\jx-l4d-private\run-main-l4d3-01 `
  --mode main --arms A,B,C --samples 1 `
  --max-output 8192 --max-prompt 80000 --seed 20261130 `
  --max-cost UNLIMITED `
  --runtime-audit-budget 2.5 --evaluation-audit-budget 2.5 `
  --max-calls 660 --generation-calls 300 `
  --runtime-audit-calls 180 --evaluation-audit-calls 180 `
  --operator <independent-operator>
```

- `--max-cost UNLIMITED` 表示总金额不设上限（DeepSeek 金额不限），但 provider 上限仍由 M1 ¥5、Gemini ¥5 与调用上限强制。
- `--generation-budget` 省略即 `null`；若要给生成阶段设上限，显式传入正数。
- 任何 gate 错误在首个 transport 前抛出；不会“先跑一半再发现 freeze 不对”。
- 需要只验门禁、不创建 journal、不发请求时，在同一条命令追加 `--dry-run true`；没有独立的 gate CLI。
- 主实验和长局不能共用同一个输出目录；`journal.json`/`blind-key.json` 不得复制进仓库。

### 6.1 先导（18 场）

与主实验同一条命令，使用独立的 pilot freeze，改为：

```text
--mode pilot
--taskset ...\reserve-tasks.json
--taskset-manifest ...\reserve-manifest.json
--spend-ledger D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json
--max-cost 2 --runtime-audit-budget 0.6 --evaluation-audit-budget 0.6
--max-calls 80 --generation-calls 40 --runtime-audit-calls 20 --evaluation-audit-calls 20
```

pilot 只校准 token、repair 率、延迟、失败率；结果不进入正式主统计。不得用正式 24 题做 pilot。

## 7. 断点、续跑与停机

- `journal.json` 是唯一运行状态；`blind-key.json` 在仓库外。
- `status=COMPLETE_UNREVIEWED`：不再重跑；进入评分。
- `status=STOPPED`：先读 `journal.stop`，不得删状态重跑。
- `CALLING` / `OUTCOME_UNKNOWN`：可能已发送但无可用响应；不得自动重发；由独立运行者核对 provider 账单后再决定。
- `MODEL_MISMATCH` / `MODEL_UNVERIFIED` / `COST_UNKNOWN` / `PROVIDER_INVALID`：停止整批，修配置或换模型后新开一轮。
- `L4D_PROVIDER_CREDENTIAL_MISSING`：缺少对应 provider 的 Key；行状态 `NOT_SENT`，未发起请求。补 Key 后新开一轮，不得把已有行当作已发送。
- `NOT_SENT`：预算/冻结/调用门禁拦截，未发送；补授权或缩计划后新开一轮。
- 续跑仍以当前 `journal.json` 为运行状态；跨 journal 金额由 `--spend-ledger` 累计，不能靠新进程“重置预算”。
- 长局断点从 `journal.memorySnapshot` 恢复；不得空记忆重跑。
- 恢复时 binding 不一致（题面/模型/采样/推理配置/预算/代码/模板/auditor）会抛 `L4D_CONFIG_DRIFT`；不得绕过。

## 8. 评分与揭盲

1. `buildPacket` 生成匿名包与映射；映射在仓库外。
2. 两名不同模型家族的独立评阅者分别评分；评分文件在仓库外。
3. `freezeScores` 冻结 packet SHA + 两个评分文件 SHA。
4. 揭盲前 `unblind` 校验 SHA；改分/改包即拒绝。
5. 揭盲输出仓库外；公开报告只写聚合与匿名样本。
6. ITT：失败/空正文/repair 失败/缺失评阅按预注册 v3 计数，不得删分母。
7. GLM 5.4 已参与本轮出题，不担任正式独立文学评阅者；参与 L4c 创作、候选融合、题面设计的会话不得冒充独立盲评。

## 9. 运行后必须报告

- 实际模型、`servedModel`、采样/推理配置、prompt 模板 hash；
- 每臂实际输入/输出长度、token、P50/P95 延迟、调用数、repair 率；
- 生成、repair、运行时审查、评测审查、评阅成本与 provider 分项；
- 所有失败、重试、`OUTCOME_UNKNOWN`、`NOT_SENT`；
- 主要、次要、安全指标；
- 严重错误逐条复核；
- 样本量与不确定性；
- 是否达到采用标准；未达到则保留失败证据，不启用生产默认。

## 10. 恢复入口

- 当前交接：`docs/research/jx-narrative-l4d/L4D3-HANDOFF.md`
- L4d.3 工程报告：`docs/research/jx-narrative-l4d/L4D3-ENGINEERING-REPORT.md`
- 预注册 v3：`docs/research/jx-narrative-l4d/L4D-PREREGISTRATION.md`
- 成本：`docs/research/jx-narrative-l4d/L4D-COST-BUDGET.md`
- 扩展计划：`docs/research/jx-narrative-l4d/L4D-DEEPSEEK-EXTENSION-PLAN.md`
- 冻结模板：`docs/research/jx-narrative-l4d/L4D-FORMAL-CONFIG-TEMPLATE.json`
- PR #142：`https://github.com/L-core-dev-team/Nine-cloud/pull/142`
