# L4d 运行手册（L4d.2 / v2）

> 当前只允许零成本模式。正式模式必须在首个网络请求前同时具备：独立题面与 manifest、v2 冻结清单、冻结 SHA、API Key、书面预算授权、独立运行者、独立批准者、独立 auditor 配置。缺一项即停。
> 本手册不含题面正文、V-final 正文、臂映射、密钥或原始 journal。

## 0. 环境

- Windows PowerShell 7；工作树：`D:\Nine-cloud-wt\jx-narrative-l4d`。
- 使用 Node **24**，与 CI 一致；不要让默认 Node 22 进入正式命令：
  ```powershell
  $env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
  node -v   # 期望 v24.x
  ```
- 本工作树可能用 junction 复用 `node_modules`；若 `pnpm` 因 junction 触发清理询问，改用已安装的 `node_modules\.bin\tsx.CMD` / `vitest.CMD`，不要为了跑命令重建依赖或改动其他工作树。
- Key 只放环境变量，不写命令行、仓库、日志、报告或匿名包。

## 1. 零成本演练

完整回归：

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
corepack pnpm --filter @jiuxiao/api l4d:rehearse
```

CLI mock 主实验/长局（输出必须仓库外，`blind-key.json` 不得入库）：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:run -- --mock --mode main `
  --out D:\jx-l4d-rehearsal\main --operator zero-cost-rehearsal
corepack pnpm --filter @jiuxiao/api l4d:run -- --mock --mode long --scenes 12 `
  --out D:\jx-l4d-rehearsal\long --operator zero-cost-rehearsal
```

本 L4d.2 已实际跑出的 CLI 演练：

- 主实验 48 行，generation 48、runtime 32、evaluation 48，总费用 0，`COMPLETE_UNREVIEWED`。
- 长局 72 行（12 场 × 3 臂 × 2 模型），总费用 0，`COMPLETE_UNREVIEWED`。
- 完整 journal 与 blind key 在 `D:\jx-narrative-l4d-rehearsal-20261130\`，不入库。

## 2. 题面校验与适配

作者题库只在仓库外读取：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:adapt -- `
  --holdout D:\jx-narrative-l4d-holdout-20261130 `
  --out D:\jx-narrative-l4d-run-input-20261130
```

输出：`taskset.json`（24）、`reserve-tasks.json`（3）、`long-tracks.json`（8/50）、`adaptation-manifest.json`。适配器只映射结构，不改题。

校验：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:taskset -- `
  --validate D:\jx-narrative-l4d-run-input-20261130\taskset.json `
  --mode formal --manifest D:\jx-l4d-private\taskset-manifest.json

corepack pnpm --filter @jiuxiao/api l4d:taskset -- `
  --validate D:\jx-narrative-l4d-run-input-20261130\reserve-tasks.json `
  --mode pilot --manifest D:\jx-l4d-private\reserve-manifest.json
```

`--mode pilot` 要求恰好 3 题、`FROZEN`、`PRIVATE`、`adoptionEligible=false`。不得从正式 24 题抽题做 pilot。

## 3. 语义 auditor：内置夹具 vs 独立 V 集

内置 24 条 oracle 夹具只做工程回归：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- `
  --out D:\jx-l4d-private\auditor-builtin.json
```

独立 V-dev（有限调试；输出仓库外）：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- `
  --cases D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-dev.json `
  --subset dev `
  --live --config docs/research/jx-narrative-l4d/L4D-AUDITOR-CANDIDATE.json `
  --max-cost 10 `
  --out D:\jx-l4d-private\auditor-vdev-01.json
```

V-final（配置冻结后一次性；`--sealed` + 仓库外 receipt；receipt 已存在会拒绝）：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- `
  --cases D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-final.json `
  --subset final --sealed `
  --seal-receipt D:\jx-l4d-private\vfinal-seal-01.json `
  --live --config docs/research/jx-narrative-l4d\L4D-AUDITOR-CANDIDATE.json `
  --max-cost 10 `
  --out D:\jx-l4d-private\auditor-vfinal-01.json
```

规则：

- auditor 只收到 redacted state + prose，不收到 trace、臂、模型身份或 expected。
- V-final 正确标签不发送给 auditor；测试后不得用同一 V-final 反复调参再宣称独立验证。
- V-dev 的 oracle 夹具结果（TP=0/FN=7）不是模型性能；真实指标必须用真实 auditor Key 跑 V-dev。
- 本实现方不冒充独立评估者；V-final 由独立评估入口运行并保存 receipt。

## 4. 正式 freeze 的构造

模板：`docs/research/jx-narrative-l4d/L4D-FORMAL-CONFIG-TEMPLATE.json`（`status=DRAFT_TEMPLATE`，不可直接跑）。

步骤：

1. 复制模板到仓库外私有路径，填所有 `<...>`：最终代码 commit（40 位）、预注册 v2 SHA、runner source SHA、canonical taskset SHA、时间、operator、独立 approver。
2. 用同一 CLI 计算并写入 `tasksetFileSha256`、`tasksetCanonicalSha256`、`tasksetManifestSha256`、V-dev/V-final raw SHA；不得手填猜测。
3. `approvedBy` 必须存在且与 `operator` 不同；`status` 改为 `FROZEN_BEFORE_LIVE`；`runMode`/`experimentKind` 与要跑的模式一致。
4. 记录模板旧版本、修订原因、新 SHA；把最终 freeze 放仓库外，计算其 SHA 并离线钉住。
5. 在干净工作树、最终 commit 上运行；`git status --porcelain` 必须为空，否则 gate 拒绝。

`freeze-sha` 是**文件字节的 SHA-256**，不是 git commit；两者都要冻结。正式命令用 `--freeze-sha` 传入。

## 5. 正式主实验（未授权前禁止）

前置：freeze 已由独立批准者签署；题面/manifest/V 集在仓库外；三项 Key 已设置；预算书面批准；pilot 已校准；工作树干净；独立运行者执行。

命令形状（示例预算为模板值，实际以批准为准）：

```powershell
$env:NARRATIVE_KEY_L4D_M1 = '<Anthropic key>'
$env:NARRATIVE_KEY_L4D_M2 = '<DeepSeek key>'
$env:NARRATIVE_KEY_L4D_AUDITOR = '<Gemini key>'

corepack pnpm --filter @jiuxiao/api l4d:run -- `
  --freeze D:\jx-l4d-private\L4D-FREEZE.json `
  --freeze-sha <FROZEN_FILE_SHA256> `
  --taskset D:\jx-narrative-l4d-run-input-20261130\taskset.json `
  --taskset-manifest D:\jx-l4d-private\taskset-manifest.json `
  --models docs/research/jx-narrative-l4d\L4D-MODEL-CANDIDATES.json `
  --auditor-config docs/research/jx-narrative-l4d\L4D-AUDITOR-CANDIDATE.json `
  --vdev D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-dev.json `
  --vfinal D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-final.json `
  --out D:\jx-l4d-private\run-main-01 `
  --mode main --arms A,B,C --samples 1 `
  --max-output 1800 --max-prompt 80000 `
  --seed 20261130 `
  --max-cost 130 --generation-budget 100 `
  --runtime-audit-budget 10 --evaluation-audit-budget 20 `
  --max-calls 660 --generation-calls 300 `
  --runtime-audit-calls 180 --evaluation-audit-calls 180 `
  --operator <independent-operator>
```

- CLI 不接收 `--commit`；commit 在 freeze 内，gate 用实际 HEAD 对比。
- `--max-cost` 是**总上限**；不是生成分项。`--generation-budget` 是生成分项；两者都要给。
- 任何 gate 错误在首个 transport 前抛出；不会“先跑一半再发现 freeze 不对”。
- 主实验和长局不能共用同一个输出目录；`journal.json`/`blind-key.json` 不得复制进仓库。

### 5.1 先导（18 场）

与主实验同一条命令，改为：

```text
--mode pilot
--taskset ...\reserve-tasks.json
--taskset-manifest ...\reserve-manifest.json
--max-cost 15 --generation-budget 12 --runtime-audit-budget 1.5 --evaluation-audit-budget 1.5
--max-calls 80 --generation-calls 40 --runtime-audit-calls 20 --evaluation-audit-calls 20
```

pilot 只校准 token、repair 率、延迟、失败率；结果不进入正式主统计。不得用正式 24 题做 pilot。

## 6. 断点、续跑与停机

- `journal.json` 是唯一运行状态；`blind-key.json` 在仓库外。
- `status=COMPLETE_UNREVIEWED`：不再重跑；进入评分。
- `status=STOPPED`：先读 `journal.stop`，不得删状态重跑。
- `CALLING` / `OUTCOME_UNKNOWN`：可能已发送但无可用响应；不得自动重发；由独立运行者核对 provider 账单后再决定。
- `MODEL_MISMATCH` / `MODEL_UNVERIFIED` / `COST_UNKNOWN` / `PROVIDER_INVALID`：停止整批，修配置或换模型后新开一轮。
- `NOT_SENT`：预算/冻结/调用门禁拦截，未发送；补授权或缩计划后新开一轮。
- 续跑会从已有 journal 的 `costs.totalCny` 与三阶段调用数初始化共享账本；剩余 phase 调用上限自动扣减，不能靠新进程“重置预算”。
- 长局断点从 `journal.memorySnapshot` 恢复；不得空记忆重跑。
- 恢复时 binding 不一致（题面/模型/采样/代码/模板）会抛 `L4D_CONFIG_DRIFT`；不得绕过。

## 7. 评分与揭盲

1. `buildPacket` 生成匿名包与映射；映射在仓库外。
2. 两名不同模型家族的独立评阅者分别评分；评分文件在仓库外。
3. `freezeScores` 冻结 packet SHA + 两个评分文件 SHA。
4. 揭盲前 `unblind` 校验 SHA；改分/改包即拒绝。
5. 揭盲输出仓库外；公开报告只写聚合与匿名样本。
6. ITT：失败/空正文/repair 失败/缺失评阅按预注册 v2 计数，不得删分母。

## 8. 运行后必须报告

- 实际模型、servedModel、采样、prompt 模板 hash；
- 每臂实际输入/输出长度、token、P50/P95 延迟、调用数、repair 率；
- 生成、repair、运行时审查、评测审查、评阅成本；
- 所有失败、重试、`OUTCOME_UNKNOWN`、`NOT_SENT`；
- 主要、次要、安全指标；
- 严重错误逐条复核；
- 样本量与不确定性；
- 是否达到采用标准；未达到则保留失败证据，不启用生产默认。

## 9. 恢复入口

- 当前任务交接：`docs/research/jx-narrative-l4d/L4D2-HANDOFF.md`
- 双侧接续报告：`docs/research/jx-narrative-l4d/L4D2-INTEGRATION-REPORT.md`
- 准入审计：`docs/research/jx-narrative-l4d/L4D2-ADMISSION-AUDIT.md`
- 预注册 v2：`docs/research/jx-narrative-l4d/L4D-PREREGISTRATION.md`
- 成本：`docs/research/jx-narrative-l4d/L4D-COST-BUDGET.md`
- 冻结模板：`docs/research/jx-narrative-l4d/L4D-FORMAL-CONFIG-TEMPLATE.json`
- PR #142：`https://github.com/L-core-dev-team/Nine-cloud/pull/142`
