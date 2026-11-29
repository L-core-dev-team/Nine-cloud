# JX-NARRATIVE V2 独立工作线

状态：ACTIVE_GUIDE（文学专项候选；不是生产默认配置）。L2 / L3a 已完成，当前入口 [L2-L3A-REPORT](L2-L3A-REPORT.md)。

## 基线与边界（2026-11-29 核验）

- `origin/main`：`684aced90726dc9366cb0f156629a992c5e756a4`。
- 分支：`narrative/jx-literary-v2`；Kimi 候选 `3a73704da61bdc5084b65e83c87960031be6ce5b`（受保护，原版正文未改）；L2/L3a 候选头见 PR #129 实时 head。
- 独立工作树：`D:/Nine-cloud-wt/jx-literary-v2`；主工作区的既有改动、其他 worktree 与 stash 均不接管。
- 文学 V1：来自 #122 / `docs/jx-narrative-literary-v1`，源头 `6241ca995e62221a256cc3601bd481178bb04b24`。仅继承文学规范、原创范例、评测方案和入口；映界资料不在本专项读取、修改或评价范围内。
- 酒馆联合验收：#119 已合并，候选 `9c0724fb7f3573d7eab97766a8b97bb69c859d74`。群聊归属、历史召回、严格多人、保存、刷新和重放为保护性回归，不改写其契约。
- R1：#127 / `claude/jx-exec-r1`，远端 PR 头 `6a1b430612152392540afd6957efd10de71b5555`（2026-11-29 核验）；整条线保持 HOLD，不读取其未提交内容、不提交、不重置、不变基。
- 工具环境：#128 不属于本专项。

## 预计修改范围

1. `docs/research/jx-narrative-literary-v2/`：V2 文学体系、原创校准正文、证据、评阅与接任入口。
2. `apps/api/src/narrative-literary/`（新目录）：默认关闭、版本化的文学指导纯函数与适配候选；不修改 R1 正在开发的回合、可见性和存档实现。
3. `scripts/experiments/jx-literary-v2/` 与相应离线夹具：消息差异、token 预算、12 场回归、冻结题面和实验账本。
4. 若实际源码证明需要其他落点，先在本文件登记，再实施；不得静默扩大范围。

## 与 R1 的文件及行为交叉

以下 #127 文件只读核对，本专项不修改：

- `apps/api/src/card-import/service.ts`
- `apps/api/src/card-import/local-runtime.ts`
- `apps/api/src/card-import/group-instructions.test.ts`
- `apps/api/src/services/postgres-server-turn.ts`
- `apps/api/src/services/narrative-publication.integration.test.ts`
- `apps/api/src/services/server-turn.integration.test.ts`

即使文件不同，可信指令层级、提示词注入顺序、上下文裁剪、人物知情范围、叙述生成与保存仍属行为交叉。独立模块只接受显式、已授权的数据投影，不读取私有存档，不自行结算世界事实；最终生产接入等待 R1 契约。

## 验证入口

- 文学模块聚焦测试：`pnpm --filter @jiuxiao/api exec vitest run src/narrative-literary`
- API 回归：`pnpm --filter @jiuxiao/api test`
- 类型检查：`pnpm --filter @jiuxiao/api typecheck`
- 实验运行器负例（不触网）：`node scripts/experiments/jx-literary-v2/live-runner.selftest.mjs`
- 离线实验与 12 场回归：`offline-report.mjs`、`degradation-probes.mjs`，准确命令见 `technical-contract.md`。
- 真实供应商 A/B：`LIVE_NOT_RUN`；没有额外授权、模型版本、预算和停止条件，不调用。

## 默认行为与回滚

默认关闭。候选只能通过独立实验入口显式选择，不改变生产模型路由、UI、数据库、权限、部署或权威游戏规则。回滚是不选择候选版本；若后续有最小适配接入，必须另附契约、测试和 R1 集成条件。
