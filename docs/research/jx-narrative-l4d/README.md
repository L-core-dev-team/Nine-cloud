# L4d 正式文学实验：入口与当前状态

> 状态：**L4d.7-R1 语义审查管线根因修复。** 第一轮 V-dev 失败（TP0/FP1/FN7，约 ¥1.1127）已保留；本轮建立独立 `projectForAuditor`、严格 Claim 契约与确定性比较器，统一 V-dev/V-final、B/C 运行时、A/B/C 正式评测三条路径。正式实验仍为 0/18、0/144；新候选保持 `CANDIDATE_NOT_APPROVED`，未运行第二轮 V-dev/V-final。
> 本目录不含正式留出题正文、事实核验答案、V-final 正文、API Key、真实付费调用或正式采用结论。

## 先读顺序

1. [L4d.7-R1 修订记录](L4D7-R1-REVISION-RECORD.md)：第一轮失败证据、根因、修复与验证结果。
2. [L4d.7-R1 三条路径证明](L4D7-R1-THREE-PATH-PROOF.md)：V-dev/V-final、运行时、正式评测的统一契约。
3. [L4d.7-R1 Auditor 契约](L4D7-R1-AUDITOR-CONTRACT.md)：投影允许/禁止字段、Claim 必填、比较器与 binding。
4. [L4d.7-R1 独立 Operator 任务书](L4D7-R1-OPERATOR-PROMPT.md)：剩余 V-dev、重新冻结、V-final 与批准顺序。
5. [L4d.7-R1 旧冻结失效说明](L4D7-R1-FREEZE-INVALIDATION.md)：旧 L4d.6 文件只能作历史。
6. [L4d.6 交接](L4D6-HANDOFF.md)（历史化）与 [L4d.6 修订记录](L4D6-REVISION-RECORD.md)（历史化）。
7. [预注册方案 v3.3](L4D-PREREGISTRATION.md)：臂、题量、P3、ITT、统计、外推边界、同家族模式与调用矩阵；本轮不修改门槛。
8. [成本预算表 v5](L4D-COST-BUDGET.md)、[独立语义 auditor 验证方案](L4D-AUDITOR-VALIDATION.md)。
9. [运行手册 v4](L4D-RUNBOOK.md)、[正式配置模板 v4](L4D-FORMAL-CONFIG-TEMPLATE.json)、[auditor 候选 v5](L4D-AUDITOR-CANDIDATE.json)。
10. [独立事实复核方案](L4D6-INDEPENDENT-FACT-REVIEW.md)、[DeepSeek 扩展计划](L4D-DEEPSEEK-EXTENSION-PLAN.md)、[独立出题者接口](L4D-AUTHOR-INTERFACE.md)。
11. [L4d.5 成本表存档](L4D5-COST-BUDGET-v4-ARCHIVE.md)、[L4d.3 工程报告](L4D3-ENGINEERING-REPORT.md)：历史记录，不作为当前依据。

## 当前冻结

- 分支：`narrative/jx-narrative-l4d`（Draft PR #142，stacked 在 `narrative/jx-narrative-l4c-integration` 上，不合并 main）。
- 当前代码提交：以 PR #142 最新 head 为准；L4d.6 `6edc3261` 只作历史。
- 独立题库：`D:\jx-narrative-l4d-holdout-20261130`（34 文件冻结，24+3 题，8 轨迹/50 场，V-dev 12，V-final 12）。
- 私有运行输入：`D:\jx-narrative-l4d-run-input-20261130`（仓库外）。
- 旧候选：L4d.6 `L4D6-FREEZE-CANDIDATE.json` SHA `4be1488a...` 已失效；L4d.5 更早候选只作历史。
- 旧正式冻结：`D:\jx-l4d-private\freeze\L4D6-FREEZE-FORMAL-24.json` SHA `9781e5e5...` 已失效，不得用于新代码。
- 新验证候选：`L4D7-R1-VALIDATION-CANDIDATE.json`，状态 `VALIDATION_CANDIDATE_NOT_RUN`；不是正式冻结。
- 跨 journal 预算账本：`D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json`；第一轮 V-dev 后 total `3.254641638672`、calls `116`。
- 正式题面：**已接收并私有适配**；正式主实验：**未发生**。
- #140 仍为 Draft / UNSTABLE / verify 失败，不得声称已修复。
- #129 仍为 `NOT_ADOPTED`，本阶段未复用其私有题面。

## 边界

- 不改 #127、UI、艺术资产、Canon、线上数据库或生产配置。
- 不把原创研究设定写入正式 Canon。
- 不合并 main，不部署。
- 不重复 L3/L4c 已完成研究。
- 在看到正式留出题或实验正文后，不继续调优候选。
