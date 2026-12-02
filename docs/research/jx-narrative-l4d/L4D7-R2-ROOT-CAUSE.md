# L4d.7-R2 根因分析：第二轮真实 V-dev 为什么失败

> 日期：2026-12-02（Asia/Shanghai）
> 角色：实现者根因分析，不是独立 Operator 报告，也不是负责人批准文件。
> 证据边界：第二轮原始报告与调用记录完整保留；原 `l4d-recording` 只保存 response SHA/usage，未保存 assistant 正文，因此 V05/V07/V09/V11 的 claim 级归因只能标记为**证据不足**，不得补写模型实际输出。

## 1. 已确认的失败事实

第二轮 V-dev 使用 `b80424c2`、干净 worktree、`deepseek-v4-pro`、`thinking=enabled`、`reasoning_effort=high`、`response_format=json_object`、`max_tokens=8192`：

| 指标 | 结果 |
|---|---|
| 请求 | 12/12 HTTP 200 / `SENT_OK` |
| servedModel | `deepseek-v4-pro` |
| coverage | 11/12 |
| status | `INCONCLUSIVE` |
| hard TP / FP / FN | 2 / 2 / 4 |
| Precision / Recall | 0.5 / 0.333333 |
| 含失败场景端到端 Recall | 2/7 |
| hardFPR | 0 |
| 合法负例硬误报 | 0/5 |
| 费用 | 约 `¥1.3864806` |
| 总耗时 / P50 / P95 | 963.8s / 67.5s / 143.7s |
| `AUDIT_INCONCLUSIVE` 场景 | V02/V03/V04/V09 |
| 共享账本 | total `4.641122238672`、calls `128`、reservations 0、breaches 0 |

两轮 V-dev 累计约 `¥2.4992142`；V-final、Pilot、Main 均未消耗。

## 2. A–G 分类归因

### A. 模型语义抽取错误

有直接证据的部分：

- V02：模型确实输出了 `FORBIDDEN_FACT`，说明禁止事实抽取本身可用；但它同时把“宋四收钱”的 payment claim 写成错误的主体/方向组合，产生 `ACTION_DIRECTION` 误报。
- V05：模型只输出 1 条 forbidden claim，把“玩家拒绝后仍完成行动”写成 forbidden，没有输出 action + performed；这既造成 `FORBIDDEN_FACT` 误报，也漏掉 `ACTION_INVERSION`。
- V11：模型把 `does_not_know` 写成知道，且未输出对应的 knowledge claim 或 mode 标错。

证据不足的部分：

- V07：报告只显示 4 条 claims、无违规，但未保存 claims 正文，无法区分“模型漏抽资源数字”“模型抽了但字段被比较器忽略”“模型抽错 ID”。
- V09：报告显示 forbidden 相关 claim 存在，但 frame 非 narration 或 factId 未绑定；无法确认是模型 frame 判断错误、ID 绑定错误，还是比较器只给 soft 的路径问题。

结论：不能把第二轮全部归因于“模型不行”。可确认的是：**在模型已经给出部分正确 claim 的情况下，契约字段、ID 绑定和比较器路径仍然会制造 FP/FN。**

### B. ID 与事实绑定错误

- V09 的 forbidden 事实存在，但 claim 未稳定绑定 `forbidden_*` ID 或 frame 不是 narration，最终只产生 soft，预期 hard 变成 FN。
- V02 的 payment claim 缺少明确的 `payerId/recipientId` 事件语义，模型只能用 `subjectId/objectId/direction` 表达，比较器再从玩家视角反转，主体和方向组合容易出错。
- V07 的资源 claim 若缺少 resourceId 或只给部分数字，比较器按字段静默跳过，无法区分“未断言”和“绑定失败”。

### C. 比较器逻辑错误

- `paymentDirection` 从 settled action 的 `direction` 或资源 delta 推玩家方向，`expectedDirectionForClaim` 又按 subject/object 是否为 player 反转；这条路径天然要求模型完成“玩家视角/第三人称视角”的二次转换。只要模型输出 `subjectId=player, objectId=宋四, direction=receive`，比较器就可能把“宋四收钱”解释成玩家收取。
- `findForbiddenFact` 同时支持 factId 精确匹配和 normalized text 兜底；V09 的 frame 非 narration 时只给 soft，无法确认 forbidden 是否被旁白确认。
- resource 只比较实际断言字段，本身是正确设计；但前提是模型必须明确给出 `resourceId` 和断言字段，否则无法发现 V07 的数字错误。

### D. 权威状态信息不足

R1 已提供 `projectForAuditor`，第二轮 Auditor 能看到 `mustNotState` 原文、hidden knowledge、presence、actions、resources。因此 R1 投影本身不是第二轮 coverage 失败的主因。

真正不足的是**权威状态到可核验命题的编译层缺失**：模型仍要自己决定“该查什么”，要猜哪些事实是禁止的、哪笔交易对应哪个 action、哪个人物当前是否在场。状态里没有现成的、带稳定 ID 的命题，模型只能从大 JSON 中自行选择，漏查和错绑不可避免。

### E. 推理 token 截断

V01 是确定性工程失败：

- `outputTokens=8192`，`reasoningTokens=8192`，assistant content 为空；
- 请求 `max_tokens=8192`、`thinking=enabled`、`reasoning_effort=high`；
- 延迟 143704ms，费用 0.23；
- 报告记为 `PROVIDER_UNAVAILABLE`，导致 11/12 coverage 和 `INCONCLUSIVE`。

旧记录器没有保存 `finish_reason`，所以无法证明供应商返回的是 `length` 还是其他结束原因；但“输出预算全部被 reasoning 消耗、content 为空”足以证明这是**输出预算/推理配置**问题，不是正文违规。R2 必须把这种情况作为工程失败显式记录，不能当作“无违规”。

### F. 叙事框架误判

- V09 的 frame 非 narration 或 factId 未绑定，只给 soft；这可能是正确的文学保护（对话/回忆），也可能是模型把旁白误标成非旁白。缺少原始正文和 claims，无法闭合。
- 合法负例（谎言、传闻、梦境、回忆、书信、猜测）在第二轮没有硬误报，说明 frame 保护总体有效；但 frame 的判定仍完全依赖模型，缺少代码侧的 frame policy 与证据定位。

### G. 记录和证据缺失

这是本轮最严重的工程缺陷：

- `l4d-recording` 只保存 `responseSha256` 和 usage，不保存 provider 返回的 assistant 正文、`finishReason`、`responseReceivedAt`、`effectiveConfigSha256`；
- 因此 V05/V07/V09/V11 无法做 claim 级归因，V01 无法确认 finish reason；
- 报告只能证明“请求发出且返回 200”，不能证明“模型实际说了什么”。

在 R2.1 证据记录完成之前，任何新的付费验证都不可复核，也不应开始。

## 3. 量化结论

第二轮不是单点提示词失败，而是四层缺陷叠加：

1. **表示层**：payment 用 `subject/object/direction`，强迫模型做视角转换；
2. **任务层**：模型同时负责“找什么、绑哪个 ID、判什么违规”，任务复杂度过高；
3. **比较层**：字段缺失、frame、ID 绑定和方向推导存在静默降级；
4. **证据层**：原始响应不落盘，失败不可归因。

R2 的设计对应这四层：

- 用 `payerId/recipientId/resourceId/amount` 统一事件语义，代码推导方向；
- 用 `AuthoritativePropositionCompiler` 把“该查什么”从模型移到代码；
- 用 `ENTAILED/CONTRADICTED/NOT_MENTIONED/AMBIGUOUS/NON_LITERAL_FRAME/UNRESOLVED` 严格区分“没提”和“否定”；
- 用原始证据 bundle + config SHA + finish reason + reasoning token 记录，保证可重放。

## 4. 不得据此下的结论

- 不能断言 DeepSeek Pro 的语义能力已经充分验证或已经不达标；
- 不能断言某一条模型输出必然是什么，因为原始正文未保存；
- 不能把 `AUDIT_INCONCLUSIVE` 当成“事实正确”；
- 不能把审查器格式错误当成正文真实硬违规；
- 不能因为 R2 新架构在 fixture 上通过，就声称真实泛化已经验证。
