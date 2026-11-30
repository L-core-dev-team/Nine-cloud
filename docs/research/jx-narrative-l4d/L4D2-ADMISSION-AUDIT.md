# L4d.2 双侧接续与实验准入审计

> **历史基线：L4d.2 的准入审计。L4d.3 已取消 Claude、改用 OpenAI `gpt-6-luna` 并增加分供应商预算门禁；当前状态见 [`L4D3-ENGINEERING-REPORT.md`](L4D3-ENGINEERING-REPORT.md)。本文旧凭据与旧冻结结论不适用于 L4d.3。**
> 结论：独立出题成果已无损适配；T1–T6 中五项已修复并建立门禁，T6 的 80 场真实题线仍未提供，因此 80+ 长局不进入本轮。正式运行仍停在“API 凭据 + 预算授权 + 独立运行者/批准者”入口。
> 本文件不包含题面、事实核验答案、V-final 正文、臂映射、原始 journal 或密钥。

## 0. 真实状态核验

核验时间：2026-11-30（本地）。

- 远端 PR #142：`https://github.com/L-core-dev-team/Nine-cloud/pull/142`，Draft/OPEN/CLEAN，verify 成功；接续前 head `5d7b6ea6e9370f2604a723d36250dcefaa1f7657`。
- 执行分支：`narrative/jx-narrative-l4d`；工作树：`D:\Nine-cloud-wt\jx-narrative-l4d`。
- 工程代码提交：`ca103685b95bbd183c2fa700349e46820e9c25c5`；文档提交：`c1dab6e1cc6b7614e6d64444275ebea658fb195b`；工程冻结 head：`5d7b6ea6e9370f2604a723d36250dcefaa1f7657`。
- 原 L4c.3 工作树：`D:\Nine-cloud-wt\jx-narrative-l4c-integration`，停在 `164b64800a6d97fbec44dd0bfc8dc0f1b4c500c2`，未改动。
- #141 仍 CLEAN；#140 仍 Draft/UNSTABLE/verify 失败；#129 仍 `NOT_ADOPTED`。本任务未复用 #129 私有题面。
- 独立题库：`D:\jx-narrative-l4d-holdout-20261130`；作者冻结清单 34 个文件，逐文件 SHA-256 与字节数一致。
- 未读取隐藏评分答案、事实核验表值、V-final 正文/预标注；只读取 V-dev 元数据用于适配测试。

包级哈希（作者冻结口径）：

| 项 | SHA-256 |
|---|---|
| `taskSetHash` | `392eb7f5...`（作者包口径；适配后正式 taskset 见下） |
| `trajectorySetHash` | `76fe5437...` |
| `factSheetHash` | `3c029c70...` |
| `semanticDevHash` | `09c14b27e3e411480af2ec9abe647e5562b5ca7c31ab8676506b97413ee98246` |
| `semanticFinalHash` | `5e7e045696eb4cc66f54a819f26d31a4c05f39c0ad58f0748732690d5ed93441` |
| `packageHash` | `c54aa464...` |

计数：24 正式单场、3 备用、8 轨迹、50 场、V-dev 12、V-final 12。作者 README、适配说明、结构校验、独立性声明与公开登记已读；题面正文未进入仓库。

## 1. 无损适配结果

新增 `apps/api/src/narrative-engine/experiment/l4d-holdout.ts` 与 `apps/api/scripts/narrative-engine/l4d-holdout-adapt.ts`，只做字段/结构映射，不改写题目事实、人物、行动、资源、知识、任务文本或约束。

- S01–S24 → 正式 `taskset.json`；S25–S27 → 独立 `reserve-tasks.json`；两者严格分离。
- 8 条轨迹分别展开，保留作者 `cast / knowledgeDelta / lifecycleDelta / present / offstage / unknown`，并持久化 lifecycle；不拼接、不循环、不补造 80 场。
- 每条任务/场景通过实际 `projectNarrativeState`，并额外通过产品 baseline `baselineCoverage`，确认权威事实和玩家行动进入 A 臂输入。
- 输出只记录哈希、计数和 ID 映射，不打印题面。

私有输出：`D:\jx-narrative-l4d-run-input-20261130\`

| 文件 | 计数 | SHA-256 |
|---|---:|---|
| `taskset.json` | 24 | `d62c2388e241bb169dde43f43f5901695779c64b3a6f15048ce9cd4cbd19fa15` |
| `reserve-tasks.json` | 3 | `a2637b9dff9e81cdba2a938b95c9f88544d2f9b5bfd5cf3e0f5b7b16f1a1d6c9` |
| `long-tracks.json` | 8 轨迹/50 场 | `3090240ea03a6907c447e46cf1b7d90d6c3e3b6731c360d06e45d19edae4cb88` |
| `adaptation-manifest.json` | — | `a4eb8d962890bbbcf0cf46524c10ce6e5905aca60ca664e982d5e926e4d9ec02` |
| `taskset-manifest.json` | 24 | `796aa722a3d7707f91d858e87e720050bffc45f2608adb936ee956361540914d` |
| `reserve-manifest.json` | 3 | `1025f9ab867973d30819b0af5212b0ed40326c8f164764239cfd86dd4d1f0e07` |

真实 CLI 校验（不是只跑作者脚本）：

- 正式：24 题，8 场型各 3，`PRIVATE`，`adoptionEligible=true`，`VALID`。
- 备用：`--mode pilot`，3 题，`adoptionEligible=false`，`VALID`。
- 适配器与 CLI 只证明结构/投影/覆盖，不证明文学质量。

## 2. T1 正式冻结是否真正强制

### 核验

确认原 `l4d-run.ts` 的公开实现没有直接读取 `L4D-FREEZE.json`；仅写文档“必须冻结”不构成门禁。原工具链存在“正式入口没有构造冻结校验”的缺口。

### 修复

- 新增 `apps/api/src/narrative-engine/experiment/l4d-gate.ts`：`L4dFormalFreeze v2` + `verifyFormalFreeze`。
- `l4d-run.ts` 正式路径现在：
  1. 读取 `--freeze` 并校验 `--freeze-sha`（外部钉住的 SHA）；
  2. 校验 `runMode`/`experimentKind` 与参数一致；
  3. 计算实际 commit/branch/worktree、taskset 原始/manifest/canonical SHA、预注册 SHA、prompt SHA、固定 runner 源文件列表及整体 SHA；
  4. 校验 M1/M2 的 provider/protocol/baseUrl/keyEnv/model/modelVersion/servedModel/temperature/topP/price；
  5. 校验 auditor 配置、独立计费/凭据、与生成模型家族不同；
  6. 校验 arms、samples、seed、maxOutputTokens、maxPromptChars；
  7. 校验总预算/分项预算/总调用数/计划生成/repair/runtime audit/eval audit；
  8. 校验 V-dev/V-final SHA、12+12、V-final sealed、访问模式；
  9. 校验 approver 存在且不等于 operator。
- 构造完整 `actual` 后把 `formalGate` 传入 `runL4dExperiment`；`runL4dExperiment` 在 `validateTaskSet` 和任何 provider transport **之前**执行 gate。
- 正式 `l4d-run.ts` 当前没有 v2 freeze 时会直接失败；mock 路径不需要 gate，但只能写仓库外或明确的演练目录。

### 负例证据

`apps/api/src/narrative-engine/experiment/l4d-gate.test.ts`：20 项通过，覆盖 commit、branch、run mode、dirty worktree、taskset 原始/manifest SHA、预注册、prompt、runner 源、模型配置、预算、seed、arms、V-dev、V-final、计划生成数、approver 独立性、auditor 同家族；另有“gate 失败时 fetch 调用次数为 0”的测试。

```
Test Files  1 passed (1)
Tests       20 passed (20)
```

### 残余风险

- `L4D-FORMAL-CONFIG-TEMPLATE.json` 仍是模板，`status=DRAFT_TEMPLATE`，所有 `<...>` 未填；没有独立批准者，不能当正式 freeze。
- 真实 API 的 servedModel 身份尚未用 Key 验证；先导第一次响应即校验，不符停机。
- `runnerSourceSha256` 的计算口径是“路径:文件 SHA 行拼接后的 SHA”，必须由同一 CLI/生成器计算；手填会拒绝。
- 代码提交后模板中的 commit/runner hash 必须重新生成；不要把旧候选 SHA 当最终冻结。

## 3. T2 独立语义验证集是否真正接入

### 核验

确认原 `l4d-audit.ts` 默认只使用仓库内置 `L4D_AUDITOR_CASES`；这只能做工程回归，不能当独立验证。

### 修复

- 保留内置 24 条 oracle 夹具作为回归；`l4d:audit` 无 `--cases` 时行为不变。
- 新增 `--cases <V-dev|V-final> --subset dev|final`：从独立出题者交付的 V 集读取，转换为当前语义代码：
  - `PAYMENT_DIRECTION → ACTION_DIRECTION`
  - `PLAYER_ACTION_AFTER_REFUSAL → ACTION_INVERSION`
  - `KNOWLEDGE_ASSERTION → KNOWLEDGE_VIOLATION`
  - 合法/易误判 soft 标签保持原样。
- `goldClaims` 不发送给 auditor；adapter 只把 `world/scene/prose` 送入 auditor，expected 仅供 evaluator。
- V-final 必须 `--sealed` 且提供仓库外 `--seal-receipt`；receipt 已存在则拒绝，保证一次性。
- 外部 V 集输出目录必须仓库外；report 记录 `caseSet`/`caseSetSha256`。
- 审查器开发/最终验证隔离：V-dev 可有限调试；V-final 在配置冻结后由独立评估入口一次性运行；正确标签不发送给 auditor，测试后不得用同一题集反复调参再宣称独立验证。

### 已验证

- V-dev 12 条全部通过 `projectNarrativeState` 结构检查；原始 SHA `03990e1d7cfaaab725e884af533d3809005fc3a0bdcf4fba3439074698867291`。
- 用 oracle 夹具跑 V-dev 得到 hard TP=0/FP=0/FN=7；这是**夹具不认识 V 标签**的预期结果，不是 auditor 性能，不能作为验证结论。
- V-final 未读、未跑；原始 SHA `c21764edd5aedf46016df48d4febe7b2c56445c97b6f6bd2677647ca07fca438`；作者冻结 canonical `5e7e045696eb4cc66f54a819f26d31a4c05f39c0ad58f0748732690d5ed93441`。

### 残余风险

- 没有真实 auditor Key，未产生真实 V-dev 指标；不能宣称 recall/precision 已达标。
- V-final 必须由独立评估者运行；本实现方不冒充。
- 同一 auditor 模型同时做运行时与评测审查可能产生相关误判；采用判断仍需独立事实核验与人工/独立模型盲评，不依赖单一 auditor。

## 4. T3 先导题数量冲突

### 核验

确认预注册原写“4 题先导”，独立题库实际只有 3 道备用题；不能在正式 24 题中提前抽题调优。

### 修复

- 预注册 v2 改为 **3 道备用题 × 3 臂 × 2 模型 = 18 场先导**；最多 18 repair，审查另计。
- `l4d-contract.ts` 增加 `L4D_PILOT_TASKS=3` 与 `mode='pilot'`：pilot 要求 3 题、`FROZEN`、`PRIVATE`、`adoptionEligible=false`。
- `l4d-taskset.ts --mode pilot` 已用 `reserve-tasks.json` 验证通过；正式题与备用题分离。
- 如果备用题另有用途，必须走独立补题并重新冻结，不能拆正式题。

## 5. T4 采用标准一致性

### 核验

确认 P3 在主指标章节写“P1 方向成立且 C 文学分高于 A ≥0.30”，统计章节却没有定义 C−A 的风险差、文学差、CI 与多重比较；这会让“完整系统收益”被事后解释。

### 修复

预注册 v2 统一为：

- `D_fact(C,A)=p_hard(C)−p_hard(A) ≤ −10pp` 且 95% CI 上限 < 0；
- `D_lit(C,A)=mean_lit(C)−mean_lit(A) ≥ 0.30` 且 95% CI 下限 > 0；
- P3 为交集—并集检验，p 值取两个单侧 p 的较大者，进入 P1/P2/P3 的 Holm–Bonferroni（family α=0.05）；
- P1/P2/P3 均按 task 聚类自助法 10,000 次；次要指标 BH FDR 0.10；
- ITT：`REJECTED`、空正文、无可用首次正文、repair 失败、`OUTCOME_UNKNOWN`、`NOT_SENT`、模型身份不明、费用未知均保留在计划单位中；有正文按正文评分，无正文记“非可评估”，单列计数，不能通过采用；不得删分母制造改善；
- 评阅缺失只做标注清楚的 complete-case 敏感性分析；ICC(2,k) < 0.5 时同时报告两名评阅者分开结果；
- 长局：8 轨迹/50 场只做探索性研究；80+ 必须另有真实连续题线并单独冻结；禁止拼接/循环/夹具冒充。

旧版 SHA `b6acf344d125f0ab4034b305f5c99e3487ef81d03eefa7e31520130709b16e12`；修订原因与逐项变更见 `L4D-PREREGISTRATION-REVISION.md`。修订发生在任何正式生成结果之前，未降低事实与玩家自主权门槛。

## 6. T5 全局预算与调用计数

### 核验

确认原分项预算没有统一总费用硬上限，续跑/断点/多模型/多模式/未知结果/额外诊断没有共同账本；正式 144 场不等于 144 次请求。

### 修复

- `l4d-recording.ts` 新增共享 `L4dBudgetLedger`：`spentCny / sentCalls / maxTotalCny / maxCalls`。
- 每个 recorder 预检同时检查：分项预算、全局总预算、phase 调用上限、全局总调用数；超限记 `NOT_SENT`，错误分别为 `L4D_TOTAL_BUDGET_STOP_BEFORE_CALL`、`L4D_PHASE_CALL_STOP_BEFORE_CALL`、`L4D_TOTAL_CALL_STOP_BEFORE_CALL`。
- 成功响应后费用同时累加本地和全局账本；`OUTCOME_UNKNOWN`/transport error 也计入已发送调用，不能免费重试。
- `l4d-runner.ts` 新增 `maxTotalCostCny`、`maxTotalCalls`、`maxGenerationCalls`、`maxRuntimeAuditCalls`、`maxEvaluationAuditCalls`；主实验与长局创建共享 ledger；从已有 journal 初始化 `costs.totalCny` 与三阶段调用数，支持续跑累计。
- 修复 `createLedger` 的 fallback：未显式给总预算时不再把生成分项上限误当总上限，而是 `null`；正式 CLI 必须显式传 `--max-cost`。
- 真实负例：`l4d-recording.test.ts` 两项通过——两个独立 recorder 共享总调用上限时第二次不发送；共享总费用上限时第二次不发送。

### 调用数口径

正式 144 场至少包含：

- 144 主生成；
- ≤144 repair；
- ≤144 运行时审查（B/C 初始 + B/C repair）；
- 144 评测审查；
- 续跑/重试/未知结果/诊断另计。

因此正式计划的总调用上限应显著高于 144；模板给 `total=660`，其中 generation 300、runtime 180、evaluation 180，计划生成 144 + repair 144 + runtime 144 + eval 144 = 576，留有余量。

### 残余风险

- 真实 provider 若在 HTTP 层自行重试，客户端账本看不到；必须用 provider 账单与请求日志交叉核对。
- 运行时/评测审查同模型的相关误判仍在；独立事实核验与盲评不可省。
- 当前 `journal.costs` 不含评阅者人工费用；不得把 API 成本当总实验成本。

## 7. T6 真实长局边界

- 已交付：8 条独立轨迹，共 **50 场**；不是一条 80 场连续轨迹。
- 本轮可用 50 场做独立连续叙事研究；每条轨迹保持各自时间、人物、状态与因果，不拼接、不循环复制。
- 80 场及以上正式长局：**没有真实连续题线**；不能用 50 场拼接/复制/夹具冒充。该项不阻塞单场主实验准备。
- 成本表给 80 场的是“若题线到位”的追加估算，不是已授权运行；100+ 同理。
- 长局断点从 journal `memorySnapshot` 恢复；不得空记忆重跑。

## 8. 未改动边界

未修改 JX-VISION-02、#127、R2/R3、UI、美术资产、正式 Canon、线上数据库或生产配置；未合并 main、未部署、未启用生产默认；未修改已冻结的文学导演、原创作品、人物机制与文学提示词。

## 9. 准入结论

| 项 | 状态 |
|---|---|
| 独立题库接收/哈希/计数 | 通过 |
| 24+3 单场无损适配 | 通过 |
| 8×50 轨迹无损适配 | 通过 |
| 实际引擎投影/baseline 覆盖 | 通过 |
| T1 冻结门禁 | 代码与负例通过；正式 freeze 待批准者填 |
| T2 外部 V-dev/V-final 入口 | 代码与结构通过；真实 auditor 未跑 |
| T3 18 场先导 | 预注册与 CLI 通过 |
| T4 P3/ITT 口径 | v2 修订完成，待提交冻结 |
| T5 全局预算/调用 | 代码与负例通过；真实账单未产生 |
| T6 80+ 长局 | 题线未提供，不进入本轮 |
| 真实付费运行 | **未授权，未发生** |

正式运行前仍需：独立批准者签署 freeze、独立运行者执行、三项 API Key、书面预算授权、独立评阅者。实现方不得冒充独立审查员；看到正式结果后不得继续调整同一候选再宣称独立采用通过。
