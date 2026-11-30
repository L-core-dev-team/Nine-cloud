# JX-NARRATIVE L4c.3：多模型综合、机制重构与 L4 候选

状态：L4c.3 集成候选。基于 `#140` head `53a6e310`（`narrative/jx-narrative-l4c-gemini`）叠加，继承 `#137` 与 L4c.1 的完整提交链。**不是 Canon、不是生产默认、未合并 main、未部署、未发起付费 API 调用。**

## 先读结论

L4c.3 没有另造一套文学理论。它做了四件事：

1. 把 L4c.1 的“动态线索召回 / 幕间人生”从纯函数推进到 `LiteraryMemory` 的可选回忆预算、义务保护、快照与回档；默认关闭，旧行为不退化。
2. 把 L4c.2 的固定 `candidates[0]` 场型表替换为使用真实场景输入打分的 `compileSceneIntent`；感官锚点只接受宿主授权的可见事实；原文中的玩家行动摘要不再进入导演目标。
3. 把 L4c.2 的“正则事实审计”降级为 soft review，并引入 frame（旁白／对话／回忆／梦／书信／传闻／幻觉／猜测）与规则强制标记；hard 边界仍由 `validate.ts` 的权威状态校验负责。
4. 给 L4d 留下可冻结的 A/B/C 消融方案、评价维度与成本边界，不把“文档写得好”冒充“产品文学质量已达标”。

## 本轮实际产物

- 新模块：`apps/api/src/narrative-engine/l4c3-literary-system.ts`
- 新审计：`apps/api/src/narrative-engine/l4c3-audit.ts`
- 兼容层：`apps/api/src/narrative-engine/l4c2-director-enhancements.ts`（旧名保留，行为已修正；新代码直接使用 L4c.3）
- 引擎接入：`engine.ts` 的 `director`、`memoryRecall`、`literaryAudit` 三个默认关闭的候选开关
- 测试：`l4c3-*.test.ts` 与既有 13 个 narrative-engine 测试文件，共 **125 项**通过；全 API 为 **554 passed / 99 skipped**（本机）
- 文档：本目录下的设计、继承裁决、T1–T14 处置、验证、文学方法、L4d 配置与交接

## 阅读顺序

1. [L4C3-SYSTEM-DESIGN.md](L4C3-SYSTEM-DESIGN.md)：统一系统边界与数据流。
2. [L4C3-INHERITANCE-LEDGER.md](L4C3-INHERITANCE-LEDGER.md)：多模型成果、作品复核、L4c.2 逐项工程审查。
3. [L4C3-TASK-LEDGER.md](L4C3-TASK-LEDGER.md)：T1–T14 的保留／融合／重构／淘汰。
4. [L4C3-VALIDATION.md](L4C3-VALIDATION.md)：实际执行的测试、反例与未验证边界。
5. [L4C3-METHODS-AND-EXAMPLES.md](L4C3-METHODS-AND-EXAMPLES.md)：可迁移文学方法与正反例。
6. [L4D-EXPERIMENT.md](L4D-EXPERIMENT.md)：A/B/C 消融、冻结协议、评价标准与成本估计。
7. [L4D-HANDOFF.md](L4D-HANDOFF.md)：精确恢复点、PR、未完成项与禁区。

## 最快核验

```powershell
corepack pnpm --filter @jiuxiao/contracts build
corepack pnpm --filter @jiuxiao/content build
corepack pnpm --filter @jiuxiao/domain build
corepack pnpm -r --filter=!@jiuxiao/scene-studio --filter=!@jiuxiao/scene-gate typecheck
corepack pnpm --filter @jiuxiao/api build
corepack pnpm --filter @jiuxiao/api exec vitest run
corepack pnpm --filter @jiuxiao/api run narrative:fixture
```

## 边界

- 只属 JX-NARRATIVE；不触碰 JX-VISION-02、R1–R5、生产默认、数据库、部署、Canon。
- 不修改 `#129`、`#135`、`#140` 的远端内容；不合并或关闭其他协作者的 PR。
- 不把《神识捕风录》的飞升骗局、天道收割、信息／能量相等写成 Canon；它们是文学候选。
- 不把“1200 字／1200 token 最佳注意力区间”当作科学结论；本轮没有真实小模型证据。
- 不把 L4c.3 的自评当作采用；L4d 必须独立出题、独立冻结、独立盲评。

——JX-NARRATIVE L4c.3 入口完。
