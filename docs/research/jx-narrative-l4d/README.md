# L4d 正式文学实验：入口与当前状态

> 状态：**L4d.6 DeepSeek V4 Pro 同家族 Auditor 替代。** DeepSeek 官方 `deepseek-v4-pro` 已通过真实合成夹具准入（served model 匹配、JSON claims、thinking、费用与余额记录）。Gemini 正式调用停止；不使用代理/VPN/第三方绕过。同家族审查必须绑定非 DeepSeek 独立事实复核，证据等级不得冒充跨家族。正式实验仍为 0/18、0/144，V-dev/V-final 未运行；L4d.6 冻结候选保持 `CANDIDATE_NOT_APPROVED`。
> 本目录不含正式留出题正文、事实核验答案、V-final 正文、API Key、真实付费调用或正式采用结论。

## 先读顺序

1. [L4d.6 交接](L4D6-HANDOFF.md)：当前真实状态、准入证据、未完成项与独立 Operator 入口。
2. [L4d.6 修订记录](L4D6-REVISION-RECORD.md)：Gemini 停止、DeepSeek 替代、96+144 矩阵与门禁变更依据。
3. [预注册方案 v3.3](L4D-PREREGISTRATION.md)：臂、题量、P3、ITT、统计、外推边界、同家族模式与调用矩阵。
4. [成本预算表 v5](L4D-COST-BUDGET.md)：DeepSeek Pro 官方价、已发生费用、阶段预算与调用上限。
5. [独立语义 auditor 验证方案](L4D-AUDITOR-VALIDATION.md)：真实准入结果、同家族限制、门槛不变。
6. [独立事实复核方案](L4D6-INDEPENDENT-FACT-REVIEW.md)：144 场全覆盖、关键风险与随机阴性样本。
7. [运行手册 v4](L4D-RUNBOOK.md)：凭据、DeepSeek Pro 准入、v4 freeze、pilot/正式命令、断点与停机。
8. [正式配置模板 v4](L4D-FORMAL-CONFIG-TEMPLATE.json)、[模型候选](L4D-MODEL-CANDIDATES.json)、[auditor 候选 v5](L4D-AUDITOR-CANDIDATE.json)。
9. [DeepSeek 扩展计划](L4D-DEEPSEEK-EXTENSION-PLAN.md)：E1–E7 独立分批、调用上限与停止条件。
10. [独立出题者接口](L4D-AUTHOR-INTERFACE.md)、[匿名化与评分冻结](L4D-ANONYMITY-AND-FREEZE.md)。
11. [L4d.5 成本表存档](L4D5-COST-BUDGET-v4-ARCHIVE.md)、[L4d.3 工程报告](L4D3-ENGINEERING-REPORT.md)：历史记录，不作为当前依据。

## 当前冻结

- 分支：`narrative/jx-narrative-l4d`（Draft PR #142，stacked 在 `narrative/jx-narrative-l4c-integration` 上，不合并 main）。
- 当前代码提交：以 PR #142 最新 head 为准；L4d.2/L4d.5 旧 head 仅作历史。
- 独立题库：`D:\jx-narrative-l4d-holdout-20261130`（34 文件冻结，24+3 题，8 轨迹/50 场，V-dev 12，V-final 12）。
- 私有运行输入：`D:\jx-narrative-l4d-run-input-20261130`（仓库外）。
- 旧候选：L4d.5 `L4D5-FREEZE-CANDIDATE.json` 锚定 `94a14cd3`，只作历史，不得用于 L4d.6。
- 当前候选：L4d.6 `L4D6-FREEZE-CANDIDATE.json`（仓库外）；`CANDIDATE_NOT_APPROVED`，`approvedBy`/`approvedAt` 为空，不得运行正式实验。
- 跨 journal 预算账本：`D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json`；E4a ¥1.302249、L4d.6 准入 ¥0.8393856 与历史探测均记录在同一账本。
- 正式题面：**已接收并私有适配**；正式主实验：**未发生**。
- #140 仍为 Draft / UNSTABLE / verify 失败，不得声称已修复。
- #129 仍为 `NOT_ADOPTED`，本阶段未复用其私有题面。

## 边界

- 不改 #127、UI、艺术资产、Canon、线上数据库或生产配置。
- 不把原创研究设定写入正式 Canon。
- 不合并 main，不部署。
- 不重复 L3/L4c 已完成研究。
- 在看到正式留出题或实验正文后，不继续调优候选。
