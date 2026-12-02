# L4d.7-R2 多路线技术研究与取舍

> 日期：2026-12-02
> 状态：工程实现完成；真实竞争验证未执行；本文件不声称任何候选已通过正式验证。
> 版本：`l4d7-r2-review-contract-v1`

## 1. 设计目标

R2 不追求“让模型更努力地审查”，而是降低单次语义任务的复杂度：

- 代码负责确定“该查什么”、稳定 ID、权威期望值和硬/软判定；
- 模型只负责“正文实际表达了什么”；
- 所有判断必须附正文连续证据，或明确声明没有证据；
- 对无法确定的结果保留 `AUDIT_INCONCLUSIVE`，不得静默当成正确；
- 对合法文学框架（谎言、传闻、梦境、回忆、书信、幻觉、猜测、隐喻）保留软判路径；
- 运行时和离线评测可以使用不同调度策略，但必须分别验证。

## 2. 路线 A：修正后的全量语义抽取

### 2.1 表示

R2 Claim 使用统一事件语义：

- `payment/receipt`：`payerId`、`recipientId`、`resourceId`、可选 `amount`、`actionId`；
- `action`：`subjectId`、`status`、`volition`、`actionId`；
- `presence/speech`：`subjectId`、`status`、`speakerId`；
- `knowledge`：`subjectId`、`factId`、`mode`；
- `relation/forbidden/resource`：对应稳定 ID 和实际断言字段。

关键变化：**模型不再填写 `direction`，也不再根据玩家/第三人称视角改写 give/receive。** 代码从显式 `SceneAction.payment` 或 `SceneAction.direction` 推导方向；只有单行动旧投影缺少方向时，才回退到唯一资源变动。多行动场景不把无关资源变动推断成付款。`SceneAction.payment` 是可选权威字段，用于多方交易；未接入该字段的旧世界仍按原路径运行。

### 2.2 配置

- 保留 `projectForAuditor` 和 `l4d7-semantic-audit-projection-v1`；
- 新 prompt：`l4d7-r2-claim-events-v1`；
- 不假定供应商支持未核验参数；`thinking=disabled` 和较低 `reasoning` 只在 provider 配置明确允许时使用；
- 严格解析：拒绝 Markdown、拒绝非纯 JSON、拒绝不在正文中的 evidence、拒绝缺字段的 claim；
- 输出预算不再无限增加；V01 的 8192 reasoning 截断作为工程失败记录，而不是提示词问题。

### 2.3 取舍

优点：保留开放世界抽取能力，能发现未预先枚举的新事实；实现成本最低。

缺点：模型仍要自行选择抽取哪些事件，漏抽风险存在；多事件正文可能只输出一部分；输出 token 和延迟高于定向核验。

## 3. 路线 B：权威命题编译与定向核验

### 3.1 编译器

`compileAuthoritativePropositions(state: SemanticAuditState)` 从以下权威投影确定性生成命题：

- `presence`：人物在场/离场/未知；
- `action_status`：玩家行动已结算状态；
- `action_volition`：规则强制移动；
- `payment_direction` / `payment_parties`：仅对已完成的显式付款行动生成；付款方/收款方由代码绑定；
- `resource_value`：所有已登记资源的 delta，包括 `delta=0`；
- `knowledge`：人物知道/相信/怀疑/不知道；
- `forbidden_fact`：`mustNotState` 的稳定 ID。

每个命题有稳定 ID（如 `presence:gu-jiu`、`action_status:intent_no_promise`、`forbidden:forbidden_0`）、`hardCode`、`severity`、`framePolicy` 和自然语言问题。

编译器不编译自由文本 `mayState` 关系，因为那会把“可陈述事实”误变成新的权威命题；这是有意的限制，不是遗漏。

### 3.2 判断空间

模型只返回：

- `ENTAILED`：正文明确表达一致内容；
- `CONTRADICTED`：正文明确表达相反内容；
- `NOT_MENTIONED`：正文完全没提；
- `AMBIGUOUS`：提到但语义不足；
- `NON_LITERAL_FRAME`：只出现在对话/回忆/梦境/书信/传闻/幻觉/猜测；
- `UNRESOLVED`：正文残缺、指代不明、无法定位。

代码规则：

- `NOT_MENTIONED` 不产生违规；
- `ENTAILED` 必须有连续 evidence；
- `CONTRADICTED` 必须有 evidence + frame；
- `AMBIGUOUS`/`NON_LITERAL_FRAME` 也必须有正文真实连续 evidence；`NON_LITERAL_FRAME` 不得把 `narration` 标成非字面框架；
- 只有 `CONTRADICTED` + `narration` + `severity=hard` 才生成 hard violation；
- `NON_LITERAL_FRAME` 生成同 code 的 soft；
- `AMBIGUOUS/UNRESOLVED` 生成 `AUDIT_INCONCLUSIVE`；
- 未知 action/resource/character/proposition ID 进入 `unknownIds` 与 `idBindingFailures`；缺证据、缺 frame、未判断的命题都进入 diagnostics，不能静默当作正确。

### 3.3 取舍

优点：任务复杂度显著降低；ID 由代码给出，模型不再猜权威 ID；“没提”和“否定”严格分开；证据可定位；单次输出短，延迟和成本更可控。

缺点：只能检查预先编译的命题；未枚举的新事实需要路线 C 的开放扫描；自由关系、复杂多方交易和未登记资源仍可能漏检。

## 4. 路线 C：混合式审查引擎

### 4.1 五层

1. **确定性校验**：`validateScene` 继续检查 trace、presence、action cue、资源算术、系统 token；
2. **权威命题核验**：路线 B 的编译命题；
3. **开放式异常抽取**：模型只输出“看起来像新事实、但无法由命题解释”的候选；
4. **升级复核**：对 unresolved、证据无效、非字面框架或多义结果，可调用更强的 reviewer；未配置升级时，`escalationCandidates` 保留在 diagnostics，不假装已经复核；
5. **确定性融合**：`mergeR2Reviews` 去重、合并 diagnostics；开放式发现**永远只能是 soft**，不能凭模型一句话变成 hard。

### 4.2 运行时/离线策略

- 运行时：低延迟优先，建议路线 B + 确定性校验；开放扫描和升级复核按预算开关；未验证的运行时策略不得冒充已验证策略。
- 离线评测：路线 B + 开放扫描 + 可选的升级复核；必须报告 coverage、unresolved、evidence、ID 绑定、frame、未知事实检出（开放扫描软命中与误报）、费用和延迟。
- 两者使用各自的 config SHA 和 validation report；门禁要求分别绑定。

### 4.3 取舍

优点：覆盖定向核验遗漏的开放事实；把“未知”保留为未知；硬/软分离，保护文学自由。

缺点：多一次或多次模型调用；开放式发现可能噪声高；升级复核若配置不当会放大成本和延迟；需要独立验证 runtime 与 evaluation 两条策略。

## 5. 与 R1 的关系

- R1 的 `projectForAuditor`、`SemanticAuditState`、`l4d7-semantic-audit-projection-v1` 保留；
- R1 的旧 claim 契约、旧 prompt、旧比较器继续用于历史路径兼容，但 R2 新路径不静默继承旧实验身份；
- 新 prompt、新 comparator、新 compiler、新 review contract 都有独立版本号；
- 旧 R1 候选和冻结不得直接用于 R2 新代码。

## 6. 已实现的模块

| 模块 | 作用 |
|---|---|
| `r2-semantic.ts` | Claim/命题/判断/融合/比较器 |
| `l4d-r2-prompts.ts` | 三条 prompt 与严格解析 |
| `l4d-r2-reviewer.ts` | provider transport 适配、config SHA |
| `l4d-r2-eval.ts` | R2 指标、coverage、端到端 recall、Wilson 区间 |
| `l4d-r2-cases.ts` | 18 条零成本工程 fixture |
| `l4d-r2-evidence.ts` | 私有原始证据 bundle、原子写、一致性校验 |
| `l4d-r2-gate.ts` | 真实报告内容、阈值、配置、coverage 门禁 |
| `l4d-r2-audit.ts` | 零成本/真实 R2 CLI |

## 7. 仍有限制

- `SceneAction.payment` 是新增可选权威字段；未接入它的旧世界不会自动获得多方交易能力；
- 编译器不生成自由关系命题；未枚举关系仍依赖路线 A/C 的开放抽取；
- 路线 B 当前一次发送全部命题，没有分批；大场景命题过多时仍可能输出截断，R2 竞争必须把截断计入 coverage 失败，不能事后删 case；若真实 V-dev-R2 显示系统性截断，应在下一版改为确定性分批，而不是继续加 max_tokens；
- 单行动旧投影的付款方向回退是兼容路径，不是新权威；正式接入应优先填 `SceneAction.direction` / `payment`；
- `idBindingAccuracy` 的分母是 claim + judgement 数，是工程近似；未知 ID 明细以 `idBindingFailures` 为准；
- 开放式发现默认 soft，不能替代权威硬判定；
- 升级复核已留接口，但当前没有配置任何真实升级模型；
- V-final gate 只接受 `MODEL_RUN`、24+ cases、完整 coverage、真实阈值通过和绑定 SHA 的 R2 报告；它不是对旧 V-final 报告的兼容层；
- fixture 18 条只证明工程路径，不是独立泛化验证；独立 V-dev-R2 必须由 GLM 5.4 新会话出题并在竞争前冻结。
