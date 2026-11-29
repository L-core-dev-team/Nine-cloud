# JX-NARRATIVE L4：动态文学叙事引擎

状态：L4b.1 核心引擎加固候选，**实验候选、默认关闭、未采用、未接入产品**。本轮没有新的付费生成，也没有用旧题面重新评估文学质量。

## 一页结论

- L3d 的失败主因不是文笔，而是叙事状态：谁在场、谁知道什么、玩家做了什么。L4 从**契约、投影、校验、事务**开始，而不是继续加长提示词。
- L4b.1 在 #137 旧候选上完成一轮加固：R1 在场权威、五维记忆隔离、生成前信息投影、暂存提交、长期信号、独立语义主张协议、调用/取消/基线统计。
- 已交付 **80 个叙事引擎测试**、**13 个反例场景**、**12 场 / 80 场 / 回档分支**确定性实验，以及 `enabled=false` 时原样转交基线的兼容测试。
- 没有证明文学质量提升。L4 的文学采用必须等 L4d 的新题面、新冻结配置和独立盲评；本轮只证明“状态与工程行为可重复”。
- 没有接入生产：`#129` 的文学 V2 仍是 `NOT_ADOPTED`；本候选没有改 `provider-narrative.ts`、没有改生产开关、没有合并 main。
- 本轮停在 **L4c 文学导演/人物模型的接任点**，不擅自进入真实模型实验。

## 目录

| 路径 | 内容 |
|---|---|
| `apps/api/src/narrative-engine/` | 状态契约、投影、可见性、账本、记忆、存储、提示词、解析、校验、语义协议、引擎、适配器、夹具 |
| `apps/api/scripts/narrative-engine/run-fixture.ts` | 端到端离线运行器，输出证据 JSON |
| `docs/research/jx-narrative-l4/L4A-ARCHITECTURE.md` | 架构、决策、校验边界、后续顺序 |
| `docs/research/jx-narrative-l4/L4B-IMPLEMENTATION.md` | L4b.1 实现、接口、测试、限制、恢复入口 |
| `docs/research/jx-narrative-l4/L4B1-VERIFICATION.md` | 八项源码问题的逐条核验、失败反例、残余缺陷 |
| `docs/research/jx-narrative-l4/L4C-HANDOFF.md` | **L4c 接任入口**：文学愿景、边界、能力、接口、原创方向、分工 |
| `docs/research/jx-narrative-l4/evidence/` | 离线验证记录与确定性运行结果 |

## 最快核验

```powershell
corepack pnpm --filter @jiuxiao/api exec vitest run src/narrative-engine
corepack pnpm --filter @jiuxiao/api run narrative:fixture
corepack pnpm --filter @jiuxiao/api exec tsc -p tsconfig.json --noEmit
```

运行器只使用进程内 fixture provider，不触网、不读私有目录、不写存档。输出在 `evidence/fixture-run.json`。

## 当前实现要点

- **在场**：只有 R1 `presentNpcs` 能产生 `present`；`presenceAuthority:'complete'` 的空名单才是全 `offstage`；名单不可用时是 `unknown`，账本不能提升。
- **隔离**：`NarrativeScope` 覆盖玩家/世界/存档/分支/叙事版本；`NarrativeMemoryStore` 先提供接口与内存实现。
- **可见性**：hidden 知识/角色/信号在生成前移除；private 只给安全提示；`mustNotState` 只给计数。
- **事务**：engine 默认只生成 `stagedMemory`；宿主保存成功后 commit；支持 duplicate/conflict/rollback/snapshot。
- **长期记忆**：`MemorySignal` 保留承诺、债务、伏笔、关系、地点、声音；open signal 不因 recent 窗口溢出而消失。
- **校验**：hard/soft 分级；系统词默认 soft；秘密、缺席行动、支付方向、玩家承诺等结构错误可硬拦；回忆/转述/书信等文学语境有降级路径。
- **语义**：`SemanticAuditor` 只看正文 + redacted state；`compareSemanticClaims` 做确定性对账。本轮没有接真实模型，不冒充召回率。

## 边界

- 只属于 JX-NARRATIVE；不接管、不覆盖、不阻塞 JX-VISION-02（#127、UI、艺术、天光、交互、玩法、全栈）。
- 不修改 #129 的 `narrative/jx-literary-v2` 工作树与冻结证据；#129 作为文学 V2 第一轮研究历史。
- 不合并 main、不部署、不改生产默认、不改 Canon、不改 #135 原创储备。
- 私有题面、原始正文、揭盲映射、API Key、本机绝对路径不上传。
- `jx-v2` 的文学优势与“未达采用线”同时成立；本文件不重新解释 L3d 的冻结结果。

## 继承关系

L4 继承 L3d 的三条结论：文学 V2 有明确文学优势；严重错误集中在在场、知情、行动归属；提示词路线已到边界。L4 不继承 `jx-v2` 的提示词作为默认，也不把 `narrative-literary` 模块当依赖；它在 main 上独立新建 `narrative-engine`，避免依赖 #129 未合并代码。

## 下一阶段

L4c 进入人物声音、幕间生活、独立目标、动态导演、不可靠叙事与非线性结构；L4d 用新题面、新冻结配置和独立盲评做真实文学采用；L4e 才讨论与 R1–R5 主线的整合。接任者从 `L4C-HANDOFF.md` 进入。

——JX-NARRATIVE L4b.1 入口完。
