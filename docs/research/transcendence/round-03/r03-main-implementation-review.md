# R03 主仓实现与交叉复核报告

## 身份与结论范围

记录者：`main_independent_audit`。我是 R01 / R03 配额修复及 R03 T1 fixture 适配的实现者，因此本文对这两部分的执行结果属于**实现者验证**；我对 root 编写的工程身份方案进行了代码交叉复核、独立摘要重构及实际 built loader / factory 边界验证。Genesis 的独立设计、独立执行，以及 root 后续的统一验收均单列，不混称为我的独立审查。

当前所负责范围未发现阻断问题。结论是：配额修复已前移到 R02 候选；精确本地 review 能以新的非生产工程身份运行；旧 host-preview 批准不能准入当前实现。**这不是生产发布批准，也不是 T1 宿主正向准入成功的证明。**

## 固定对象与证据边界

| 对象 | 固定标识及实际验证范围 |
|---|---|
| R02 基线 | `7e4d7ae1d2a7bd2eb65b597910e344fee1ee23cd`；配额红测及保留文件的比较基准 |
| R03 实现提交 | `c78b3e3f3d7af40cb9eab0144417b8d30dbbc896`；我顺序执行完整 typecheck / test / build，开始与结束 HEAD 相同 |
| 完整证据 checkpoint | `b6ca59b9e0003203615e504c76c6b8cfd4eb5ac5` |
| checkpoint tree | `b02395d4c4136814121cbe17f38a99df57afd04c`；我在此对象顺序复跑两组 T1，前后 HEAD / tree 相同，工作区均干净 |

不把在 `c78b3e3` 的完整测试改写为在 `b6ca59b` 重新执行。`c78b3e3` 的 build 如实记为 dirty 23 paths；逐项确认它们都是尚未归档的 round-03 文档／证据。root 随后报告在完整 checkpoint 进行 clean build，0 dirty paths；这次 clean build 不是我执行的。

## 配额与事务前移

共同写入协议为：**账户配额 advisory lock → 活跃账户行 → 存档行**。云存档 create / replace 在读取账户用量或锁定存档行前检查并锁住活跃账户；accepted turn 在 `BEGIN` 后先取同一账户配额锁。

五个负责文件为 `account-save-lock.ts`、`npc-memory-turn-transaction.ts`、`postgres-cloud-save-repository.ts`、`account-quota-concurrency.integration.test.ts` 及 `apps/api/package.json`。前三者位于 API services 目录。锁 helper、cloud repository、回归测试和 R01 修复提交 `35600aa4198831131b4f17d28174569038f89667` 对应版本字节相同；turn transaction 保留 R02 的 `registerNarrative`、guard 对账户锁模式的选择、提交前取消检查和 ambiguous COMMIT 后重新读取逻辑。

审查现有 writer 后，未发现 R02 新增的第三条独立增长计量字段路径。当前配额对象仍是 `snapshot`、`memory_policy`、`character_profile`；叙事 outbox 等新增记录不是这些字段的独立 writer。此结论不覆盖数据库总磁盘配额或混合部署旧、新 writer 的系统。

### 我执行的配额证据

| 阶段 | 结果 |
|---|---|
| R02 基线三项真实 PG 回归 | **3 FAIL**：两种 writer 交错均提交 1999 字节，超过 1642 配额；锁环用例出现 PostgreSQL `40P01` |
| 前移修复后的同三项 | **3 PASS** |
| 选定七个 PG integration 文件 | **30 PASS，0 SKIP**，包括账户生命周期、存档、NPC turn、server turn、archive lifecycle、data policy |
| 两个相关 unit 文件 | **27 PASS**；是定向执行，不与最终全量计数相加 |

真实数据库均为自建 PostgreSQL 17.12 / read committed 合成实例，已清理。最初库名不符合既有测试守卫而失败的环境日志也保留，单列为环境失败，不算产品缺陷红测。

## 工程身份交叉复核

我按旧 AST 摘要及新 raw-byte 表重构得到：

```text
source   sha256:9ddec0bb5d0afc255997c701e204e76b3420f83461edaed1e813ca92c0d669c3
aggregate sha256:cb25373b488824cc46f37ff16dbf94182eefa48a030cacee69042e2dbfe9aede
```

结果与源码 literal、实际编译 identity 一致。旧 **35 项 AST** 及 normalizer 完整继承，新表绑定 **47 个 raw-byte 文件**。我对 **22 个明确列举文件**逐字比较 R02：14 个 frozen 文件，另加旧 approval、原 AST 摘要脚本、冻结清单及检查脚本、v1.1 / v1.2 content、两份 Canon。修改过准入逻辑的 v1.1 factory **不属于这 22 项保留文件**。

实际 built loader 返回 `engineeringIdentity` 并移除 `reviewApproval`。逐项伪造 scope、kind、authority、source pin、aggregate pin，两个版本 factory 均拒绝；新旧身份混合、旧 scope 携带新 semantic pin 也被拒绝。production 路径没有调用插件 import，两 factory 均拒绝。历史实际 aggregate 为 `sha256:0fa47dc6c2a5538e096a26492fd87502e55a723c0abce95105af7db54c7c81e0`，不等于历史批准 pin。

**source pin 不是完整的 binary tamper 证明。** 它限定绑定清单及原 AST 规范化后的源码身份，不证明任意 dist、编译器、依赖或宿主均未被替换。pin 承载文件不能自哈希，其字节由交付 Git tree 与证据记录绑定；literal pin 和用户授权来源说明也不是作者私钥签名。root 的新构建、实际模块解析及编译字节记录是另外的运行证据。root 的五项真实 source-mutation 测试未由我重复执行，不能记为我的独立执行。

## checkpoint 上的 T1 复跑

在 `b6ca59b` / `b02395d4` 上顺序执行，两组均 exit 0：

- **components：12 / 12 PASS**，是真实 PostgreSQL 仓储／协议测试的实际项数。
- **boundary 普通 review 正控制：PASS**，实际 HTTP guest → 建档 → accepted turn → `/story` 留文。

| 实际宿主请求 | 精确拒绝诊断 |
|---|---|
| 普通工程 review + T1 | `NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED` |
| v1.2 + T1 | `NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED` |
| 格式合法的历史 host approval，且 compiled plugin SHA 真实匹配 | `PREVIEW_RULE_SEMANTIC_MISMATCH` |

五表 `game_saves / turn_requests / turn_events / narrative_receipt_ownership / narrative_generation_requests` 的行数在三次拒绝前后均为 **1 / 1 / 1 / 0 / 0**；这里只证明行数范围，不声称全库字节不变。历史 preview browser 正例明确为 **`NOT_RUN_ON_R03`**，不能将三项拒绝写成 preview 发布链兼容或 T1 浏览器正向链路成功。外部模型调用数为 0。

两个独立 PG 17.12 / read committed 实例均记录 `OWNED_CLUSTER_REMOVED`，退出后直接确认对应 `data_directory` 不存在。复跑前后工作区均干净，没有写入主仓文件。

## 完整 workspace 验证

我在 `c78b3e3` 顺序执行 `pnpm typecheck`、`pnpm test`、`pnpm build`，全部 exit 0。实际 pnpm **11.25.0**，仓库 pin **11.19.0**，版本声明未改。

| 包 | 通过文件 | 通过用例 | 跳过文件 / 用例 |
|---|---:|---:|---:|
| contracts | 3 | 19 | 0 / 0 |
| content | 7 | 27 | 0 / 0 |
| world | 5 | 37 | 0 / 0 |
| scene | 1 | 5 | 0 / 0 |
| domain | 12 | 142 | 0 / 0 |
| web | 47 | 338 | 0 / 0 |
| API | 58 | 532 | 19 / 109 |
| **Vitest 合计** | **133** | **1100** | **19 / 109** |

另有 **28 / 28 core regressions PASS**。标准 workspace 测试没有继承 `DATABASE_URL` / `TEST_DATABASE_URL`，109 skip 不代表相应数据库测试通过。typecheck 是现有命令所选八个 workspace 项目通过。build 的 Vite 大于 500 kB chunk 警告仍保留；Canon v1.1 仍为 34 entries / `receiptsComplete=false`，public Canon v1.0 为 34 confirmed entries / `receiptsComplete=true`。

## 他人提供的结果与待定项

以下为写作时 **root 提供的执行结果**，不是我执行：完整 checkpoint 上官方 PG integration **14 文件 / 58 项 PASS**；同一 checkpoint 的独立设计 PG probe **5 组 exit 0**；clean build 成功。Genesis 此前独立设计与实际执行的 v1.2 probe 另有独立报告。它们不能和我的实现者回归混称为同一组独立验证，也不应简单相加为“新增覆盖”。

**R02 浏览器回归在 root 提供本报告任务时仍运行中，本文不预判结果。** 后续文档必须引用完成后的原始证据更新状态。

## 证据定位

以下文件位于 `/workspace/scratch/914b19e157a8/`；历史已归档副本位于主仓 `docs/research/transcendence/round-03/evidence/`。

- 配额：`r03-quota-before.log`、`r03-quota-after.log`、`r03-quota-environment-first.log`、`r03-quota-baseline-inputs.json`、`r03-quota-candidate-inputs.json`、`r03-quota-unit.log`。
- 本人身份交叉复核：`r03-identity-cross-review.json`，包含完整 22 项保留列表及 47 项 raw bindings。
- 全量 gate：`r03-final-gates.json`、`r03-final-typecheck.log`、`r03-final-unit.log`、`r03-final-build.log`。
- checkpoint T1：`r03-t1-final-checkpoint.json`、`r03-t1-components-final.log`、`r03-t1-boundary-final.log`、`r03-t1-boundary-final-evidence/r03-admission-boundary.json`。

T1 可复跑 runner 为 `/workspace/scratch/914b19e157a8/r03-t1-run.mjs`，精确命令、前后 HEAD / tree、数据库身份、退出码、清理确认及日志 SHA-256 均保存在 checkpoint JSON。报告生成没有修改主仓树；我保持可用，等待最终文档一致性复核。
