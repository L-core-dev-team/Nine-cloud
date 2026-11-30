# L4d 运行手册

> 当前只允许零成本模式。正式模式必须同时具备：独立题面、冻结清单、API Key、预算授权、独立 auditor、独立评阅者。缺一项即停。

## 0. 环境

- Windows PowerShell 7；工作树：`D:\Nine-cloud-wt\jx-narrative-l4d`
- `pnpm` 不在 PATH，统一用 `corepack pnpm`
- Node 当前 v22.23.2；仓库 engine 要求 >=24，会出现 WARN，但当前测试/运行可用
- 不把 Key 写进命令行历史、仓库、日志、报告或匿名包；只从环境变量读取

## 1. 零成本演练

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
corepack pnpm --filter @jiuxiao/api l4d:rehearse
```

产出：

- `docs/research/jx-narrative-l4d/evidence/rehearsal/rehearsal-summary.json`（完整 journal 在临时目录）
- `.../main-blind.json`（实际在系统临时目录，不入库）
- `.../long-12/80/120-journal.json`（系统临时目录）
- `.../repair-drill-journal.json`（系统临时目录）
- `.../packet.json`
- `.../auditor-fixture-report.json`

验收：

- 主实验 48 行（8 mock 题 × 2 mock 模型 × 3 臂）；
- A 无 trace、B/C 有 trace；A 输出无 `<prose>` 信封；
- repair drill `REPAIRED_UNREVIEWED`，attempts=2，initial hard 含 `ACTION_DIRECTION`，repair hard 为空；
- 长局 12/80/120 行数分别为 36/240/360；
- packet 8 units、每 unit 6 候选、`leaks=[]`；
- auditor fixture hard 9/0/0，门槛通过；
- 总费用 0。

## 2. 语义 auditor 夹具

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- --out docs/research/jx-narrative-l4d/evidence/auditor-fixture-report.json
```

重新生成冻结：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- --freeze docs/research/jx-narrative-l4d/L4D-AUDITOR-FREEZE.json
```

校验冻结未被改动：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- --freeze docs/research/jx-narrative-l4d/L4D-AUDITOR-FREEZE.json --verify
```

真实 auditor 验证（未授权前不要运行）：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:audit -- --live `
  --config D:\jx-l4d-private\auditor-config.json `
  --max-cost 20 `
  --out D:\jx-l4d-private\auditor-run-1.json
```

`auditor-config.json` 是 `L4dAuditorConfig + price`，含 `keyEnv`，不含密钥本身。必须独立于生成模型。

## 3. 题面校验

```powershell
corepack pnpm --filter @jiuxiao/api l4d:taskset -- `
  --validate D:\jx-l4d-private\taskset.json `
  --manifest docs/research/jx-narrative-l4d/L4D-TASKSET-MANIFEST.json
```

只算 SHA，不读正文进仓库：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:taskset -- --sha D:\jx-l4d-private\taskset.json
```

## 4. Mock CLI

```powershell
corepack pnpm --filter @jiuxiao/api l4d:run -- --mock --mode main `
  --out $env:TEMP\jx-l4d-cli `
  --commit <current-head>
```

长局：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:run -- --mock --mode long --scenes 12 `
  --out $env:TEMP\jx-l4d-cli-long `
  --commit <current-head>
```

mock 输出目录同样含 `blind-key.json`，一律放仓库外，不因“只是 mock”入库。

## 5. 正式主实验（未授权前禁止）

前置：

- `L4D-FREEZE.json` 已写入题面 SHA、预注册 SHA、代码 SHA、模型/采样、计划规模；
- 题面在仓库外；
- 两模型配置 JSON 在仓库外；
- auditor 配置与密钥独立；
- 预算授权已书面确认；
- pilot 已校准。

命令形状：

```powershell
corepack pnpm --filter @jiuxiao/api l4d:run -- `
  --taskset D:\jx-l4d-private\taskset.json `
  --models D:\jx-l4d-private\models.json `
  --auditor-config D:\jx-l4d-private\auditor-config.json `
  --out D:\jx-l4d-private\run-main-01 `
  --mode main `
  --arms A,B,C `
  --samples 1 `
  --max-output 1600 `
  --max-prompt 80000 `
  --max-cost <CNY> `
  --runtime-audit-budget <CNY> `
  --evaluation-audit-budget <CNY> `
  --commit <full-sha> `
  --operator <independent-operator> `
  --seed <frozen-seed>
```

`models.json` 是 `L4dModel[]`，每项含 `id/protocol/baseUrl/model/modelVersion/keyEnv/temperature/top_p/price`。`keyEnv` 只引用环境变量名，不写密钥。

## 6. 断点与停机

- `journal.json` 是唯一运行状态；`blind-key.json` 在仓库外。
- `status=COMPLETE_UNREVIEWED`：不再重跑；进入评分。
- `status=STOPPED`：先读 `journal.stop`，不得直接删状态重跑。
- `CALLING` / `OUTCOME_UNKNOWN`：可能已发送但无可用响应；不得自动重发，必须由独立运行者核对 provider 账单后再决定。
- `MODEL_MISMATCH` / `MODEL_UNVERIFIED` / `COST_UNKNOWN` / `PROVIDER_INVALID`：停止整批，修配置或换模型后新开一轮。
- `NOT_SENT`：预算门禁拦截，未发送；补预算或缩计划后新开一轮。
- 长局断点：从 journal `memorySnapshot` 恢复；不得清空记忆继续。
- 恢复时 binding 不一致（题面/模型/采样/代码/模板）会抛 `L4D_CONFIG_DRIFT`；不得绕过。

## 7. 评分与揭盲

1. 用 `buildPacket` 生成匿名包与映射；映射在仓库外。
2. 两名评阅者分别评分；评分文件在仓库外。
3. `freezeScores` 冻结 packet SHA + 两个评分文件 SHA。
4. 揭盲前 `unblind` 校验 SHA；改分/改包即拒绝。
5. 揭盲输出在仓库外；公开报告只写聚合与匿名样本。

## 8. 运行后必须报告

- 实际模型、servedModel、采样、prompt 模板 hash；
- 每臂实际输入/输出长度、token、P50/P95 延迟、调用数、repair 率；
- 生成/运行时审查/评测审查/评阅成本；
- 所有失败、重试、`OUTCOME_UNKNOWN`、`NOT_SENT`；
- 主要、次要、安全指标；
- 严重错误逐条复核；
- 样本量与不确定性；
- 是否达到采用标准；未达到则保留失败证据，不启用生产默认。
