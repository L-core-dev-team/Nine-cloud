# L4d 正式文学实验：入口与当前状态

> 状态：**L4d.3 真实准入与跨 journal 预算修复。** OpenAI `gpt-6-luna` 与 DeepSeek `deepseek-flash` 已通过真实合成探测；Gemini `gemini-3.1-flash-lite` 凭据返回 401，正式 auditor 链阻塞。等待可用 Gemini 凭据、新候选冻结与独立运行者。
> 本目录不含正式留出题正文、事实核验答案、V-final 正文、API Key、真实付费调用或正式采用结论。

## 先读顺序

1. [L4d.3 交接](L4D3-HANDOFF.md)：当前状态、凭据入口、下一步命令与停止点。
2. [L4d.3 工程报告](L4D3-ENGINEERING-REPORT.md)：模型替换、provider 预算、门禁、负例、未完成项；[工程冻结快照](L4D3-ENGINEERING-FREEZE.json)记录当前 commit 与文件哈希。
3. [预注册方案 v3](L4D-PREREGISTRATION.md)：臂、题量、P3、ITT、统计、外推边界。
4. [预注册修订记录](L4D-PREREGISTRATION-REVISION.md)：v1→v2→v3 原因与旧 SHA；[v2 原文存档](L4D-PREREGISTRATION-V2-ARCHIVE.md)。
5. [成本预算表 v3](L4D-COST-BUDGET.md)：分供应商预算、最低/最坏费用、可行规模、降级方案。
6. [DeepSeek 扩展计划](L4D-DEEPSEEK-EXTENSION-PLAN.md)：E1–E7 独立分批、调用上限与停止条件。
7. [独立语义 auditor 验证方案](L4D-AUDITOR-VALIDATION.md)：内置夹具与独立 V-dev/V-final。
8. [独立出题者接口](L4D-AUTHOR-INTERFACE.md)：题面格式、独立性声明、交付与哈希。
9. [匿名化与评分冻结](L4D-ANONYMITY-AND-FREEZE.md)：匿名包、映射分离、冻结、揭盲。
10. [运行手册 v3](L4D-RUNBOOK.md)：凭据、准入、v3 freeze、pilot/正式命令、断点与停机。
11. [正式配置模板 v3](L4D-FORMAL-CONFIG-TEMPLATE.json)、[模型候选](L4D-MODEL-CANDIDATES.json)、[auditor 候选](L4D-AUDITOR-CANDIDATE.json)。
12. [L4d.2 双侧接续报告](L4D2-INTEGRATION-REPORT.md) 与 [准入审计](L4D2-ADMISSION-AUDIT.md)：历史基线；旧 head/freeze 不适用于 L4d.3。

## 当前冻结

- 分支：`narrative/jx-narrative-l4d`（Draft PR #142，stacked 在 `narrative/jx-narrative-l4c-integration` 上，不合并 main）。
- 当前代码提交：以 PR #142 最新 head 为准；L4d.2 旧 head 仅作历史。
- 独立题库：`D:\jx-narrative-l4d-holdout-20261130`（34 文件冻结，24+3 题，8 轨迹/50 场，V-dev 12，V-final 12）。
- 私有运行输入：`D:\jx-narrative-l4d-run-input-20261130`（仓库外）。
- 旧 v2 冻结候选：`c8a3059c...`，只适用于旧 head，**不能**用于 L4d.3。
- 新 v3 冻结候选：旧 `36866b...` 锚定 `4c53276c`，已因跨 journal 账本修改 runner source 而失效；必须在新的最终 PR head 上重建，SHA/字节数写入仓库外 `L4D3-FREEZE-CANDIDATE-HANDOFF.md`。
- 跨 journal 预算账本：`D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json`；两次真实合成探测费用已记入。
- 正式题面：**已接收并私有适配**；正式主实验：**未发生**。
- #140 仍为 Draft / UNSTABLE / verify 失败，不得声称已修复。
- #129 仍为 `NOT_ADOPTED`，本阶段未复用其私有题面。

## 边界

- 不改 #127、UI、艺术资产、Canon、线上数据库或生产配置。
- 不把原创研究设定写入正式 Canon。
- 不合并 main，不部署。
- 不重复 L3/L4c 已完成研究。
- 在看到正式留出题或实验正文后，不继续调优候选。
