# L2 独立文学终审与 L3a 实验准入报告

审阅与执行：GLM 5.4（本轮）。日期：2026-11-29。分支：`narrative/jx-literary-v2`，PR [#129](https://github.com/L-core-dev-team/Nine-cloud/pull/129)（Draft，不合并 main，不部署，不改生产默认）。

本报告接续 Kimi K3.1 Pro 的 L0/L1 与 L3 离线准备，以及 GPT 对 R1（#127）的独立终审。R1 的工作树、分支与文件本轮未读、未改。

## 0. 分层状态

| 层 | 状态 | 证据 |
|---|---|---|
| L2 文学编辑评阅 | **DONE**（不同模型对原创校准作品的独立评阅；不是真实 A/B 盲评） | [l2-independent-review.md](l2-independent-review.md) `c69476e1`；[l2-comparison.md](l2-comparison.md) |
| L2 原创精修与新增 | **DONE** | [reading-draft-v2.md](reading-draft-v2.md)；[original-calibration-v2.md](original-calibration-v2.md) |
| L2 文学规范与运行时指导提升 | **DONE**（候选，效果未实测） | [literary-manual-v2.md](literary-manual-v2.md)、[runtime-guidance.md](runtime-guidance.md)、`guide.ts` |
| L3 实验准备（运行器、题面、账本、负例） | **DONE / LIVE_NOT_RUN** | `live-runner.mjs`、`live-runner.selftest.mjs` 10/10；[technical-contract.md](technical-contract.md) L3a 节 |
| L3 真实模型生成 | **LIVE_NOT_RUN**（无调用授权） | 本文第 5 节 |
| 真实 A/B 独立盲评 | **NOT_RUN** | 依赖 L3b |
| L4 工程整合 | **HOLD**（等 R1 契约） | 本文第 6 节 |

## 1. L2 独立审查结论

**Kimi 的作品是合格且高于平均的类型短篇；它的文学系统是清醒的、诚实的、克制的；它最大的问题与它的美德同源——太有礼貌，不愿把人物推到难堪处，也不愿把世界推到奇异处。**

首轮审稿在读作者自评之前固定（`c69476e1`）。核对 GPT 六条：全部成立。另增四条事实矛盾（晏红鱼父亲时间线、贺兰霄父母主语断裂、"三日回报"与"六日船程"、程雨眠再开西闸零回响）与四条风格惯性（"不是…而是…"约十五处、叙述者总结、三篇皆以悬笔收束、修仙透明）。

与 Kimi 自评对照：Kimi 自评诚实且定位准确，但把问题归在可控技术（铺垫时机、对白完整度），回避了"这个修仙世界为什么值得住进去"。Kimi 认为 epic 段风险是形容词过多；我的判断相反——原稿最不冗长的恰是唯一奇观段，风险是不敢写大。

### 精修原则

保留 Kimi 真正好的东西（三文钱开场、蒲五福全部台词、四处最佳意象、庙祝的民间逻辑、吃肉、两次结账、燕子）。修事实、修人物、修铺垫，并给世界加入一件真正属于修仙文明的东西。全部十四项修订见精修版文末清单。核心结构变化：

- 沈照有了会在压力下出卖他的习惯（数数），败因从"不知道没符"变成"身体不肯承认没符"，第六场第一次停止数。
- 铁盒里的名册在第三章就写出"钟闸同炉"，副轴不再迟到。
- 贺兰霄有了腿、年纪、和他父亲写的那份公文；他全篇只剩一句格言，在蹲着淋雨时说。
- 晏红鱼只做孩子会做的事：问"你阿娘在不在钟上"，用铜钉往钟片上刻"程照水"，刻歪了不改。
- 修仙作为制度进入：潮苔—符纸经济、传讯贝、三位金丹报账式的不来。
- 程雨眠站在母亲站过的闸轮前，手抖。两行，无台词。
- 结尾不再悬笔：蒲五福拿一文钱来找人退，坐在门槛上等。玩家的选择仍留白。

### 新增《海市》

补 V2 范例没有展示的能力：奇观作为制度（六十年一次的市场、准入规则、货物、挑夫）、力量改变代价的分配（练气能进、凡人用年换、金丹太重不能进）、代价由他人一起承担（母亲十年的每日描述）、规则不被解释。

## 2. 文学规范与运行时指导的实际提升

**手册**（`literary-manual-v2.md`）增补三段：奇观先成为制度再成为场面；力量改变的是代价的分配；主人公需要会在压力下出卖他的习惯。反模板增补四条已证实的惯性：格言密度、"不是…而是…"、彼此完全理解、悬笔收尾。

**运行时**（`guide.ts`）：
- 核心由原则改为动作入口（"从最难开口的一件事写起"），直接禁止格言式纠正句与旁白总结，允许人物误判。字符 +276 → +361。
- 场景匹配对齐产品真实事件类型。**修复前，`item.consumed`——产品里真正的"用掉了"事件——会被归入 daily 并被要求写得轻快。** 现归 aftermath。`epic`/`injury.*` 为 R1 预留，规则未发出前不触发。

未做、也不应做的：把手册注入模型；为六类场景加更多段；用文档冒充文学进步。

## 3. L3a 实验运行器实质修复

源码核验确认 GPT 初审 A/B/C 全部成立，并发现 D 项中的四个新问题。修复后每条不变量对应一个负例（[technical-contract.md](technical-contract.md) 表）。

| 原缺陷 | 源码证据（`3a73704d`） | 修复 |
|---|---|---|
| A. 无轨迹继承 | `context: { npcMemories: [] }`，receipt 只含当前行 | 同 (track, sample, arm) 按场顺序；第 N 场经产品 `npcMemories` 通道读第 1..N-1 场已结算事实；`prose` 模式可带同轨迹前文，须标注为验证 R1 契约而非产品现状 |
| B. 预算未执行 | `JX_LIVE_MAX_COST_CNY` 只校验 >0 并回显 | 调用前按有来源、30 日内核验的单价做上界估算；到线即停；无 usage 即停 |
| C. 自动重试 | `for attempt < 2`，72 → 最多 144 | 一次调用；失败记 `INVALID_PROVIDER`；连续 3 / 累计 8 停止 |
| D1. 模型未核验 | 只记录 env 里的版本名 | fetch 层捕获响应 `model`，前缀不符即停 |
| D2. 盲态泄露 | `sha256(track\|scene\|sample)-x/-y`，映射与结果同目录 | 随机 id；映射写仓库外密钥；日志无 arm/track/sample |
| D3. 题面脱节 | 事件类型在仓库任何规则引擎中不存在 | 对齐 `PROLOGUE_EVENT_TYPES`；intents/facts 逐字未改；SHA 入账本 |
| D4. 结果不可恢复 | 无日志 | `live-journal.json` 逐行 `CALLING → 结果`；崩溃遗留 `CALLING` 记 `OUTCOME_UNKNOWN` 并停止，不补发 |

自测在开发中实际抓到运行器三个缺陷（`stop()` 被自身 catch 吞、调用上限码被传输层掩盖、`saveId` 按场派生），证明负例不是摆设。最终 10/10 通过，0 unhandled rejection。

**诚实说明**：`authorized-state` 模式下，"六场连续"的连续性来自产品真实的记忆通道（事实），不是前文正文——因为产品今天不给 story 角色前文正文。这不是六个独立单场（第 N 场确实依赖第 N-1 场的已结算事实与资源），但也不是小说意义上的连续叙事。能测哪一种，必须在结果里写清楚。

## 4. 测试与 CI

- 文学模块 + 供应商适配：**28 passed**（原 21）。API 全量 **452 passed / 99 skipped / 0 failed**（原 445）；typecheck 通过。
- `live-runner.selftest.mjs`：**10/10**，不触网。
- `offline-report`：`defaultOffByteIdentical=true`，`outputContractUnchanged=true`。
- `live-runner`（默认）：`LIVE_NOT_RUN`，退出 0，无外部请求。
- 候选基线 `3a73704d` 的 CI `verify` 在 `test:e2e`（`foundation.cjs:244` "返回山门"点击超时）失败；该 PR 不含任何 web/e2e 文件，`main` 与 #127 同工作流通过，判为 e2e 偶发。本轮已重跑；最终状态以 PR 检查页为准，不在此预判。
- 本机 Node 22.23.2；CI 为 Node 24。未改仓库代码规避。

## 5. L3b 正式生成：准确执行入口

**前置**：作者提供 DeepSeek 平台 API Key（`NARRATIVE_KEY_STORY`）与预算授权。本轮未调用任何付费 API、生产服务或他人凭据。

**推荐模型**（2026-11-29 核验官方文档 [api-docs.deepseek.com/zh-cn/quick_start/pricing](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)）：

- 模型名 `deepseek-flash`，实际服务 `DeepSeek-V4.1-Flash-1017`。
- 协议 `openai-chat`，Base URL `https://api.deepseek.com`。仓库 `provider-protocol.ts` 原生支持，无需新适配。
- 单价（人民币，每百万 token）：输入缓存未命中 空闲 ¥1 / 高峰 ¥2；输出 空闲 ¥4 / 高峰 ¥8。高峰：工作日 01:00–04:00 与 06:00–10:00 UTC，即北京时间 09–12、14–18；周末全天空闲。
- 思考模式默认开启；仓库传输层不发送推理参数，两 arm 一致。产品 slots 配置亦未设，故与产品默认一致。

**调用次数**：72（3 题 × 6 场 × 2 采样 × 2 arm），恰 72 次 fetch，不重试。

**预算**：输出上限 700 token/次；输入 authorized-state 模式 ≤ 约 2,000 token/次，prose 模式 ≤ 约 5,000。按高峰价最坏估算：authorized-state ≈ ¥0.70，prose ≈ ¥1.12。**建议硬上限 ¥5.00**（`JX_LIVE_MAX_COST_CNY=5`），为最坏情况 4 倍以上余量；建议在空闲时段运行。运行器的调用前估算按 1.5 token/字符上界，会比实际保守，¥5 足够。

**能否用免费额度**：官方文档页未列免费额度；第三方站点称新账号赠 $5，未经官方核验，不作为依据。若作者账号有赠送余额，运行器按同一单价从 ¥0 累计，不区分余额来源。

**真实失败停止条件**（任一触发即停，不自动恢复）：

| 码 | 条件 | 恢复方式 |
|---|---|---|
| `LIVE_BUDGET_STOP_BEFORE_CALL` | 下一次调用上界估算超预算 | 作者提高预算后重跑，已完成行跳过 |
| `LIVE_COST_UNKNOWN` | 供应商未返回 usage | 不恢复；查协议 |
| `LIVE_MODEL_MISMATCH` | 响应 model 与请求前缀不符 | 不恢复；核验模型名 |
| `LIVE_STOP_CONSECUTIVE_FAILURES` | 连续 3 次供应商失败 | 作者决定；失败行保留为 INVALID |
| `LIVE_STOP_MAX_FAILURES` | 累计 8 次失败 | 同上 |
| `LIVE_OUTCOME_UNKNOWN` | 上次运行在调用中途终止 | 作者裁定该行作废；不补发 |
| `LIVE_TRAJECTORY_GAP` | 轨迹缺前一场 | 不恢复；数据损坏 |

**执行命令**（环境变量由作者在本机设置，不进仓库）：

```powershell
$env:JX_LIVE_AUTHORIZATION='AUTHORIZE_72_GENERATIONS'
$env:JX_LIVE_PROTOCOL='openai-chat'
$env:JX_LIVE_BASE_URL='https://api.deepseek.com'
$env:JX_LIVE_MODEL='deepseek-flash'
$env:JX_LIVE_MODEL_VERSION='DeepSeek-V4.1-Flash-1017'
$env:JX_LIVE_REASONING='default-on'
$env:JX_LIVE_MAX_COST_CNY='5'
$env:JX_LIVE_PRICE_INPUT_CNY_PER_MTOK='2'      # 高峰价，保守
$env:JX_LIVE_PRICE_OUTPUT_CNY_PER_MTOK='8'     # 高峰价，保守
$env:JX_LIVE_PRICE_SOURCE_URL='https://api-docs.deepseek.com/zh-cn/quick_start/pricing/'
$env:JX_LIVE_PRICE_VERIFIED_ON='<运行当日 YYYY-MM-DD>'
$env:JX_LIVE_CONTEXT_MODE='authorized-state'   # 或 'prose'，须在结果中标明
$env:JX_LIVE_BLIND_KEY_PATH='<仓库外绝对路径>\jx-blind-key.json'
$env:NARRATIVE_KEY_STORY='<作者 DeepSeek Key>'
pnpm --filter @jiuxiao/domain build; pnpm --filter @jiuxiao/api build
node scripts/experiments/jx-literary-v2/live-runner.mjs --live
```

**盲评入口**：评阅者只读 `evidence/live-journal.json`（含 `output`、`scene`、盲态 id，无 arm）。按 `evaluation-v2.md` 双遍盲读评分后，作者用仓库外密钥揭盲。

**公开后限制**：`frozen-holdout.json` 已随 Draft PR 公开，不再是未公开盲题。本轮用它跑通流程可以；要作为采用证据，须另备新 holdout（本文未创作，避免同一作者既出题又评阅）。

## 6. 与 R1 的接入边界

本轮未读、未改 #127 任何文件。以下为 R1 契约落定后的最小接入要求，各自独立验证：

1. **旧代价召回（D2）**：`continuity.ts` 的 `literaryMemoryProjection` 是纯函数；R1 需在 `narrative-memory-context` 或新可见性投影中提供等价的授权查询（同地点、≤6 最近 + ≤4 旧资源损失）。存储 owner 保持 owner/save 隔离。若接入，应作为**独立实验组**登记，不与文风变量混。
2. **逐字台词归属（D3）**：R1 的后处理应让 `npcUtterances` 在生成前作为明确归属约束，或保留归属结构，不再向散文末尾裸追加。修复后重跑序言与重放测试。
3. **事件类型**：若 R1 引入 `injury.*`、`world.calamity` 等事件族，`guide.ts` 的 epic/aftermath 前缀会自动生效；须补对应场景分类测试，并确认 R1 的 `RoleInput` 仍经 `loadNarrativeSlots`。
4. **前文正文**：若 R1 决定给 story 角色前文正文，须新增 `NarrativeContext` 字段并过 `validateNarrativeContext`；实验的 `prose` 模式届时才成为产品现状。
5. **不动**：共享数据库、存档、权限、权威回合架构、生产默认配置。

## 7. 需要作者提供

1. DeepSeek API Key 与 ¥5 预算授权（或指定其他模型并给出官方价格页）。
2. 运行时段偏好（建议空闲时段）。
3. `JX_LIVE_CONTEXT_MODE` 选择：`authorized-state`（产品现状）或 `prose`（验证 R1 契约）。
4. 盲评人：独立模型或真人；作者本人不评。
5. 若要作为采用证据：授权另备未公开 holdout。

## 8. 本轮未做与不做

- 未调用任何真实模型；未访问生产服务或他人凭据。
- 未合并 main、未部署、未改生产默认。
- 未读、未改 R1（#127）与映界。
- 未重跑全仓库 e2e；CI 偶发项以 PR 检查页为准。
- 未宣称文学指导"已提升"——候选只证明离线可行、运行器只证明能执行纪律；提升与否只能由 L3b + 独立盲读回答。
