# L4d 正式文学实验：入口与当前状态

> 状态：**L4d.2 双侧成果已接续；独立题库 24+3 与 8×50 已无损适配；T1–T6 门禁已修复并跑负例；等待真实 API 凭据、预算授权、独立运行者/批准者。**
> 本目录不含正式留出题正文、事实核验答案、V-final 正文、API Key、真实付费调用或正式采用结论。

## 先读顺序

1. [L4d.2 双侧接续报告](L4D2-INTEGRATION-REPORT.md)：本轮交付、路径、哈希、演练与停止点。
2. [L4d.2 准入审计](L4D2-ADMISSION-AUDIT.md)：T1–T6 逐项核验、修复、负例与残余风险。
3. [预注册方案 v2](L4D-PREREGISTRATION.md)：臂、题量、P3、ITT、统计与停止规则。
4. [预注册修订记录](L4D-PREREGISTRATION-REVISION.md)：v1→v2 原因与旧 SHA。
5. [独立语义 auditor 验证方案](L4D-AUDITOR-VALIDATION.md)：内置夹具与独立 V-dev/V-final。
6. [独立出题者接口](L4D-AUTHOR-INTERFACE.md)：题面格式、独立性声明、交付与哈希。
7. [成本预算表](L4D-COST-BUDGET.md)：18 场先导、144 正式、50 场轨迹、80+ 的估算与授权阶梯。
8. [匿名化与评分冻结](L4D-ANONYMITY-AND-FREEZE.md)：匿名包、映射分离、冻结、揭盲。
9. [运行手册](L4D-RUNBOOK.md)：v2 freeze、外部 V 集、pilot/正式命令、断点与停机。
10. [零成本演练证据](L4D-REHEARSAL-EVIDENCE.md)：既有摘要；本轮 CLI 证据见接续报告。
11. [正式配置模板](L4D-FORMAL-CONFIG-TEMPLATE.json)、[模型候选](L4D-MODEL-CANDIDATES.json)、[auditor 候选](L4D-AUDITOR-CANDIDATE.json)。
12. [工程冻结清单](L4D-ENGINEERING-FREEZE.json)：v1 工程冻结；L4d.2 新代码与文档见 PR #142 新提交。

## 当前冻结

- 接续前 PR #142 head：`5d7b6ea6e9370f2604a723d36250dcefaa1f7657`
- L4d 代码提交：`ca103685b95bbd183c2fa700349e46820e9c25c5`
- L4d 文档提交：`c1dab6e1cc6b7614e6d64444275ebea658fb195b`
- L4d 分支：`narrative/jx-narrative-l4d`（Draft PR #142，stacked 在 `narrative/jx-narrative-l4c-integration` 上，不合并 main）
- 独立题库：`D:\jx-narrative-l4d-holdout-20261130`（34 文件冻结，24+3 题，8 轨迹/50 场，V-dev 12，V-final 12）
- 私有运行输入：`D:\jx-narrative-l4d-run-input-20261130`（仓库外）
- 正式题面：**已接收并私有适配**；正式付费：**未授权**
- #140 仍为 Draft / UNSTABLE / verify 失败，不得声称已修复
- #129 仍为 `NOT_ADOPTED`，本阶段未复用其私有题面

## 边界

- 不改 #127、UI、艺术资产、Canon、线上数据库或生产配置。
- 不把原创研究设定写入正式 Canon。
- 不合并 main，不部署。
- 不重复 L3/L4c 已完成研究。
- 在看到正式留出题或实验正文后，不继续调优候选。
