# L4d.2 交接：独立运行者入口

> **历史基线：L4d.2（Claude + DeepSeek + Gemini）。当前执行入口是 [`L4D3-HANDOFF.md`](L4D3-HANDOFF.md)；本文的 Claude 凭据、¥130 预算和旧冻结候选不适用于 L4d.3。**
> 接收对象：独立运行者 / 独立批准者。实现方已完成零成本准备，不冒充独立审查员。
> 先读 [`L4D2-INTEGRATION-REPORT.md`](L4D2-INTEGRATION-REPORT.md)、[`L4D2-ADMISSION-AUDIT.md`](L4D2-ADMISSION-AUDIT.md)、[`L4D-RUNBOOK.md`](L4D-RUNBOOK.md)。

## 1. 当前状态

- PR #142：`https://github.com/L-core-dev-team/Nine-cloud/pull/142`；分支 `narrative/jx-narrative-l4d`；Draft，未合并。
- 独立题库已接收并私有适配；24 正式 + 3 备用 + 8 轨迹/50 场；V-dev 12 / V-final 12。
- 适配后私有输入：`D:\jx-narrative-l4d-run-input-20261130\`。
- 零成本演练：`D:\jx-narrative-l4d-rehearsal-20261130\`，主实验 48 行、长局 72 行、总费用 0。
- 正式付费运行：**未授权、未发生**。

## 2. 运行前必须由独立方完成

1. **独立批准者**：审阅并签署 v2 freeze；`approvedBy` 不得等于 `operator`。
2. **独立运行者**：在干净工作树、最终 commit 上执行；不得由候选实现者代跑后自称独立。
3. **凭据**：只从环境变量读取，不写入仓库/命令行/日志：
   - `NARRATIVE_KEY_L4D_M1`：Anthropic `claude-opus-5-5`
   - `NARRATIVE_KEY_L4D_M2`：DeepSeek `deepseek-flash`
   - `NARRATIVE_KEY_L4D_AUDITOR`：Google `gemini-3.8-flash`
4. **预算书面授权**：先导上限 ¥15、正式 ¥130、auditor 验证 ¥10；50 场 ¥220；80+ ¥380 单独批准。当前 0 元，L3 的 5 元不继承。
5. **独立评阅者**：两名不同模型家族；GLM 5.4 已参与出题，不承担本轮正式盲评。

## 3. 必须先跑的先导

- 3 道备用题 × 3 臂 × 2 模型 = 18 场；只校准 token、repair 率、延迟、失败率。
- 不得从正式 24 题抽题；不得把先导结果混入正式统计。
- 命令形状见 `L4D-RUNBOOK.md` §5.1；使用 `reserve-tasks.json`、`reserve-manifest.json`、`--mode pilot`。

## 4. 正式运行的硬条件

- `L4D-FORMAL-CONFIG-TEMPLATE.json` 已复制到仓库外并填完所有 `<...>`；`status=FROZEN_BEFORE_LIVE`。
- `--freeze-sha` 是冻结文件字节 SHA-256；commit、taskset、manifest、prereg、prompt、runner、模型、采样、预算、seed、arms、V-final 任一漂移，gate 在首个网络请求前拒绝。
- `--max-cost` 是总上限；`--generation-budget` 等分项之和不得超过总上限；`--max-calls` 与 phase 调用上限一并给。
- `--vdev`/`--vfinal` 只用于 gate 校验 SHA；真实 auditor 验证另走 `l4d:audit`，V-final 必须 `--sealed` + 仓库外 receipt，且只跑一次。
- 输出目录仓库外；`journal.json`、`blind-key.json`、V-final 正文、臂映射、原始 journal 不得入库。

## 5. 验收命令

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
node -v
& '.\node_modules\.bin\tsc.cmd' -p 'apps\api\tsconfig.json' --noEmit
& '.\node_modules\.bin\vitest.CMD' run src/narrative-engine/experiment --reporter=dot
& '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-taskset.ts' --validate 'D:\jx-narrative-l4d-run-input-20261130\taskset.json' --mode formal
& '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-taskset.ts' --validate 'D:\jx-narrative-l4d-run-input-20261130\reserve-tasks.json' --mode pilot
```

期望：typecheck 通过；L4d experiment 3 文件/28 测试通过；formal 24 / pilot 3 均 `VALID`。

## 6. 停止条件

- `L4D_FORMAL_GATE_REQUIRED` / `L4D_FORMAL_GATE_REJECTED`：冻结不完整或被改动；不得绕过。
- `MODEL_MISMATCH` / `MODEL_UNVERIFIED` / `COST_UNKNOWN` / `PROVIDER_INVALID`：停止整批，不重试。
- `OUTCOME_UNKNOWN` / `CALLING`：可能已发送，不得自动重发；核对 provider 账单后再决定。
- `NOT_SENT`：预算/调用门禁拦截，未发送；补授权或缩计划后新开一轮。
- V-final receipt 已存在：拒绝重跑；不得删 receipt 伪装第一次。
- 任何 80+ 长局：没有真实连续题线，不得用 8×50 拼接/复制/夹具冒充。

## 7. 恢复入口

- 交接与报告：`docs/research/jx-narrative-l4d/L4D2-INTEGRATION-REPORT.md`
- 准入：`docs/research/jx-narrative-l4d/L4D2-ADMISSION-AUDIT.md`
- 运行：`docs/research/jx-narrative-l4d/L4D-RUNBOOK.md`
- 预注册：`docs/research/jx-narrative-l4d/L4D-PREREGISTRATION.md`
- 成本：`docs/research/jx-narrative-l4d/L4D-COST-BUDGET.md`
- 模板：`docs/research/jx-narrative-l4d/L4D-FORMAL-CONFIG-TEMPLATE.json`

当前只差：三项 API 凭据、书面预算授权、独立批准者/运行者/评阅者。实现方不发起未授权付费请求。
