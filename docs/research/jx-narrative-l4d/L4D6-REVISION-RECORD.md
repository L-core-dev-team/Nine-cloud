# L4d.6 修订记录：DeepSeek Auditor 替代、实验有效性与门禁变更

> 日期：2026-12-01（Asia/Shanghai）
> 依据：项目负责人刘佑林 2026-12-01 L4d.6 命令。授权转录见私有 `L4D6-AUTHORIZATION.md`（SHA-256 `f369386ae5e7f28ee488147295b132debc50939296851a05e7bcdaf70736d71d`）。
> 本记录是**实现者转录与工程说明**，不是项目负责人签名，不是冻结文件批准，不授权任何正式请求。

## 1. 触发与范围

Gemini 官方 API 因地区准入问题无法使用，Gemini Hydrogen 的审查规模也无法满足 ¥5 预算。负责人明确批准：

- 停止 Gemini 正式调用；不使用代理、VPN、第三方 HY 或其他转发方式。
- 语义 auditor 改为 DeepSeek 官方 `deepseek-v4-pro`。
- 保留 M1 `gpt-6-luna`、M2 `deepseek-flash`（thinking enabled，maxOutputTokens=8192）。
- OpenAI 累计预算仍为 ¥5；DeepSeek 沿用 UNLIMITED 金额授权，但仍受分批调用上限、余额、账本和停止条件约束。
- 不采用 156/108 次审查缩减；保留 V-dev 12、V-final 12、18 场先导、144 场正式实验。

## 2. 工程变更

### 2.1 provider 协议

- `packages/domain/src/provider-protocol.ts` 新增 `responseFormat` 与 `maxTokensField`。
- `openai-chat` 请求可显式发送 `response_format` 与 `max_tokens`；DeepSeek 必须用 `max_tokens`，不能用 `max_completion_tokens`。

真实准入暴露的缺陷：

- 第一次代码路径尝试发送 `max_completion_tokens=8192`，DeepSeek 未按该字段限流，返回 completion 15671 / reasoning 15519 tokens，transport 以 `INVALID_PROVIDER_OUTPUT` 拒绝；实际费用 ¥0.428859。
- 增加 `maxTokensField` 后，第一次重跑仍发送旧字段，因为 `@jiuxiao/domain` 导入的是 `dist` 而非 `src`；返回 8541 / 8353 tokens，再次拒绝；费用 ¥0.2318946。
- 重建 `packages/domain/dist` 后，成功准入：HTTP 200，`servedModel=deepseek-v4-pro`，output 2326，reasoning 2233，claims 4 条，费用 ¥0.068724。

失败记录与费用全部保留在共享账本，未删除。

### 2.2 Windows 共享账本并发写修复

全量回归中发现 `l4d-final-seal.test.ts` 偶发只发送 11/12（30 次压力运行失败 2 次）。保留的失败现场显示：

- 报告 `caseCount=12`，其中一个 case `error=PROVIDER_UNAVAILABLE`；
- 对应调用记录 `status=NOT_SENT`，`error="EPERM: operation not permitted, rename 'ledger.json.<pid>.<ts>.tmp' -> 'ledger.json'"`；
- 根因：共享账本写入采用临时文件 + `rename`，Windows 下并发读者短暂持有目标文件时 `rename` 返回 EPERM；`withLock` 只序列化写者，不阻止读者。该错误被 recorder 归类为调用前停止，导致一个 case 未发送。

修复：`l4d-spend-ledger.ts` 的 `writeState` 对 `EPERM/EACCES/EBUSY` 做有界重试（100 次 × 20 ms），仍失败则删除临时文件并抛错。修复后同一压力测试 20/20 通过；该修复不改变预算、调用上限或账本语义，只避免把瞬时文件可见性竞态误记为 `NOT_SENT`。

### 2.3 门禁 v4

`l4d-gate.ts` 从 v3 升到 `jx-narrative-l4d-freeze-v4`，新增：

- `L4dAuditorIndependenceMode`：
  - `CROSS_FAMILY_INDEPENDENT`（原严格模式保留）；
  - `SAME_FAMILY_WITH_EXTERNAL_FACT_REVIEW`（L4d.6 显式授权模式）。
- `L4dAuditorAuthorization`：授权人、时间、范围、basis、证据路径与 SHA。
- `L4dExternalFactReviewPlan`：必须 required、非 DeepSeek、覆盖 144、严重违规/主要分歧/安全风险/随机阴性样本覆盖、完成状态与 SHA。
- 审计器字段：`independenceMode`、`independenceVersion`、`logicalClientIsolation`、`roleLedgerId`、`credentialSeparation`、`credentialSharedWith`、`independentBilling`、`separateCredential`、`authorization`、`externalFactReview`。
- Freeze 顶层：`evidenceTier`、`adoptionCondition`。

同家族模式硬约束：

- 必须是 `deepseek-v4-pro` / `DeepSeek-V4-Pro-0813` / deepseek / `https://api.deepseek.com` / openai-chat / thinking enabled / reasoning high / JSON object / `max_tokens` / 8192。
- 授权必须由非 operator 记录，basis 必须为 `RECORDED_FROM_PROJECT_OWNER_COMMAND`，证据 SHA 必须为 64 hex。
- 外部复核必须 required、非 DeepSeek、覆盖 144、四类材料覆盖为 true。
- 共享 Key 时必须 false/false，且 `credentialSharedWith=M2`；伪称独立凭据会被拒绝。
- `evidenceTier` 必须同为同家族，`adoptionCondition` 必须为 `EXTERNAL_FACT_REVIEW_REQUIRED`。
- 原严格模式仍要求 Auditor 家族/供应商独立、provider=google、预算 ≤¥5、独立计费/凭据；不得删除。

### 2.4 调用矩阵修正

原“288 次审查”将 A 臂也按运行时审查计算。A 臂没有运行时语义 auditor，真实为：

- 运行时语义审查：B/C × 24 题 × 2 模型 = **96**；
- 评测语义审查：全部 144 场 = **144**；
- 语义审查合计：**240**；
- 主实验计划请求：144 主生成 + ≤144 repair + 96 运行时 + 144 评测 = **528**；
- 主实验硬上限保持 **660**。

这不是缩减 B/C 覆盖，也不是删除 A 的评测审查；A 臂定义未改。先导为 18 主生成 + ≤18 repair + 12 运行时 + 18 评测 = 66 计划，独立记账。

### 2.5 角色级记录

- `l4d-semantic-auditor.ts` 新增 `auditRole`，分别写入 `runtime-semantic-audit`、`evaluation-audit`、`auditor-admission`、`auditor-validation` 阶段。
- 修复此前 evaluation 审计被误记为 runtime 阶段的问题。
- `l4d-recording.ts` 的调用记录新增 `role`，所有记录携带角色。
- 角色级账本仅用于分析与限额，不能替代供应商级累计账本。

### 2.6 预算适配

- OpenAI ¥5；DeepSeek UNLIMITED；Google 历史 ¥5 保留但 0 次正式调用。
- `l4d-run.ts` 对同 provider 的模型/Auditor 预算做冲突检测；不一致直接 `L4D_PROVIDER_BUDGET_CONFLICT`。
- Auditor provider 不是 google 时，默认补 Google 历史预算；`--google-budget` 不得超过 5。
- DeepSeek Pro 用官方 CNY 峰时价 ¥9.0/¥27.0/¥0.30，避免用更低的 USD 换算值低估。
- 阶段预算建议 runtime ¥20、evaluation ¥30；触顶即停，不静默缩减覆盖。

## 3. 证据等级与独立事实复核

本替代最重要的方法学事实：DeepSeek Flash 与 DeepSeek V4 Pro 是不同模型，但同供应商、同模型家族。因此：

- 不得称为跨家族独立审查；
- 不同 Key/prompt/会话不等于家族独立；
- 不得伪造 provider/family；
- 不得假定同家族相关误差不存在；
- 不得把 Pro 判断直接当客观真值。

正式证据等级固定为 `SAME_FAMILY_SEMANTIC_PLUS_EXTERNAL_FACT_REVIEW`，采用条件固定为 `EXTERNAL_FACT_REVIEW_REQUIRED`。外部复核方案见 `L4D6-INDEPENDENT-FACT-REVIEW.md`：全部 144 场，至少覆盖严重违规、主要分歧、安全风险和预先冻结的 24 场随机阴性样本；评阅者为非 DeepSeek 家族且未参与实现/出题/运行。未完成复核时不得宣称原跨家族独立语义审查要求已满足。

## 4. 负例与回归证据

已新增/覆盖：

- 未授权的同家族替代被拒绝；
- operator 自授权被拒绝；
- 缺少外部复核计划被拒绝；
- 共享 Key 伪称独立凭据被拒绝；
- provider/model 身份伪造被拒绝；
- 证据等级不匹配被拒绝；
- 先导运行时审查被虚增被拒绝；
- 未授权同家族在严格模式下被拒绝；
- 同一 DeepSeek provider 的生成与审查费用不重置累计 cap；
- 更换 journal、重启或并发调用不能突破预算/调用上限；
- V-final 不得重复消耗；
- 未批准冻结文件不能发送正式请求。

测试命令与结果记录在 `L4D6-HANDOFF.md`；以实际运行输出为准。

## 5. 未改变

- V-dev 12、V-final 12、18 场先导、144 场正式主生成；
- A/B/C 臂定义、P1/P2/P3、ITT、S1–S5、Holm–Bonferroni、task 聚类 bootstrap、ICC；
- auditor 门槛：hard precision ≥0.95、hard recall ≥0.90、hard false positive rate ≤0.05；
- 双家族文学盲评、评分冻结、揭盲、文学采用门槛；
- 不合并 main、不启用文学候选、不改 Canon/生产配置。

## 6. 当前状态

- 真实准入：`ADMISSION_OK`，费用 ¥0.068724，余额 ¥58.49。
- 共享账本：当前 total `3.254641638672`，calls `116`，reservations `0`，breaches `0`；其中第一轮 V-dev 约 ¥1.1127336。该数值是 L4d.7-R1 开始时的历史状态，后续只增不减。
- 正式实验：0/18、0/144；V-final 未运行、seal 未创建/未消耗。
- L4d.6 冻结候选与正式冻结：曾在 `6edc3261` 上生成，第一轮 V-dev 失败后已失效；新状态见 `L4D7-R1-FREEZE-INVALIDATION.md`，不得复用旧候选或旧批准。
- 本记录不批准任何冻结文件，不授权正式请求。
