# L4d 正式文学实验：入口与当前状态

> 状态：**L4d.7-R2 语义审查架构重构与竞争验证准备。** R1 工程修复后第二轮真实 V-dev 仍失败（12/12 SENT_OK、coverage 11/12、`INCONCLUSIVE`、TP2/FP2/FN4、Precision 0.5、Recall 0.333333、约 ¥1.3865），本轮建立统一事件语义、权威命题编译器、混合审查、原始证据 bundle、R2 gate 与新独立开发集方案。**R2 代码/文档已完成工程落盘并推送；CI `46830388809` 在 `75c4e29c` 上 success；真实竞争未执行；未发生新的付费调用；V-final、Pilot、Main 均未消耗。**
> 本目录不含正式留出题正文、事实核验答案、V-final 正文、API Key、真实付费调用或正式采用结论。

## 先读顺序（R2）

1. [L4d.7-R2 修订记录](L4D7-R2-REVISION-RECORD.md)：本轮范围、实现、测试、零成本结果与未完成项。
2. [L4d.7-R2 根因分析](L4D7-R2-ROOT-CAUSE.md)：第二轮 V-dev 的 A–G 分类归因与证据缺口。
3. [L4d.7-R2 多路线技术研究](L4D7-R2-TECHNICAL-ROUTES.md)：A 全量抽取、B 权威命题、C 混合审查的取舍。
4. [L4d.7-R2 预注册修订](L4D7-R2-PREREG-REVISION.md)：V-dev-R2、A/B/C 零成本筛选与两路线竞争、预算、调用、选择规则与退出条件。
5. [GLM 5.4 独立出题任务书](L4D7-R2-GLM-VDEV-AUTHORING-BRIEF.md)、[Qwen 4 Max 独立 Operator 任务书](L4D7-R2-QWEN-OPERATOR-BRIEF.md)。
6. [成本、调用与延迟估计](L4D7-R2-COST-AND-CALL-PLAN.md)、[失败退出方案](L4D7-R2-EXIT-PLAN.md)。
7. [R1 修订记录](L4D7-R1-REVISION-RECORD.md)、[R1 三条路径证明](L4D7-R1-THREE-PATH-PROOF.md)、[R1 Auditor 契约](L4D7-R1-AUDITOR-CONTRACT.md)（历史基线，仍有效但不得替代 R2 契约）。
8. [预注册方案 v3.3](L4D-PREREGISTRATION.md)：原正式实验身份；R2 只做方法学修订，不改原门槛。
9. [成本预算表 v5](L4D-COST-BUDGET.md)、[独立语义 auditor 验证方案](L4D-AUDITOR-VALIDATION.md)。
10. [运行手册 v4](L4D-RUNBOOK.md)、[正式配置模板 v4](L4D-FORMAL-CONFIG-TEMPLATE.json)、[auditor 候选 v5](L4D-AUDITOR-CANDIDATE.json)。
11. [L4d.6 交接](L4D6-HANDOFF.md)（历史化）与 [L4d.5 成本表存档](L4D5-COST-BUDGET-v4-ARCHIVE.md)：历史记录，不作为当前依据。

## 当前基线

- 分支：`narrative/jx-narrative-l4d`（Draft PR #142，stacked 在 `narrative/jx-narrative-l4c-integration` 上，不合并 main）。
- 继承 HEAD：`b80424c2b8079d94ddcc7e71dc2a51180ae5fdf3`；R2 已推送 `75c4e29c`，CI `46830388809` success；CI 后加固提交以分支最新 head 为准。
- 独立题库：`D:\jx-narrative-l4d-holdout-20261130`（旧 V-dev/V-final 冻结；原 V-dev 已用两轮，不做第三轮；V-final 继续封存）。
- 私有运行输入：`D:\jx-narrative-l4d-run-input-20261130`（仓库外）。
- 旧候选：L4d.6 `L4D6-FREEZE-CANDIDATE.json` SHA `4be1488a...` 已失效；L4d.5 更早候选只作历史。
- 旧正式冻结：`D:\jx-l4d-private\freeze\L4D6-FREEZE-FORMAL-24.json` SHA `9781e5e5...` 已失效，不得用于新代码。
- R1 候选：`L4D7-R1-FREEZE-CANDIDATE.json`，SHA `c621974c...`，`CANDIDATE_NOT_APPROVED`，`validationReportSha256=null`；仅供历史交接。
- R2 新候选：尚未生成正式冻结候选；任何新候选保持 `CANDIDATE_NOT_APPROVED`，等待真实 V-dev-R2 与负责人批准。
- 跨 journal 预算账本：`D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json`；第二轮 V-dev 后 total `4.641122238672`、calls `128`。
- 正式题面：**已接收并私有适配**；正式主实验：**未发生**。
- #140 仍为 Draft / UNSTABLE / verify 失败，不得声称已修复。
- #129 仍为 `NOT_ADOPTED`，本阶段未复用其私有题面。

## 边界

- 不改 #127、UI、艺术资产、Canon、线上数据库或生产配置。
- 不改搭档的 `Nine-cloud-Yingjie`，不干扰 UI 主线 R2-A++。
- 不把原创研究设定写入正式 Canon。
- 不合并 main，不部署。
- 不重复 L3/L4c 已完成研究。
- 不将 V-final 用于架构选择或调参。
- 在看到正式留出题或实验正文后，不继续调优候选。
