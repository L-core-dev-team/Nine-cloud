# L4d.6 交接：DeepSeek Auditor、证据等级与正式实验入口

> 更新时间：2026-12-01（Asia/Shanghai）
> 状态：**L4d.6 历史交接。第一轮 V-dev 已失败并触发 L4d.7-R1 根因修复；本文件的“待推送/待生成候选”状态已过期。现行入口见 `L4D7-R1-REVISION-RECORD.md` 与 `L4D7-R1-OPERATOR-PROMPT.md`。**
> 本文件不包含题面正文、V-final 正文、API Key、原始 journal 或正式结果。实现者不是独立 Operator，也不是批准者。

> **L4d.7-R1 更新（2026-12-01）**
>
> - 第一轮 V-dev：12/12 `SENT_OK`，TP0/FP1/FN7，费用约 ¥1.1127336；失败证据保留在 `D:\jx-l4d-private\vdev\`。
> - 根因：三条审查路径错误使用 `projectForNarrator`，且 Claim 契约/比较器缺少可核对字段。
> - 修复已完成但本文件不重复细节；以 `L4D7-R1-REVISION-RECORD.md`、`L4D7-R1-THREE-PATH-PROOF.md`、`L4D7-R1-AUDITOR-CONTRACT.md` 为准。
> - L4d.6 正式冻结 `9781e5e5...` 与候选 `4be1488a...` 在新提交后失效，只能作历史；不得用于新代码正式实验。

## 1. 接任位置

- 仓库：`https://github.com/L-core-dev-team/Nine-cloud`
- PR #142：`https://github.com/L-core-dev-team/Nine-cloud/pull/142`，保持 **Draft**，不合并 main。
- 分支：`narrative/jx-narrative-l4d`
- 工作树：`D:\Nine-cloud-wt\jx-narrative-l4d`
- 当前代码提交：L4d.6 的 `6edc3261` 只作历史；L4d.7-R1 以 PR #142 最新 head 为准，旧冻结不得跨提交复用。
- 私有运行输入：`D:\jx-narrative-l4d-run-input-20261130`
- 独立题库：`D:\jx-narrative-l4d-holdout-20261130`
- 共享账本：`D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json`
- L4d.6 私有目录：`D:\jx-narrative-l4d-l4d6-20261201`

## 2. 本轮已完成

### 2.1 真实准入

- 官方模型列表：`GET https://api.deepseek.com/models` HTTP 200，`deepseek-flash`、`deepseek-v4-pro` 在列。
- 直接合成探测：HTTP 200，`model=deepseek-v4-pro`，thinking 输出 8058 字符 reasoning，usage 完整；费用 ¥0.109908。
- 生产代码路径成功：`ADMISSION_OK`，`servedModel=deepseek-v4-pro`，finish stop，output 2326 tokens，reasoning 2233，cache 0，claims 4 条，evidence 全匹配，费用 ¥0.068724，延迟 36253 ms。
- 失败尝试：两次 `INVALID_PROVIDER_OUTPUT`（output 15671 / 8541 tokens），费用 ¥0.428859 / ¥0.2318946，已入账，未删除。根因是 `max_completion_tokens` 未被 DeepSeek 硬限流；修复为 `maxTokensField="max_tokens"`，并重建 `packages/domain/dist`。
- 成功准入后余额：¥58.49。

证据：

- `D:\jx-narrative-l4d-l4d6-20261201\deepseek-pro-code-path-admission.json`
- `D:\jx-narrative-l4d-l4d6-20261201\deepseek-pro-code-path-admission-calls.json`
- `D:\jx-narrative-l4d-l4d6-20261201\deepseek-pro-admission-probe-raw.json`
- `D:\jx-narrative-l4d-l4d6-20261201\deepseek-pro-admission-summary.json`
- `D:\jx-narrative-l4d-l4d6-20261201\deepseek-balance-l4d6.json`

### 2.2 门禁与代码

- `l4d-gate.ts` 升到 `jx-narrative-l4d-freeze-v4`，保留 `CROSS_FAMILY_INDEPENDENT`，新增 `SAME_FAMILY_WITH_EXTERNAL_FACT_REVIEW`。
- 同家族模式强制 DeepSeek Pro 身份、thinking/high、JSON、`max_tokens=8192`、授权记录、非 DeepSeek 外部复核、共享凭据诚实声明。
- 原严格模式仍要求 Auditor 家族/供应商独立、Google、预算 ≤¥5、独立计费/凭据；不得删除。
- 调用矩阵固定为 96 运行时 + 144 评测 + 144 主生成 + ≤144 repair = 528 计划，主实验硬上限 660。
- `auditRole` 区分 runtime/evaluation/admission/validation；调用记录带 `role`。
- 同 provider 生成/审查预算冲突检测；Google 历史预算默认补齐，`--google-budget` 上限 5。
- 新增 `l4d6-admission.ts` 真实准入脚本。

### 2.3 文档

- `L4D-PREREGISTRATION.md`：v3.3；§8.1 Hydrogen 历史；§8.3 替代与矩阵；§8.4 真实准入费用；§8.5 授权；§8.6 V-dev/V-final。
- `L4D-COST-BUDGET.md`：v5；DeepSeek Pro 官方价、已发生费用、阶段预算。
- `L4D-AUDITOR-VALIDATION.md`：同家族限制与真实准入。
- `L4D6-INDEPENDENT-FACT-REVIEW.md`：144 场外部复核设计。
- `L4D6-REVISION-RECORD.md`：本次修订依据。
- `L4D-FORMAL-CONFIG-TEMPLATE.json`：v4/DeepSeek；仍为 `DRAFT_TEMPLATE`。
- `L4D-RUNBOOK.md`：v4；DeepSeek 准入、v4 freeze、预算命令。
- `L4D5-COST-BUDGET-v4-ARCHIVE.md`：旧预算存档。

### 2.4 测试

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
& '.\node_modules\.bin\tsc.CMD' -p 'apps\api\tsconfig.json' --noEmit
& '.\node_modules\.bin\vitest.CMD' run 'apps/api/src/narrative-engine/experiment' 'packages/domain/src/provider-protocol.test.ts'
```

结果以实际输出为准；L4d.6 修改后已通过 6 个测试文件、67 个测试（`l4d-gate.test.ts` 36 个），全量 `vitest run apps/api/src/narrative-engine` 为 19 个文件、189 个测试通过。

并发账本压力：`l4d-final-seal.test.ts` 单文件连续运行 30 次曾失败 2 次（11/12 sends），失败现场为 Windows `rename` EPERM；修复 `l4d-spend-ledger.ts` 的有界重试后，单文件 20/20 通过。该修复不改变预算/调用上限，只避免把瞬时文件竞态记成 `NOT_SENT`。

## 3. 未完成 / 需要独立角色

1. **负责人批准**：新冻结候选必须由刘佑林批准具体文件及 SHA；当前 `approvedBy`/`approvedAt` 为空，状态 `CANDIDATE_NOT_APPROVED`。
2. **独立 Operator**：Qwen 4 Max 全新会话；不得由当前 DeepSeek 会话冒充。
3. **V-dev/V-final**：未运行；V-final seal 未创建/未消耗。
4. **先导 18 场**：未运行。
5. **正式 144 场**：未运行。
6. **独立事实复核**：方案已写，评阅者会话与 24 场随机阴性样本尚未生成；`completionStatus=PLANNED`。
7. **PR #142**：L4d.6 提交只作历史；L4d.7-R1 修复提交、推送和 CI 结果以 PR #142 最新 head 为准，保持 Draft。
8. **候选 SHA / dry-run 证据**：L4d.6 候选 `4be1488a...` 已被第一轮 V-dev 失败判定失效；新候选见 `C:\jx-narrative-l4d-l4d7-20261201\` 与 `L4D7-R1-FREEZE-INVALIDATION.md`，不得复用旧候选。

## 4. 冻结候选与 dry-run 规则

- 候选路径：`D:\jx-narrative-l4d-run-input-20261130\L4D6-FREEZE-CANDIDATE.json`（仓库外）。
- 候选必须锚定最终代码提交；生成后不得再提交仓库改动，否则 HEAD 漂移使候选失效。
- 候选状态保持 `CANDIDATE_NOT_APPROVED`，`approvedBy`/`approvedAt` 为空。
- 真实 dry-run 只验门禁，不发请求、不创建 journal：
  ```powershell
  & '.\apps\api\node_modules\.bin\tsx.CMD' 'apps\api\scripts\narrative-engine\l4d-run.ts' `
    --freeze 'D:\jx-narrative-l4d-run-input-20261130\L4D6-FREEZE-CANDIDATE.json' `
    --freeze-sha '<candidate sha>' `
    --spend-ledger 'D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json' `
    --taskset 'D:\jx-narrative-l4d-run-input-20261130\taskset.json' `
    --taskset-manifest 'D:\jx-narrative-l4d-run-input-20261130\taskset-manifest.json' `
    --models 'docs/research/jx-narrative-l4d/L4D-MODEL-CANDIDATES.json' `
    --auditor-config 'docs/research/jx-narrative-l4d/L4D-AUDITOR-CANDIDATE.json' `
    --vdev 'D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-dev.json' `
    --vfinal 'D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-final.json' `
    --out 'D:\jx-l4d-private\run-main-l4d6-01' `
    --mode main --arms A,B,C --samples 1 `
    --max-output 8192 --max-prompt 80000 --seed 20261130 `
    --max-cost UNLIMITED --google-budget 5 `
    --runtime-audit-budget 20 --evaluation-audit-budget 30 `
    --max-calls 660 --generation-calls 300 `
    --runtime-audit-calls 180 --evaluation-audit-calls 180 `
    --operator independent-operator-pending --dry-run true
  ```
- 预期拒绝：`FREEZE_STATUS`、`APPROVER_REQUIRED`、`APPROVAL_TIME_REQUIRED`；这是“未批准不得发请求”的真实证据，不是失败。
- 批准后由独立 Operator 把状态改为 `FROZEN_BEFORE_LIVE`、填独立批准人/时间，重新计算文件 SHA，再跑 dry-run；只有 gate 全通过才可发正式请求。

## 5. 独立 Operator 执行顺序

1. 核验真实远端 HEAD、PR #142 Draft、CI、工作树、依赖、账本；确认无未结算 reservation/breach。
2. 读授权、预注册 v3.3、成本 v5、外部复核方案、候选与私有交接。
3. 真实批准：负责人批准具体候选文件及 SHA；Operator 不得自签。
4. V-dev：12 条，有限校准；记录实际 token、延迟、费用、失败。
5. Auditor 最终配置冻结：冻结 DeepSeek Pro 配置、prompt、价格、证据；不得再用 V-dev 调参。
6. V-final：12 条，一次性 sealed；receipt 已存在即拒绝。
7. 先导：3 题 × 3 臂 × 2 模型 = 18 场；独立 pilot freeze；预算上限 10 CNY。
8. 正式预算与门禁复核：账本、余额、冻结 SHA、任务集、V 集、外部复核计划。
9. 正式 144 场：主实验 660 硬上限；96 运行时 + 144 评测；触顶即停。
10. 独立事实复核：全部 144 场，至少覆盖严重违规、主要分歧、安全风险与 24 场随机阴性样本。
11. 双家族文学盲评：Kimi K3.1 Pro + GPT-6.2 Astra；GLM 5.4 因出题排除。
12. 评分冻结 → 揭盲 → 统计 → 采用裁决；任何阶段失败按真实结果登记，不跨阶段强推。

## 6. 边界

- 不改 JX-VISION-02、R2–R5 工作树、Nine-cloud-Yingjie、Canon、生产数据库、生产默认配置、线上部署。
- 不合并 main；不启用文学候选；不删除失败记录；不改统计分母；不提前揭盲。
- 不自动充值、不购买套餐、不提高账户额度。
- 不把同家族审查写成跨家族独立审查；不把 DeepSeek Pro 当客观真值。
- `#129` 仍为 `NOT_ADOPTED`；`#140` 仍 Draft/UNSTABLE，不得声称已修复。
