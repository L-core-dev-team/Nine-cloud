# Codex 实现清单：N3 传输可靠性、协议可靠性与恢复语义

> 执行边界：不修改封存的 G1 证据；不恢复原票据；不调用付费 API；不读取/打印密钥；不读取文学首稿正文；不修改 R3 UI/映界/Genesis of Destiny 成果。所有改动在 `narrative/jx-narrative-n3` 的新工作树中进行，交付前保持工作区干净。

## 0. 验收顺序

1. 先写失败测试，确认现有实现失败。
2. 再改类型/持久化/解析/恢复逻辑。
3. 跑单元 + 集成 + 合成故障测试。
4. 最后才允许负责人授权的付费 smoke；本轮不执行付费。

## 1. P0：失败测试（先写）

### 1.1 `apps/api/src/narrative-engine/n3/n3.test.ts`

- [ ] `parseDraft` 宽松模式：`{"prose":"合成正文","结算":[]}` -> `{prose:"合成正文"}`，并产生 `extraKeys` 诊断。
- [ ] 宽松模式仍拒绝：`{}`、`{"prose":""}`、`{"prose":123}`、`{"prose":"a","prose":"b"}`、非法 Unicode、超长。
- [ ] 严格模式（默认）仍拒绝任何额外键，保持 OpenAI 行为。
- [ ] 重复 `prose` 键必须拒绝，不能被 `JSON.parse` 的“最后一个键”覆盖。

### 1.2 `apps/api/src/narrative-engine/n3/provider-wire.ts` 测试

- [ ] OpenAI `format:'schema'` -> `meta.strictEnvelope=true`。
- [ ] DeepSeek `format:'json-object'` -> `meta.strictEnvelope=false`。
- [ ] `meta.providerRequestId`：Chat 读 `data.id`；Responses 读 transport 注入的 `x-request-id`。
- [ ] `meta.usage`：Chat 读 `prompt_tokens/completion_tokens`；Responses 读 `input_tokens/output_tokens`。
- [ ] `model` 不匹配/`status` 非 completed 时，`meta.httpStatus`/`providerRequestId` 仍保留。

### 1.3 `apps/api/src/narrative-engine/n3/n3.integration.test.ts`

- [ ] `UND_ERR_CONNECT_TIMEOUT` -> `sentBoundary='NOT_SENT'`、`retryable=true`；在 `maxRetries=0` 时 `OUTCOME_UNKNOWN` 且 artifact 为 `FACTUAL_FALLBACK`，不是 `WITHHELD`。
- [ ] `ECONNRESET` after request -> `sentBoundary='UNKNOWN'`、`retryable=false`；不重发。
- [ ] 租约过期 -> `OUTCOME_UNKNOWN` 且 artifact 非 null。
- [ ] 迟到响应 -> 不发布，记录 `LATE_RESPONSE_DISCARDED`。
- [ ] 两个 worker 同时 `finishOne` -> 只有一个 `PUBLISHED`。

### 1.4 G1 工具测试（新文件，不改封存证据）

- [ ] `NOT_RUN` + `done` -> 不得 `FINALIZED`。
- [ ] `SCHEMA_INVALID` + `done` -> 不得 `FINALIZED`。
- [ ] `TRANSPORT_FAILURE` + `NOT_SENT` -> `PRE_SEND_RETRYABLE`。
- [ ] `TRANSPORT_FAILURE` + `UNKNOWN` -> `POSSIBLY_DISPATCHED`。
- [ ] `PROVIDER_RESPONSE` + 无 done -> `RESPONSE_RECOVERABLE`。
- [ ] 结算后崩溃恢复 -> 不重复结算。

## 2. P1：传输契约

- [ ] 新增 `TransportFailure`、`ProviderMeta` 类型；`ProviderEvidence.meta` 可选。
- [ ] `Exchange` 返回 `{ raw, meta }`；`wireDraftProvider` 填 `meta`。
- [ ] `freeze-gate.mjs` 设置 `X-Client-Request-Id: jx-n3-<uuid>`。
- [ ] 捕获 allowlist 响应头：`x-request-id`、`openai-processing-ms`、`openai-version`、rate-limit；不存 `set-cookie`/`Authorization`。
- [ ] 使用 `undici.Agent`：`connect.timeout=20000`、`headersTimeout=90000`、`bodyTimeout=90000`；整体 `AbortSignal.timeout(90000)` 保留。
- [ ] 记录 `process.version`、`process.versions.undici`、`startedAt`、`durationMs`。
- [ ] 错误映射：
  - `ENOTFOUND`/`EAI_AGAIN` -> `DNS_NOT_FOUND`/`DNS_TEMPORARY`，`NOT_SENT`。
  - `UND_ERR_CONNECT_TIMEOUT` -> `CONNECT_TIMEOUT`，`NOT_SENT`。
  - `ECONNREFUSED` -> `CONNECT_REFUSED`，`NOT_SENT`。
  - `CERT_*`/TLS -> `TLS_CERTIFICATE`/`TLS_PROTOCOL`，`NOT_SENT`。
  - `UND_ERR_HEADERS_TIMEOUT`/`UND_ERR_BODY_TIMEOUT` -> `HEADERS_TIMEOUT`/`BODY_TIMEOUT`，`SENT`。
  - `ECONNRESET`/`UND_ERR_SOCKET` -> `SOCKET_RESET`/`SOCKET_CLOSED`，`UNKNOWN`。
  - HTTP 非 2xx -> `HTTP_STATUS`，`SENT`。
- [ ] 不自动重试 `SENT`/`UNKNOWN`；只有 `NOT_SENT` 可重试。

## 3. P2：N3 状态机

- [ ] `schema.sql` 增加：
  ```sql
  provider text,
  endpoint text,
  client_request_id text,
  provider_request_id text,
  http_status integer,
  error_code text,
  sent_boundary text CHECK (sent_boundary IN ('NOT_SENT','SENT','UNKNOWN')),
  usage jsonb,
  response_headers jsonb,
  sent_at timestamptz,
  response_at timestamptz,
  cost_cny numeric,
  charge_state text CHECK (charge_state IN ('UNKNOWN','VERIFIED','NOT_BILLED')),
  retry_count integer NOT NULL DEFAULT 0
  ```
- [ ] `start` 写 `client_request_id='jx-n3-'+attempt`、`sent_at=now()`。
- [ ] `receive` 写 `provider_request_id`、`http_status`、`usage`、`response_headers`、`response_at`；返回 `boolean`。
- [ ] `failTransport`：
  - `retryable && sentBoundary==='NOT_SENT' && retry_count<maxRetries` -> `state='QUEUED'`、`attempts=0`、`retry_count+1`、`lease_until=NULL`。
  - 否则 -> `state='OUTCOME_UNKNOWN'`、`artifact=FACTUAL_FALLBACK`、diagnostic `TRANSPORT_UNKNOWN`、`charge_state='UNKNOWN'`。
- [ ] `reserve` 租约过期转 `OUTCOME_UNKNOWN` 时创建 fallback artifact；不能 `artifact=NULL`。
- [ ] `finishOne` 事务内 `FOR UPDATE OF j SKIP LOCKED`。
- [ ] `finalizeArtifact` 增加 `source`；契约 `source` 扩展为 `'offline-fixture'|'provider'|'deterministic-fallback'`。
- [ ] `spend-ledger` 增加 `verifiedCny`；`costCny=null` 只增 `unknownCny`，不增 `verifiedCny`。

## 4. P3：DeepSeek 协议

- [ ] `parseDraft(response, protocol, { strictEnvelope })`：
  - 严格：保持现有单键规则。
  - 宽松：允许额外键，只读 `prose`；额外键丢弃；记录 `extraKeys`。
- [ ] 重复 `prose` 键检测：轻量 tokenizer 扫描顶层键；检测到重复必须 `SCHEMA_INVALID`。
- [ ] 系统提示：`返回且只返回一个 JSON 对象，形如 {"prose":"正文"}；对象只能有 prose 一个键；不要输出结算、人物、引用、trace、reasoning 或任何其他键。`
- [ ] OpenAI 继续 `json_schema strict`；DeepSeek 继续 `json_object`，不假设 schema。
- [ ] 不改变温度、不改变文学策略、不针对正式题定制。

## 5. P4：恢复与 journal

- [ ] `dispatch.mjs` 的 `durable` 改为 temp + fsync + link 原子写；失败时删除 temp。
- [ ] 所有 journal 增加 `kind`。
- [ ] `dispatch`/`reservation` 增加 provider/endpoint/model/clientRequestId/attempt/estimateCny/createdAt。
- [ ] `response` 只用于真实 provider 响应；`TRANSPORT_FAILURE` 单独 journal。
- [ ] `inspectInterrupted`：
  - `done.result==='LITERARY'` -> `FINALIZED`。
  - 协议错误 -> `CAPTURED_REJECTED`。
  - `NOT_RUN` + `PROVIDER_RESPONSE` -> `RESPONSE_RECOVERABLE`。
  - `NOT_RUN` + `NOT_SENT` -> `PRE_SEND_RETRYABLE`。
  - 其他 -> `POSSIBLY_DISPATCHED`/`UNKNOWN`。
  - 永不把 `NOT_RUN`/`SCHEMA_INVALID` 标 `FINALIZED`。
- [ ] `run-summary` 输出 `verifiedSettledCny`、`unknownExposureCny`、`totalCommittedCny`；删除/改名 `settledCostCny` 的误导口径。

## 6. P5：产品与 R3

- [ ] 保持 N3 默认关闭；新增 `N3_PROVIDER_MODE=off|fixture|live`；live 需要显式授权。
- [ ] R3 UI 处理 `OUTCOME_UNKNOWN` + `FACTUAL_FALLBACK`；不要当 `WITHHELD`。
- [ ] 公开 artifact 不暴露 provider request ID/usage/错误栈。
- [ ] 与 R3 线协调契约版本、迁移和回滚。

## 7. P6：验收

- [ ] `node <local-path>` 六条路径符合预期。
- [ ] 新增单元/集成测试全绿；不依赖付费 API。
- [ ] 免费在线探测：DNS、TCP 443、HTTP 401；不调用 `/v1/responses`。
- [ ] 代码审查：无 `Authorization`/cookie/完整请求体日志；无密钥读取；无 G1 证据修改。
- [ ] 负责人授权后，才执行 4 格技术 smoke 和 32 格正式实验。

## 8. 禁止事项

- 不恢复原 G1 票据，不重发已派发请求。
- 不修改 `<local-path>` 的任何证据。
- 不读取正式盲评包、私有映射、留出材料。
- 不重新引入万能语义 Auditor。
- 不用多轮付费审稿/无限重试掩盖问题。
- 不把文学表达改成模板/固定句式。
- 不让模型直接修改权威状态。
- 不把 `X-Client-Request-Id` 描述成幂等键。
- 不把 `settledCostCny` 当成“已确认支出”。
