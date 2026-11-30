# L4d 正式文学实验：入口与当前状态

> 状态：**L4d.5 Hydrogen 准入纠偏与 DeepSeek 独立探索。** OpenAI `gpt-6-luna` 与 DeepSeek `deepseek-flash` 已通过真实合成探测；更正后的 Gemini Key 认证通过，但中国大陆出口返回 HTTP 400 `FAILED_PRECONDITION: User location is not supported for the API use.`。`gemini-4-hydrogen` 价格使原 288 次审查在 ¥5 下不可行；预算缩减未批准。正式实验仍为 0/18、0/144，V-dev/V-final 未运行。
> 本目录不含正式留出题正文、事实核验答案、V-final 正文、API Key、真实付费调用或正式采用结论。

## 先读顺序

1. [L4d.5 探索分层](L4D5-EXPLORATORY-LANES.md)：E1–E7 的正式/探索/阻塞分类，以及 E4a 真实 DeepSeek 批次入口。
2. [L4d.3 交接](L4D3-HANDOFF.md)：历史状态与凭据入口；其中旧 SHA 只作历史，当前候选以仓库外交接为准。
3. [L4d.3 工程报告](L4D3-ENGINEERING-REPORT.md)：模型替换、provider 预算、门禁、负例、未完成项；[工程冻结快照](L4D3-ENGINEERING-FREEZE.json)是旧快照，不能作为 L4d.5 当前候选。
4. [预注册方案 v3.2](L4D-PREREGISTRATION.md)：臂、题量、P3、ITT、统计、外推边界，以及 Hydrogen 审查覆盖待裁决项。
5. [预注册修订记录](L4D-PREREGISTRATION-REVISION.md)：v1→v2→v3 原因与旧 SHA；[v2 原文存档](L4D-PREREGISTRATION-V2-ARCHIVE.md)。
6. [成本预算表 v4](L4D-COST-BUDGET.md)：Hydrogen 真实价格、¥5 可行调用数、原 288 次不可行的计算。
7. [DeepSeek 扩展计划](L4D-DEEPSEEK-EXTENSION-PLAN.md)：E1–E7 独立分批、调用上限与停止条件。
8. [独立语义 auditor 验证方案](L4D-AUDITOR-VALIDATION.md)：内置夹具与独立 V-dev/V-final。
9. [独立出题者接口](L4D-AUTHOR-INTERFACE.md)：题面格式、独立性声明、交付与哈希。
10. [匿名化与评分冻结](L4D-ANONYMITY-AND-FREEZE.md)：匿名包、映射分离、冻结、揭盲。
11. [运行手册 v3.2](L4D-RUNBOOK.md)：凭据、Hydrogen 地区准入、v3 freeze、pilot/正式命令、断点与停机。
12. [正式配置模板 v3](L4D-FORMAL-CONFIG-TEMPLATE.json)、[模型候选](L4D-MODEL-CANDIDATES.json)、[auditor 候选 v4](L4D-AUDITOR-CANDIDATE.json)。
13. [L4d.2 双侧接续报告](L4D2-INTEGRATION-REPORT.md) 与 [准入审计](L4D2-ADMISSION-AUDIT.md)：历史基线；旧 head/freeze 不适用于 L4d.5。

## 当前冻结

- 分支：`narrative/jx-narrative-l4d`（Draft PR #142，stacked 在 `narrative/jx-narrative-l4c-integration` 上，不合并 main）。
- 当前代码提交：以 PR #142 最新 head 为准；L4d.2 旧 head 仅作历史。
- 独立题库：`D:\jx-narrative-l4d-holdout-20261130`（34 文件冻结，24+3 题，8 轨迹/50 场，V-dev 12，V-final 12）。
- 私有运行输入：`D:\jx-narrative-l4d-run-input-20261130`（仓库外）。
- 旧 v3 冻结候选：`36866b...` 锚定 `4c53276c`，已失效；`b2a0aa...` 锚定 `6e0e108c`，也因 L4d.5 的 prompt 契约修复与 Hydrogen 配置更新而失效。不得用于正式实验。
- 当前候选：仓库外 `L4D5-FREEZE-CANDIDATE.json` / `L4D5-FREEZE-CANDIDATE-HANDOFF.md`，SHA `7c56e02dd4eb82cf5320ac715ff71a171b32a14116e79e26b20ca0cef4f2192d`，锚定 `e51dcf24`，状态仍为 `CANDIDATE_NOT_APPROVED`；负责人批准前不得运行正式实验。
- 跨 journal 预算账本：`D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json`；两次真实合成探测费用与 E4a 探索费用（¥1.302249，100 次）均记录在同一账本，E4a 条目标注 `adoptionEligible=false`，不得把探索费用当作正式实验费用。
- 正式题面：**已接收并私有适配**；正式主实验：**未发生**。
- #140 仍为 Draft / UNSTABLE / verify 失败，不得声称已修复。
- #129 仍为 `NOT_ADOPTED`，本阶段未复用其私有题面。

## 边界

- 不改 #127、UI、艺术资产、Canon、线上数据库或生产配置。
- 不把原创研究设定写入正式 Canon。
- 不合并 main，不部署。
- 不重复 L3/L4c 已完成研究。
- 在看到正式留出题或实验正文后，不继续调优候选。
