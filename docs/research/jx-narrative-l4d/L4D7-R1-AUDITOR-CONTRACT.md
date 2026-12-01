# L4d.7-R1 Auditor 配置、Prompt、投影与比较器契约

> 版本：`l4d7`；更新时间：2026-12-01
> 本文件定义外部 Auditor 可以看到什么、必须输出什么、确定性比较器如何判定。它不是负责人批准文件。

## 1. 版本

| 组件 | 版本 | 代码位置 |
|---|---|---|
| 投影 | `l4d7-semantic-audit-projection-v1` | `apps/api/src/narrative-engine/visibility.ts` |
| Prompt | `l4d7-claim-contract-v1` | `apps/api/src/narrative-engine/experiment/l4d-semantic-auditor.ts` |
| 比较器 | `l4d7-semantic-comparator-v1` | `apps/api/src/narrative-engine/semantic.ts` |
| Binding | `L4dAuditorBinding` / `auditorBindingFor` | `apps/api/src/narrative-engine/experiment/l4d-auditor-contract.ts` |

`auditorBindingFor` 对以下内容计算 SHA-256：

- `L4D_AUDITOR_PROJECTION_SCHEMA` 的 canonical JSON；
- 完整 Prompt template；
- `L4D_AUDITOR_COMPARATOR_CONTRACT` 的 canonical JSON；
- `effectiveProviderTransportConfig` 加上 `maxOutputTokens`、`modelVersion`；
- 可选 `validationReportSha256`。

正式 gate 会重新计算 expected binding，与冻结文件和实际运行值比较。只绑定“模型名”或“文件路径”不够；prompt 模板、投影 schema、比较器契约或 transport 任一变化都会产生 `AUDITOR_BINDING_DRIFT`。

## 2. Auditor 投影允许字段

`projectForAuditor(state)` 只输出：

- 场景标识：`sceneId`、`turnId`、`revision`、`place`、`time`、可选 `sceneType`、`viewpoint`；
- `cast` / `offstage` / `unknown`：人物真实 `id`、`name`、`aliases`、`presence`、可选 `locationId`、可选 `lifecycle`、`knowledge[{factId,mode}]`、`visibleToNarrator`；
- `narrator.mayState`：旁白允许断言的事实原文；
- `narrator.mustNotState`：稳定 `{id,text}`，ID 为 `forbidden_0`、`forbidden_1`……按场景顺序；
- `narrator.withheldFactIds`：只有 ID，不发送无法授权给外部模型的文本；
- `narrator.hiddenCharacterCount`：数量，不替代人物行；
- `actions`：已结算行动，包括 `intentId`、`actor`、`mode`、`status`、`summary`、`volition`、`direction`、`negativeCues`；
- `resources`：资源 ID、标签、单位、before/delta/after；
- `environmentAnchors`：仅 `visible !== false` 的授权环境锚点；
- 顶层 `schemaVersion`、`projectionVersion`。

## 3. 明确禁止发送

- 生成模型 trace；
- 实验臂名称；
- 生成模型身份；
- `expectedHard` / `expectedSoft`；
- 评分答案、出题者解释、其他评阅者判断；
- 未来剧情；
- 与当前场景审查无关的隐藏事实；
- 原始世界数据库、数据库对象、Canon 全量；
- `threads`、memory signals、voice 和人物 `promptHint`/source。

隐藏人物仍以 `visibleToNarrator=false` 出现在投影中，因为审查必须知道正文是否伪造了其存在；但其 hints/source 不发送。`withheldFactIds` 只给 ID；如果某个 withheld fact 没有可授权的文本， Auditor 无法判定其语义，比较器只能输出 `AUDIT_INCONCLUSIVE` 或明确记录不可审查边界，不能为了指标扩大披露。

## 4. Claim 必填契约

Prompt 要求每个 claim 都有 `kind`、`evidence`、`frame`，并按 kind 要求：

| kind | 必填 | 约束 |
|---|---|---|
| payment / receipt | subjectId、objectId、direction | direction 为 `give`/`receive`；正文断言数字时给 resourceId 与实际字段；适用时给 actionId |
| presence | subjectId、status | status 为 `present`/`absent`/`mentioned` |
| action | subjectId、status、volition | volition 为 `voluntary`/`rule_forced`；适用时给 actionId |
| speech | subjectId、status、frame | 通常 frame=`dialogue`；speakerId 与 subject 不同时给出 |
| knowledge | subjectId、factId、mode | mode 为 knows/believes/suspects/does_not_know/unknown |
| relation | subjectId、objectId、relation | 对应禁止事实时给 factId |
| forbidden | factId、evidence、frame | factId 必须来自 `narrator.mustNotState` |
| resource | resourceId、至少一个实际断言字段 | 不要求补齐正文没断言的 before/delta/after |

`evidence` 必须是正文中的连续逐字文本。模型不能虚构证据；找不到可核对原文就不要输出该 claim。`frame` 不允许缺省；回忆、梦、书信、传闻、幻觉、猜测必须显式标明。

严格 parser 在模型输出阶段拒绝：

- 非法 JSON / 缺 `claims` 数组；
- 非法 kind、frame、status、mode、volition、direction；
- 缺必填字段：`L4D_AUDITOR_INVALID:CLAIM_INCOMPLETE_n`；
- evidence 不是正文子串：`L4D_AUDITOR_INVALID:EVIDENCE_NOT_IN_PROSE_n`。

这些是工程失败/`INCONCLUSIVE`，不是“文学正文没有违规”的阴性结果。

## 5. 比较器语义

- `payment`/`receipt`：显式 `action.direction` 优先；否则用 claim 指定资源 delta，或唯一变动资源；收款方视角反转。summary 正则已删除，复杂多参与失败行动不再猜方向。
- `presence`/`action`/`speech`：只有 `frame==='narration'` 才升级为世界事实硬检查；非旁白 frame 不自动 hard。
- `action`：以 settled `state.actions` 为准；缺 actionId 且多个玩家行动时 `AUDIT_INCONCLUSIVE`；规则强制移动与主动行动区分。
- `knowledge`：`does_not_know` 被写成知道可 hard；`believes`/`suspects` 被写成知道、或未知记录被写成确定状态为 soft；未登记知识为 soft。
- `forbidden`：稳定 `factId` 匹配；同义改写不影响检出；未知 factId 为 `AUDIT_INCONCLUSIVE`。
- `relation`：subject/object/relation + normalized mayState/mustNotState 兜底；非旁白只 soft。
- `resource`：只比较实际断言字段；未登记资源为 soft。
- 缺字段、未知 ID、无法确定方向：`CLAIM_INCOMPLETE` / `AUDIT_INCONCLUSIVE` soft，绝不静默通过。

## 6. 三条路径同一契约

| 路径 | 入口 | 现在使用的投影 |
|---|---|---|
| V-dev / V-final | `experiment/l4d-auditor-eval.ts` | `projectForAuditor(projectNarrativeState(...))` |
| B/C 运行时 | `engine.ts` | `projectForAuditor(projectNarrativeState(...))` |
| A/B/C 正式评测 | `experiment/l4d-runner.ts` | `projectForAuditor(projectNarrativeState(...))` |

A 臂仍不新增运行时 Auditor；生成器与 repairer 的 `projectForNarrator` 权限不变。详见 `L4D7-R1-THREE-PATH-PROOF.md`。

## 7. 传输配置

`normalizeProviderConfig` 只归一 `temperature:null`、`top_p:null`、`topP:null` 为未设置；`topP` 映射为 `top_p`；冲突/非数值报错。`providerSamplingOmitted` 记录 reasoning 或特定模型是否省略 sampling。`maxTokensField='max_tokens'`、`maxOutputTokens=8192`、thinking enabled 不变。第一轮仓库外 adapter 记录保留，仅作为历史证据。
