# R03 独立真实 PostgreSQL 竞争反例

审查者：`/root/genesis_research`。未参与生产实现；仅编写独立探针与本记录。没有修改实现者测试，没有 commit/push。本记录的结果由本代理亲自执行，未把 root 的浏览器或实现者的原 R01 回归归为独立新增覆盖。

## 固定对象与复现入口

探针：[`tests/integration/r03-independent-quota.mjs`](../../../../tests/integration/r03-independent-quota.mjs)，接收绝对仓库路径，加载该仓库自己的 `dist` 生产模块。SHA-256 与证据文件清单见 [`evidence/r03-independent-evidence-manifest.json`](evidence/r03-independent-evidence-manifest.json)。

| 对象 | 坐标与结果 |
|---|---|
| 未修基线 | 本地 R02 `25d0090cd0e55b37b0aec395017162e14d96f70a`，tree `7889e7fa11575fdb138ac8e480830b5daa3804cf`；与远端 R02 `7e4d7ae1d2a7bd2eb65b597910e344fee1ee23cd` 等树 |
| 基线执行 | `r03-independent-baseline-01`；5 组，**3 FAIL / 2 PASS**，probe/host exit 1，真实 PostgreSQL 17.12 |
| 候选第一次启动 | `r03-independent-candidate-01`；API dist 模块缺失，**SETUP_FAILURE，0 组执行**，不是候选产品红测 |
| 构建后候选 | `r03-independent-candidate-02`；5 组，**5 PASS**，probe/host exit 0，真实 PostgreSQL 17.12 |

候选这次执行位于 R03 工作树，HEAD 仍是基座 `7e4d7ae…`，配额补丁为未提交改动。日志中的 HEAD/tree 是工作树上下文，**不能被当成含修复的代码提交**。探针记录了九个直接相关生产源文件与对应 dist 文件的逐文件摘要，并在结束时再次比较，确认运行期间这些字节未变。root 后续尚要修改工程身份、loader 和候选工厂准入，因此本次 5 PASS 是该中间候选的证据；最终固定提交须重建后重跑同一探针，不能照搬此结果。

实际命令形式如下。测试宿主来自 R03，复用它的 owned PostgreSQL、data_directory 校验、独立迁移与清理机制；不接外部数据库 URL。

```sh
cd /absolute/path/to/Nine-cloud-r03
JIUXIAO_TEST_PG_BIN=/absolute/path/to/owned-postgres-bin \
  node scripts/dev/transcendence-r02.mjs --probe \
  /absolute/path/to/unique-output-directory \
  /absolute/path/to/Nine-cloud-r03/tests/integration/r03-independent-quota.mjs \
  /absolute/path/to/built-repository-under-test
```

本次基线最后一个参数为 `/workspace/scratch/914b19e157a8/Nine-cloud-r02`；候选为 `/workspace/scratch/914b19e157a8/Nine-cloud-r03`。两次独立实例使用不同动态端口，数据库均为各自实例的 `jiuxiao_test_transcendencer02`。未使用他人的数据库或生产数据。

## 竞争性假设与结果

### Q1/Q2：实际 v1.2 观察能否与旧档写入共同突破同账户配额

使用 `AuthoritativeGameService.create` 创建真实 v1.2 新档，以实际 `prepareTurn/decide/reduce` 计算首次渡船 scan 的持久增量，再让真实 `ServerTurnService` 与 `CloudSaveService(archiveOnly=true, scopedIds=true)` 竞争。没有 fixture 规则增长字符串，没有手改权威游戏状态。

配额由真实 PostgreSQL `jsonb::text` 字节计量确定：原账户 1678 字节，实际 scan 增长 126 字节，合法旧档 6211 字节，限额 7952 字节。任一操作独立可容纳，合并则不应都提交。

在第一写入者的真实 usage SELECT 返回后暂停客户端继续执行；用 `pg_blocking_pids` 检查第二会话的实际等待关系。屏障只控制调度，不返回假的查询结果。额外不同 owner 的真实 scan 必须在第一屏障释放前完成。

| 顺序 | 旧 R02 | R03 候选 |
|---|---|---|
| 旧档先读 usage | 第二写入者提前完成；两方都提交，**8015 > 7952** | 第二写入者等待 `advisory`；旧档提交，turn 抛 `CLOUD_QUOTA_EXCEEDED`，最终 **7889** |
| v1.2 turn 先读 usage | 旧档已读旧 usage 后等待账户 transactionid；最终两方都提交，**8015 > 7952** | 第二写入者等待 `advisory`；turn 提交，旧档抛 `CAPACITY_EXCEEDED`，最终 **1804** |

两个候选交错中，不同 owner 都在屏障释放前完成。失败 turn 保持 revision 0，快照与初始值相同，receipt、event、journal、NPC 授权观察均未部分落库；胜出的 turn 恰为 revision 1、一个 receipt、一个 event、journal revision 1。未把计量锁误写成全局串行化锁。

### D：实际账户删除与合法旧档替换是否形成锁环

公开云存档服务禁止替换权威游戏档，因此没有使用“直接改 v1.2 同一存档”冒充玩家路径。该组使用真实旧档创建/替换，加真实 `AccountLifecycle.begin → verify → complete(delete)`。只把 OTP 邮件投递替换为测试内回调；HMAC、会话绑定、校验及删除事务均为生产实现。账户内同时存在一次真实 v1.2 scan 的回执、事件与 journal。

在旧档替换的实际存档行锁后暂停，启动已验证的删除，让 PostgreSQL 建立实际等待关系，再放行替换。

- 旧 R02：删除先取得账户行，再等旧档行；替换随后等账户行，形成真实死锁。PostgreSQL 返回 **`40P01`**，本次删除事务成为受害者；账户与两个存档仍存在。
- R03：替换已按 `owner quota → account → save` 顺序取得锁。删除在账户行等待，替换完成后继续；两方成功，账户和存档均删除。没有假造账户→存档 SQL 来代替账户生命周期服务。

### A：已执行 NPC 记忆 SQL 后取消，是否整笔回滚并允许正确重试

先实际执行一次 v1.2 scan。随后真实闲谈产生 NPC 授权记忆，在实际 `INSERT INTO npc_memory_journals` 返回后、COMMIT 前暂停，并触发现有 cancellation signal。

基线和候选均通过这一保护性对照：

1. 另一个 PostgreSQL 会话仍只看到之前已提交的快照、receipt、event、journal。
2. 取消返回 `TURN_CANCELLED_BEFORE_COMMIT`，整笔未提交写入回滚，所有检查的游戏表恢复到暂停前值。
3. 同 owner advisory lock 可重新获取；同一原始 key 重试成功，revision/journal 从 1 到 2，并新增 **1 条真实 NPC 授权观察**。
4. 相同 key、相同原文返回相同回执且不重复写入；相同 key 改原文是 idempotency conflict；新 key 使用旧 revision 是 revision conflict。
5. 当前 revision 下远端观察目标被真实规则拒绝。拒绝按现有契约**有意保存一个拒绝回执**，但不更改快照、事件、NPC 授权观察或 journal。没有把“拒绝不能部分写游戏状态”错误解释成“拒绝绝不能有持久回执”。

### S：旧正文真正迟到写入时，后续观察与记忆事务是否还能前进

使用真实 `ServerTurnService` 的确定性 fallback 与 `StoryArchive.retain`，在 revision 1 的回执已提交后暂停其正文渲染。随后不解除正文屏障，实际完成移动、清障、再次 scan，达到 revision 4，且写入 revision 4 的已清障正文。

基线和候选均通过这一保护性对照。放行后，旧正文实际入库到 revision 1；数据库中的正文版本为 `[1, 4]`。旧行仍叙述当时未通行，新行仍叙述已经通行；最新回执和 `worldView.currentObservation=ferry_clear` 不回退。最终 revision/journal 为 4，四个回执、五个规则事件、两条正文。

这是**真实服务与真实数据库的延迟确定性正文写入**，不是 R02 浏览器传输实验的重复计数；同时也不是 T1、外部模型或浏览器验收。

## 独立只读锁协议检查

读取 R01 三个生产文件的原始差异，再与 R03 当前补丁及全部实际写入路径对照：

- `account-save-lock.ts` 保留相同 owner key 与 seed `874312`，使用事务级 advisory lock。
- `PostgresNpcMemoryTurnRepository.commitAcceptedTurn` 在 BEGIN 后、账户行及存档行之前拿同一 owner 锁，未把加锁放到已经持有行锁的 quota guard 内。
- 云档 create/replace 在同一 owner 锁后先 `lockLiveAccount`，再读 usage/锁存档；旧末尾 INSERT/UPDATE 内才取账户行锁的反序路径被移除。
- 原 `guard || registerNarrative` 对账户行锁强度的条件、journal 检查、叙事注册、取消检查、ambiguous COMMIT 恢复仍保留。R03 事务文件差异只新增 import 和前置锁调用。
- 非 accepted 回执写入不增加本配额计量字段，仍按 account→save；它不在持有行锁后反向申请 owner quota 锁。
- 实际计量仅为 `game_saves.snapshot / memory_policy / character_profile`。旧档 soft-delete 不删这些已计量字节，restore 恢复同一备份；被回收的行仍参与账户 usage，且不可被普通替换。未发现因此新增的配额增长入口。
- `StoryArchive`、NPC journal/outbox、事件链记录不属于现有这项配额。不能以本轮通过宣称整个数据库、所有叙事或记忆存储增长都受到同一配额限制。
- 只读检查了 pending T1 的 `narrative_lifecycle_read_lock`：其前缀为 account→save，未反向申请本 owner quota 锁。由于当前 host 拒绝 T1+v1.2，**没有构造或运行该组合，也不声称其联用已完成**。

## 证据与不可扩大解释的边界

- 原始基线红日志/解析 JSON：`evidence/r03-independent-baseline-red.{log,json}`。
- 候选构建缺失原始失败：`evidence/r03-independent-candidate-setup-failure.log`，0 组执行。
- 构建后候选绿日志/解析 JSON：`evidence/r03-independent-candidate-green.{log,json}`。
- 脚本与文件摘要：`evidence/r03-independent-evidence-manifest.json`。

独立新增是同一探针的 **5 组**，包含若干联合断言；基线和候选复跑不累计为 10 组。Q/D 与 R01 已知缺陷类别相关，本轮新增价值是实际 v1.2 与完整账户生命周期路径的整合证据，不能包装成三个全新根因。实现者复用的 R01 三项、R02 独立三十项与本轮五组也不相加冒充无重叠覆盖。

合成 DataPolicy 由服务构造器注入，用于可控配额阈值；未经过或冒认生产作者批准，`approvedBy` 明确为测试标记。v1.2 仍属非生产候选，不能把本测试描述成生产政策与 v1.2 已获联合放行。

本轮本代理未运行：生产部署、真实邮件、HTTP/浏览器、外部模型、T1+v1.2、ambiguous COMMIT 传输故障、真人体验。没有伪造再堵塞、晚知早事或新分支玩法。

**结论：本次中间候选在真实 PG 调度下消除了已复现的跨写入者超额与账户/存档死锁；原子性和迟到正文保护性对照保持。没有本代理已复现且未解决的配额/事务阻塞。最终工程身份修改后，仍需 root 在固定提交重建并重跑同一探针，才能将结论绑定最终交付对象。**
