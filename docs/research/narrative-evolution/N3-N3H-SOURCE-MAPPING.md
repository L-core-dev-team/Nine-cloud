# N3 与 N3-H 源码映射

阅读提交：[`76994714`](https://github.com/L-core-dev-team/Nine-cloud/commit/76994714fedaaea683fc3ee64c0cb87ad6293983)。除非注明，文件都在该提交的 `apps/api/src/narrative-engine/n3/`。这是源码入口，不是新的架构方案。设计裁决以同提交的 [`hardened.md`](https://github.com/L-core-dev-team/Nine-cloud/blob/76994714fedaaea683fc3ee64c0cb87ad6293983/docs/research/jx-narrative-n3/hardened.md) 为准。

## 继承关系

```text
e2fa168c  L4d/R2，已在 GitHub
  -> 25717ffa -> 2959e8cd -> 920d6d1d   L4e，N0/N1/N2 三臂
    -> b2517120 -> 6ca42ab4             N3
      -> 1b5763b3 -> 3563a9d2 -> 76994714  N3-H
```

N3 从 L4e 头拉出。N3-H 从 N3 头拉出。N1-R 与 N3-H 共用这一棵树，差别是 `types.ts` 里的 `NarrativePolicy`。

## 策略

`types.ts` 同时导出：

- `n3Policy`：`id: 'N3'`，人物、机会、导演、增强召回都打开。G0 文档把这条打开的策略称为 N3-H。
- `n1rPolicy`：`id: 'N1-R'`，上述四项关闭。
- `policyVersion()` 把策略布尔值和协议名编进版本字符串。
- 协议是 `json-prose-v1` 或 `plain-text-v1`。N3-H 的 H05 把直接正文路径做成可用协议。

历史 N1 在 `experiment/l4e.ts`。N1-R 不是那一臂的别名。

## 数据流

1. 产品回合仍走 `ServerTurnService` 和 P1 回执。N3 在同一数据库事务里写场景快照，并用延迟外键绑到那张回执。入口在 `repository.ts` 和 `apps/api/src/services/postgres-server-turn.ts`。
2. `settlement.ts` 的 `compileSettlement` 按已绑定事件做白名单投影。模型不接收完整存档。
3. `brief.ts` 的 `compileScene` 生成 `SceneBrief`。`directScene(hardened)` 只在加固路径上追加人物压力、机会和有来源的回声。
4. `draft.ts` 的 `makeAuthorRequest` 按协议组请求。`parseDraft` 与 `finalizeArtifact` 分离首稿、锚点和可见来源。
5. `provider-wire.ts` 与 `transport.ts` 的 `httpExchange` 保留派发时间、请求指纹、状态和允许记录的错误类别。未知结果进入 `OUTCOME_UNKNOWN`，发送边界之后不自动重试。
6. `runtime.ts` 的 `NarrativeN3Worker` 与 `repository.ts` 的领取、`finishOne` 共用租约。正文发布和 K3 写入在同一事务。删除世代由 `schema.sql` 的 `epochs` 与撤销表约束。
7. `packages/contracts/src/narrative-n3.ts` 定义卷宗、`VisualSceneIntent` 和呈现口。`extension-contract.ts` 的 `acceptsVisualCallback` 拒绝删除或修订不匹配的回调。`hardened.md` 写明映界状态是 `NOT_INTEGRATED`。

## 模块

| 职责 | 文件 | 公开入口 |
|---|---|---|
| 回合绑定与场景编译 | `brief.ts` | `bindTurn`、`compileScene`、`directScene`、`episodesFrom` |
| 人物、机会、知识、导演类型 | `types.ts` | `CharacterSituation`、`StoryOpportunity`、`SceneDirection`、`KnowledgeView` |
| 结算与事实白名单 | `settlement.ts` | `compileSettlement`、`p1Facts` |
| 正文协议 | `draft.ts` | `makeAuthorRequest`、`parseDraft`、`renderDraft` |
| 供应商线格式 | `provider-wire.ts` | `WireProfile`、`wireDraftProvider` |
| 传输痕迹 | `transport.ts` | `httpExchange`、`TransportTrace` |
| 持久化、租约、发布 | `repository.ts`、`schema.sql` | `NarrativeN3Repository`；表在 `narrative_n3_private` |
| 异步运行 | `runtime.ts` | `NarrativeN3Worker`、`offlinePolicy` |
| 记忆分层 | `brief.ts` 与前代 `memory.ts` | K0 当前结算，K1 事件，K2 义务，K3 已交付片段。上限写在 N3 README |
| 开发期渡口规则 | `watch-rule.ts` | `advanceWatch`。只覆盖开发版渡口值班 |
| 准入与预算 | `admission.ts`、`g1-plan.ts` | `verifyN3Plan`、`compileG1`。原 G1 已终止 |
| 产品路由 | `apps/api/src/routes/narrative-n3.ts` | 卷宗 GET。默认关闭 |
| 呈现契约 | `packages/contracts/src/narrative-n3.ts` | `NarrativeArtifact`、`NarrativePresentationPort` |
| 宿主试玩 | `scripts/narrative-n3/` | `Play-N3.ps1` 的 `simulated-n3h`、`simulated-n1r`、`off` |
| 有界实验运行器 | `apps/api/scripts/narrative-engine/n3h-run.mjs` | `inspect` 与 `run`。运行需要另行签署，本索引不构成授权 |

## 四项专项在代码中的落点

`hardened.md` 的 H01–H08 已把专项映射到文件。对应关系：

| 编号 | 来源 | 代码落点 |
|---|---|---|
| H01 | GLM 传输未知 | `transport.ts` |
| H02 | GLM / Qwen 恢复与重复发布 | `runtime.ts`、`repository.ts` |
| H03 | 未知费用锁死 | `scripts/narrative-n3/hardened-control.mjs`、`experiment/l4d-spend-ledger.ts` |
| H04 | 先集中派发丢掉配对 | `n3h-candidate.mjs`、`n3h-run.mjs` |
| H05 | DeepSeek 协议 | `provider-wire.ts`、`draft.ts` |
| H06 / H07 | Kimi 文学与记忆污染 | `brief.ts`、`draft.ts`、`watch-rule.ts` |
| H08 | 呈现与世界修订 | `packages/contracts/src/narrative-n3.ts`、`extension-contract.ts` |

专项原文在 [四模型索引](FOUR-MODEL-HARDENING-INDEX.md)。那些文档是研究输入。上表只记录 N3-H 最终树里能找到的落点，不表示每个建议句子都已逐字实现。

## 验证入口

同提交内已有 `n3.test.ts`、`n3.integration.test.ts`、`closeout.integration.test.ts`、`extension-contract.test.ts`，以及 `n3h-recovery.test.mjs`、`hardened-control.test.mjs` 和 `tests/e2e/narrative-n3.mjs`。本轮没有重跑这套测试。产品验收边界在 [`acceptance.md`](https://github.com/L-core-dev-team/Nine-cloud/blob/76994714fedaaea683fc3ee64c0cb87ad6293983/docs/research/jx-narrative-n3/acceptance.md)：序章宿主缺少多方交易、原生书信场和真实分支玩法，总体状态仍是 `N3_BLOCKED`。现有序章路径可以运行和回滚。
