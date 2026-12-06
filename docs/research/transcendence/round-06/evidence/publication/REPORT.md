# R06：叙事状态与正文在并发发布时保持同一语句快照

状态：**已实现、真实 PostgreSQL 与本地 HTTP 验证的 T1 工程候选**。没有修改生产主机准入、数据库权限、冻结规则或作者批准。

## 已证问题与最小修复

R05 产品基线 `2608cda256b157c54394993561111ce4f9539d3c` 的独立 T1 读取先查询 generation 状态，数条 SQL 以后再查询 publication/source。读取者与发布者持有相容的 account/save 共享生命周期锁；发布者可以在两次查询之间正常 COMMIT。真实 PG 反例先让读取者得到 `running`，然后等待真实 worker 完成发布提交，再恢复读取，得到 `NARRATIVE_MANAGED_INTEGRITY_FAILURE`。实际 Cookie 鉴权的本地 HTTP narration 路由因此返回 503。

修复只把会一起变化的 generation 状态与 publication/source 合入**同一个 SELECT**。原 receipt、ownership、context、正文摘要/长度检查继续执行。没有扩大 runtime 的 UPDATE 权限，没有新增 generation 锁，没有新增重试、表、迁移或世界规则。每个 managed 回执少一次 SQL 往返；本轮没有做吞吐量基准，不能据此声称具体性能倍数。

最终固定产品/测试提交：`4d4d7b05a75548cf06014f1e4ca2716708ce9e21`。最终执行前后 tracked 工作区干净，10 个直接相关源码、编译输入、数据库定义和运行器文件的摘要保持相同，见 [执行前](final-inputs-before.json)、[执行后](final-inputs-after.json)。该代码点后续证据提交不会被冒称为原执行点。

## 竞争方案与权衡

| 方案 | 判断 |
| --- | --- |
| 单语句读取 generation + publication/source | 采用。READ COMMITTED 的每条普通 SELECT 使用一个一致快照；原生命周期锁保护删除，sealed ownership/context/receipt 维持其既有身份边界。 |
| 将全部旧读取直接改成 REPEATABLE READ | 未采用。旧读取还需取得生命周期行锁；若等待的行被并发更新/删除，需处理序列化失败及整事务重试。直接提高隔离级别会引入额外机制。 |
| 为 generation 加 FOR SHARE | 未采用。现有 runtime 对该表没有任何 UPDATE 列权限，PostgreSQL 行锁读取需要这种权限。不能为读修复扩大写权限；增加锁还会阻塞真实发布。 |

以上替代方案判断来自真实权限定义与 PostgreSQL 17 官方说明，并未把它们写成已跑的比较实验：[事务隔离](https://www.postgresql.org/docs/17/transaction-iso.html)、[SELECT 权限与锁](https://www.postgresql.org/docs/17/sql-select.html)。

## 实跑结果

| 阶段 | 结果 | 说明 |
| --- | --- | --- |
| 未改产品基线 + 最初四个竞争性案例 | **4 FAIL / 13 PASS** | presentation、history、story 均误报完整性异常；实际 narration HTTP 为 503。此时尚无后来增加的两条生命周期案例。 |
| 首版单语句候选 | **17 PASS / 0 SKIP** | 四例均在 reader 暂停时让真实 worker COMMIT 成功，无新增锁阻塞。此时产品/测试修改尚未提交。 |
| 固定提交最终运行 | **19 PASS / 0 SKIP** | 上述四例、两条新增生命周期交错和十三条原回归；总数不与中间复跑相加。 |

四条发布交错均暂停在 PostgreSQL 已返回 generation 行之后。返回的数据不替换、不伪造。测试同时允许正确的锁式实现通过真实锁等待控制，避免把“发布必须先完成”硬写成所有合理实现的前提；本候选实际选择了无新增锁的单语句方案，四次都观察到发布先完成。恢复读取后得到一致结果，下一次读取得到完整正文，source 读取正确，世界 revision 仍为 1，发布记录仍只有一条。

两条新增生命周期案例分别安排：

- 删除事务已经持锁、执行删除但未提交 → 读取实际等锁 → 删除提交 → 读取返回 null，没有转成 40001/503。
- 读取持有原共享生命周期锁并停在真实查询之后 → 删除实际等锁 → 读取完成一致正文 → 删除提交 → 后续读取/history 返回 null，发布行归零。

等待关系通过 `pg_stat_activity` 与 `pg_blocking_pids` 实际观察。原有删除回滚、忽略 AbortSignal 的迟到 renderer、过期 lease、重领、事务回滚、失去 COMMIT 回应、跨所有者访问和分页/旧 0024 兼容案例也在最终 19 项之内运行。原 R05 整体只读快照用例同时证明：当前体验的 REPEATABLE READ READ ONLY 仍然无需生命周期锁，不阻塞发布，并允许同 revision 刷新看到正文。

## 复现

在固定代码 checkout 安装同一锁文件依赖、构建本地 workspace 包。使用新输出目录和本机 PG 17 bin：

```sh
pnpm --filter @jiuxiao/api... build
pnpm --filter @jiuxiao/api typecheck
NODE_ENV=test \
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgresql-17/bin \
node docs/research/transcendence/round-03/t1-owned-fixture.mjs \
  /absolute/path/to/checkout /absolute/path/to/new-results components
```

运行器会创建、验证并清理自己拥有的 loopback PostgreSQL，随后在随机独立数据库中安装既有 pending SQL 与分离登录角色。它不接受生产连接。实际为 Node 24.22.3、pnpm 11.25.0、PG 17.12；三次 owned cluster 均关闭删除。此次先尝试 offline frozen install 因缓存缺供应链 metadata 失败，后来只复用相同锁文件的已安装依赖，经正常 pnpm 重链接且 230 项供应链检查通过；API 解析的 contracts/domain/content/scene 均明确落在本工作树的源码构建产物，没有静默使用 R05 dist。锁与供应链策略未变。

完整原始日志以 gzip 无损保存，解压后的原字节摘要在 [raw-log-manifest.json](raw-log-manifest.json)，小型可读摘录见各阶段 `summary.log`。FAIL、setup 限制和实际工作区状态保留在原 result.json；不能只看最终 PASS。

## 保证范围

- 修复了同一回执的 generation/body 撕裂，不给旧独立 history 接口新增“整页所有回执处在同一快照”的承诺；主体验已有 R05 整体快照另行提供该边界。
- 一致的 running 结果允许在送达前落后于已完成的发布；刷新可获得正文。
- 候选 T1 组件实际 HTTP 已运行；生产主机准入仍不因此开放。本子任务没有跑外部模型、浏览器自动化或真人试玩。
- 未构造任意管理员破坏数据库的通用安全证明，也未将原有权限拒绝日志中的 ERROR 当作产品失败。

机器汇总：[verification.json](verification.json)。
