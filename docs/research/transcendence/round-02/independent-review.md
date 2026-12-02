# R02 独立反例审查记录

审查者：`/root/genesis_research`。角色为独立反例审查；未修改生产代码，独立拥有 `apps/api/src/services/prologue-v12-independent.test.ts`。本记录区分亲自执行、源码审查、其他代理报告和未验证范围。

## 基准与边界

- 基线：`177d60f0584606e22e44ecfbef2099e322e373bf`，只读工作树 `/workspace/scratch/914b19e157a8/Nine-cloud-r01-observation`。
- 候选：同基线的 `/workspace/scratch/914b19e157a8/Nine-cloud-r02`，本轮规则身份 `prologue-v1.2-transcendence-r02-candidate`。核查时为未提交工作树；精确审核字节留在 `r02-independent-reviewed-sources.json`，最终提交号由 root 归档。
- 研究协议先于本轮实现：`r02-independent-adversarial-protocol.md`。
- 我实际执行了真实 `create → prepareTurn → decide/reduce`、存储事件重放和同步 fallback；只用内存初始存档仓库。没有调用模型，没有操作数据库，没有启动浏览器/共享服务。PG 与浏览器结果由 root 单独记录，不能归为我的亲自验证。

## 基线红证据（亲自执行）

源码：`r02-independent-baseline-probe.mjs`。

```sh
NODE_ENV=test node /workspace/scratch/914b19e157a8/r02-independent-baseline-probe.mjs \
  /workspace/scratch/914b19e157a8/Nine-cloud-r01-observation \
  > /workspace/scratch/914b19e157a8/r02-independent-baseline-red.json
```

退出码 `1`：6 FAIL、4 PASS。v1 与 v1.1 各有 3 个失败：实际清障后首次看渡船仍说“靠不上岸”；首次看落石仍说“堆在渡槽口”；先看再清再看，只返回无新发现的旧式正文而没有当下已清障的证据。每个版本的旧回执/正文不变、稳定线索保留两个对照均通过。无手工修改 gameplay state。

这是两个固定规则版本、预设合法动作序列的反例，不是十个独立统计样本，也不是线上受影响用户规模估计。

## 候选独立测试（亲自执行）

```sh
cd /workspace/scratch/914b19e157a8/Nine-cloud-r02
pnpm exec vitest run apps/api/src/services/prologue-v12-independent.test.ts
```

| 类别 | 数量 | 使用的真实边界 | 核心断言 |
|---|---:|---|---|
| G1 先清后观 | 2 | 实际创建、清障、首次 scan、投影/scene | 新观察明确已清；不新授过时堵塞 clue，不生成其当前锚点 |
| G2/G4 先观后清再观 | 2 | 实际动作、回执重试、投影/scene | `none` 仍有新状态；旧 clue/回执/正文留存；旧回执不成为当前观察 |
| G3 稳定知识 | 1 | 三项实际 study、实际清障、回到渡口再闲谈 | 芦籽、舟具、草痕三项线索跨 revision 保留 |
| G4 版本与重放 | 3 | v1/v1.1/v1.2 实际事件尾重放、receipt runtime selector | 重放等于顺序执行；历史回执仍选原规则；v1.2 不直接重释旧回执 |
| G5 夜间未知 | 2 | 零体力 talk 推进时钟后真实移动/观察 | 未清障路线 47 次 talk→1005→move→1020；已清障路线 44 次 talk，均 blocked/too_dark 且无观察凭据；旧的公开清障知识不被未知观察删除 |
| G6 非相关 revision | 1 | scan→talk→scan | 闲谈只终止本回合观察的新鲜性；已有当前知识与锚点保留；重复观察重新提供当下凭据、不重复授 clue |
| 实际 scope / 目标授权 | 1 | 两个真实 save 的同 revision；真实远端目标拒绝 | 别档回执不能成为本档观察；未在场目标拒绝且不授线索 |
| C 伪造凭据事件 | 12 | 修改真实事件后调用实际 replay | 错条件/缺凭据/错 revision/额外字段/错目标/无条件目标夹 stamp/错 clue/none 夹 clue/白天 blocked/错 branch/save/source 均拒绝 |
| C 稳定目标线索错绑 | 3 | 修改真实舟具回执后调用实际 fallback 与 replay | 错 clueId、scan 错绑 study、错 clueLevel 均拒绝 |
| C 隐藏字段反事实 | 2 | 真实存档副本只改私有 ferry/obstacle 字段 | `worldView`、`sceneSpec`、`approvedPlayerActions` 对这两项字段相等；分别固定公开任务未完成/已完成 |
| C 版本/branch 投影 | 1 | 实际回执修改后 selector / 公共投影 | 混版本拒绝；错误 branch 不成为当前观察；公共回执不带私有障碍字段 |
| **合计** | **30** | **12 项合法运行时旅程 + 18 项组件反例** | **最终全部通过** |

### 新发现与红绿闭环

首次日志 `r02-independent-candidate-first.log`：退出码 `1`，27 PASS / 3 FAIL。失败恰为 C 稳定目标线索错绑：舟具无 condition stamp，原候选 fallback 仅校验 target/method 后委托旧 fallback；错绑 `clue_crow_nest` 等仍可生成正文。该风险先由实现者自审提出，本代理独立构造三种变异并实跑复现，不能宣称完全独立首创发现。

修复由 `/root/main_independent_audit` 实施：新增 `assertDiscoveryBinding`，所有观察目标统一校验 method/result/clueId/clueLevel/blockedReason，无条件目标不能夹带 stamp；fallback 与 replay 共用检查。未修改旧引擎/旧规则。

我读取最小补丁，并在原三项测试中额外加入真实 replay 拒绝断言后亲自复跑。最终日志 `r02-independent-candidate-green.log`：退出码 `0`，30 PASS。原红日志保留。这个反例需要伪造服务端回执或事件，不是已经证明可由玩家操作触发的线上安全漏洞。

## 身份边界（亲自复算及源码审查）

执行：

```sh
node scripts/p1-frozen-rules.mjs --semantic
```

日志 `r02-independent-frozen-semantic.log`：14 个冻结文件检查通过，冻结摘要 `sha256:6bc7b69dfb0b4375e67add179c4a6d718b331066bd49bea7ef5f324b1117eab1`；实际与 pin 均为 `sha256:f305b8cf1d5dad46ce7197f9f5fea85b50cc2c9193a8eb2301dc6f18d55c352e`。

另外独立以 `git show <base>:<path>` 对原始字节核查 22 文件，不依赖 freeze normalizer：14 frozen 文件、v1.1 plugin/content、复用 Canon JSON、旧 approval、author gate、turn-runtime、lock、freeze 脚本全部逐字节一致。每个 SHA-256 在 `r02-independent-identity-check.json`。

只读最终 diff 的结论：

1. v1.2 是新增 ruleVersion，Canon 明确复用 v1.1 字节。`selectGameRuntime` 仍检查规则、Canon、记忆策略与精确 artifact hash；原创建 key 重用现有存档，不隐式迁移。
2. `selectReceiptRuntime` 按 receipt 的规则身份匹配，拒绝混版本与歧义。同步 fallback、模型 narrator、T1 的 render 接入均使用它，不能以当前 host 的 preferred 规则覆盖旧回执含义。
3. `index.ts` 要求 v1.2 显式 flag 且仅 test/development，不接受同时启用 v1.1；T1 隔离入口也显式拒绝 v1.2。旧生产 gate 没有放宽。本轮旧 approval 的存在只证明继承底座身份，不构成新规则作者批准。
4. 新 `currentFacts` 仅在 v1.2 且公开任务完成时退役两项旧堵塞线索；`knownFacts` 和原文引用保留。它不因未披露的私有障碍字段变化而删除知识，也不按所有 revision 整体清空稳定线索。
5. `approved-player-actions.ts` 的实际 diff 仅扩充版本允许列表；新增版本没有引入 ferryState/obstacleState 的动作筛选。组件相等性测试只覆盖这两个私有字段，不能据此声称所有隐藏字段下非干扰性质都成立。
6. 投影与前端的 scope 比较新增 saveId/ruleVersion/canonVersion/canonArtifactHash，保留 revision/branch/place 检查；未带完整 scope 的旧 API 响应走文字回退。这里只完成源码审查与 API/scene 组件测试，跨存档图片迟到与真实 UI 顺序须引用 root 的浏览器证据。

## 仍需明确保留的限制

- 当前规则中的清障是单调、一次性的；没有合法再次堵塞或迟到学习旧事件的动作路径。本轮不声称这两项已可玩，也不以手工改状态替代闭环。
- 观察 stamp 是有限的事件凭据，表达本回合观察的目标条件。它不是一般知识时间逻辑，没有完整 `happenedAt / learnedAt / validUntil` 模型。`currentObservation=null` 不代表玩家一无所知，`none` 不代表对象或障碍不存在。
- 以公开 quest.completed 推导持久清障只在当前有限玩法内有效。将来若增加再次堵塞，必须引入新的公开变更证据与每个命题的有效期，而不是直接查询隐藏真相使 UI 突然失忆。
- 伪造事件检查覆盖本轮新增凭据与线索绑定边界。既有 reducer 仍按可信 RULES 事件的 stateDelta 重放；本轮没有证明任意恶意 stateDelta 都与事件语义一致，也没有验证存储层遭恶意修改后的安全性。
- 30 项测试不是 30 项独立产品功能，更不是统计分布或玩家研究；其中与实现者测试有重叠，独立性来自独立协议、断言和执行，不是另一个外部模型或盲测。

## 归档清单

需由 root 连同最终 commit 归档：

- 正式独立测试：`apps/api/src/services/prologue-v12-independent.test.ts`。
- 协议：`r02-independent-adversarial-protocol.md`。
- 可执行旧基线 probe：`r02-independent-baseline-probe.mjs`，以及原始 `r02-independent-baseline-red.json`。
- 候选原红/最终绿：`r02-independent-candidate-first.log`、`r02-independent-candidate-green.log`。
- 身份证据：`r02-independent-frozen-semantic.log`、`r02-independent-identity-check.json`、`r02-independent-reviewed-sources.json`。
- 本记录：`r02-independent-review-notes.md`。

结论：已发现的狭窄新版本叙事绑定缺口已用可重复红绿测试闭环。当前没有本代理已复现且未解决的真实玩家路径阻塞；可进入 root 的最终数据库、浏览器和完整回归验收。以上不代表生产部署或新 Canon 作者签署批准。


## 仓库内归档复现入口

上述原始记录保持实际运行路径，便于对照原日志。仓库归档映射：probe 位于本目录 `independent-baseline-probe.mjs`，所有日志/JSON/协议位于 `evidence/independent-*`。归档文件与原始 scratch 文件逐字节相同；本说明只追加在审查报告。

从仓库根目录可针对一个独立构建的旧基线 checkout 复跑：

```sh
NODE_ENV=test node docs/research/transcendence/round-02/independent-baseline-probe.mjs /absolute/path/to/checkout-at-177d60f
pnpm exec vitest run apps/api/src/services/prologue-v12-independent.test.ts
node scripts/p1-frozen-rules.mjs --semantic
```

第一条要求指定 checkout 已有来自其自身源码的 `packages/domain/dist` 与 `apps/api/dist`（并按项目正常方式构建其依赖）。该 probe 只测冻结的 v1/v1.1，故即使新候选存在，旧版本三类缺陷仍应保持红色；这是历史兼容意图，不是候选回归。候选的修复由第二条 30 项独立测试证明，两条命令的测试对象不同。probe 接受 argv 仓库路径；未复制或偷偷替换旧规则实现。

归档时 root 正在进行真实浏览器验收并处理画面中旧物体标签的文案问题；此处不继承“浏览器已全部通过”的结论。标签最终差异会追加一次有范围的独立复核。


## 最终中性名称与输入适配复核（亲自执行）

浏览器发现的物体名问题由 root 提出，本代理没有独立重跑浏览器。最终只读复核的最小修复范围：

- `worldView` 仅当规则身份为 v1.2 且物体 ID 为 `obstacle_rockslide` 时，恒定使用“渡槽落石”。不按公开任务或私有障碍字段切换标签，旧 v1/v1.1 标签未变。
- v1.2 独有输入适配识别完整的“观察渡槽落石”“细察渡槽落石”，保留原解析器允许的前后空白、动词与目标之间空白及末尾标点。不是全局文本替换，NPC 对话/引用正文原样进入旧解析器。
- 适配只在继承的可见建议中存在相应观察 ID 时转为结构化动作；调用预先捕获的 inherited `actionSuggestions`，没有递归。规则仍进行目标授权。
- 超过 4000 字、过期 revision、自引用 clarification 等异常入口委托旧解析器，不因新别名绕过原入口限制。
- 原始 free_text intent 不修改。新旧别名产生相同实际观察状态，但请求 fingerprint 不合并；同 key 改原文仍拒绝为 idempotency conflict。只改两条观察建议的 label/text，其他建议保留原行为。

亲自执行：

```sh
pnpm exec vitest run   apps/api/src/services/prologue-v12-independent.test.ts   apps/api/src/services/prologue-v12-review-plugin.test.ts   apps/api/src/services/player-world-view-r02.test.ts
```

最终 `evidence/independent-neutral-final.log`：3 文件 **62/62 PASS**，其中独立测试仍是 30 项，实现者核心测试 23 项，投影测试 9 项；不能把后两组称为本代理独立设计。较早的 59/59 中间验证保存在 `evidence/independent-neutral-first.log`，其后新增的是输入格式/入口边界回归。实现者自行运行的别名旧红日志应由其报告引用，不能归为本代理亲自执行。

原 22 个历史身份文件在最终适配后再次以原始字节和基线比较，全部一致；结果 `evidence/independent-identity-final.json`。最终核查的 14 个候选源码/测试文件 SHA-256 记录在 `evidence/independent-reviewed-sources-final.json`，用于补充此前第一轮 30/30 时的源码快照。

**独立审查结论：无本代理已复现且未解决的阻塞项，可由 root 完成统一提交及最终全量门禁。** 未运行生产环境；此前列出的单调清障、未实现再次堵塞/晚知早事、可信 stateDelta 与浏览器证据边界继续有效。
