# L4d 正式文学实验：入口与当前状态

> 状态：**工程与预注册完成，零成本演练通过；等待独立新题面与正式付费授权。**
> 本目录不含正式留出题正文、API Key、真实付费调用或正式采用结论。

## 先读顺序

1. [L4d.0 准入审计](L4D.0-ADMISSION-AUDIT.md)：当前候选是否真的能跑 A/B/C，哪些是复用、哪些已适配。
2. [预注册方案](L4D-PREREGISTRATION.md)：臂、题量、指标、门槛、统计与停止规则。
3. [独立语义 auditor 验证方案](L4D-AUDITOR-VALIDATION.md)：冻结验证集、precision/recall/F1、误报与真实样本。
4. [独立出题者接口](L4D-AUTHOR-INTERFACE.md)：题面格式、独立性声明、交付与哈希。
5. [成本预算表](L4D-COST-BUDGET.md)：公式、pilot 校准、主实验上限与授权闸门。
6. [匿名化与评分冻结](L4D-ANONYMITY-AND-FREEZE.md)：匿名包、映射分离、冻结、揭盲。
7. [运行手册](L4D-RUNBOOK.md)：零成本演练与正式运行的命令、断点、停机。
8. [零成本演练证据](L4D-REHEARSAL-EVIDENCE.md)：本轮实际跑出的摘要、匿名包、auditor 夹具结果；完整 journal 与映射在仓库外。
9. [工程冻结清单](L4D-ENGINEERING-FREEZE.json)：候选代码/文档 SHA、哈希、已验证命令与外部依赖缺口。

## 当前冻结

- 接任代码：`43e361927e7d33f4f07999b71ed4cd7235835b89`
- 接任完整 head：`164b64800a6d97fbec44dd0bfc8dc0f1b4c500c2`
- L4d 分支：`narrative/jx-narrative-l4d`（从 #141 head 拉出，独立 Draft PR，stacked 在 `narrative/jx-narrative-l4c-integration` 上，不合并 main）
- L4d 候选 SHA：见 `L4D-ENGINEERING-FREEZE.json` 与 PR 描述
- 正式题面：**未提供**；正式付费：**未授权**
- #140 仍为 Draft / UNSTABLE / verify 失败，不得声称已修复
- #129 仍为 `NOT_ADOPTED`，本阶段未复用其私有题面

## 边界

- 不改 #127、UI、艺术资产、Canon、线上数据库或生产配置。
- 不把原创研究设定写入正式 Canon。
- 不合并 main，不部署。
- 不重复 L3/L4c 已完成研究。
- 在看到正式留出题或实验正文后，不继续调优候选。
