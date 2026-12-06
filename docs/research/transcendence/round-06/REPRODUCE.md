# R06 复现与本地试玩

仅用于隔离候选。以下 runner 自己创建临时 PostgreSQL，验证 data_directory 后才迁移，退出后停止自己的进程并删除自己的临时集群，不接受外部数据库 URL。命令中的绝对路径应替换为本机实际路径；不要将生产连接或真实密钥放入此过程。

## 1. 准备三个正确版本

主仓从 transcendence/r06-consequence-integrity 的 Draft PR 取确切 head，先查询实际 merge 状态与 CI。其 base 应为 R05 **2608cda256b157c54394993561111ce4f9539d3c**，不是 main。若分支后来更新，记录与本报告产品 SHA 的差异，不借本报告给变化后的代码背书。

独立验收树已发布为父快照 **a7f1fbb7efd9bf950c682e0bd1329dcdbf3c1a81**，完整 tree 与本地 484fc55 相同。两张大截图采用原字节分片保存；需要查看原 PNG 时，按 evidence/delivery/README.md 在新的绝对输出目录重建。无需重建截图即可运行产品或测试；重建不改变规则、源码或原始证据摘要。

Provider 使用：

- Genesis **2d61ba8b90693f45e4def8da0992bd78de5dd56e**，PR4，入口 SHA256 **49778ca520d38da3082d38ca80d827340e18dfbc3ced4d809033241c9acbbd6d**。
- Yingjie **573b36eff475e481f5ca0651cde6023ae1c6bb47**，PR7，入口 SHA256 **bbbcbd185c5ae358812633fc134d038aa549d727deac933e6314f33759cb50a6**。

每仓用独立 checkout/worktree，保留别人的脏文件和工作分支。两个零依赖 runtime-r06 provider 不需要额外服务或依赖安装。

主仓执行：

~~~sh
pnpm install --frozen-lockfile
pnpm typecheck
pnpm build
pnpm test
node scripts/transcendence-r06-source-digest.mjs --check > /tmp/r06-source-check.json
node scripts/transcendence-r06-identity-check.mjs test-results/r06-reproduction-identity
~~~

实际环境为 Node 24.22.3、pnpm 11.25.0、PostgreSQL 17.12、Chromium 158.0.8127.0、Playwright 1.63.0。仓库 packageManager 仍声明 pnpm 11.19.0，lockfile 未改；本轮没有把实际工具版本伪称与声明相同。全量 build 必须在 PG/browser 之前执行；只 build API 可能沿用陈旧 domain dist，本轮首次失败已留下该教训。

## 2. PostgreSQL 集成

先设置实际目录。这些是测试用路径，不是外部连接。

~~~sh
export JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgresql/bin
export JIUXIAO_R06_GENESIS_ROOT=/absolute/path/to/Nine-cloud-Genesis-r06
export JIUXIAO_R06_YINGJIE_ROOT=/absolute/path/to/Nine-cloud-Yingjie-r06
node scripts/dev/transcendence-r06.mjs --integration test-results/r06-reproduction-pg
~~~

必须使用新的空输出目录，runner 不覆盖旧结果。官方 suite 最终为 17 文件 68 项通过；这是一次真实数据库执行。默认 Vitest 的 126 SKIP 不应据此一概改为 PASS，因为其中也含其它显式模式。

原实际命令、版本、SQL 日志、输入摘要在 evidence/final-gates/ 和 test-results 归档。测试数据库名称为 jiuxiao_test_transcendencer06，自有集群监听随机本地端口。原文件间串行配置保留；文件内部的并发反例继续运行。

## 3. 三仓真实浏览器旅程

除上面三个路径外，配置本机可用的 Chromium：

~~~sh
export PLAYWRIGHT_BROWSER_EXECUTABLE=/absolute/path/to/chromium
export PLAYWRIGHT_CHROMIUM_ARGS='[]'
NODE_ENV=test node scripts/dev/transcendence-r06.mjs --verify test-results/r06-reproduction-browser
~~~

普通本机 Chromium 可先使用空 args；本轮受限环境实际使用的完整软件 GPU 参数见 evidence/browser/second/browser-config.json，不应称它为通用生产配置。runner 过滤 --disable-web-security。本轮浏览器取自实际已有 @sparticuz/chromium 缓存，未声称官方下载成功。

runner 启动真实 API 18746 和 Vite 15176，用子进程私有 IPC 核实端口由本次进程绑定；占用时失败，不连接其他进程冒充测试成功。API 显式使用 JIUXIAO_PROLOGUE_V13_REVIEW=true，网页显式 VITE_R06_EXPERIENCE=true；它不会继承模型凭据或生产 feature flags。

执行顺序为：建档→真实机会与岑九交谈→拾符→望气台观察→礁石小径耗符战斗清障→新观察→返回→再谈→重载→R1 精确重试→另一真实游客边界。该脚本还控制真实旧鸟层解码结果晚到。最终 browser-result.json、host-result.json、各 turn 与 capture、截图及进程清理结果都需保留。

人工本地试玩可用：

~~~sh
NODE_ENV=test node scripts/dev/transcendence-r06.mjs --serve test-results/r06-local-play
~~~

在本机打开 http://127.0.0.1:15176/new?scene.tianguang=1 。结束时 Ctrl-C，runner 清理自身临时数据；这不是生产持久存档。不要因这里出现页面就称已经部署。剧情窗口有预算，较长旅程可能不再展示最早纪念；完整 story 与原 receipt 应继续保留。

## 4. T1 组件与明确拒绝边界

先完成 build，设置本机 JIUXIAO_TEST_PG_BIN。以下 helper 不负责构建：

~~~sh
node docs/research/transcendence/round-06/t1-owned-fixture.mjs /absolute/path/to/Nine-cloud-r06 /absolute/path/to/fresh-r06-t1-components components
node docs/research/transcendence/round-06/t1-owned-fixture.mjs /absolute/path/to/Nine-cloud-r06 /absolute/path/to/fresh-r06-t1-boundary boundary
~~~

components 期望十九项通过。boundary 期望普通工程路径成功，同时普通/v1.2/v1.3 与 T1 的组合拒绝、旧 host approval 拒绝且拒绝前后持久行数不变。**这不是新 T1 正向 host 验收。** 不要去掉门禁来制造正向结果；后续如需贯通，应构造明确版本的新 paired runtime/context，并保留旧批准与旧 context v1。

## 5. 非实现者反例

固定独立验收点为 **484fc551afb518f21834d0d8d1af7516b2ac2114**，tree **8653c8d6f47fc2fd70a8721f84f3f0df1f85cf26**。发布流程保留一份 tree 相等的远端 code snapshot 作为最终交付的父提交；具体 remote SHA 与 fetch equality 在 Draft PR 正文记录。优先从该映射取得原验收树，记录实际远端 HEAD 并传给探针，不能把不同 commit SHA 叫成同一提交。若选择最终报告 head，须另核对 source 字节不变，并明确它包含后续测试/证据。

原命令与输入/产物摘要在 evidence/independent/candidate-manifest.json。归档中的三个 mjs 探针可直接执行；其中实际 PG 使用既有 scripts/dev/transcendence-r02.mjs --probe 自有集群 wrapper，这只是复用隔离基础设施，不把它误称 R02 产品路径。

~~~sh
NODE_ENV=test node docs/research/transcendence/round-06/evidence/independent/long-session-replay.mjs /absolute/path/to/main-checkout /absolute/path/to/new-trace.json v13 ACTUAL_CHECKOUT_HEAD 2050
~~~

历史 budget probe 的未来一万条是显式存储夹具；durable witness probe 才执行真实 349 修订 PG 旅程。long-session 为 2,050 个实际规则转换和逐事件重放，不做相应 PG 持久化。不得将重叠断言和轨迹步数当成独立统计样本。

## 6. 发布前的完整范围检查

使用仓库固定 gitleaks 8.30.1，必须先提交全部待交付文件，再扫描完整 R05 base 到最终本地 head；只扫最后一次证据 commit 不够：

~~~sh
GITLEAKS_BIN=/absolute/path/to/gitleaks node scripts/audit/secret-scan.mjs --base 2608cda256b157c54394993561111ce4f9539d3c --head ACTUAL_FINAL_HEAD
~~~

若公开 receipt UUID 或文件摘要触发误报，保留原 FAIL，逐一核对来源，只作确切路径、完整字段/值的单规则例外并检验负控。不能豁免整个证据目录或改变旧扫描版本。真实秘密不得写入 PR 或日志。

远端发布应核对完整 tree equality，Draft base 是 R05。最后查看 exact remote head 的 CI；本地通过不等于远端已执行，旧 head success 也不能证明新 head。未合入候选、生产 SHA UNKNOWN、外部模型/新图/真人体验 NOT_RUN 的边界必须随报告保留。
