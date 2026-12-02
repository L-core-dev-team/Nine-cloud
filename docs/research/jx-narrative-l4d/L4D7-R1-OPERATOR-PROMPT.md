# L4d.7-R1 独立 Operator 接任任务书

> 接任对象：独立 Operator（全新会话；不得由实现者或同一会话冒充）
> 代码基线：PR #142 最新 head，分支 `narrative/jx-narrative-l4d`；必须使用候选 `code.commit` 的干净 clone/worktree，不得直接使用实现者的 dirty 工作树
> 当前候选：`CANDIDATE_NOT_APPROVED`；实现者未批准任何正式冻结，也未执行第二轮 V-dev
> 预算：第二轮 V-dev 上限 ¥3.5；V-final 上限 ¥3.5；验证阶段累计硬上限 ¥10.5

## 0. 先读

按顺序阅读：

1. `docs/research/jx-narrative-l4d/L4D7-R1-REVISION-RECORD.md`
2. `docs/research/jx-narrative-l4d/L4D7-R1-AUDITOR-CONTRACT.md`
3. `docs/research/jx-narrative-l4d/L4D7-R1-THREE-PATH-PROOF.md`
4. `docs/research/jx-narrative-l4d/L4D7-R1-FREEZE-INVALIDATION.md`
5. `D:\jx-l4d-private\operator\S2-VDEV-RUN1-FAILURE-ANALYSIS.md`
6. `D:\jx-l4d-private\vdev\auditor-vdev-l4d6-run1.json`、`...-calls.json`、`vdev-run1-projection-gap.json`
7. `D:\jx-l4d-private\freeze\L4D6-AUDITOR-TRANSPORT-ADAPTER-RECORD.json`
8. `D:\jx-l4d-private\operator\L4D6-VBUDGET-AUTHORIZATION-20261201.md`

不得读取 V-final 正文、答案或正式留出题用于调优。V-final 只允许一次性运行和评阅。

## 1. 接任核验（只读）

不要直接在实现者当前的 `D:\Nine-cloud-wt\jx-narrative-l4d` 工作树运行正式实验：该工作树有用户未跟踪目录 `tests/experiments/p6-longmem-05b/evidence/manual/`，`git status --porcelain` 非空。必须从最终候选的 `code.commit` 创建干净 clone/worktree，再执行以下核验：

```powershell
Set-Location '<clean clone of the candidate code.commit>'
git status --porcelain
git rev-parse HEAD
git log -1 --oneline
gh pr view 142 --json number,state,isDraft,headRefOid,baseRefName,statusCheckRollup
```

必须核验：

- 工作树干净；
- HEAD 等于候选 `code.commit`，且等于 PR #142 head；
- PR 仍为 Draft，base 为 `narrative/jx-narrative-l4c-integration`；
- CI 真实结果可读且为该 HEAD 的 success；不得把“已推送”当作 CI 通过；
- `D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json` 无未结算 reservation/breach；
- C/D 盘余量满足已批准的空间预警/停止策略。

若任一项不满足，停止并报告，不开始付费调用。

## 2. 第一轮失败证据

第一轮 V-dev 是真实工程失败，不是可覆盖的临时结果：

- 12/12 `SENT_OK`，`servedModel=deepseek-v4-pro`；
- 全部 JSON 可解析；
- hard TP=0、FP=1、FN=7；Precision=0、Recall=0、hardFPR=0；
- 费用约 `¥1.1127336`，耗时 805.8 秒；
- 共享账本 total `3.254641638672`，calls `116`；
- 第二轮未执行；V-final seal 未消耗；Pilot 0/18；Main 0/144。

不得删除、覆盖、重算第一轮报告/费用/调用记录，不得把修复后的结果追溯计入第一轮，不得恢复其预算。

## 3. 执行顺序（严格）

### 3.1 第二轮 V-dev（最多一次）

使用新代码和 `L4D-AUDITOR-CANDIDATE.json`，只跑 12 条 V-dev：

```powershell
$env:NARRATIVE_KEY_L4D_M2 = '<existing key in the operator environment; never print it>'
.\apps\api\node_modules\.bin\tsx.CMD apps/api/scripts/narrative-engine/l4d-audit.ts `
  --live `
  --config 'docs/research/jx-narrative-l4d/L4D-AUDITOR-CANDIDATE.json' `
  --cases 'D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-dev.json' `
  --subset dev `
  --out 'D:\jx-l4d-private\vdev\auditor-vdev-l4d7-run2.json' `
  --spend-ledger 'D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json' `
  --max-cost 3.5
```

要求：

- 记录真实 token、延迟、费用、servedModel、finish reason、失败调用；
- 报告必须 `status` 不是 `INCONCLUSIVE`，且 `coverage.evaluatedCases = 12`、`failedCases = 0`；
- precision ≥0.95、recall ≥0.90、hardFPR ≤0.05 原门槛不变；
- 12 条样本的统计不确定性必须写明，不能把 12 条的结果冒充大样本精度；
- 若请求失败、JSON 错误、claims 不完整或 coverage 不完整，按工程失败/`INCONCLUSIVE` 报告，不得算普通阴性，也不得自动重跑。

**若第二轮 V-dev 未达到门槛：停止。不执行 V-final，不执行第三轮，不生成正式冻结。**

### 3.2 生成最终冻结候选

若且仅若第二轮 V-dev 达到门槛：

- 以 V-dev 报告 SHA 填入 `auditorBinding.validationReportSha256`；
- 使用干净 HEAD、真实 runner source SHA、prompt template SHA、taskset/V-dev/V-final SHA；
- 文件状态保持 `CANDIDATE_NOT_APPROVED`；
- 不填写 `approvedBy`/`approvedAt`；
- 生成后计算候选文件 SHA，写入私有交接；
- 交负责人刘佑林审阅具体文件、SHA、V-dev 报告、账本。Operator 不得自签。

### 3.3 V-final（一次性，仅负责人批准后）

只有负责人明确批准新冻结文件及 SHA 后，才可运行：

```powershell
.\apps\api\node_modules\.bin\tsx.CMD apps/api/scripts/narrative-engine/l4d-audit.ts `
  --live `
  --config 'docs/research/jx-narrative-l4d/L4D-AUDITOR-CANDIDATE.json' `
  --cases 'D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-final.json' `
  --subset final `
  --sealed `
  --seal-receipt 'D:\jx-l4d-private\freeze\L4D7-R1-VFINAL-SEAL.json' `
  --out 'D:\jx-l4d-private\vfinal\auditor-vfinal-l4d7-once.json' `
  --spend-ledger 'D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json' `
  --max-cost 3.5
```

要求：

- 一次性；seal receipt 已存在即拒绝；
- 不得用 V-final 失败结果调参后重跑；
- 保留原始输出、调用记录、费用、seal receipt；
- 若 V-final 未达门槛或不完整，停止并报告，不进入 Pilot/Main。

### 3.4 之后

V-final 通过、外部事实复核计划落实、正式冻结批准且门禁通过后，才可执行先导 18 场；本轮 Operator 任务书不授权跳过任何一步。Main 144 场仍为 0/144。

## 4. 角色与禁区

- 不修改实现代码、不降低门槛、不删除错误场景或预期标签；
- 不更换 DeepSeek V4 Pro Auditor；
- 不使用 V-final 调参；
- 不执行第三轮 V-dev；
- 不自动充值、不合并 main、不修改 Canon/生产数据库/生产默认配置/线上部署；
- 不触碰搭档的 `Nine-cloud-Yingjie`、UI 线 R2-A++、#129 的 `NOT_ADOPTED` 历史证据；
- 不将私有原图、逐图草稿、API Key、V-final 正文写入公开文档；
- 所有结论附真实证据路径和 SHA。

## 5. 交付物

- 第二轮 V-dev 报告与调用记录；
- 费用与账本增量；
- 若通过：正式冻结候选、候选 SHA、V-dev 报告 SHA、负责人批准记录；
- V-final 一次性报告、seal receipt、费用；
- 失败时：停止报告，明确失败阶段、分母、coverage、费用和未执行项；
- 最终状态必须明确 `CANDIDATE_NOT_APPROVED` / `FROZEN_BEFORE_LIVE` / 失败，不得含糊。
