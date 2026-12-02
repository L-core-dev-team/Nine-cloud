# R02 本地复现与可玩入口

这是显式 test/development 候选，使用当前分支的新规则版本创建新存档。不是生产部署方法，也不会迁移旧档。先确认 `baseline.json` 与 `candidate-identity.md`，并在隔离 checkout 中操作。

## 准备

要求 Node 24、仓库固定的 pnpm 11.19.0、PostgreSQL 的 `initdb`/`postgres` 二进制目录，以及可用 Chromium。实际本轮使用 Node 24.22.3、pnpm 11.25.0、PostgreSQL 17.12、Playwright 1.63.0、Chromium 158.0.8127.0；pnpm 执行版本与仓库 pin 的差异如实保留，未改 packageManager 或 lockfile。

```sh
pnpm install --frozen-lockfile
pnpm build
export JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgresql/bin
export PLAYWRIGHT_BROWSER_EXECUTABLE=/absolute/path/to/chromium
```

浏览器可使用已有的 Playwright Chromium。若宿主需要额外 Chromium 参数，可显式提供 JSON 数组 `PLAYWRIGHT_CHROMIUM_ARGS`。本轮系统 `/usr/bin/chromium` 是失效 wrapper；另在仓库外以 `--ignore-scripts` 安装 `@sparticuz/chromium@158.0.0` 并解压本地二进制。它未加入产品依赖。实际执行的 software-WebGL 参数见 `verification.json`；本轮没有采用包中 `--disable-web-security` 或关闭站点隔离的建议参数。

## 完整浏览器链路

```sh
node scripts/dev/transcendence-r02.mjs --verify test-results/transcendence-r02
```

该命令只创建自己拥有的临时本机 PostgreSQL cluster 和 `jiuxiao_test_transcendencer02`，执行真实迁移，启动真实 API 与 Vite，再通过 Chromium 操作创建、观察、移动、战斗、回看和重载。结束后停止自身子进程并删除自己创建的临时 cluster；不接受外部数据库 URL，不连接现有生产数据库，不发真实邮件，不启用模型 provider。

数据库写入前校验 `data_directory`；API/Vite 在自身私有 IPC 报告实际监听成功后才接受健康响应。固定网页端口为 `127.0.0.1:15175`，API 为 `127.0.0.1:18745`，端口已被占用时失败，不接管或终止其他服务。

输出包括 `host-result.json`、`browser-result.json`、命令日志及真实截图。浏览器结果明确区分真实游戏行动、基于真实回执原文的延迟投递实验、错 scope 的浏览器传输实验，以及实际 WebGL 的迟到图像边界实验。延迟正文实验没有启用 T1 worker，不是外部模型延迟验收。

## 自行试玩

```sh
node scripts/dev/transcendence-r02.mjs --serve test-results/transcendence-r02-play
```

在本机浏览器打开 `http://127.0.0.1:15175/new?scene.tianguang=1`。新建人物后输入：

1. `观察渡船`
2. `去渡口作业位`
3. `赶走灰羽鸦`
4. `观察渡船`
5. `去望气台`
6. `观察渡槽落石`

观察清障后的当前正文与画面，点击「读」回看旧文，再刷新。另建新人物，跳过第 1 步，检验清障后第一次观察。旧输入名称「落石堵渡」作为别名兼容。Ctrl+C 结束本地会话，临时数据随宿主清理；不要把该临时数据库当长期存档。

## 规则、独立反例与数据库回归

```sh
pnpm exec vitest run apps/api/src/services/prologue-v12-review-plugin.test.ts apps/api/src/services/prologue-v12-independent.test.ts apps/api/src/services/player-world-view-r02.test.ts apps/web/src/tianguang/director.test.ts packages/scene/src/index.test.ts
node scripts/dev/transcendence-r02.mjs --integration test-results/transcendence-r02-integration
node scripts/p1-frozen-rules.mjs --check
node scripts/p1-frozen-rules.mjs --semantic
pnpm typecheck
pnpm test
```

旧反例要对独立基线 checkout 运行，不能用新候选冒充基线：

```sh
NODE_ENV=test node docs/research/transcendence/round-02/independent-baseline-probe.mjs /absolute/path/to/built-177d60f-checkout
node docs/research/transcendence/round-02/core-readiness-review.mjs .
```

基线 probe 故意以非零退出并报告 6 个失败，这是已复现旧缺陷；固定 v1/v1.1 的历史行为保留，v1.2 才是修复对象。未知夜间、重放、异档、伪造回执与隐藏字段组件检查见独立审查文件，不能与完整可玩旅程混为一个覆盖范围。
