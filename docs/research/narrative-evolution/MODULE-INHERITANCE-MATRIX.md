# 模块继承与待复核矩阵

状态：研究级建议，不是实际代码已迁移证明。Pro 应补齐每行历史/当前精确 path:line、测试、运行证据、冲突裁决、真实目标实现。

| 能力 | 历史来源 | 初步取舍 | 验证重点 |
|---|---|---|---|
| 叙述体任务框架 | L3 guide/adapter；N1 | 改良继承 | 避免摘要和固定菜单，动作场型适配 |
| 人称、负向意图、行动归属 | L3→L4 | 继承契约 | 不代玩家行动，不将沉默写成消失 |
| 在场/知情与可见性 | L4a/b | 保留权威 | 完整名单、unknown、跨分支、权限先过滤 |
| 暂存提交与回档 | L4b | N3-H 单一持久化实现 | 同一事务/版本/删除纪元，不能复活 |
| open 承诺/债务 | L4b/c | 改良继承 | 不被近期窗口淘汰，合法结算 |
| 人物七核/五账/幕间 | L4c | 选择性融合 CharacterSituation | 真实自主事件，非模型直接写状态 |
| 多视角/不可靠叙述 | L4c | 继承合法表达 | 陈述/信念/传闻/客观事实分开 |
| 多轴导演 | L4c/N2/N3 | 改良、允许不启用 | 场型真实映射，避免全 vitality |
| 具体动作/空间/身体/悬念 | L3/N2/N3-H | 提炼方法，非照抄正文 | 独立情境可泛化，危机/修炼/书信 |
| 前史与声音记忆 | L3/N1/N2/N3 | 按需、分层 | 不把旧正文升权威，不机械复述 |
| 权威命题编译/证据 | L4d | 保留可证明机制 | 稳定事件ID，区分未提/矛盾/未决 |
| 万能语义Auditor | L4d | 拒绝默认在线 | 真实误报漏报，不新增付费重写 |
| 模型trace | N1/N2 | 不恢复重复权威 | 多项结算独立，程序真实回执 |
| SceneBrief | N3/H | 优化创作视图 | 完整命题、时间、观察者、当前优先 |
| StoryOpportunity | N3/H | 条件启用 | 真实规则、无剧透、无强制菜单 |
| 事实/引语锚点 | N3/H | 唯一呈现责任 | 2B紧邻重复；不同话轮合法回声 |
| 直接正文协议 | H | 保留 | 真实供应商能力，首稿保全 |
| 共享传输、计量 | H | 保留 | 身份不符也保存usage，真实请求ID |
| 未知费用与隔离 | H | 保留 | 追加认列，域/全局安全，不重发 |
| worker/lease/finishOne | H | 保留 | 并发、fencing、撤回、迟到、重启 |
| 配对块调度 | H | 保留实验能力 | 全分母、同事实与模型、无补采样 |
| 文学/反馈/交互分离 | N3/H | 完善 | R4/映界/命运玩法共享修订 |
| 长轨迹验证 | L3/L4/N3 | 继承方法 | 实际人物、长记忆、规则事件、无污染 |

不得将所有行当成必须增加的新模块；允许证明冗余后合并、替代或删除。稳定底座与创作策略分开。未读 N3-H 本机源码之前，不填写虚构目标 path 或标为已实施。


## 2026-12-06 源码入口补充

下表只补已经核到的历史路径。它不改变上面的取舍，也不把任何一行标成已经在 Omega 中实现。N3-H 列是 `76994714` 上的当前文件。

| 能力 | 可打开的历史入口 | N3-H 树上的对应文件 |
|---|---|---|
| 叙述体任务框架 | `b0694be7` `narrative-literary/guide.ts`、`adapter.ts` | `n3/brief.ts`、`n3/draft.ts` |
| 在场、知情、可见性 | `e4e8c398` `visibility.ts`、`project.ts` | 仍在 `narrative-engine/visibility.ts`、`project.ts`；结算白名单在 `n3/settlement.ts` |
| 暂存、回档、删除世代 | `e4e8c398` `store.ts` | `n3/repository.ts`、`n3/schema.sql` |
| 人物与导演设计 | `7e44e3f7` `L4C-CHARACTERS.md`、`L4C-DIRECTOR.md`；`164b6480` `literary-director.ts` | `n3/types.ts` 的 `CharacterSituation`、`SceneDirection`；前代 `literary-director.ts` 仍在树上 |
| N0 / N1 / N2 | `920d6d1d` `experiment/l4e.ts` 的 `ARMS` | 不在 N3 策略枚举里。N1-R 是新的对照策略 |
| N1-R 与 N3-H | 无更早的独立分支 | `n3/types.ts` 的 `n1rPolicy` 与 `n3Policy` |
| 直接正文协议 | DeepSeek 草案 `archive/deepseek/proposed-contract.ts` | `n3/draft.ts`、`n3/provider-wire.ts` |
| worker、lease、finishOne | GLM 方案 `archive/glm/` | `n3/runtime.ts`、`n3/repository.ts` |
| 未知费用 | Qwen `archive/qwen/04-修复架构.md` | `experiment/l4d-spend-ledger.ts`、`scripts/narrative-n3/hardened-control.mjs` |
| 呈现与映界契约 | 映界仓库另行阅读 | `packages/contracts/src/narrative-n3.ts`；文档状态 `NOT_INTEGRATED` |

精确行号会随阅读提交变化。Pro 应在 `76994714` 上自行定位函数，不要沿用本表以外的想象路径。
