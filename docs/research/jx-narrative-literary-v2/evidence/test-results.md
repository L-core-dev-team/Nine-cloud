# 实际测试证据

基线 SHA：`684aced90726dc9366cb0f156629a992c5e756a4`。

首轮代码候选 SHA：`b44f1a006bf5e0f463a0a534c194f55d9986863b`。其后仅有探针/运行器修正、测试加强和文档收口；最终候选 HEAD 以 Draft PR 为准。

环境：Windows，Node `v24.16.0`，pnpm `11.19.0`。早期探针也在 Node `v22.23.2` 下运行过，因仓库要求 Node >=24，最终构建以 Node 24 结果为准。

## 探针 RED → GREEN

1. 新适配器行为桩首次运行：12 项中 9 项因候选指导、场景分类和非法开关未实现而失败，3 项默认兼容通过；这是行为 RED，不是依赖或编译错误。
2. 实现后适配器与原供应商回归：18/18 通过。
3. 当前 `loadNarrativeSlots` 接入探针先得到 1 项有效 RED（请求中没有 `literary_guidance`），最小修改装配后转 GREEN。
4. 十二场测试初次出现预期数组写错（实际最近六条为 5–10）；只修正测试算术，没有改实现来迁就错误预期。最终 3/3 通过。

## 聚焦回归

命令：

```powershell
pnpm --dir <worktree> --filter @jiuxiao/api exec vitest run src/narrative-literary src/services/provider-narrative.test.ts
```

结果：文学专项 16 项，原供应商 5 项，共 21 项通过。

覆盖：默认逐字节兼容、显式开关、非 story 隔离、非法配置、实际 prompt 上限、供应商错误、当前加载器可达、六类场景、十二场损失与反向轨迹、地点隔离、固定历史上限和来源保留。

## API 全量

命令：

```powershell
pnpm --dir <worktree> --filter @jiuxiao/api test
```

结果：

- 测试数据库守护：7/7 通过。
- Vitest：52 files passed，18 files skipped。
- Tests：445 passed，99 skipped，0 failed。
- 跳过项均为需要 PostgreSQL、Supabase、邮件或其他外部集成条件的测试；本专项未伪造这些集成结论。

另执行群聊/历史/记忆/后处理/文学聚焦组合，实际发现并运行 9 个文件、64 项测试，全部通过。

## 类型与构建

- `pnpm --dir <worktree> --filter @jiuxiao/api typecheck`：通过。
- 首次根构建因 corepack 子脚本环境中没有 `pnpm` 可执行入口而失败；没有修改仓库代码规避。
- 使用临时 pnpm shim 和 Node 24 后，`pnpm --dir <worktree> build`：通过。
- 构建中 Canon runtime 1.0 核验：34 confirmed entries，receiptsComplete=true，私有来源元数据排除。
- API TypeScript build 与 Web Vite build 均通过。

## 离线报告与退化探针

```powershell
node scripts/experiments/jx-literary-v2/offline-report.mjs
node scripts/experiments/jx-literary-v2/degradation-probes.mjs
node scripts/experiments/jx-literary-v2/live-runner.mjs
```

- `offline-report`：生成 72 条 `LIVE_NOT_RUN` 账本、盲态映射和 token 报告。
- `degradation-probes`：输出 `OFFLINE_REPRODUCED_NO_MODEL_CALL`，复现指导真空、最近窗口损失和孤儿台词。
- `live-runner` 无 `--live`：只输出 `LIVE_NOT_RUN: 72 frozen generations`，退出 0，没有外部请求。
- `token-report.json`：默认 off 请求体相等=true，输出契约相等=true。

## 真实实验与盲读

- 外部模型 API：未调用。
- 生产服务与凭据：未访问。
- 72 次生成：实验设计，不是已执行次数。
- 真实生成速度、供应商计费 token、费用、长局模型稳定性：未知。
- 独立模型/人工盲读：未运行。
- 作者模型初评：见 `author-review.md`，不参与采用门槛。

## L2 / L3a（GLM 5.4，2026-11-29）

环境：Windows，Node `v22.23.2`（仓库要求 ≥24；本轮未改仓库代码规避，`tsc`/`vitest`/脚本在该版本下全部通过，CI 以 Node 24 为准）。

### 文学

- 独立首轮审稿在读作者自评前提交：`c69476e1`。与自评对照：`l2-comparison.md`。
- 精修版 `reading-draft-v2.md`，原版未改；修订清单十四项附于文末。
- 新增原创 `original-calibration-v2.md`《海市》及一条"形容词冒充奇观"反例。
- 手册增补三处（奇观作为制度、力量改变代价分配、主人公的习惯），反模板增补四条惯性。

### 代码

`guide.ts`：aftermath 识别 `item.consumed / item.depleted`。修复前，产品真正的"用掉了"事件会被归入 daily 并被要求写得轻快。

```powershell
pnpm --filter @jiuxiao/api exec vitest run src/narrative-literary src/services/provider-narrative.test.ts
```

结果：3 files，**28 passed**（原 21；场景分类新增 7 条真实事件类型用例）。默认逐字节兼容、非 story 隔离、非法配置、实际上限、错误传播、加载器可达均继续通过。

`pnpm --filter @jiuxiao/api typecheck`：通过。
`pnpm --filter @jiuxiao/api test`：测试数据库守护 7/7；Vitest 52 files passed / 18 skipped；**452 passed / 99 skipped / 0 failed**（原 445，+7 为场景分类新用例）。

### 实验运行器

```powershell
node scripts/experiments/jx-literary-v2/live-runner.selftest.mjs
node scripts/experiments/jx-literary-v2/offline-report.mjs
node scripts/experiments/jx-literary-v2/live-runner.mjs
node scripts/experiments/jx-literary-v2/degradation-probes.mjs
```

`live-runner.selftest.mjs`：**10/10 PASS，0 unhandled rejections**，进程内 fetch 替身，不触网。

| 负例 | 击穿的错误实现 | 本轮是否实际抓到缺陷 |
|---|---|---|
| 全量顺利路径：每计划一次调用、同轨迹前文、无 arm 泄露、盲态 id 随机 | 跨轨迹继承、`-x/-y` 后缀 | 是：初版 `saveId` 按场次派生，同轨迹跨场不一致 |
| authorized-state 模式 | 把前文正文当产品现状 | 否（文档口径问题） |
| 预算第二次调用前拒绝 | 只记录预算不执行 | 否 |
| 供应商失败不重试 | 自动补发 | 否 |
| 连续三次失败停止 | 无停止条件 | 否 |
| 缺 usage 即停 | 估算冒充费用 | 是：`stop()` 在 try 内被自身 catch 吞成 `INVALID_PROVIDER` |
| 模型不一致停止 | 只记录请求版本 | 是（同上） |
| 恢复：完成行跳过、`CALLING` 记 `OUTCOME_UNKNOWN` 不补发 | 结果未知自动重发 | 否 |
| 调用上限与配置门 | 自己的停止码被传输层 `PROVIDER_UNAVAILABLE` 掩盖 | 是：改为 `pendingStop` 侧信道 |

`offline-report.mjs`：72 条 `LIVE_NOT_RUN`，`defaultOffByteIdentical=true`，`outputContractUnchanged=true`，候选 +361 字符。
`live-runner.mjs`（无 `--live`）：`LIVE_NOT_RUN: 72 frozen generations`，退出 0，无外部请求。
`degradation-probes.mjs`：`OFFLINE_REPRODUCED_NO_MODEL_CALL`。

### 前置发现（GPT 初审未列）

- `frozen-holdout.json`、`guide.ts`、`continuity.ts` 使用的事件类型（`resource.consumed`、`combat.started`、`relationship.changed`、`world.observed` 等）在仓库任何规则引擎中都不存在；产品今天只发出 `PROLOGUE_EVENT_TYPES` 的 13 种。实验原设计会在产品永远不会产生的场景分类上测试文风。已在任何真实运行前对齐。
- 传输层只读 `completion_tokens`，丢弃 `prompt_tokens` 与响应 `model`；现有适配器无法报告输入 token 或核验模型。运行器在 fetch 层捕获，不改共享代码。
- `blind-mapping.json` 的 id 为 `sha256(track|scene|sample)-x/-y`，后缀直接泄露 arm；已删除。
- 实验冻结 700 token / 0.8，`deployment/narrative.example.json` 为 4096 / 未设温度；实验基线不是产品基线，须随结果报告。

## L3a-r2 运行器核验与修复（2026-11-29）

九项主张逐条核验，全部成立；修复以负例固定，`node scripts/experiments/jx-literary-v2/live-runner.selftest.mjs` → **SELFTEST_PASSED，11/11，0 unhandled rejection**。

| 新负例 | 击穿的错误实现 |
|---|---|
| 前 6 次调用属于同一对（2 个 save × 场序 1,1,2,2,3,3） | 所有轨迹先跑第 1 场 |
| 预算按序列化请求体计，指导臂估算更高；卡在两者之间时第二臂 `NOT_SENT` | 用未组装输入估算、漏掉文学指导段 |
| `thinking:{type:'disabled'}` 出现在真实请求体；`high` 时带 `reasoning_effort` 且输出上界含推理预算 | 只解析环境变量、从不发送 |
| 仅所有输入按缓存未命中价计价的上界 | 用缓存命中价充当实际账单 |
| 模型须完全等于请求 id 或声明版本；无 model 字段即 `LIVE_MODEL_UNVERIFIED` | 前缀匹配、只记请求名 |
| 已发出无响应 → `OUTCOME_UNKNOWN` 停机，普通续跑不重发，显式 accept 后才继续 | 失败后继续/补发 |
| 超时（10s 阈值命中）→ `OUTCOME_UNKNOWN`，恰 1 次调用 | 无限等待或重试 |
| 续跑 `maxCalls` 与累计发送数比较（4 → 停；提到 6 只多发 2 次） | 只算本进程调用 |
| 续跑改模型/价格/上下文/推理 → `LIVE_CONFIG_DRIFT` | 静默混条件 |
| 盲态密钥位于仓库任意子目录（含 `dist/`）被拒；`JX_LIVE_PAIR` 只取 6 行且场序交错 | 子串判断、无法只跑一对 |
| usage 读取涵盖 DeepSeek `completion_tokens_details.reasoning_tokens`、`prompt_cache_hit_tokens`、`system_fingerprint` | 只读 completion_tokens |

实测费用上界（真实组合后的请求体，1 token/字符，输入全按未命中价）：先导 12 次 ¥0.111 高峰 / ¥0.055 空闲；全量 72 次 ¥0.666 / ¥0.333；单次最大请求体 2.2 KB。

`offline-report.mjs`：账本升级 `jx-literary-live-ledger-v3`，72 条 `LIVE_NOT_RUN`，模型 `deepseek-flash` / `DeepSeek-V4.1-Flash-1017`、`reasoning=off`、`contextMode=authorized-state`；`defaultOffByteIdentical=true`，`outputContractUnchanged=true`，候选 +361 字符。

`blind-packet.mjs`：合成 journal（1 对 × 6 场 × 2 arm）生成 `ANONYMISED_UNREVIEWED` 包，逐场 A/B 互斥，泄漏检测 `leaks=false`，映射写仓库外。

真实生成：**LIVE_NOT_RUN**。未调用任何付费 API。

### L3b-r2 盲评包（2026-11-29）

`blind-packet.mjs` 升为 packet v2：轨迹视图 `T1`/`T2` 固定覆盖同一臂 1..6 场（可连续通读，不跨臂混读），逐场视图 `A`/`B` 逐场随机、与 `T` 标签互不对应；两种视图均不含 arm/track/sample。

`blind-packet.selftest.mjs`：**4/4**，纯函数、无文件、无网络。覆盖：每条轨迹恰 6 场且只含一臂；两条轨迹属于不同臂；逐场两变体、标签互斥；缺场被标为 `complete=false` 并给出 `missingScenes`，不并入另一臂；揭盲映射（含显式 `--map`）指向仓库根、`docs/research`、`dist`、仓库根本身均以 `BLIND_MAP_INSIDE_REPOSITORY` 拒绝且不落盘；仓库外路径通过。CLI 实测：仓库内 `--map` → 退出 1、无文件生成；正常路径 → `ANONYMISED_UNREVIEWED`、2 条轨迹、12 变体、`leaks=false`。

### L3b-r3 题面冻结与运行时四道锁（2026-11-29）

公开的 `frozen-holdout.json` 已不具备未公开资格，账本如实降级为 `disclosure: PUBLIC` / `adoptionEligible: false`：只能演练流程，不作采用证据。

新增 `holdout-freeze.mjs`（不创作题面，只做校验与冻结）：校验 3×6 结构、13 种真实事件类型、意图与事实非空且不复述、独立性声明（实现者本人签名或未声明没读过被精修稿即拒）、公开题面不得标采用级、私有题面不得写入仓库、重复冻结内容不同即拒。清单只含哈希、配置、候选与计划。

`holdout-freeze.selftest.mjs`：**7/7**。`live-runner.selftest.mjs`：**12/12**（新增一组：题面字节漂移 `LIVE_HOLDOUT_CHANGED`、采用线漂移 `LIVE_EVALUATION_CHANGED`、非采用账本 `LIVE_HOLDOUT_NOT_ADOPTION_GRADE`、显式演练标记可放行、冻结配置不符 `LIVE_LEDGER_CONFIG_MISMATCH`；四种情况均零调用）。

端到端演练（合成 schema 夹具，非真题面）：`holdout-freeze` → 私有题面写入仓库被拒 → 仓库外冻结（72 次计划、先导 12 次、`storage=EXTERNAL`）→ `offline-report --manifest --holdout` 生成 72 行账本 → 运行器以 `JX_LIVE_PAIR=probe-a/1`、`JX_LIVE_MAX_CALLS=12` 跑完 **12/12 次调用、12 行、¥0.0624**（模拟 usage）→ `blind-packet` 产出 `T1`/`T2` 各 6 场完整、`leaks=false`。全链无真实外网请求。

### L3b 真实运行（2026-11-29）

真实 API 调用已执行：正式 72/72 完成，扩展 223 次请求（222 次可用，1 次提供方失败），合计 **294 次可用调用 / ¥0.489313**，全部 served model = `deepseek-flash`，fingerprint 单一。

- 先导 12 次：模型身份、usage、轨迹隔离、成本累计、场次连续、正文完整、零 unknown、零跨臂污染，8 项全部成立；未据先导改动候选或配置。
- 正式 72 次：0 重试、0 空正文、0 unknown；逐行成本之和 = 账本 `spentCny`。
- 扩展：A 篇幅带（700/1024/2048/4096）、B 12 场长局（authorized-state 与 prose）、C 五采样稳定性、D 温度 1.1 与 thinking。**A 的结论是否定的**：提高 max_tokens 不产生更长正文（1024/2048/4096 平均输出 228/244/204 token，最大 467），篇幅由提示词决定。
- D-reason：首调用 15s 后 `PROVIDER_UNAVAILABLE`，记 `OUTCOME_UNKNOWN`，按纪律不重发，费用 0。
- 运行器仅加一处监控修复：续跑时把 journal 终态改回 `LIVE_RUNNING`；自测仍 12/12，未影响生成。

正文全部私有；仓库只存计数、费用、哈希与结论。详见 [L3B-LIVE-REPORT](../L3B-LIVE-REPORT.md)。

### L3d 揭盲与裁决核验（2026-11-29，零付费）

- 独立评阅目录 `SHA256-全量冻结清单.md` 共 76 个文件：逐个重算 SHA-256 与字节数，**76/76 一致，0 缺失、0 不符**。
- 匿名包 ZIP：`B77B606F…B2C42`，119,990 字节；9 个 packet + 1 个 HANDOFF，**0 个映射**；main72 包与私有运行包逐字节一致。
- journal ↔ packet：72/72 段正文与场号完全一致；盲态 id 映射 72/72 命中。
- 请求重建：用冻结 ledger 与未修改的 `buildTrajectoryInput` 重建 72 次请求，`inputSha256` **72/72 一致**。这证明 E1–E13 中 12 项被矛盾的事实确已下发，E4 是唯一上下文不足（未来场次未下发）。
- 采用线：`rule1` 6/6 通过；`rule2` 人物 0 退化、因果 2/6 退化（不集中）通过；`rule3` 三对新增严重类型，**不通过**；`rule4` head `f90fe1bd` 的 `verify` 绿（18m47s），通过。裁决 `NOT_ADOPTED`。
- 公开分值摘要：`evidence/l3d-adjudication-summary.json`；完整计算脚本与逐条原文在仓库外私有目录。

**系统回归**：本阶段只新增文档与 `evidence/l3d-adjudication-summary.json`，未改产品代码、候选指导或运行器；`verify` 在 head `f90fe1bd` 通过。文学模块聚焦测试与 `live-runner.selftest.mjs` 的命令见 `technical-contract.md`。