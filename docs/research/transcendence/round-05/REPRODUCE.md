# R05 复现与本地试玩

这是隔离的非生产候选。实际运行对象、版本、失败记录见 [verification.json](verification.json) 与 [候选身份](candidate-identity.md)。以下占位绝对路径需换成自己的目录；每次使用新输出目录。原证据不覆盖。

## 1. 取得可 fetch 的固定代码

三个仓库分别创建干净 checkout，主产品代码固定为远端 `c15efb5d453b16099bb77adfdf7f2d126bbeff42`，Genesis 为 `45d717be5d5be035d68f8518fd4f57bcc87aad3d`，Yingjie 为 `e22798b91d603a22badb00be9ea0d47c3e932d33`。主代码的本地测试提交 dff8 与远端 c15 的 tree 完全相等，不能假设公开仓库能 fetch 本地提交 dff8。报告与独立脚本从 PR155 的后续证据提交读取，产品 checkout 保持固定。

```sh
git clone https://github.com/L-core-dev-team/Nine-cloud.git main-code
git -C main-code fetch origin transcendence/r05-unified-runtime
git -C main-code checkout --detach c15efb5d453b16099bb77adfdf7f2d126bbeff42
git -C main-code rev-parse HEAD^{tree}

git clone https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny.git genesis-code
git -C genesis-code fetch origin transcendence/r05-public-opportunities
git -C genesis-code checkout --detach 45d717be5d5be035d68f8518fd4f57bcc87aad3d

git clone https://github.com/L-core-dev-team/Nine-cloud-Yingjie.git yingjie-code
git -C yingjie-code fetch origin transcendence/r05-unified-consumer
git -C yingjie-code checkout --detach e22798b91d603a22badb00be9ea0d47c3e932d33
```

主仓预期 tree `db3068eb577a5d13dc088c94ab938725f1169857`；两仓 tree 与 entry SHA-256 在身份文件。提供器无需依赖安装或另起 HTTP 服务。最终 PR155 的扫描校准与文档不在旧代码 c15 中；检查最终交付门禁应使用 PR155 当前已 fetch 的确切 head，并另记录，不把该行为混同产品反例复验。

## 2. 安装、构建与普通门禁

要求 Node 24 或仓库实际声明范围。本轮实际为 Node 24.22.3、pnpm 11.25.0、PostgreSQL 17.12、Playwright 1.63.0、Chromium 158.0.8127.0。仓库 packageManager 仍为 pnpm 11.19.0，没有为当前环境改动锁定声明。请遵守 frozen lockfile；不要把依赖安装失败算成用例失败或通过。

```sh
cd /absolute/path/to/main-code
pnpm install --frozen-lockfile
pnpm typecheck
pnpm test
pnpm build
node scripts/transcendence-r05-identity-check.mjs
pnpm test:guards
pnpm license:check
pnpm scan:artifacts
```

两仓各自执行：

```sh
node --test packages/runtime-r05/test/*.test.mjs
```

预期普通 Vitest 1126 PASS / 115 SKIP；Genesis 16、Yingjie 8 PASS。不同执行环境若出现差异，应保留实际日志，不把本轮旧计数写成新结果。核心脚本、guard、客户端子集不可相加成独立测试总数。

## 3. 真实 PostgreSQL

准备本机 `initdb` 与 `postgres` 的绝对目录。以下工具自己创建并确认拥有一个仅监听 loopback 的临时实例，使用合成数据，结束后关闭并清理；不接受外部 DATABASE_URL。

```sh
NODE_ENV=test \
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgresql-17/bin \
node scripts/dev/transcendence-r02.mjs --integration /absolute/path/to/new-pg-results
```

实际最终结果为 15 文件 / 63 项，全部 PASS，0 SKIP。脚本内的官方 integration 已禁止**文件之间**并行，因为旧测试对同一数据库做全表计数/清理；文件内真实并发用例仍执行。

T1 组件另用一个全新且尚不存在的输出目录：

```sh
NODE_ENV=test \
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgresql-17/bin \
node docs/research/transcendence/round-03/t1-owned-fixture.mjs \
  /absolute/path/to/main-code /absolute/path/to/new-t1-results components
```

实际 13 项 PASS，0 SKIP。pending SQL 只在此新 fixture 应用。该调用不会替代浏览器验收，也不批准生产迁移。

### 追加 T1 宿主拒绝门禁：须用修复后的交付 checkout

固定产品代码 c15 的旧 T1 检查仍硬编码 R03 身份；本轮远端 CI 真实发现并修正了该验收入口遗漏。因此这项单独使用 PR155 的修复后确切 HEAD，不能对 c15 设置新 flag 后声称检查了 R05。先 fetch 当前交付、记录实际 40 位提交，再建立独立 checkout 并 frozen install / build；产品源码摘要仍应为本轮 96f66…。

```sh
git fetch origin transcendence/r05-unified-runtime
git worktree add --detach ../main-delivery FETCH_HEAD
cd ../main-delivery
git rev-parse HEAD
pnpm install --frozen-lockfile
pnpm build
NODE_ENV=test \
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgresql-17/bin \
node docs/research/transcendence/round-05/evidence/backend/ci-boundary/t1-owned-boundary.mjs \
  /absolute/path/to/main-delivery /absolute/path/to/new-r05-boundary-results r05-boundary
```

此 wrapper 使用自己新建的 owned PostgreSQL，不接受生产数据库。实际验证访客、合法行动、原 story、R05 逐字段身份，以及三项宿主拒绝和行数不变；历史 T1 正向浏览器保持 NOT_RUN_ON_R05。新 flag 拼写非法或模式冲突必须明确失败，不能退到组件模式记 PASS。其结果与前面的 T1 13 组件用例分开记录。

## 4. 三仓真实主页面与自动旅程

在已构建的主仓运行，两个 roots 必须是上述两仓实际 checkout 根目录。安装当前 Playwright 所需 Chromium；如使用明确的兼容 executable，可设置 `PLAYWRIGHT_BROWSER_EXECUTABLE`。本轮官方下载曾受限，实际使用单独取得的 Chromium；没有关掉浏览器 Origin 安全来让旅程通过。`PLAYWRIGHT_CHROMIUM_ARGS` 如设置须为 JSON 数组，runner 会去掉 `--disable-web-security`。

```sh
NODE_ENV=test \
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgresql-17/bin \
JIUXIAO_R05_GENESIS_ROOT=/absolute/path/to/genesis-code \
JIUXIAO_R05_YINGJIE_ROOT=/absolute/path/to/yingjie-code \
PLAYWRIGHT_BROWSER_EXECUTABLE=/absolute/path/to/chromium \
node scripts/dev/transcendence-r05.mjs --verify /absolute/path/to/new-browser-results
```

runner 在 `127.0.0.1:18745` 启动实际主 API，在 `127.0.0.1:15175` 启动主 Vite，给主 UI 显式设置 `VITE_R05_EXPERIENCE=true`。不是 R04 companion 页面。子进程仅接受过滤后的环境、临时随机会话签名和自身测试数据库；端口绑定归属被验证，已有其它服务不会被认作本轮服务。

预期完整旅程 `host-result.json` 与 `browser-result.json` 都 PASS，14 检查、0 页面错误。包括原 typed 行动已提交但响应丢失、原键重试、旧 CAS、首次观察与清障、新回执先于刷新、真实已解码旧鸟层、刷新/历史回看、真实注销和迟到私人响应。按场景分别看截图与检查，不能把通用 PASS 当所有镜位和所有规则均验证。

要自己试玩，将 `--verify` 换成 `--serve`，打开终端输出的 `/new?scene.tianguang=1`，建立合成访客档，移动到望气台、观察、清障并再次观察。结束按 Ctrl-C；临时存档会随 owned fixture 清理，不承诺跨这次服务生命周期持久保存。

## 5. 独立反例、版本与失败记录

独立探针从后续证据 checkout 的 [REPRODUCE-INDEPENDENT.md](evidence/independent/REPRODUCE-INDEPENDENT.md) 进入。传入**实际 checkout 的远端 c15 HEAD**作为预期值，记录新的报告；源码 tree 与原 dff8 相等。原 17 项的证据如实保留原本地提交身份，没有改写成远端身份。

本轮新 loader 使用 entry 字节 pin；源码变动必须生成新的明确候选身份和复验，不能直接改旧常量或关闭校验。原 R03/R04 身份不会因本轮通过而自动适用于其它 tree。

`evidence/root`、`evidence/backend`、`evidence/independent`、`evidence/client-review` 分别保存实际命令、原失败、解释和最终结果。部分可读日志移除了终端空行，原字节在相邻 `.raw.gz`，摘要记录了区别。不要用 glob 累加任意 JSON 的 PASS；特别是旧零 case 的 loader setup 已标明无效。
