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
| C. 自动重试 | `for attempt < 2`，72 → 最多 144 | 零重试；失败/超时/无响应记 `OUTCOME_UNKNOWN` 并立即停机，绝不重发 |
| D1. 模型未核验 | 只记录 env 里的版本名 | 响应 `model` 必须与请求 id 或声明版本**完全相等**（取消前缀匹配）；另存 `system_fingerprint` |
| D2. 盲态泄露 | `sha256(track\|scene\|sample)-x/-y`，映射与结果同目录 | 随机 id；映射写仓库外密钥；日志无 arm/track/sample |
| D3. 题面脱节 | 事件类型在仓库任何规则引擎中不存在 | 对齐 `PROLOGUE_EVENT_TYPES`；intents/facts 逐字未改；SHA 入账本 |
| D4. 结果不可恢复 | 无日志 | `live-journal.json` 逐行 `CALLING → 结果`；崩溃遗留 `CALLING` 记 `OUTCOME_UNKNOWN` 并停止，不补发 |

自测在开发中实际抓到运行器三个缺陷（`stop()` 被自身 catch 吞、调用上限码被传输层掩盖、`saveId` 按场派生），证明负例不是摆设。最终 10/10 通过，0 unhandled rejection。

**L3a-r2（2026-11-29）九项独立核验**。九项全部成立，无一例外；修复后自测 11/11：

| # | 主张 | 证据（`9ccc1246`） | 裁决与修复 |
|---|---|---|---|
| 1 | authorized-state 不足以代表长局；prose 更贴文学连续性 | 产品 `NarrativeContext` 无前文正文字段；`authorized-state` 只传已结算事件+事实 | 部分成立。两者都不是产品原貌：prose 是**反事实通道**。保留双模式，默认 authorized-state（产品真实通道），结果必须分栏报告，不得合并 |
| 2 | 续跑调用数只算本进程 | `let fetchCalls = 0`，`maxCalls` 同为本进程 | 成立。改为从 journal 累计 `attempted` 行；`maxCalls` 比对累计值 |
| 3 | 预算未覆盖真实请求、指导段、推理 token | 估算用 `JSON.stringify(input)`，漏掉 `literary_guidance` 与系统提示；`outputMaxTokens` 未含推理 | 成立。改为在 fetch 层解析**实际序列化请求体**，输出上界 = `max_tokens + 推理预算` |
| 4 | 失败/超时/未知是否真停 | 无超时；传输错误一律记 `INVALID_PROVIDER` 并继续下一场 | 成立。加 `AbortSignal.timeout`（默认 180s）；任何"已发出但无可用响应"记 `OUTCOME_UNKNOWN` 并停机；续跑需显式 `JX_LIVE_ACCEPT_UNKNOWN=<blindId>` |
| 5 | `JX_LIVE_REASONING` 未进最终请求 | `config.reasoning` 仅存不用；传输层不发 `thinking` | 成立。运行器在 fetch 层把 `thinking:{type}` 与 `reasoning_effort` 写入真实请求体，并有负例断言 |
| 6 | 精确版本不可核验 | `usage.servedModel.startsWith(config.model)` | 成立。改为完全相等（请求 id 或声明版本），另存 `system_fingerprint` |
| 7 | 配置/账本/journal 未绑定 | journal 无指纹 | 成立。journal 存 `binding`（账本 SHA、候选 SHA、模型、价格、档位、上下文、推理、温度）；不符即 `LIVE_CONFIG_DRIFT` |
| 8 | 盲评映射是否真在仓库外 | 仅做 `includes('docs/research')` 子串判断 | 成立（`dist/` 内可绕过）。改为解析绝对路径 + `path.relative(repoRoot,…)` 判定 |
| 9 | 调用顺序能否先完成一对六场 | `for scene … for all trajectories`，前 6 次是 6 条不同轨迹的第 1 场 | 成立。改为 pair-major：一对 (track,sample) 的 6 场×2 arm 共 12 次跑完再换下一对；顺序由账本哈希确定，续跑重放同一序列 |

**诚实说明**：`authorized-state` 模式下，"六场连续"的连续性来自产品真实的记忆通道（已结算事实），不是前文正文——因为产品今天不给 story 角色前文正文。这不是六个独立单场（第 N 场确实依赖第 N-1 场的已结算事实与资源），但也不是小说意义上的连续叙事。能测哪一种，必须在结果里写清楚。另：运行器直接构造 `RoleInput` 并调用真实适配器，提示词组装与产品同源；但上下文**筛选**（调度器的授权过滤）是模拟的，合成 npcId 不会被真实调度器放行。这是已知残余差异，只影响上下文选择，不影响"文风变量"本身。

## 4. 测试与 CI

- 文学模块 + 供应商适配：**28 passed**（原 21）。API 全量 **452 passed / 99 skipped / 0 failed**（原 445）；typecheck 通过。
- `live-runner.selftest.mjs`（L3a-r2）：**11/11**，不触网，0 unhandled rejection。
- `blind-packet.mjs`：合成 journal 验证 1 对 × 6 场 × 2 变体，逐场 A/B 互斥，泄漏检测通过。
- `offline-report`：`defaultOffByteIdentical=true`，`outputContractUnchanged=true`。
- `live-runner`（默认）：`LIVE_NOT_RUN`，退出 0，无外部请求。
- 候选基线 `3a73704d` 的 CI `verify` 在 `test:e2e`（`foundation.cjs:244` "返回山门"点击超时）失败；该 PR 不含任何 web/e2e 文件，`main` 与 #127 同工作流通过，判为 e2e 偶发。本轮已重跑；最终状态以 PR 检查页为准，不在此预判。
- 本机 Node 22.23.2；CI 为 Node 24。未改仓库代码规避。

## 5. L3b 正式生成：准确执行入口

### 5.0 新题面冻结（正式实验前必须先做）

`frozen-holdout.json` 已随本 Draft PR 公开，**不再具备未公开题面资格**。正式实验改用另一独立模型准备的题面，并由 `holdout-freeze.mjs` 在开跑前一次性冻结题面、配置、候选与评测标准。

**给独立出题者的最小契约**（模板 `scripts/experiments/jx-literary-v2/holdout-draft.template.json`）：3 条题线 × 6 场，每场必须给 `playerIntent`（一个具体动作）、`event`（只能是引擎真实发出的 13 种之一）、`facts`（1 条以上已结算事实），并声明 `independence`（作者是谁、没读过哪些稿件）。不需要写正文，不要参考 `reading-draft-v2`、`original-calibration-v2`、`runtime-guidance`。

**冻结命令**（私有题面必须存放在仓库之外，否则等于公开）：

```powershell
node scripts/experiments/jx-literary-v2/holdout-freeze.mjs `
  --draft <仓库外草稿路径>\holdout-draft.json `
  --candidate-sha <被测候选 SHA> `
  --model deepseek-flash --model-version DeepSeek-V4.1-Flash-1017 `
  --reasoning off --temperature 0.8 --output-max-tokens 700 --context-mode authorized-state `
  --out <仓库外路径>\holdout-v1-frozen.json `
  --manifest docs/research/jx-narrative-literary-v2/evidence/holdout-v1-manifest.json
```

仓库内只提交**清单**（哈希、配置、候选、计划、评测线哈希），不提交题面本身。

**冻结时的硬检查**（每条都有负例，`holdout-freeze.selftest.mjs` 7/7）：

| 检查 | 拒绝码 |
|---|---|
| 题线 < 3、每线不是 6 场、场次不连续、trackId 重复 | `HOLDOUT_INVALID:TRACK_COUNT` / `.sceneCount` / `.order` / `.duplicateId` |
| 事件类型不在引擎真实集合内 | `.event:<type>` |
| 意图过短、事实为空/重复、事实只是复述意图 | `.intent` / `.facts` / `.facts.restatesIntent` |
| 作者是实现者本人，或未声明没读过被精修的稿件 | `INDEPENDENCE_SELF_AUTHORED` / `INDEPENDENCE_ACCESS_UNDECLARED` |
| 题面曾公开却仍标 `adoptionEligible: true` | `PUBLIC_CANNOT_BE_ADOPTION_GRADE` / `INDEPENDENCE_ALREADY_PUBLIC` |
| 私有题面写入仓库 | `HOLDOUT_PRIVATE_INSIDE_REPOSITORY` |
| 重复冻结但内容不同 | `HOLDOUT_ALREADY_FROZEN`（改题面必须换 version） |

**运行时的四道锁**（`live-runner.selftest.mjs` 12/12）：

- 题面字节变了 → `LIVE_HOLDOUT_CHANGED`；题面不在预期路径 → `LIVE_HOLDOUT_MISSING`；外部题面未给路径 → `LIVE_HOLDOUT_PATH_MISSING`。
- 「预设采用线」那一节被改 → `LIVE_EVALUATION_CHANGED`（在文末追加新章节不影响哈希）。
- 环境里的模型/版本/协议/推理/上下文与冻结配置不符 → `LIVE_LEDGER_CONFIG_MISMATCH:<key>`。
- 账本标为非采用级（公开题面）而未显式 `JX_LIVE_ALLOW_NON_ADOPTION=yes` → `LIVE_HOLDOUT_NOT_ADOPTION_GRADE`。即：公开题面只能跑先导，永远不能当采用证据。

**本仓库现有账本**已如实标为 `disclosure: PUBLIC`、`adoptionEligible: false`：它只能用于流程演练，结论不得作为 L3 采用证据。

### 5.1 模型、价格与调用

**前置**：作者提供 DeepSeek 平台 API Key（`NARRATIVE_KEY_STORY`）与预算授权。本轮未调用任何付费 API、生产服务或他人凭据。

**推荐模型**（2026-11-29 核验官方文档 [api-docs.deepseek.com/zh-cn/quick_start/pricing](https://api-docs.deepseek.com/zh-cn/quick_start/pricing/)）：

- 模型名 `deepseek-flash`，官方定价页标注的服务版本 `DeepSeek-V4.1-Flash-1017`（旧名 `deepseek-v4-flash` 已下线，请求会由 1017 承接）。协议 `openai-chat`，Base URL `https://api.deepseek.com`，仓库传输层原生支持。
- 单价（人民币，每百万 token）：输入缓存未命中 空闲 ¥1 / 高峰 ¥2；输入缓存命中 空闲 ¥0.02 / 高峰 ¥0.04；输出 空闲 ¥4 / 高峰 ¥8。**高峰为北京时间周一至周五 9:00–12:00、14:00–18:00（不含法定节假日），其余为全天空闲**（周末整段空闲）。
- 思考模式官方默认 `enabled`。本轮运行器**显式发送 `thinking:{type:'disabled'}`**，理由有三：一是仓库共享传输层有一条产品不变量"`completion_tokens` 不得超过 `max_tokens`"，推理 token 会被计入 completion，默认开启会让合法响应被判 `INVALID_PROVIDER_OUTPUT`；二是 700 token 的输出预算只有在关闭推理时才真正约束正文长度；三是费用可预测。若要单独研究推理对文风的影响，须另登记条件（`JX_LIVE_REASONING=high` + `JX_LIVE_REASONING_BUDGET_TOKENS`），不得混入同一实验。

**调用次数**：72（3 题 × 6 场 × 2 采样 × 2 arm）。先导批为 1 对 = 12 次（`JX_LIVE_PAIR=daily-human/1`）。

**费用上界**（实测组合后的请求体，1 token/字符保守换算，输入全按缓存未命中价）：

| 批次 | 调用 | 请求体字符总量 | 高峰价上界 | 空闲价上界 |
|---|---|---|---|---|
| 先导 12 次 | 12 | 21,893 | ¥0.111 | ¥0.055 |
| 全量 72 次 | 72 | 131,128 | ¥0.666 | ¥0.333 |

单次最大请求体约 2.2 KB。**建议硬上限 ¥5.00**（`JX_LIVE_MAX_COST_CNY=5`），是先导上界的 45 倍、全量上界的 7.5 倍。实际费用通常更低：输入按未命中价计是故意高估，且正文很少写满 700 token。

**豆包客户端额度 ≠ 外部 API 费用**。本轮无法通过工具查询豆包客户端余额，故不记录、不估算、不虚构任何额度数值。DeepSeek 侧按官方充值/赠送余额扣费，运行器从 ¥0 累计，不区分余额来源。

**能否用免费额度**：官方定价页未列免费额度；第三方站点所称新账号赠额未经官方核验，不作为依据。

**真实失败停止条件**（任一触发即停，不自动恢复、不自动补发）：

| 码 | 条件 | 恢复方式 |
|---|---|---|
| `LIVE_BUDGET_STOP_BEFORE_CALL` | 下一次调用的请求体上界超预算 | 提高预算后续跑，已完成行跳过 |
| `LIVE_CALL_CAP_REACHED` | 累计调用数达上限（跨续跑累计） | 提高 `JX_LIVE_MAX_CALLS` 后续跑 |
| `LIVE_COST_UNKNOWN` | 供应商未返回 usage | 不恢复；查协议 |
| `LIVE_MODEL_MISMATCH` | 响应 model 与请求 id / 版本不完全相等 | 不恢复；核验模型名 |
| `LIVE_MODEL_UNVERIFIED` | 响应无 model 字段 | 不恢复 |
| `LIVE_OUTCOME_UNKNOWN` | 调用已发出但无可用响应（网络/超时/HTTP/响应被拒），或上次崩溃遗留 `CALLING` | 由作者读该行后决定：若判定可弃，设 `JX_LIVE_ACCEPT_UNKNOWN=<blindId>` 续跑，该场记 `ACCEPTED_UNKNOWN`（正文为空） |
| `LIVE_CONFIG_DRIFT` | 续跑时模型/价格/档位/上下文/推理/温度/账本与上次不符 | 不恢复；确需改条件须重新登记实验版本 |
| `LIVE_TRAJECTORY_GAP` | 轨迹缺前一场 | 不恢复；数据损坏 |
| `LIVE_BLIND_KEY_MISSING_FOR_RESUME` | 有 journal 但找不到盲态密钥 | 不恢复 |

**执行命令**（先导 12 次；环境变量由作者在本机设置，不进仓库）。前置：按 §5.0 冻结新题面，并用 `node scripts/experiments/jx-literary-v2/offline-report.mjs --manifest <manifest> --holdout <私有题面> --out docs/research/jx-narrative-literary-v2/evidence/experiment-ledger.json` 生成账本；否则运行器会以 `LIVE_HOLDOUT_NOT_ADOPTION_GRADE` 拒绝正式运行。

```powershell
$env:JX_LIVE_AUTHORIZATION='AUTHORIZE_72_GENERATIONS'
$env:JX_LIVE_PROTOCOL='openai-chat'
$env:JX_LIVE_BASE_URL='https://api.deepseek.com'
$env:JX_LIVE_MODEL='deepseek-flash'
$env:JX_LIVE_MODEL_VERSION='DeepSeek-V4.1-Flash-1017'
$env:JX_LIVE_REASONING='off'
$env:JX_LIVE_MAX_COST_CNY='5'
$env:JX_LIVE_PRICE_INPUT_CNY_PER_MTOK='2'       # 高峰价；空闲时段可填 1
$env:JX_LIVE_PRICE_OUTPUT_CNY_PER_MTOK='8'      # 高峰价；空闲时段可填 4
$env:JX_LIVE_PRICE_TIER='peak'
$env:JX_LIVE_PRICE_SOURCE_URL='https://api-docs.deepseek.com/zh-cn/quick_start/pricing/'
$env:JX_LIVE_PRICE_VERIFIED_ON='<运行当日 YYYY-MM-DD>'
$env:JX_LIVE_CONTEXT_MODE='authorized-state'
$env:JX_LIVE_TIMEOUT_MS='180000'
$env:JX_LIVE_PAIR='daily-human/1'               # 先导批：一对
$env:JX_LIVE_MAX_CALLS='12'
$env:JX_LIVE_BLIND_KEY_PATH='<仓库外绝对路径>\jx-blind-key.json'
$env:JX_LIVE_HOLDOUT_PATH='<仓库外题面路径>\holdout-v1-frozen.json'   # 5.0 冻结产物；仓库内只需提交 manifest
$env:JX_LIVE_CANDIDATE_SHA='<本次运行的 HEAD SHA>'
$env:NARRATIVE_KEY_STORY='<作者 DeepSeek Key>'
node scripts/experiments/jx-literary-v2/live-runner.mjs --live
```

先导通过后跑余下 60 次：删去 `JX_LIVE_PAIR`、把 `JX_LIVE_MAX_CALLS` 设为 `72`（或直接删该变量，默认即剩余行数），同一条命令续跑。已完成行按 journal 跳过，`sentCalls` 跨续跑累计。

**key 的最简配置**：只需在本机当前会话设置 `NARRATIVE_KEY_STORY`（PowerShell 如上）；运行器只从 `env` 读取，不落盘、不进仓库、不写日志。若希望在多会话复用，可用 `setx NARRATIVE_KEY_STORY "<key>"` 写入用户环境变量；不要把 key 写进任何 `.env` 或提交文件。作者只需提供 key 本身与"授权 72 次、硬上限 ¥5"这句确认，其余变量照抄上表。

**盲评入口**：评阅者只读 `evidence/live-packet.json`（由 `blind-packet.mjs` 从 journal 生成）。包内有两种读法：**轨迹视图**——`T1`/`T2` 是每条实验臂的固定匿名标签，各覆盖 1..6 场，评阅者可连续通读同一条轨迹，不跨臂混读；**逐场视图**——同一 `pairId`、同一 `scene` 下的 `A`/`B` 逐场随机，供成对比较，且与 `T` 标签互不对应。两种视图都不含 arm/track/sample。揭盲映射写在密钥同目录（仓库外）；显式 `--map` 指向仓库内会以 `BLIND_MAP_INSIDE_REPOSITORY` 拒绝且不写任何文件。按 `evaluation-v2.md` 双遍盲读评分后，作者用该映射揭盲。第一批只用于验证运行有效性；不得据其文笔临时改候选再计入同一实验。

**公开后限制**：`frozen-holdout.json` 已随 Draft PR 公开，不再是未公开盲题。用它跑通流程可以；要作为采用证据，须另备新 holdout（本文未创作，避免同一作者既出题又评阅）。

### L3c 接任顺序（拿到授权后照此执行）

1. **先导 12 次**：上表变量 + `JX_LIVE_PAIR=daily-human/1` + `JX_LIVE_MAX_CALLS=12`，跑 `--live`。只判运行有效性：72→12 计数、费用、模型一致、场序连续、首答留存、无重试。**不据文笔改候选**。
2. **核对回执**：`journal.status=LIVE_COMPLETE_UNREVIEWED`；`sentCalls=12`；`spentCny` 与估算同量级；每行 `servedModel` 一致、`systemFingerprint` 已记；`attempted` 全为 true。
3. **余下 60 次**：删 `JX_LIVE_PAIR`，`JX_LIVE_MAX_CALLS=72`，同命令续跑。累计 `sentCalls` 应为 72。
4. **生成盲评包**：`node scripts/experiments/jx-literary-v2/blind-packet.mjs`（默认读 `evidence/live-journal.json` 与 `JX_LIVE_BLIND_KEY_PATH`，写 `evidence/live-packet.json`；标签→blindId 映射写在密钥同目录）。
5. **独立盲评**：另一模型或真人，按 `evaluation-v2.md` 双遍盲读，只读 packet，不读 journal、不读本报告 §3。
6. **揭盲与报告**：作者用仓库外映射揭盲，按 `evaluation-v2.md` 预设采用线裁决；`authorized-state` 与 `prose`（若有）分栏，不得合并。结果回写 `evidence/test-results.md`，并把 journal/packet 中的正文作为证据保留。
7. **停止点**：若任一步出现 `OUTCOME_UNKNOWN`、`CONFIG_DRIFT`、费用超限，停止并记录，不自动补发、不改条件续跑。

**公开后限制**：`frozen-holdout.json` 已随 Draft PR 公开，不再是未公开盲题。本轮用它跑通流程可以；要作为采用证据，须另备新 holdout（本文未创作，避免同一作者既出题又评阅）。

## 6. 与 R1 的接入边界

本轮未读、未改 #127 任何文件。以下为 R1 契约落定后的最小接入要求，各自独立验证：

1. **旧代价召回（D2）**：`continuity.ts` 的 `literaryMemoryProjection` 是纯函数；R1 需在 `narrative-memory-context` 或新可见性投影中提供等价的授权查询（同地点、≤6 最近 + ≤4 旧资源损失）。存储 owner 保持 owner/save 隔离。若接入，应作为**独立实验组**登记，不与文风变量混。
2. **逐字台词归属（D3）**：R1 的后处理应让 `npcUtterances` 在生成前作为明确归属约束，或保留归属结构，不再向散文末尾裸追加。修复后重跑序言与重放测试。
3. **事件类型**：若 R1 引入 `injury.*`、`world.calamity` 等事件族，`guide.ts` 的 epic/aftermath 前缀会自动生效；须补对应场景分类测试，并确认 R1 的 `RoleInput` 仍经 `loadNarrativeSlots`。
4. **前文正文**：若 R1 决定给 story 角色前文正文，须新增 `NarrativeContext` 字段并过 `validateNarrativeContext`；实验的 `prose` 模式届时才成为产品现状。
5. **不动**：共享数据库、存档、权限、权威回合架构、生产默认配置。

## 7. 需要作者提供

最少两件事即可开跑：

1. DeepSeek API Key（官方平台，`https://api.deepseek.com`），只设为本机会话环境变量 `NARRATIVE_KEY_STORY`，不进仓库。
2. 一句预算授权：72 次生成、硬上限 ¥5.00（建议空闲时段运行，实际预计 ¥0.06–0.11 / 12 次）。

可选：指定其他模型（须给官方价格页）；选择 `prose` 上下文模式（须与 authorized-state 分开报告）；指定盲评人（独立模型或真人，作者本人不评）；若要作为采用证据，授权另备未公开 holdout。

## 8. 本轮未做与不做

- 未调用任何真实模型；未访问生产服务或他人凭据。
- 未合并 main、未部署、未改生产默认。
- 未读、未改 R1（#127）与映界。
- 未重跑全仓库 e2e；CI 偶发项以 PR 检查页为准。
- 未接管、未修改、未阻塞 JX-VISION-02（UI / 美术 / 全栈）。文学专项与它是两项独立任务：本专项只走 L0–L5 文学路线，不进入视觉与游戏工程的执行方案，也不占用其排期。
- 未宣称文学指导"已提升"——候选只证明离线可行、运行器只证明能执行纪律；提升与否只能由 L3b + 独立盲读回答。
