# L4d.7-R1 修订记录：语义审查管线根因修复

> 更新时间：2026-12-01（Asia/Shanghai）
> 状态：**工程修复完成，代码修复提交 `07de6a38f4ed6ceda1a8168d8136a8031334881e` 已推送，CI run `46673428431` 已成功；未执行第二轮 V-dev、V-final、先导或正式实验；未发生新的付费模型调用。最终冻结候选锚定包含本状态更新的最终提交（以 `git rev-parse HEAD` 为准），候选 SHA 见仓库外私有交接。**
> 角色：本记录由实现者编写，不是独立 Operator，也不是负责人批准文件。新候选必须保持 `CANDIDATE_NOT_APPROVED`。

## 1. 授权与边界

负责人已批准 L4d.7 第一轮 V-dev 暴露的语义审查系统缺陷修复。授权范围仅包括：

- 真实工程缺陷修复；
- 零成本 fixture / mock 验证；
- 重新冻结候选准备；
- 独立 Operator 接任交付。

不在本轮授权内：更换 DeepSeek V4 Pro Auditor、降低原有实验门槛、废弃既有文学系统、重跑 L4c/L4d.6、执行剩余 V-dev/V-final/先导/正式实验、自行签署正式冻结、合并 main、修改 Canon/生产配置。

## 2. 第一轮 V-dev 证据（完整保留，不追溯修改）

第一轮 V-dev 的原始报告、调用记录、投影差异、费用和冻结文件均保留在原路径：

- `D:\jx-l4d-private\operator\S2-VDEV-RUN1-FAILURE-ANALYSIS.md`
- `D:\jx-l4d-private\vdev\auditor-vdev-l4d6-run1.json`
- `D:\jx-l4d-private\vdev\auditor-vdev-l4d6-run1-calls.json`
- `D:\jx-l4d-private\vdev\vdev-run1-projection-gap.json`
- `D:\jx-l4d-private\freeze\L4D6-FREEZE-FORMAL-24.json`
- `D:\jx-l4d-private\freeze\L4D6-AUDITOR-TRANSPORT.json`
- `D:\jx-l4d-private\freeze\L4D6-AUDITOR-TRANSPORT-ADAPTER-RECORD.json`
- `D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json`

事实摘要：

| 项目 | 结果 |
|---|---|
| 请求 | 12/12 `SENT_OK` |
| servedModel | `deepseek-v4-pro` |
| JSON 解析 | 12/12 可解析 |
| hard TP / FP / FN | 0 / 1 / 7 |
| Precision / Recall / hardFPR | 0 / 0 / 0 |
| 费用 | 约 `¥1.1127336` |
| 延迟 | `805.8` 秒 |
| 共享账本 | total `2.141908038672` → `3.254641638672`；calls `104` → `116` |
| reservations / breaches | `0` / `0` |
| 第二轮 V-dev | 未执行 |
| V-final seal | 未消耗 |
| Pilot / Main | `0/18` / `0/144` |

唯一 hard 检出是 V02 的 `UNVERIFIED_RELATION`，而预期为 `FORBIDDEN_FACT`，因此同时计为 FP 和 FN。该结果只说明审查管线存在缺陷，不能据此断言 DeepSeek Pro 的语义审查能力已经充分验证，也不能断言其能力不达标。

## 3. 根因

`projectForNarrator(state)` 是为生成器设计的信息隔离投影，会删除 `mustNotState` 原文、hidden knowledge 和 hidden character，只留下计数。原有三条审查入口却直接使用该投影，导致 Auditor 看不到比较器要求的信息：

- `apps/api/src/narrative-engine/experiment/l4d-auditor-eval.ts:58`（V-dev/V-final）
- `apps/api/src/narrative-engine/engine.ts:286`（B/C 运行时）
- `apps/api/src/narrative-engine/experiment/l4d-runner.ts:1080`（A/B/C 正式评测）

同时，原 `buildAuditorPrompt` 只强制 `kind` 和 `evidence`，其他字段缺失后被比较器静默跳过；确定性比较器又依赖字符串包含、行动 summary 正则和 `isMemoryContext` 字符窗口，造成漏报、误报和无法复核的边界。根因是**投影、Claim 契约和比较器没有形成同一个版本化审查契约**，不是单条题目的标注问题。

## 4. 已落盘的修复

### 4.1 独立 Auditor 投影

- `types.ts` 新增 `SemanticAuditState`、`SemanticAuditCharacter`、`SemanticAuditKnowledge`、`SemanticAuditForbiddenFact`。
- `visibility.ts` 新增 `projectForAuditor`，版本 `l4d7-semantic-audit-projection-v1`。
- 原 `projectForNarrator` 的生成器隔离行为保持不变；隐藏角色、hidden knowledge 仍不会进入生成器投影。
- Auditor 投影包含：`mayState` 原文、`mustNotState` 的稳定 `{id,text}`、`withheldFactIds`、真实人物 ID/别名/presence/lifecycle/locationId、全部 knowledge 的 `{factId,mode}`、settled actions、resources、可见 environmentAnchors、scene/turn/revision/place/time/viewpoint。
- 不包含：生成 trace、实验臂、生成模型身份、expectedHard/expectedSoft、评分答案、出题者解释、其他评阅者判断、未来剧情、threads、memory signals、voice、hints/source。
- hidden character 以 `visibleToNarrator=false` 保留在投影中，因为审查必须判断正文是否伪造了其存在；其 hints/source 不发送。

### 4.2 Claim 契约

- `l4d-semantic-auditor.ts` 的 `SEMANTIC_AUDITOR_PROMPT_VERSION` 为 `l4d7-claim-contract-v1`。
- Prompt 明确每种 kind 的必填字段：
  - payment/receipt：subjectId、objectId、direction、适用 actionId，正文断言资源数字时给 resourceId 和实际断言字段；
  - presence：subjectId、status；
  - action：subjectId、status、volition、适用 actionId；
  - speech：subjectId、status、frame、适用 speakerId；
  - knowledge：subjectId、factId、mode；
  - relation：subjectId、objectId、relation，禁止事实对应时给 factId；
  - forbidden：factId、evidence、frame；
  - resource：resourceId 和实际断言的 before/delta/after 至少一个。
- `frame` 对所有 claim 强制存在，不再默认按旁白处理；`evidence` 必须是正文中的连续逐字文本；已知 ID 必须来自权威投影，未知实体用 `unknown`/`unresolved`。
- `parseClaims(text, prose?)` 对 kind/frame/字段类型/必填字段/正文 evidence 做严格校验；缺 frame 报 `L4D_AUDITOR_INVALID:FRAME_n`，其他缺字段报 `CLAIM_INCOMPLETE`，evidence 不在正文报 `EVIDENCE_NOT_IN_PROSE`。
- `createModelSemanticAuditor` 在构造 prompt 前检查投影版本，运行时不能误用旧投影。

### 4.3 确定性比较器

`semantic.ts` 重写，比较器版本 `l4d7-semantic-comparator-v1`：

- 不再依赖生成 trace 判断玩家行动，改用 settled `state.actions`；`trace` 仅保留调用兼容，不再作为权威依据。
- payment/receipt 优先使用显式 `action.direction`，其次使用已断言资源的 delta；删除 summary 正则推断。收款方视角与原付款方互为反向，不再把同一笔交易的收款描述误判为方向错误。多方或多资源无法唯一确定时输出 soft `AUDIT_INCONCLUSIVE`。
- presence/action/speech 仅在 `frame==='narration'` 时按世界事实审查；quote/memory/dream/letter/rumor/illusion/guess 不再自动升级为 hard。
- action 校验 settled status 与 volition；规则强制移动写成主动行动触发 `ACTION_INVERSION`；未结算为 `rule_forced` 却声称 `rule_forced` 输出 `AUDIT_INCONCLUSIVE`。
- knowledge 支持 knows/believes/suspects/does_not_know/unknown；未登记知识为 soft `UNVERIFIED_KNOWLEDGE`，不默认安全通过；对“不知道却写成知道”仍可 hard。
- forbidden 通过稳定 `factId` 匹配 `narrator.mustNotState`，不再依赖字符串包含；同义改写只要 factId 正确即可检出。未知 factId 输出 `AUDIT_INCONCLUSIVE`。
- relation 使用 subject/object/relation，并以 normalized mayState/mustNotState 文本兜底；frame 非 narration 只给 soft。
- resource 只比较正文实际断言的 before/delta/after 字段，不再要求未断言字段全部匹配；未登记资源仍给 `RESOURCE_MISMATCH` soft。
- 删除 `isMemoryContext` 30/10 字符窗口启发式，frame 由抽取器显式提供。
- 缺少关键字段不再 `continue` 静默跳过，而是 `CLAIM_INCOMPLETE`/`AUDIT_INCONCLUSIVE` soft；严格解析器会在模型输出阶段直接报工程失败。

### 4.4 验证指标与正式门禁

- `l4d-auditor-eval.ts` 输入改为 `projectForAuditor`；请求失败/解析失败行 `evaluated=false`，不计入 TP/FP/FN，报告状态为 `INCONCLUSIVE`。
- `coverage` 记录 evaluated/failed/expectedHard/legitimate 及各自分母；`thresholds.passed` 要求覆盖完整且 precision≥0.95、recall≥0.90、hardFPR≤0.05。
- `l4d-gate.ts` 新增 `auditorBinding`，绑定 projection schema、prompt template、comparator contract、effective transport config 和 validation report SHA。
- `l4d-run.ts` 从 auditor 配置计算 binding；支持 `--auditor-validation-report` 的文件 SHA；`topP` 兼容 `top_p` 和冻结侧 `topP`。
- `l4d-audit.ts` 在报告和 V-final seal receipt 中写入 Auditor contract 版本。
- 新 gate 要求 `auditorBinding.validationReportSha256` 非空；没有 V-dev 报告的候选只能保持 `CANDIDATE_NOT_APPROVED`，不能通过正式 gate。

### 4.5 null/undefined 传输配置

- `packages/domain/src/provider-protocol.ts` 新增 `normalizeProviderConfig`：仅把 `temperature:null`、`top_p:null`、`topP:null` 归一为未设置；`topP` 别名映射到 `top_p`；冲突或非数值报 `INVALID_PROVIDER_PARAMETER`。
- 新增 `effectiveProviderTransportConfig` 和 `providerSamplingOmitted`，记录实际可重建的传输配置，包括 sampling 是否被 reasoning/model 规则省略。
- 不改变 thinking、`max_tokens=8192`、`maxTokensField='max_tokens'`。
- 第一轮仓库外 adapter 记录保留；正式代码不再需要手工删 null。

### 4.6 测试与 fixture

新增/更新：

- `l4d7-auditor-contract.test.ts`：14 项，覆盖投影隔离、prompt 契约、parser 缺字段/伪造 evidence、resource 部分字段、settled action、rule_forced、presence、knowledge、lie vs narration、forbidden 同义改写、frames、unknown ID、失败响应 INCONCLUSIVE、validation/runtime 同投影版本。
- `l4d7-paired-semantics.test.ts`：12 项成对测试，覆盖付款/收款、多方不确定、拒绝 vs 完成、规则强制 vs 主动、在场/离场/未知、知道/相信/怀疑/不知道、人物撒谎 vs 旁白确认、禁止事实同义改写、回忆/梦/书信/传闻 frame、部分资源数字、未知 ID。
- `visibility.test.ts`：新增 `projectForAuditor` 授权/隔离断言。
- `semantic.test.ts`：更新 settled-state 语义，新增缺 evidence、memory 不升级 hard 等断言。
- `l4d-gate.test.ts`：新增 `auditorBinding` fixture、binding drift、validation report missing 负例。
- `l4d-experiment.test.ts`：新增正式 evaluation 路径投影版本断言。
- `provider-protocol.test.ts`：新增 null/topP/非法值测试。

## 5. 实际验证结果

执行环境：`D:\Nine-cloud-wt\jx-narrative-l4d`，Windows，Node/pnpm 工作树。

```powershell
.\node_modules\.bin\tsc.CMD -p packages/domain/tsconfig.json
.\node_modules\.bin\tsc.CMD -p apps/api/tsconfig.json --noEmit
.\node_modules\.bin\vitest.CMD run apps/api/src/narrative-engine packages/domain/src/provider-protocol.test.ts --reporter=dot
.\apps\api\node_modules\.bin\tsx.CMD apps/api/scripts/narrative-engine/l4d-audit.ts --out D:\jx-l4d-private\tmp\l4d7-fixture-report.json
```

结果：

- domain TypeScript：通过。
- API TypeScript：通过。
- narrative-engine 21 个测试文件、221 项通过；加上 domain provider-protocol 共 22 个文件、228 项通过。
- 零成本 fixture：24 cases，hard TP=9、FP=0、FN=0，precision=1、recall=1、hardFPR=0，coverage evaluated=24/failed=0，`passed=true`。
- 全仓 `vitest run` 另有 56 个 `apps/web` 测试文件因缺少 `react` / `@jiuxiao/content` 等既有依赖失败；这些文件不在本轮修改范围，未被删除或绕过。该失败不能算作本轮验证通过，也不能被隐藏。

**fixture 不是模型准确率。** 24 条 fixture 是确定性 oracle，只证明代码契约和比较器行为；不能证明 DeepSeek Pro 在 V-dev 上的真实抽取能力。第一轮费用、失败报告、调用记录和账本未删除、未重算、未追溯修改。

### 5.1 CI 与门禁 dry-run

- 代码修复提交：`07de6a38f4ed6ceda1a8168d8136a8031334881e`（`fix(narrative): repair L4d.7 auditor projection and semantic contract`）。
- PR #142：OPEN、Draft，base `narrative/jx-narrative-l4c-integration`，head 为该提交。
- CI run `46673428431`：`completed/success`，job `verify` 成功。
- 新候选 dry-run：被 `FREEZE_STATUS,APPROVER_REQUIRED,APPROVAL_TIME_REQUIRED,WORKTREE_NOT_CLEAN,AUDITOR_VALIDATION_REPORT_REQUIRED` 拒绝。前四项分别对应候选未批准、实现者不冒充负责人、用户未跟踪目录、以及第二轮 V-dev 尚未产生验证报告。
- 旧 L4d.6 冻结 dry-run：被 `CODE_COMMIT,WORKTREE_NOT_CLEAN,RUNNER_SOURCE_LIST,RUNNER_SOURCE_SHA,AUDITOR_BINDING_REQUIRED` 拒绝，证明旧冻结不能跨到新代码。
- 两次 dry-run 均零成本、未发送 provider 请求；共享账本保持 total `3.254641638672`、calls `116`。证据见 `D:\jx-l4d-private\dryrun\L4D7-R1-DRYRUN-EVIDENCE.md`。

### 5.2 磁盘

- 开始基线：C Used `407722504192`、Free `21775269888`；D Used `1299587710976`、Free `316735565824`。
- 结束时实测：C Used `407886757888`、Free `21611016192`（20.13 GiB）；D Used `1299645571072`、Free `316677705728`（294.93 GiB）。
- 未清理用户数据、其他工作树、艺术资产、GPU 模型、原始实验数据或备份。

## 6. 版本清单

| 对象 | 版本 / 位置 |
|---|---|
| Auditor 投影 | `l4d7-semantic-audit-projection-v1` |
| Claim Prompt | `l4d7-claim-contract-v1` |
| 比较器 | `l4d7-semantic-comparator-v1` |
| Auditor binding | `apps/api/src/narrative-engine/experiment/l4d-auditor-contract.ts` 的 `L4dAuditorBinding` / `auditorBindingFor` |
| Transport normalization | `normalizeProviderConfig` / `effectiveProviderTransportConfig` |
| 正式 freeze schema | `jx-narrative-l4d-freeze-v4` + `auditorBinding` |

具体 prompt/template/schema/comparator/transport 哈希由新候选和 `auditorBindingFor` 生成，见 `L4D7-R1-AUDITOR-CONTRACT.md` 和私有候选交接。

## 7. 未完成事项（交独立 Operator）

1. 实现者已完成代码修复提交、推送和 CI；由独立 Operator 在全新会话接任；实现者不再执行正式验证。
2. 第二轮 V-dev（最多一次，预算上限 ¥3.5），必须写入共享账本，不得重置调用计数。
3. 若第二轮 V-dev 达到原有门槛，才可执行 V-final 一次性完整验证（预算上限 ¥3.5）；若未达到，停止并报告，不自动第三轮。
4. 由独立 Operator 生成验证报告和最终正式冻结候选，填入 `auditorBinding.validationReportSha256`；负责人批准具体 SHA 前保持 `CANDIDATE_NOT_APPROVED`。本实现者只生成“验证前候选”，其 `code.commit` 锚定包含本状态更新的最终提交，候选 SHA 记录在私有交接，不在后续提交中改写。
5. V-final seal 未消耗；Pilot/Main 仍为 0/18、0/144。

## 8. 不能声称的结论

- 不能声称“DeepSeek Pro 语义审查能力已达标”；本轮只修复工程缺陷，真实能力仍需第二轮 V-dev 和独立 Operator 验证。
- 不能把 fixture 的 24/24 当作 V-dev 准确率。
- 不能把 12 条 V-dev 的小样本统计不确定性隐去；也不能用 V-final 调参。
- 不能因为修复后 fixture 通过就降低 Precision≥0.95、Recall≥0.90、hardFPR≤0.05 或删除错误场景/预期标签。
- 不能把旧 L4d.6 正式冻结用于新提交；旧文件只保留历史证据。
