# R02 核心交叉复核记录

复核者：`/root/yingjie_audit`。日期：2026-12-01（America/Los_Angeles）。

本代理参与了投影和客户端实现，所以这份记录是**核心交叉复核**，不是整项完全独立审查。独立对抗审查由另一代理承担；真实 PostgreSQL 与浏览器旅程由根任务执行。这里没有重复启动九霄宿主、数据库、浏览器、收费模型或生产服务。

## 复核对象

工作树 `/workspace/scratch/914b19e157a8/Nine-cloud-r02`，分支 `transcendence/r02-observation-consistency`，基线 `177d60f0584606e22e44ecfbef2099e322e373bf`。以下为尚未提交的候选源码；记录时 SHA-256：

| 文件 | SHA-256 |
| --- | --- |
| apps/api/src/index.ts | 45c84db3072c5d2072645ea1e12feafeb30ff98037aca856bc78ec4cb44a1596 |
| apps/api/src/services/authoritative-game.ts | 66e286e69ca75d1aa775ab63459779ed4b8d010f32b1894fe9ee97a400e69924 |
| apps/api/src/services/prologue-v12-review-plugin.ts | 5749dadc56ba5da99ac24993b166ed4562e2145d26b17afc31528b95d8792314 |
| apps/api/src/services/prologue-v12-observation.ts | 124b33c0acb4e7b26a7334ad54e6c89d9d12ef352b9efa5965654a3b12042751 |
| packages/content/src/prologue-v12.ts | 763f112aad6cb757cf46c868fa7528ea55f4219cd31ded209333dc8a40d2146a |
| scripts/dev/transcendence-r02.mjs（修订后） | e97878ca19344379a0b21d6cca8852825c52e9c436360512eafab2b1f46153b1 |

## 核心结论

在本次范围内，未找到阻塞业务接线的缺陷。

1. `selectReceiptRuntime` 根据不可变回执自己的规则版本选择唯一 runtime；当前回执与其事件版本不一致、未知版本或重复候选均不选。旧 legacy accepted 回执可从事件读规则版本。旧 v1／v1.1 回执不会默认送往新 v1.2 fallback。`ServerTurnService.completed` 在这些接线前解析 TurnReceipt，历史已归档正文由 StoryArchive 原文读取。
2. `selectGameRuntime` 对 v1.1／v1.2 同时核对 rule、canon、memory-policy、V3 信封，以及复用的 v1.1 Canon 文件实际摘要。`readCandidateCanon` 重新读取文件并核摘要。该候选没有更改正式 Canon 文件，也没有给旧 v1 增加新的 artifact 假设。
3. v1.2 factory 经 v1.1 factory复用基础能力，但产物**没有 reviewApproval 字段**，没有把旧 P1 批准声明复制为新规则的批准。真实 index 路径先通过既有基础插件装载／摘要门禁，再由显式测试开关构造 v1.2。新 candidate 名称与旧批准版本分开。
4. v1.2 factory 只接受 NODE_ENV 为 test／development；production、缺失和空值拒绝。index 同样拒绝生产、v11/v12 开关同时开启、缺基础插件；T1 隔离组合也明确拒绝 v1.2 开关。此结论包含源码检查和工厂负例；没有启动生产 index 做线上实验。
5. 用真实 AuthoritativeGameService 创建初态、真实 prepareTurn 执行行动，复核了渡口战斗清障和绕行清障。两条合法路径都产生公开 quest.completed，同时让 questState.completed、ferryState.clear、obstacleState.cleared 成立。这支持当前有限序章里用公开任务完成作为两条堵塞事实失效的依据。它不是对任意未来世界变化的通用证明；未来若增加再次堵塞、外界偷偷清障等状态转移，必须升级公共知识／当前事实协议。

## 实际执行

既有新规则测试独立复跑：

```sh
cd /workspace/scratch/914b19e157a8/Nine-cloud-r02/apps/api
../../node_modules/.bin/vitest run src/services/prologue-v12-review-plugin.test.ts --reporter=dot
```

结果：1 个文件、14 项通过。它是对实现者测试的复跑，不能算新增 14 项独立设计的对抗测试。

自写内存核心探针保存在 `r02-core-cross-review-probe.mjs`。原始命令通过 Node ESM stdin 执行成功，随后按同一断言与行动保存为该文件；可以用下式复现：

```sh
NODE_ENV=test node /workspace/scratch/914b19e157a8/r02-core-cross-review-probe.mjs /workspace/scratch/914b19e157a8/Nine-cloud-r02
```

四条运行结果：

| 路径 | 最终修订 | 末次事件 | 结果 |
| --- | ---: | --- | --- |
| v1.2 渡口观察→作业位→战斗→再观察 | 4 | observe.result | 当前公开 clearance=true；旧堵塞 clue 不再当前；新 receipt 由 v1.2 叙述 |
| v1.2 望气台观察与细察→礁岩→绕行 | 5 | move.bypassed + quest.completed | 公开完成与实际 clear/cleared 一致 |
| v1 初次观察 | 1 | observe.result | 按 v1 runtime 叙述，文本相同 |
| v1.1 初次观察 | 1 | observe.result | 按 v1.1 runtime 叙述，文本相同 |

探针还实证：v1.1／v1.2 的错误 Canon 摘要不选 runtime；v1 的既有行为不被这项检查改写；v1.2 plugin 不带 reviewApproval；production／缺失／空 NODE_ENV 的 factory 均抛 PROLOGUE_V12_REQUIRES_REVIEW_RUNTIME。行动旅程没有手改 state；错误摘要是单独标识的非法 selector 输入。

## 宿主反例与修订复核

### 已实证问题：现有端口上的无关服务可以冒充 readiness

初版 `ready(url, child)` 只检查 child 还未退出以及 URL 是否 HTTP 200。独立 random-loopback fixture 中，候选 child 从未监听，150ms 后退出码为 7；另一个 HTTP 服务器返回 200，初版 ready 仍通过。该实验只用了独立随机本机端口，没有连接九霄固定端口或数据库。

同时从源码发现：PG 在 freePort 关闭监听与 postgres 真正绑定之间存在间隔，第一次成功连接后没有核验 data_directory 就 CREATE DATABASE。因此不能单靠目标是随机 loopback 端口就断言连到了本次数据库。此 PG 边界是源码发现，没有尝试抢占端口或对未知数据库写入。

根任务修订：

- PG 第一次只读查询取得 data_directory/current_user，严格等于本次 mkdtemp/data 与 postgres，且 PG child 未退出，才继续建库；身份断言失败会抛出，不会吞掉后重试写入。
- API/Vite 子进程经本次私有 IPC 通道报告实际成功监听的端口。临时 Node preload 在 Server.listen 的 listening 事件才发送身份消息；ready 必须看到相应 child.ownedListeners 的端口，再查询健康。
- 清理仍只向本次 child 对象发信号、等待退出、删除本次 mkdtemp 目录，没有按端口杀进程，也没有按全局路径删数据。

修订后使用 `r02-core-readiness-review.mjs` 提取**当前源码中的 ready 函数**做独立负例和正例，未执行宿主 main：

```sh
node /workspace/scratch/914b19e157a8/r02-core-readiness-review.mjs /workspace/scratch/914b19e157a8/Nine-cloud-r02
```

实际输出：

```json
{"priorHelperAcceptedUnrelatedServer":true,"unboundCandidateExitCode":7,"updatedHelperRejectedUnrelatedServer":true,"updatedHelperAcceptedOwnListeningChild":true,"randomLoopbackFixturesOnly":true}
```

新 helper 拒绝外部 HTTP 200，接受已经通过私有 IPC 报告自身监听端口的真实子进程。preload 挂载本身及 PostgreSQL 的真实启动由根任务统一旅程覆盖，本交叉复核对两处源码进行了核对。

### 已撤回的怀疑

最初怀疑 spawn error 不发 exit 事件会使 finally 等待永久挂起。独立 ENOENT 探针输出 `exitEvent:false, exitCode:-2, signalCode:null, cleanupWouldWait:false, killResult:false`。当前 Node 会设置 exitCode=-2，现有 cleanup 会跳过等待，所以此怀疑未复现，已明确撤回，不应列为已发现缺陷。

## 限制

这是内存规则探针、定向源码复核与随机 loopback 子进程测试，不替代真实 PG 事务、浏览器、生产、艺术体验或真实模型验收。没有发起真实模型请求。当前公共完成依据只覆盖此固定序章的单次清障状态机；不能据此宣称任意过去线索都已有通用时间有效性机制。
