# R03 固定候选复现

## 1. 准备正确的两个源码对象

主仓和映界都已有远端候选。先 fetch；不要把 main 或整条旧映界研发历史当作本轮基线。

```sh
# 在已有 Nine-cloud Git 副本中
git fetch origin refs/heads/transcendence/r03-integrated-runtime
git worktree add --detach /absolute/Nine-cloud-report FETCH_HEAD
git worktree add --detach /absolute/Nine-cloud-r03-code 79dedeeac185d84abdf39c21a492ed048fbd87fd
cd /absolute/Nine-cloud-r03-code
pnpm install --frozen-lockfile
pnpm build
git rev-parse HEAD HEAD^{tree}
git status --porcelain
```

代码树期望 tree `b02395d4c4136814121cbe17f38a99df57afd04c`，工作区干净。报告树只提供后续复现 helper；传给 helper 和映界的 upstream 始终是代码树。主仓最后的报告分支会包含后续证据，不能直接代替这棵已固定运行树。

映界检出 `e6076a79e7f52d87a3cb0a691e266f8d715bae6b`，tree 应为 `66e42405765c70c647225c04d6b51fbd6a44909d`；如只看最新 PR，仍要核对实际 head 是否更新。

本轮实际 Node 24.22.3、pnpm 11.25.0（仓库 pin 11.19.0 未改）、PostgreSQL 17.12、Playwright 1.63.0、Chromium 158.0.8127.0。TypeScript 消费使用 Node 的类型擦除；浏览器是仓库外的 @sparticuz/chromium 158.0.0，不是新增产品依赖。CI 使用自己的锁定工具链，结果另记。

## 2. 主仓基本与真实 PG 检查

```sh
pnpm typecheck
pnpm test
pnpm build
node scripts/p1-frozen-rules.mjs --check
node scripts/transcendence-r03-source-digest.mjs --check
node scripts/transcendence-r03-identity-check.mjs /absolute/new-identity-output

JIUXIAO_TEST_PG_BIN=/absolute/postgresql-17/bin \
  node scripts/dev/transcendence-r02.mjs --integration /absolute/new-integration-output

JIUXIAO_TEST_PG_BIN=/absolute/postgresql-17/bin \
  node scripts/dev/transcendence-r02.mjs --probe /absolute/new-independent-output \
  /absolute/Nine-cloud-r03-code/tests/integration/r03-independent-quota.mjs \
  /absolute/Nine-cloud-r03-code
```

PG bin 必须包含可运行的 initdb/postgres。运行器自己创建 loopback cluster，先确认 data_directory，才建立测试库；它不接受现有数据库 URL。标准 `pnpm test` 的 109 skips 与专用 PostgreSQL 58 项、独立五组分别解释，不能把 skips 变成 PASS。

## 3. 主仓原 R02 完整浏览器旅程

```sh
JIUXIAO_TEST_PG_BIN=/absolute/postgresql-17/bin \
PLAYWRIGHT_BROWSER_EXECUTABLE=/absolute/chromium \
PLAYWRIGHT_CHROMIUM_ARGS='["--no-sandbox","--no-zygote","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--in-process-gpu","--ignore-gpu-blocklist"]' \
node scripts/dev/transcendence-r02.mjs --verify /absolute/new-main-browser-output
```

这会启动自有 PG、API、Vite、实际浏览器，退出后清理。实际 18 次合法行动、九组检查；图片延迟是现有本地图片和实际 WebGL，不是图片生成。`--serve` 则保留可本地交互入口，仍只使用自有数据。

## 4. 两仓共同参与的旅程

在固定映界工作树执行：

```sh
R03_UPSTREAM_CHECKOUT=/absolute/Nine-cloud-r03-code \
node --test packages/playable-loop/companion-r03/test/*.test.mjs \
  packages/playable-loop/companion-r03/independent.test.mjs

NODE_ENV=test \
JIUXIAO_TEST_PG_BIN=/absolute/postgresql-17/bin \
PLAYWRIGHT_BROWSER_EXECUTABLE=/absolute/chromium \
PLAYWRIGHT_CHROMIUM_ARGS='["--no-sandbox","--no-zygote","--use-gl=angle","--use-angle=swiftshader","--enable-unsafe-swiftshader","--in-process-gpu","--ignore-gpu-blocklist"]' \
node packages/playable-loop/companion-r03/owned-journey.mjs \
  /absolute/Nine-cloud-r03-code /absolute/new-joint-output
```

输出目录必须不存在，避免覆盖红/绿证据。这个薄运行器让主宿主、映界和浏览器位于同一个 executor/network 子进程树，复用主仓已有 PG/监听守卫。本环境跨 exec 调用的 localhost 不互通，首次因此在业务前失败；不能把不同环境的 HTTP 200 当成拥有目标宿主的证据。

看 `browser/browser-result.json`、截图、`owned-result.json` 及宿主日志。正式只读入口另有 [映界 README](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/blob/e6076a79e7f52d87a3cb0a691e266f8d715bae6b/packages/playable-loop/companion-r03/README.md)。使用主 UI 的同一浏览器会话，无需复制 Cookie。停止后没有数据库迁移或外部服务需要回滚。

## 5. T1 组件与当前树拒绝边界

后续报告分支附有 `round-03/t1-owned-fixture.mjs`；它可以从报告工作树运行，参数仍指向上述精确代码工作树。两种模式各建自己的测试库，不读外部 DATABASE_URL：

```sh
JIUXIAO_TEST_PG_BIN=/absolute/postgresql-17/bin \
node /absolute/Nine-cloud-report/docs/research/transcendence/round-03/t1-owned-fixture.mjs \
  /absolute/Nine-cloud-r03-code /absolute/new-t1-components components

JIUXIAO_TEST_PG_BIN=/absolute/postgresql-17/bin \
node /absolute/Nine-cloud-report/docs/research/transcendence/round-03/t1-owned-fixture.mjs \
  /absolute/Nine-cloud-r03-code /absolute/new-t1-boundary boundary
```

预期组件 12/12；boundary 先有普通工程 review HTTP 正控制，再有 ordinary+T1、v1.2+T1、旧 host approval 三项拒绝。历史 preview-browser positive 是 NOT_RUN_ON_R03，不应强行给它换签名以变绿。production 和已有输出目录前置拒绝也已实际验证。

## 6. 审阅与回退

候选没有自动部署或迁移。比较主仓 R02→R03 和映界 PR3→PR4 的正确范围即可；不要误用 main 的巨大差异。源变异实验只操作临时拷贝，真实游戏不改冻结规则、原回执或旧正文。所有日志/截图的来源及哈希在 verification.json；原始日志的空白保持原字节，代码/文档 whitespace 检查明确排除原始 evidence 日志/补丁，不把它们重新格式化成“原始”证据。
