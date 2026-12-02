# L4d.7-R2 独立竞争实验任务书（Qwen 4 Max Operator）

> 角色：你是独立 Operator，不是实现者，也不是负责人。你只执行预先登记的 R2 竞争实验、保存证据、报告结果。不得修改代码、题面、标签、阈值、候选或预注册。
> 本任务不是 V-final，不是先导/正式实验；不得运行 V-final、Pilot、Main。
> 状态：等实现者完成代码提交、CI 成功、V-dev-R2 题库冻结后，由负责人批准本任务书并另行发出启动指令。未收到启动指令不得发出任何付费请求。

## 1. 启动前核验（全部通过才可付费）

在工作树 `D:\Nine-cloud-wt\jx-narrative-l4d`（或负责人指定的 clean worktree）：

1. `git status --short`：必须为空；记录 `git rev-parse HEAD`；
2. 运行 `.\node_modules\.bin\tsc.CMD -p apps/api/tsconfig.json --noEmit`，必须退出 0；
3. 运行 `.\node_modules\.bin\vitest.CMD run apps/api/src/narrative-engine packages/domain/src/provider-protocol.test.ts --reporter=dot`，必须全部通过；
4. 运行批准的两路线零成本 fixture（A/B/C 均存在）：
   ```
   .\apps\api\node_modules\.bin\tsx.CMD apps/api/scripts/narrative-engine/l4d-r2-audit.ts --route <ROUTE_1>
   .\apps\api\node_modules\.bin\tsx.CMD apps/api/scripts/narrative-engine/l4d-r2-audit.ts --route <ROUTE_2>
   ```
   必须 `FIXTURE_ONLY`、18 cases、`passed=true`；
5. 读取 `D:\jx-l4d-private\r2\VDEV-R2-FREEZE.json`：题库 SHA 必须与 `vdev-r2-cases.json` 实际 SHA 一致，冻结时间早于本任务启动；12 条；
6. 检查共享账本 `D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json`：继承 total `4.641122238672`、calls `128`、reservations 0、breaches 0；如果不同，停止并报告；
7. 检查 C/D 盘空间；低于既有预警线停止；
8. 用供应商 `/models` 端点核验预注册指定的实际模型 ID（Pro 或 Flash 均可；由负责人批准的竞争配置指定）；保存返回；未列出则停止，不自动替换为另一模型。

## 2. 预算与调用（按负责人批准的两路线对固定）

- 总新增上限：`¥4.50`；
- 总请求上限：36 次；
- 单路线上限：A `12 次 / ¥0.90`；B `12 次 / ¥1.60`；C `24 次 / ¥2.90`；
- 批准的竞争对只能取以下之一，并在启动指令中写明：
  - A+B：24 次，最大 `¥2.50`；
  - A+C：36 次，最大 `¥3.80`；
  - B+C：36 次，最大 `¥4.50`；
- 本任务书不预先指定竞争对；实现者完成零成本 A/B/C fixture、负责人核验价格与覆盖后，在启动指令中选定一对。未收到明确竞争对不得发请求；
- 不使用失败重试；截断/无响应按 coverage 失败记录；
- 任何阶段超出自身上限立即停止；
- 不得提高总预算、不得自动充值、不得把另一模型作为备用静默替换；
- V-final `¥3.50` 保留，不消耗。

## 3. 配置

先复制模板为私有文件（仓库外）：

`D:\jx-l4d-private\r2\config-route1.json`、`config-route2.json`

```json
{
  "protocol": "openai-chat",
  "baseUrl": "https://api.deepseek.com",
  "model": "<VERIFIED_MODEL_ID>",
  "modelVersion": "<VERIFIED_MODEL_ID>",
  "keyEnv": "NARRATIVE_KEY_DEEPSEEK",
  "provider": "deepseek",
  "budget": { "unlimited": true },
  "thinking": "disabled",
  "responseFormat": "json_object",
  "maxTokensField": "max_tokens",
  "maxOutputTokens": 2048,
  "temperature": 0.1,
  "auditRole": "validation",
  "price": {
    "inputCnyPerMTok": "<VERIFIED_INPUT_PRICE>",
    "outputCnyPerMTok": "<VERIFIED_OUTPUT_PRICE>",
    "cachedInputCnyPerMTok": "<VERIFIED_CACHED_PRICE_OR_REMOVE>",
    "sourceUrl": "<PRICE_SOURCE_URL>",
    "verifiedOn": "2026-12-02"
  }
}
```

要求：

- `model` / `modelVersion` 必须来自 `/models` 实际返回；不得假定任一 Pro/Flash 型号一定存在；Pro/Flash 均可作为候选，但同一轮 B/C 必须使用同一底层模型和同一 `maxOutputTokens`；
- `thinking=disabled` 只有在实际请求被供应商接受后才算核验；若返回 400 参数不支持，停止并报告，不要静默改用 high；
- `price` 必须来自可核验的官方价格页，记录 URL 和核验日期；不得用猜测价格；
- `keyEnv` 指向已有环境变量，禁止把 API Key 写入配置、日志、报告或 Git。

## 4. 执行

### 4.1 第一条批准路线

```
.\apps\api\node_modules\.bin\tsx.CMD apps/api/scripts/narrative-engine/l4d-r2-audit.ts `
  --live --route <ROUTE_1> `
  --cases D:\jx-l4d-private\r2\vdev-r2-cases.json `
  --config D:\jx-l4d-private\r2\config-route1.json `
  --max-cost <APPROVED_CAP_1> `
  --spend-ledger D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json `
  --out D:\jx-l4d-private\r2\auditor-r2-<route1>.json
```

### 4.2 第二条批准路线

```
.\apps\api\node_modules\.bin\tsx.CMD apps/api/scripts/narrative-engine/l4d-r2-audit.ts `
  --live --route <ROUTE_2> `
  --cases D:\jx-l4d-private\r2\vdev-r2-cases.json `
  --config D:\jx-l4d-private\r2\config-route2.json `
  --max-cost <APPROVED_CAP_2> `
  --spend-ledger D:\jx-narrative-l4d-run-input-20261130\L4D3-SPEND-LEDGER.json `
  --out D:\jx-l4d-private\r2\auditor-r2-<route2>.json
```

执行规则：

- 第一条完成后再执行第二条；不要并行，避免共享账本竞争；
- 每条 case 只发一次；C 的命题调用与开放扫描调用都必须计入；A/B 各自单次调用；
- 出现 `L4D_SPEND_LEDGER_*_BUDGET_STOP` 立即停止，不绕过；
- 出现证据写入失败：停止，不重发已可能计费的请求；记录 `L4D_R2_EVIDENCE_WRITE_FAILED`；
- 出现 429/5xx：不自动重试；按失败记录，继续下一条，除非已触及费用/调用上限；
- 不在运行中查看 case 标签后调整 prompt、模型或参数；
- 不运行 `l4d-r2-gate.ts` 的 formal 模式，不 seal，不批准任何候选。

## 5. 必须保存的证据

每个候选运行后必须存在：

- 报告 `auditor-r2-<route>.json`；
- 调用记录 `...-calls.json`；
- 原始证据 bundle `...-evidence.json`；
- 共享账本快照及变更前后 total/calls；
- 供应商 `/models` 返回；
- 实际配置（不含 Key）；
- 实际费用、延迟、coverage、P50/P95；
- 失败/截断 case 列表及 `AUDIT_INCONCLUSIVE` 原因；
- 一份 `R2-COMPETITION-RESULT.md`，只陈述事实，不做采用批准。

证据 bundle 包含题面、正文、原始 assistant 输出和 config SHA，**只能留在私有目录**；不得上传公开仓库、PR、Issue 或聊天。

## 6. 结果报告

按以下顺序报告：

1. 启动前核验结果（HEAD、CI run、测试、题库 SHA、账本、磁盘、`/models`）；
2. 第一条路线的 12 条逐条结果：status、coverage、TP/FP/FN、hard precision/recall、hardFPR、端到端 recall、费用、延迟；
3. 第二条路线的 12 条逐条结果（C 含 2 次调用合并）；
4. 中间失败：截断、无响应、`AUDIT_INCONCLUSIVE`、证据无效、ID 绑定失败；
5. 费用与调用：两条路线各自、合计、账本前后；
6. 按预注册选择规则给出**建议**：采用哪条、不采用或证据不足；建议不是批准；
7. 明确列出不能从本开发集得出的结论（样本 12 条、非 V-final、非独立确认）。

## 7. 禁止

- 不运行 V-final、Pilot、Main；
- 不运行原 12 条 V-dev 第三轮；
- 不修改仓库、题面、标签、阈值、预注册、候选；
- 不伪造模型身份、servedModel、费用、CI、报告或批准者；
- 不把 fixture 报告当真实运行；
- 不把 `AUDIT_INCONCLUSIVE` 当事实正确；
- 不将 API Key、题面、正文、原始响应写入公开仓库；
- 不在结果出来后更换评价指标或选择规则。
