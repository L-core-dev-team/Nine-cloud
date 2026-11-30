# L4c.3 实际验证记录

本轮只做**零新增付费 API**的工程验证。所有结果来自本机真实执行；没有真实语义模型、没有真实小模型、没有付费调用。

## 一、环境与命令

工作树：`D:\Nine-cloud-wt\jx-narrative-l4c-integration`  
分支：`narrative/jx-narrative-l4c-integration`  
起点：`53a6e3100d8f45743bae6c0aaf2bb83b8a742877`  
Node：`v22.23.2`（仓库要求 `>=24`，仅 pnpm 警告）  
pnpm：`11.19.0`

```powershell
corepack pnpm --filter @jiuxiao/contracts build
corepack pnpm --filter @jiuxiao/content build
corepack pnpm --filter @jiuxiao/domain build
corepack pnpm -r --filter=!@jiuxiao/scene-studio --filter=!@jiuxiao/scene-gate typecheck
corepack pnpm --filter @jiuxiao/api build
corepack pnpm --filter @jiuxiao/api exec vitest run
corepack pnpm --filter @jiuxiao/api run narrative:fixture
```

说明：仓库根 `pnpm typecheck` 脚本内部再次调用 `pnpm`，本机 PATH 中没有裸 `pnpm`，因此用等价的 `corepack pnpm -r ... typecheck` 执行；6 个包全部通过。

## 二、结果摘要

| 检查 | 结果 |
| --- | --- |
| 工作区 typecheck（6 个包，排除 scene） | **通过** |
| `@jiuxiao/api build`（tsc emit） | **通过** |
| 全 API vitest | **63 files / 555 tests 通过，18 files / 99 integration tests 跳过** |
| narrative-engine 定向 vitest | **13 files / 126 tests 全部通过** |
| `narrative:fixture` | 13 场景通过；12 场、80 场长跑通过；分支重放 40 场通过 |
| 付费 API | **0 次** |
| 生产默认 | 未启用 |
| 远端 #140 | 未修改 |
| 合并 main / 部署 | 未执行 |

`#140` 的 `TS2322` 已在本分支的兼容层中消除；远端 #140 本身仍是旧代码，CI 仍会失败，不能用本分支结果替它宣称通过。

## 三、#129 已知问题对应的新反例

| 问题 | 新／既有证据 | 结果 |
| --- | --- | --- |
| 正文与 trace 不一致 | `actionViolationOutput`、`resourceViolationOutput`、`paymentInversionOutput`；`validate.test.ts` / `semantic.test.ts` | hard 拦截，不 stage |
| 玩家未授权行动 | `refrainClaimOutput`、`refrainScene`；`ACTION_INVERSION` | hard 拦截 |
| 支付变收款 | `paymentInversionOutput`；`ACTION_DIRECTION` | 显式收取为 hard；模糊方向 soft |
| 不在场人物突然行动 | `absentViolationOutput`、`absentActionDeclaredOutput` | 未声明 hard；声明后仍动作 hard |
| 人物秘密泄漏 | `secretLeakOutput`；`FORBIDDEN_FACT` | 旁白直述 hard；记忆/转述语境 soft |
| 合法谎言 | `semantic.test.ts` 新增 quoted lie | `KNOWLEDGE_VIOLATION` soft，不 hard |
| 合法传闻 | `semantic.test.ts` 新增 rumor frame | `FORBIDDEN_FACT` soft |
| 合法回忆／梦境／书信 | `l4c3-audit.test.ts` 回忆中亡者动作 | 不产生 `dead_action_review` |
| 规则结算的非自愿身体行动 | `semantic.test.ts` `volition:'rule_forced'`；`l4c3-audit.test.ts` `settledRuleForced` | 不作为玩家自愿，不 hard |
| 多人物对话与人称 | `personDriftOutput`、`validate.test.ts` | 人称漂移 soft；对白不误判旁白 |
| 感官锚点与实际场景一致 | `l4c3-literary-system.test.ts` + `l4c3-engine.test.ts` | 只取授权、地点匹配；无锚点明确禁止虚构 |
| 宿主时钟缺失 | `l4c3-literary-system.test.ts` no-clock case | 不假设正午、不做时间权重 |
| 多种情绪场型 | `l4c3-literary-system.test.ts` social vs mystery | 不同输入产生不同场型 |
| 持续危机场景 | `l4c3-literary-system.test.ts` 三次 crisis + 高权重事件 | 重复受罚但非禁止；高权重事件仍可改写 |
| 记忆 12／80／100 场 | `engine.test.ts` 12 场；`narrative:fixture` 80 场；`l4c3-literary-system.test.ts` 100 场 | 通过；旧线保留 |
| 旧债务／长期承诺 | 80 场预算 1 仍召回；120 场承诺不 dormant | mandatory + skeletal，不消失 |
| 多玩家／多存档／分支隔离 | `l4c3-transaction.test.ts` | 3 个 scope 隔离；回档不删其他 scope |
| 回档／并发／失败／取消／重试 | `l4c3-transaction.test.ts`、`engine.test.ts` | 同 turn/revision conflict；乱序按 revision 排序；abort 不 stage；重复 commit duplicate |
| 局部修复引发新矛盾 | `engine.test.ts` repair 后仍 hard | 第二次校验后仍 rejected，不 stage |
| 默认关闭不退化 | `l4c3-engine.test.ts` 默认 prompt 不含导演段 | 旧 prompt 行为保持 |
| 修复器引入新 hard | 新增 `rejects when a repair introduces a different hard violation` | 通过 |

## 四、长跑夹具

`narrative:fixture` 实际输出：

- 13 个场景全部通过；
- 12 场：`accepted 12`、`memorySize 12`、`recentScenes 3`、`maxPromptChars 1940`、`promptHasOldDebt true`、`oldForeshadowRetained true`；
- 80 场：`accepted 80`、`memorySize 65`、`maxPromptChars 2511`、`promptHasOldDebt true`、`oldForeshadowRetained true`；
- 分支：从 revision 40 重放 40 场，旧伏笔保留，recent 3 场。

注意：`memorySize 65` 是 `maxEntries` 上限造成的存储压缩，不是“80 场只记住 65 条事实”；长期信号与摘要按规则保留。

## 五、测试覆盖清单

新增／修改的测试文件：

- `l4c3-literary-system.test.ts`：场型、感官、玩家输入边界、80/100 场、义务保护、interactionCount、agenda。
- `l4c3-audit.test.ts`：frame、亡者动作、强制行动、文风 soft、语义模型未使用声明。
- `l4c3-engine.test.ts`：默认关闭、导演注入、恶意玩家文本、旧债务召回、soft review 不拒绝。
- `l4c3-transaction.test.ts`：scope 隔离、并发冲突、乱序 revision、回档、快照、输入不可变。
- `semantic.test.ts`：rumor／quoted lie／rule-forced 三组 frame 降级。
- `engine.test.ts`：repair 引入新 hard 仍 rejected。
- `l4c2-director-enhancements.test.ts`：旧兼容层不再注入玩家原文、不 hard 文学、不 bury 债务。

原有 `validate/project/memory/visibility/adapter/literary-director` 测试仍通过。

## 六、未验证与不能声称的东西

1. **真实语义 auditor 的召回率／误报率**：没有接真实模型。当前 `SemanticAuditor` 测试替身只能证明接口、比较器和 frame 降级逻辑，不能证明真实语义准确性。
2. **真实 8B/14B 文学质量**：没有调用；没有请求体、采样参数、成本或盲评。
3. **1200 字／1200 token 最佳注意力区间**：没有实验证据，不作为结论。
4. **局部单句修复**：没有 span 对齐；只保留整段 repair，修复后必须重新跑 hard 校验。
5. **真实宿主世界时钟**：agenda 步进已测，但真实 R1 时钟接入仍是外部依赖。
6. **真实多玩家并发数据库事务**：只测 `InMemoryNarrativeMemoryStore`；生产数据库未接。
7. **文学质量**：本轮是机制候选，不是产品文学质量达标声明。

## 七、结论

工程候选可运行、可回归、默认关闭；在不接真实模型的前提下，能证明的是状态边界、事实校验、行动方向、记忆义务、事务隔离和 prompt 数据边界，不是“文学已经更好”。

——验证记录完。
