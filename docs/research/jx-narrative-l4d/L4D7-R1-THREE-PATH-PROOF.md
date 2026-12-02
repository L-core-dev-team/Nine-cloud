# L4d.7-R1 三条审查路径统一修复证明

> 目标：证明 V-dev/V-final、B/C 运行时、A/B/C 正式评测不再把生成器脱敏投影当作 Auditor 输入，并且使用同一个版本化契约。

## 1. 代码级证明

| 路径 | 文件 | 当前行 | 行为 |
|---|---|---|---|
| V-dev / V-final | `apps/api/src/narrative-engine/experiment/l4d-auditor-eval.ts` | 79 | `const state = projectForAuditor(projectNarrativeState(...))`，再交给 `compareSemanticClaims` |
| B/C 运行时 | `apps/api/src/narrative-engine/engine.ts` | 286 | 运行时审查使用 `projectForAuditor(projectNarrativeState(...))`；无 trace 也执行 |
| A/B/C 正式评测 | `apps/api/src/narrative-engine/experiment/l4d-runner.ts` | 1080 | evaluation auditor 使用 `projectForAuditor(projectNarrativeState(...))` |

三处都调用同一函数，而不是各自复制一份投影逻辑。`projectForAuditor` 的版本是 `l4d7-semantic-audit-projection-v1`，`assertAuditorProjection` 在每次模型调用前检查版本。

## 2. 生成器隔离未被放宽

- `projectForNarrator` 仍会移除 `visibleToNarrator=false` 的人物和 hidden knowledge，只保留 `hiddenCharacterCount`/`hiddenKnowledgeCount`。
- `visibility.test.ts` 与 `l4d7-auditor-contract.test.ts` 都断言：生成器投影不包含 `mustNotState` 原文、`withheldFactIds` 或 hidden fact text；Auditor 投影包含审查所需的 `{id,text}` 和 factId。
- A 臂不新增运行时 Auditor；原有 `l4d-runner` 的 A 臂分支未放宽。
- 生成器与 repairer 的 prompt 权限没有因 Auditor 投影而扩大。

## 3. 测试级证明

- `l4d7-auditor-contract.test.ts` 的 “passes the same versioned projection to validation and runtime auditors” 同时断言 evaluation 和 runtime 的 `projectionVersion` 都是 `l4d7-semantic-audit-projection-v1`。
- `l4d-experiment.test.ts` 新增 “uses the versioned auditor projection in the formal evaluation path”：只运行 B 臂 mock，捕获 `evaluationAuditorFactory` 收到的 `state.projectionVersion`，并断言 `narrator.mustNotState` 存在。
- `l4d-auditor-eval.ts` 的 `evaluateSemanticAuditor` 由 `l4d-audit.ts`（V-dev/V-final CLI）和 `l4d-runner.ts`（正式评测）共用；没有第二个评测实现。
- `l4d-gate.test.ts` 的 `auditorBinding` fixture、binding drift 和 validation report missing 负例证明：正式 gate 不会接受一个 projection/prompt/comparator/transport 与验证阶段不一致的冻结。

实际测试结果（本轮真实运行）：

```text
narrative-engine: 21 files, 221 tests passed
+ domain provider-protocol: 22 files, 228 tests passed
```

## 4. 运行时与正式评测的差异边界

- 运行时 Auditor 使用同一投影和同一比较器，但 `auditRole='runtime'`，调用记录写入 `runtime-semantic-audit` 阶段。
- 正式评测使用 `auditRole='evaluation'`，写入 `evaluation-audit` 阶段；两者只有阶段/预算角色不同，不改变 projection/prompt/comparator。
- validation 使用 `auditRole='validation'`，写入 `auditor-validation`；`l4d-audit.ts` 报告写入 `auditorContract` 版本。
- 生成 trace 不再参与比较器权威判断；`SemanticCompareInput.trace` 只保留兼容，比较器只读 settled `state.actions`。因此生成模型不能通过错误 trace 逃避权威事实检查。

## 5. 尚未证明的内容

本证明只证明三条代码路径共享同一契约、测试捕获了投影版本和双向信息隔离。它不证明 DeepSeek Pro 的真实准确率；后者只能在独立 Operator 的第二轮 V-dev 中验证。
