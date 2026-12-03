# R05 最终 PostgreSQL 门禁与共享 fixture 隔离

本补充证据关闭此前新 PG/T1 测试在添加 fail-fast 屏障后的字节验证缺口。产品后端实现与认证断言没有修改；实际修正仅为 `apps/api/package.json` 的官方 `test:integration` 增加 `--no-file-parallelism`。

## 实际结果

| 运行 | 文件 | 测试 | Vitest 时间 | 宿主总时间 | 清理 |
|---|---:|---:|---:|---:|---|
| 原默认文件并行，`first-parallel/` | 14 PASS / 1 FAIL | 62 PASS / 1 FAIL / 0 SKIP | 4.15 s | 7.206 s | PostgreSQL 正常关闭，目录已移除 |
| 明确共享库串行，`final-serial/` | 15 PASS / 0 FAIL | **63 PASS / 0 FAIL / 0 SKIP** | 9.53 s | 13.406 s | PostgreSQL 正常关闭，目录已移除 |
| T1 最终字节，`final-t1/` | 1 PASS | **13 PASS / 0 FAIL / 0 SKIP** | 1.63 s | 见 fixture result 时间戳 | 自有集群已移除 |

官方 63 项包含本轮新增 experience 的 5 项；T1 13 项包含本轮新增只读装配的 1 项。两套最终 PG 测试共 76 项，没有与之前 5 项或 13 项日志重复累加为“新测试”。两套均真实运行于 PostgreSQL 17.12。

第一次官方失败不是隐藏或重试到绿：先保留完整失败，定位共享 fixture 的全局计数竞争，再调整执行策略，使用相同命令和全新的自有数据库完整执行一次。没有 retry、skip、删测试、缩小断言、修改 Supabase 产品逻辑或更改数据库权限。

## 为什么必须调整文件间调度

`supabase-auth.integration.test.ts:95/100` 在未关联手机号认证前后执行无 owner 条件的 `SELECT count(*) FROM auth_accounts`。本次真实观测为 28→26，`verifyPhone` 正确返回 null，失败出在全库数量比较。

`scripts/dev/transcendence-r02.mjs --integration` 将 15 个文件连接到同一个 `jiuxiao_test_transcendencer02`。`auth_accounts` 是共享公共表；`auth_sessions` 与 `auth_external_identities` 通过 owner FK 关联，账号删除会级联清理其关联行。文件间没有数据库或 schema 隔离。

`isolation-evidence.json` 保存全部 15 个官方过滤文件中命中的 11 处账号删除语句及源文件哈希。player-experience、story-archive、email-auth、p3-guest-supabase、account-quota、account-lifecycle、data-policy 等文件各自正确清理自己的账号，仍会改变另一个文件观察的全库总数。account-lifecycle 的测试体也会真实删除账号。源代码确认未关联手机的 `mapPhoneLogin` 路径只进行事务内映射 SELECT，然后 ROLLBACK 返回 null，不创建或删除内部账号。本次没有记录每条成功 DELETE 的时序，因此不指认具体是哪两个 owner 被并行清理。

已检查实际安装的 Vitest 5.0.3 `run --help`，其默认 `fileParallelism=true`。官方说明也确认 [`--no-file-parallelism`](https://vitest.dev/config/fileparallelism.html) 只调整文件间调度，不改变文件内的显式并发。新策略保留原有 15 个过滤项和全部测试源码；配额、回合、正文、experience 中主动安排的真实并发 PostgreSQL 操作继续执行。

本次观测的代价为 Vitest 增加 5.38 秒、完整宿主增加 6.200 秒。这是两次具体运行的时间差，不是性能分布或吞吐量估计。若以后集成套件成本显著上升，可以为每个文件分配独立数据库后恢复跨文件并行；本次不引入该新机制。

## 字节、清理与限制

- 原默认并行运行前后比较 548 个后端源码与编译产物，全部相同。
- 最终官方运行扩大到 595 个相关源码、编译产物、契约、规则与 DB 文件，前后全部相同。固定了最终新增 5 项测试的 fail-fast 代码；`source-before.json` 与 `source-after.json` 可直接核对。
- T1 对 8 个直接相关源码、pending SQL 与 fixture/CI runner 作前后 SHA 比较，全部相同；pending SQL 仅由既有自有 T1 fixture 明确安装到临时集群，不表示生产迁移获批或执行。
- T1 第一次协调尝试预建了输出目录，被既有 fixture 的原子 mkdir 保护以 EEXIST 拒绝；没有启动数据库或运行测试。`t1-setup-failure/` 完整保留该 setup 失误。纠正为由未修改的 fixture 创建新目录后，13 项一次通过。
- 所有日志原始输出均保留：可读日志只去掉尾部空白；发生此格式变化的文件旁边有保存原始完整字节的 `.raw.gz`。没有数据库、node_modules、cookies、session tokens 或宿主生产环境变量。
- 本门禁证明后端受控 fixture 的行为，不代替父代理的三仓真实浏览器整合验收。没有调用真实 Supabase 服务、付费模型、短信或图像生成。

## 复现

从已安装并构建的 R05 仓库根运行，使用本机 PostgreSQL 二进制目录；不要传入真实数据库连接。官方命令没有额外过滤、skip 或 retry：

```sh
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgres/bin node scripts/dev/transcendence-r02.mjs --integration /absolute/new-output/official

JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgres/bin node docs/research/transcendence/round-03/t1-owned-fixture.mjs /absolute/path/to/Nine-cloud-r05 /absolute/new-output/t1 components
```

T1 输出目录必须不存在，由 runner 原子创建。实际本轮路径、Node/PostgreSQL 版本、开始结束时间、运行前 Git HEAD、工作树状态及源码哈希均在各次结果中；在最终整合提交产生之前运行，不能把记录的 HEAD `67c6e295...` 单独声称为全部已运行源码身份。
