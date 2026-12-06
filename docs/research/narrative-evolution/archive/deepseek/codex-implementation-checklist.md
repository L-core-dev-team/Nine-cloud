# N3 生成协议修复 · Codex 实现清单

> 面向 Codex 的按序落地清单。每一步都要能独立验收；**不修改正式工程**（先在仓库外原型验证，再按负责人流程提交到 `narrative/jx-narrative-n3` 分支，不推 GitHub/不建 PR/不合 main）。

## 禁止项（红线）

- 不读、不打印、不转移 API Key 与负责人私钥；不调用付费生成 API。
- 不读正式 G1 首稿正文、私有样本映射、留出题。
- 不重发已派发的 G1 请求、不恢复原票据。
- 不重写/重发已有实验结果；不动 R3 UI、映界、Genesis of Destiny 成果。
- 不重新引入万能语义 Auditor、付费多轮审稿、无限重试/重写、`<prose>/<trace>` 旧协议。
- 不动 `settlement.ts` 的权威投影、`repository.ts` 的发送边界/租约语义、`provider-http.ts` 的鉴权与 1 MB 上限。

## 步骤（每步一个提交，含测试）

### S1 — 新增 `normalizeEnvelope` + `modelVerdict`（纯函数）
- 落点：`apps/api/src/narrative-engine/n3/draft.ts`（`normalizeEnvelope`）、`provider-wire.ts`（`modelVerdict`）。
- 参考：`<local-path>`。
- 验收：单元测试覆盖围栏剥离（只剥最外层、正文含 ``` 不受影响）、首尾空白、`none` 分支；`modelVerdict` 三分支。

### S2 — 重写 `parseDraft` → `parseDelivery`
- 删除 `PROSE_REGEX`；保留 finish 分类、`OUTPUT_LIMIT` 非法内容边界、`OUTPUT_EMPTY`。
- JSON 变体改为 `normalizeEnvelope` + `JSON.parse` + `structuralProse`（单键 `prose:string`，额外字段仍硬拒）。
- 保持纯文本路径行为不变（`content.trim()`）。
- 验收：`n3.test.ts` 现有 T07 用例全绿；新增用例：围栏包裹应**通过**、尾随说明在 JSON 变体仍 `SCHEMA_INVALID`（不因修复而放水）、纯文本直引号/裸换行通过。

### S3 — `provider-wire.ts` 模型身份降级
- 用 `modelVerdict(servedModel, servedModels)` 替换 `servedModels.includes(...)` 提前返回。
- `ProviderEvidence` 增加 `servedModel / modelVerdict / usage`；`usage` 在 `modelVerdict` 之后**独立读取**。
- `content` 照常提取；`alias` 不阻断正文、只进入 evidence；`absent` 才影响用量核验。
- 验收：合成 D1/D4 由"unknown+无用量"改为"alias+有 content+有 usage"；`absent` 仍 `unknown`。

### S4 — 协议默认值翻转
- `types.ts`：`DraftProtocol` 注释默认 `plain-text-v1`。
- `runtime.ts`：`offlineProtocol` 默认 `'plain-text-v1'`。
- `draft.ts` `makeAuthorRequest`：`protocol` 默认纯文本；JSON 变体 system 提示补一句转义要求。
- 验收：`offlinePolicy`/`offlineProtocol` 测试更新；`policyVersion` 对新协议生成新绑定串。

### S5 — `g1-plan.ts` 兼容
- 确认 `compileG1`/`captureG1` 在 `plain-text-v1` 下正确走纯文本分支（`captureG1` 的 JSON 分支应被 `request.protocol` 判断跳过）。
- 验收：离线 preflight 冒烟（不传真实凭据、不发送），生成 32 格 manifest 正常。

### S6 — 回归与快照
- 跑 `pnpm --filter @jiuxiao/api test` 相关套件（N3 单测 + 集成 + closeout）。
- 跑 `<local-path>` 复核。
- 记录新旧 `policyVersion` 对照，确认旧队列语义不破坏。

### S7 — 交付
- 把本目录 `审查报告.md`、`proposed-contract.ts`、`synthetic-repro/` 作为独立交付保留在 `<local-path>`，不覆盖其他模型成果。

## 验收总闸

1. 默认纯文本下：模型只需遵守锚点行，正文零转义；越权/重复/缺失锚点仍硬拒。
2. JSON 变体：围栏可归一化、额外字段/坏 JSON 仍硬拒、正文字节零改动。
3. 适配层：模型身份是证据（exact/alias/absent），不阻断正文、独立记录用量。
4. 权威事实链（`settlement.ts` + `renderDraft` + 状态机）零改动、测试全绿。
