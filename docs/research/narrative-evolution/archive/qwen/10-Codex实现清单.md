# 10 · Codex 实现清单（可直接执行）

仓库：`<local-path>`，分支 `narrative/jx-narrative-n3`，基线 `6ca42ab`。
禁止：修改 `<local-path>` 任何字节；调用付费 API；读取/打印密钥；推送/PR/部署/合并 main；触碰 R3 UI 线/映界/Genesis of Destiny。
语义蓝本：`<local-path>`；类型：`05-类型与接口.ts`。

## 有序任务

### C1 账本 v2 扩展
- 文件：`apps/api/src/narrative-engine/experiment/l4d-spend-ledger.ts`
- 内容：unknowns 注册表（phase/cellId/worstCny/evidence/resolution）、audit 哈希链、resolveUnknown 三裁定、phaseUnknown、liability、verifyAuditChain；settle(null)/reconcile 登记 unknowns；v1 字段与聚合语义逐位兼容。
- 验收：移植 T13/T17 语义测试通过；无证据/无授权的 resolveUnknown 一律拒绝；重复裁定拒绝。

### C2 v1→v2 迁移工具
- 新文件：`apps/api/scripts/narrative-engine/ledger-migrate-v2.mjs`
- 内容：只读 v1 → 写 v2 新路径；现存 openai unknownCalls=1/¥0.0097515 重建为 phase=`n3-g1:a6e60fe1…` 条目；audit 首条记录来源文件哈希；旧文件保留。
- 验收：迁移前后 total/providers 聚合逐位一致；G1 日志/claim/票据零改动；迁移执行需负责人签批记录。

### C3 负责人裁定解锁（人工步骤，代码只提供入口）
- 对 C2 产出的未知条目执行 ACCEPTED_AS_SPENT（或证据版 ACTUAL_COST/PROVEN_NOT_BILLED）。
- 验收：total.unknownCalls=0；audit 链含裁定条目与证据哈希；未来实验 signingState 门恢复可用。

### C4 persistCell 结构化契约
- 文件：`apps/api/src/narrative-engine/experiment/l4e-pilot.ts`
- 内容：request 钩子返回 TransportOutcome；settle 额由分类决定；durable 顺序不变；新增 after-reserve-before-response 注入点。
- 验收：T6/T7 窗口语义复跑通过；L4E1_NO_RESERVATION 保留。

### C5 产品传输错误分类
- 文件：`packages/domain/src/provider-protocol.ts`（约 104 行）
- 内容：catch 分类（AbortError→PROVIDER_CANCELLED 保留；其余带 phase/errorClass/code）；recorder error 字段扩展结构化。
- 验收：产品 worker/repository 行为测试全绿（per-job 隔离、attempts 门、lease、drain continue 不变）。

### C6 运行器 v2 + 门禁 v2
- 新文件：`apps/api/scripts/narrative-engine/g2-run.mjs`、`g2-freeze-gate.mjs`
- 内容：三级停止分类、域状态机、熔断、配对块调度、启动探针、结构化传输（真实 fetch 异常映射）、统一 durable 出口、claim、承诺链、七窗口 recover-readonly、resume（仅新票据绑定 priorJournalSha/priorCommitment，只消费 W0/W1/W3/W5）。
- 验收：T1–T5、T8–T12、T14、T16、T18–T22 移植通过；真实 fetch 异常分类用**本地合成 HTTP 服务器**验证（零付费）；STOP_GLOBAL 兼容回归通过。

### C7 compileG2 + 票据 v2
- 文件：`apps/api/src/narrative-engine/n3/g1-plan.ts`（新增 compileG2，不改 compileG1）、`admission.ts`（v2 校验）
- 内容：配对块调度 + scheduleCommitment；票据新增 scheduleCommitment/launchProbePolicy/lane/prior* 字段；blindG1 守卫保留。
- 验收：T15 调度性质通过；旧 G1 票据校验路径回归通过。

### C8 开发车道
- 内容：g2-run 支持 lane=G0_DEV（≤8 格、≤¥0.1、QUARANTINE_AND_CONTINUE、无盲评）；产物标记 DEVELOPMENT_EXPOSED + 暴露登记册写入。
- 验收：G0 票据不消费正式分配；登记册含本轮 3 格事故记录（从 ISOLATION-INCIDENT.md 转录）。

### C9 生产测试套件
- 新文件：`apps/api/scripts/narrative-engine/g2-control-plane.test.mjs`
- 内容：移植 verify/test-runner-v2.mjs 全部 22 项语义 + 本地合成 HTTP 服务器的传输分类测试；纳入现有测试命令。
- 验收：全绿；零网络外联、零凭据。

### C10 文档与交接
- 更新 `docs/research/jx-narrative-n3/`：新增 control-plane-v2.md（引用本交付 04/05），closeout 增补「G1 停止根因裁定 + 账本阻塞解除记录」；不改写历史快照结论。
- 验收：文档区分 [V]/[A]/[S]；G1 历史叙述零篡改。

## 依赖图

C1 → C2 → C3（负责人）→ {C4, C5} → C6 → C7 → C8 → C9 → C10

## 全局验收门

1. 工程测试全绿（含既有 N3/L4d/L4e 回归）。
2. 封存目录哈希清单与执行前一致（建议执行前对 FZ 全目录做 SHA256 清单存档，执行后比对）。
3. 共享账本 audit 链可验证，unknownCalls=0，聚合负债与裁定记录一致。
4. 一次 G0-DEV 真实小样本运行（负责人授权后）产出完整 launch-evidence + 七窗口报告 + 承诺链，且无全局停止。
5. 不产生任何对 G1 已派发请求的重发。