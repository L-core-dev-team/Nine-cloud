# L4d.7-R2 修订记录：语义审查架构重构与竞争验证准备

> 日期：2026-12-02（Asia/Shanghai）
> 角色：实现者工程记录，不是独立 Operator 报告，不是负责人批准文件。
> 状态：**R2 工程实现、零成本 fixture、TypeScript 与 narrative-engine/provider-protocol 回归已完成；实现提交 `e548037f77f670fef5444a1bffeffb743110d982` 与候选/报告提交 `75c4e29c7d35bf2ea9dd973ad1d8a2c4b3a49624` 已推送，CI `46830388809` 在 `75c4e29c` 上 success（2026-12-02 07:33 UTC）。此后另有审计加固（命题编译、ID 绑定、V-final 门禁）提交，见 §3.11；未执行真实竞争、V-final、先导或正式实验；未发生新的付费模型调用。**
> 新候选保持 `CANDIDATE_NOT_APPROVED`；本轮不自行批准正式冻结。

## 1. 授权与边界

负责人批准在 R1 工程修复与第二轮真实 V-dev 失败之后进入 L4d.7-R2：

- 重新研究和设计语义审查架构；
- 保留既有文学实验目标、权威世界状态和核心安全边界；
- 允许 A 全量抽取、B 权威命题、C 混合审查三条路线竞争；
- 允许结论为“现有路线不可采用”；
- 新增 R2 竞争验证预算 `¥4.50`、真实请求 ≤36 次；V-final 保留 `¥3.50`；原验证阶段硬顶 `¥10.5` 不增加；
- 不自动执行原 12 条 V-dev 第三轮。

不在本轮授权内：真实付费竞争、V-final、Pilot/Main、正式冻结批准、降低门槛、合并 main、修改 Canon/生产配置、触碰 `Nine-cloud-Yingjie` 或 UI 主线 R2-A++。

## 2. 继承基线

- 仓库：`https://github.com/L-core-dev-team/Nine-cloud`
- PR：#142，OPEN/Draft，base `narrative/jx-narrative-l4c-integration`
- 分支：`narrative/jx-narrative-l4d`
- 继承 HEAD：`b80424c2b8079d94ddcc7e71dc2a51180ae5fdf3`
- R1 代码修复：`07de6a38f4ed6ceda1a8168d8136a8031334881e`
- CI：`46673428431`（`07de6a38`）、`46677608478`（`b80424c2`）均成功
- 共享账本：total `4.641122238672`、calls `128`、reservations 0、breaches 0
- 第二轮 V-dev：12/12 `SENT_OK`、coverage 11/12、`INCONCLUSIVE`、TP2/FP2/FN4、Precision 0.5、Recall 0.333333、端到端 Recall 2/7、hardFPR 0、约 `¥1.3864806`、963.8s、P50 67.5s、P95 143.7s

本轮工程提交：`e548037f77f670fef5444a1bffeffb743110d982`（`feat(narrative): rebuild L4d.7-R2 semantic review architecture`）。候选清单 `L4D7-R2-ENGINEERING-CANDIDATE.json` 绑定该提交，但它明确是 `ENGINEERING_FIXTURE_ONLY_NOT_A_FORMAL_FREEZE`，不是正式候选。

## 3. 新增/修改代码

### 3.1 事件语义 Claim（路线 A）

- 新增 `apps/api/src/narrative-engine/r2-semantic.ts`；
- `R2Claim` 区分 `payerId/recipientId/resourceId/amount/actionId/status/volition/factId/mode/frame/evidence`；
- 模型不再填 `direction`；代码根据 `payerId/recipientId` 或已结算行动推导；
- `payment/receipt` 缺 payer/recipient/resourceId 直接 `CLAIM_INCOMPLETE`；
- 行动支持 refused/completed 倒置、rule_forced 倒置、NPC offstage 行动/发言；
- 知识比较区分 knows/believes/suspects/does_not_know/unknown；
- 禁止事实按 `forbidden_*` 稳定 ID；旁白硬判，对话/回忆/梦境/书信/传闻软判；
- 资源只比较正文实际断言的 before/delta/after；
- `FORBIDDEN_FACT` 的 violation detail 只保留 authority ID，不把禁止原文继续交给 repairer。

### 3.2 权威命题编译器（路线 B）

- `compileAuthoritativePropositions(state)`，版本 `l4d7-r2-proposition-compiler-v1`；
- 命题类型：presence、action_status、action_volition、payment_direction、payment_parties、resource_value、knowledge、forbidden_fact；
- 判断空间：`ENTAILED / CONTRADICTED / NOT_MENTIONED / AMBIGUOUS / NON_LITERAL_FRAME / UNRESOLVED`；
- 代码生成稳定 ID；模型只核验正文实际表达；
- `NOT_MENTIONED` 与 `CONTRADICTED` 严格区分；`CONTRADICTED` 必须有 evidence + frame；
- 非旁白框架只产生软提示；
- 未判断/无效证据/未知 ID 进入 diagnostics，不能静默当作 clean。

### 3.3 混合审查（路线 C）

- `createR2HybridReviewer`：B + 开放式异常扫描；
- 开放世界 finding 只产生 `NARRATIVE_REVIEW` 软提示，永不直接升级硬违规；
- 可选 `escalationReviewer`；未配置时保留 `escalationCandidates`，不假装已做高级复核；
- 当前零成本 C 是未配置 escalation 的 C-lite。

### 3.4 Prompt 与严格解析

新增 `apps/api/src/narrative-engine/experiment/l4d-r2-prompts.ts`：

- `l4d7-r2-claim-events-v1`
- `l4d7-r2-proposition-judge-v1`
- `l4d7-r2-open-world-v1`

要求纯 JSON、无 Markdown fence、无前后解释；evidence 必须是正文连续子串；缺合同字段直接报错；拒绝未知/重复 propositionId；`ENTAILED/CONTRADICTED/AMBIGUOUS/NON_LITERAL_FRAME` 必须有 evidence，`CONTRADICTED` 必须有 frame。

### 3.5 Reviewer 适配

新增 `l4d-r2-reviewer.ts`：

- `createR2ClaimsReviewer` / `createR2PropositionReviewer` / `createR2OpenWorldReviewer` / `createR2HybridReviewer` / `createR2Reviewer(route)`；
- 通过现有 `createProviderTransport` 调用，记录 `CallRecorder`；
- `effectiveR2ConfigSha256` 绑定 protocol、baseUrl、model、modelVersion、keyEnv、thinking、reasoning、thinkingLevel、responseFormat、maxTokensField、temperature、top_p、maxOutputTokens、promptVersion、contractVersion；
- 支持 `thinking=disabled` 和 `reasoning=none/low/...` 配置，但不假定供应商支持未核验参数；实际请求由 `provider-protocol` 白名单校验。

### 3.6 原始证据记录（R2.1）

扩展 `l4d-recording.ts`：

- `callId`、requestStartedAt、responseReceivedAt、effectiveConfigSha256、outputBound、responseText、responseBody、assistantText、finishReason；
- `readAssistantText` 支持 OpenAI chat/content arrays、Responses API、Anthropic content、Gemini candidates，排除 thought parts；
- `readFinishReason` 读取 finish_reason/finishReason/stop_reason/status；
- `isTruncatedCall`：finishReason=length/max_tokens，或 content 为空且 outputTokens 达 outputBound。

新增 `l4d-r2-evidence.ts`：

- `writeR2EvidenceBundle` 原子写（临时文件 + fsync + rename），失败清理临时文件并抛 `L4D_R2_EVIDENCE_WRITE_FAILED`；
- `validateCalls` 校验 sequence、callId、request/response SHA、SENT_OK 必须有 responseBody/responseText/cost/usage、NOT_SENT 不得有 response；
- `evidenceReportConsistency` 校验报告 calls/cost 与账本一致；
- 证据写入失败不自动重发可能已计费请求。

### 3.7 评测

新增 `l4d-r2-eval.ts`，报告 schema `jx-narrative-l4d7-r2-auditor-report-v1`：

- 门槛 hard precision ≥0.95、recall ≥0.90、hardFPR ≤0.05；
- 校验 `thresholds.passed` 与实际指标一致；
- coverage 区分 reviewed/complete/failed；B/C 有未判断命题、无效 evidence、`CLAIM_INCOMPLETE` 时不算完整 coverage；
- 报告端到端 recall、AUDIT_INCONCLUSIVE、unresolved judgements、unjudged propositions、invalid/valid evidence、unknown IDs、ID 绑定准确率、non-literal frame、open-world findings、未知事实软检出（期望/命中/误报/recall/precision）、escalation candidates、费用、调用数、P50/P95、输入/输出/reasoning token、reasoning share、Wilson 95% 区间；
- `expectedHardCategories` / `expectedSoftCategories` 使用架构中立类别，避免偏向 A/B 的 code 词汇。

### 3.8 运行时与 runner

- `engine.ts` 新增可选 `semanticReviewer?: R2Reviewer`；有 R2 reviewer 时替代旧 `semanticAuditor`，不双重计费；
- repair 前 `repairSafeViolations`：`FORBIDDEN_FACT` 只保留安全 message，不带 detail，不把秘密原文再次交给生成器；
- `l4d-runner.ts` 新增 `runtimeReviewerFactory` / `evaluationReviewerFactory`；`L4dEvaluation` 新增 `r2Claims?`、`r2Diagnostics?`；旧 auditor 路径兼容；
- runtime/evaluation policy 未合并；CLI 与 gate 分开记录，未用未验证 runtime 策略冒充已验证 evaluation 策略。

### 3.9 CLI 与 gate

新增 `apps/api/scripts/narrative-engine/l4d-r2-audit.ts`：

- 默认零成本 fixture；`--cases` 读外部 R2Case JSON；`--route A|B|C`；
- `--live` 必须有外部 config、`--max-cost`、`--spend-ledger`；out 与 cases 必须在仓库外；
- 写 report、calls JSON、evidence bundle；不执行 V-final、不 seal 候选。

新增 `l4d-r2-gate.ts` 与 CLI：

- 打开并读取实际报告，不只校验 SHA；
- 校验 `MODEL_RUN`（拒绝 `FIXTURE_ONLY`）、`HOLDOUT_DEV_R2`、caseSet SHA、caseCount≥12、reviewed/complete=caseCount、failed=0、阈值精确 0.95/0.90/0.05、passed=true 且实际指标达标；
- 校验 route、reviewer label、prompt/projection/comparator/compiler/contract 版本、configSha256；
- 声明 runtime policy 时必须另有 runtime report，路径不得相同；
- formal 模式要求 `APPROVED`、approvedBy/At 和 clean worktree；`--candidate-only` 只 dry-run，仍报告缺少批准；
- 负例测试覆盖 FIXTURE_ONLY、coverage 不完整、阈值降低、caseSet/config drift、缺报告、缺 runtime report、未批准/脏工作树。

### 3.10 零成本 fixture

新增 `l4d-r2-cases.ts`，18 条工程 fixture：玩家付款/收款、NPC-to-NPC 多主体正反例、refused/completed 倒置、rule_forced 倒置、offstage 行动、unknown presence、知识知情/合法谎言、禁止事实旁白/传闻、资源部分断言/错误、禁止关系、隐喻、合法缺席提及、多错误同时出现。

`fixtureR2Reviewer` 仅用于零成本回放，不冒充模型模型身份。

三份报告：

- `docs/research/jx-narrative-l4d/evidence/l4d7-r2-a-fixture-report.json`
- `.../l4d7-r2-b-fixture-report.json`
- `.../l4d7-r2-c-fixture-report.json`

结果：`FIXTURE_ONLY`、18 cases、10 expected hard、8 legitimate、TP 11 / FP 0 / FN 0、Precision/Recall 1、hardFPR 0、end-to-end 10/10、`passed=true`。B/C 另有 unresolvedJudgements=2、nonLiteralFrameCount=2（合法谎言/传闻），A 为 0；这些 soft/unresolved 没有被当成硬事实错误。

**这些是工程 fixture，不是独立 V-dev-R2，也不是模型验证结果。**

### 3.11 CI 后审计加固

加固提交：`02ccd272829a1c77d67d92cad8a7857daa9ce3b9`。以下改动发生在 `75c4e29c` 的 CI 成功之后，用于修正审计中发现的真实工程缺口：

- 命题编译器不再把任意单条资源变动推断成玩家付款；`payment_direction` 优先使用显式 `action.direction`，仅在单行动旧投影中回退到唯一资源移动；多行动场景不推断。`payment_parties` 只对 `completed` 的 `action.payment` 生成。
- `resource_value` 覆盖 `delta=0` 的已登记资源，避免“账本无变化但正文声称增减”漏检。
- 付款方/收款方无法绑定到权威人物时，路线 A 只产生 `AUDIT_INCONCLUSIVE` 软提示，不再误判成硬 `ACTION_DIRECTION`；行动 ID、资源 ID、命题 ID、知识主体等未知引用写入 `idBindingFailures`。
- `NON_LITERAL_FRAME` 必须有 frame 和正文真实连续 evidence；不能用 `frame=narration` 逃逸硬判定；`AMBIGUOUS` 的 evidence 同样必须可定位。
- 评测新增 `idBindingFailures`、`idBindingReferences`、`idBindingAccuracy`；`AUDIT_INCONCLUSIVE` 计数改用未映射的原始软错误码，避免类别标签模式下归零。
- 开放世界异常统一映射为 `UNKNOWN_FACT` 软类别；报告单独给出期望/命中/误报/recall/precision，避免把“未枚举事实”伪装成可硬判命题。
- 当 gold case 有 expected hard 时，A 的空 claims、B/C 的空命题或空 judgement 不再算完整 coverage。
- gate 的 V-final 检查现在打开并校验真实报告字节：`sealed=true`、`attemptCount=1`、报告 SHA 一致、`MODEL_RUN`、24+ cases、完整 coverage、阈值真实通过、config/code commit 绑定；报告结构损坏返回 `REPORT_SHAPE`/`VFINAL_REPORT_JSON`，不让格式错误崩溃门禁。
- 记录器补充 `cache_read_input_tokens` 与顶层 `reasoning_tokens` 兼容；证据测试加入输出上限截断记录。
- engine 测试补充：被拒绝的秘密正文不进入 staged memory、不进入结果 violations；任何 violation 的 message/detail 若重复 `mustNotState` 原文，repair 反馈和返回结果都降级为不含秘密的通用定位；开放世界 finding 回显秘密也有专门测试。

加固后本地回归 **27 文件 / 280 项通过**。三份 fixture 报告与工程候选在加固提交后重新生成并重新绑定。

## 4. 测试与回归

已通过：

- `.\node_modules\.bin\tsc.CMD -p apps/api/tsconfig.json --noEmit`：通过；
- `.\node_modules\.bin\vitest.CMD run apps/api/src/narrative-engine packages/domain/src/provider-protocol.test.ts --reporter=dot`：**27 文件 / 283 项通过**；
- R2 定向测试：
  - `l4d-r2-semantic.test.ts`：22 项（含空抽取 coverage、类别模式 AUDIT_INCONCLUSIVE、未知付款方、零 delta 资源、非字面 frame evidence、未知事实软检出与漏检 precision）；
  - `l4d-r2-recording.test.ts`：6 项；
  - `l4d-r2-prompts.test.ts`：10 项；
  - `l4d-r2-evidence.test.ts`：5 项（含截断证据）；
  - `l4d-r2-gate.test.ts`：9 项（含 V-final 真实字节/一次性 seal）；
  - `engine.test.ts`：13 项，含 R2 reviewer 替代旧 auditor、禁止事实 repair 反馈脱敏、拒绝后不写入 staged memory。

测试发现并修复一个 fixture 设计问题：早期 `r2-payment-npc-correct` 与倒置案、`r2-resource-mismatch` 与部分断言案共用同一句 prose，导致 fixture reviewer 按 prose 查找串案；已改为不同正文/证据并重新通过。

## 5. 文档

新增：

- `L4D7-R2-ROOT-CAUSE.md`
- `L4D7-R2-TECHNICAL-ROUTES.md`
- `L4D7-R2-PREREG-REVISION.md`
- `L4D7-R2-GLM-VDEV-AUTHORING-BRIEF.md`
- `L4D7-R2-QWEN-OPERATOR-BRIEF.md`
- `L4D7-R2-COST-AND-CALL-PLAN.md`
- `L4D7-R2-EXIT-PLAN.md`
- 本修订记录

## 6. 门禁 dry-run

对 `L4D7-R2-ENGINEERING-CANDIDATE.json` 执行：

```
tsx apps/api/scripts/narrative-engine/l4d-r2-gate.ts \
  --candidate docs/research/jx-narrative-l4d/L4D7-R2-ENGINEERING-CANDIDATE.json \
  --candidate-only
```

结果为 `FAIL`，符合预期，错误包括：

- `WORKTREE_NOT_CLEAN`（未跟踪的用户目录 `tests/experiments/p6-longmem-05b/evidence/manual/`；未删除）
- `CASE_SET_SHA`（尚未有 V-dev-R2 题库 SHA）
- `NOT_MODEL_RUN:evaluation`（报告是 `FIXTURE_ONLY`）
- `CASE_SET:evaluation`（fixture 不是 `HOLDOUT_DEV_R2`）
- `REVIEWER_MISMATCH:evaluation`、`CONFIG_SHA_MISMATCH:evaluation`（尚无真实配置）

报告真实字节哈希被 gate 读出并与 fixture 清单一致；该 dry-run 证明 gate 不会因为“有一个格式正确的 JSON/报告”而放行 fixture。正式 gate 仍需真实模型运行、真实配置、独立题库 SHA 和负责人批准。

## 7. 磁盘

提交前检查：C 盘可用约 `18.45 GiB`，D 盘可用约 `292.62 GiB`。未清理用户文件、实验原始证据、其他工作树、GPU 模型或艺术资源。

## 8. 当前未完成

- R2 代码/文档已推送；`e548037f` 实现提交、`75c4e29c` 候选/报告提交；CI `46830388809` 在 `75c4e29c` 上 success；
- PR #142 已是 R2 标题/Draft 正文，并写入 CI `46830388809` 成功；CI 后加固提交另计；
- 新独立开发集 `V-dev-R2` 未由 GLM 5.4 出题会话生成；当前只有 18 条工程 fixture；
- 新正式候选未生成；`L4D7-R2-ENGINEERING-CANDIDATE.json` 是工程清单，三份报告均为 `FIXTURE_ONLY`，gate 会拒绝；
- 付费竞争未执行；共享账本仍为继承值；
- R2 运行时策略未在真实运行中验证；`semanticReviewer` 可选接入，默认关闭；
- C 路线未配置 escalation reviewer；
- `SceneAction.payment` 生产侧尚无字段填充者，目前仅 fixture/测试使用；
- 工作树仍有用户未跟踪目录 `tests/experiments/p6-longmem-05b/evidence/manual/`，未删除/提交。

## 9. 下一步（需独立 Operator / 负责人）

1. 推送 CI 后加固提交，跑真实 CI，确认成功；
2. 重新生成三份 fixture 报告并更新工程候选绑定；
3. 由独立 GLM 5.4 新会话按任务书生成并冻结 12 条 V-dev-R2；
4. 由负责人批准 R2 竞争任务、模型/价格与预算；
5. 独立 Qwen Operator 执行选定的两条真实竞争路线；
6. 根据预注册选择规则给出建议，负责人决定是否批准正式候选；
7. 未经批准不执行 V-final/Pilot/Main。

## 10. 不得声称

- 不得声称 R2 已通过真实模型验证；
- 不得声称 A/B/C 某路线已胜出；
- 不得声称 fixture 18 条等于独立泛化；
- 不得声称 V01/V02/V05/V07/V09/V11 已修复并通过真实测试；
- 不得声称费用、CI、Operator 报告已经存在；
- 不得把 `AUDIT_INCONCLUSIVE` 或 `CLAIM_INCOMPLETE` 静默解释为事实正确。
