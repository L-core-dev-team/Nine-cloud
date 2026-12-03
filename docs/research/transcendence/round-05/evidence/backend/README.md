# R05 后端与旧主站视觉证据

本目录属于后端实现代理，原始运行时间保留为 UTC。独立代理的竞争性反例另行归档，不计入本目录测试数量。本目录中的 PASS 表示对应探针或测试通过；旧浏览器探针 PASS 的含义是旧缺口被复现，不表示旧产品通过了新要求。

## 固定起点与证据身份

- R05 主树起点：`69b541b66ec24f2b4b36f251f24586e0cab10e47`。PG 和兼容测试运行于该提交上的未提交候选修改，不是声称该起点原代码已经通过新要求。
- 旧浏览器基线：`79dedeeac185d84abdf39c21a492ed048fbd87fd`，tree `b02395d4c4136814121cbe17f38a99df57afd04c`；运行前后源码 clean。
- `verification.json` 记录范围与准确计数；`file-manifest.json` 记录归档文件及本次提交前候选源码的 SHA-256。最终完整候选提交与统一门禁由本轮总报告绑定，不能以这里的起点或工作树哈希代替。
- 没有生产部署、真实用户数据、外部模型调用或新生成图像；数据库均为自建临时集群，浏览器账号与存档均为合成测试数据。目录不包含数据库目录、node_modules、cookies 或 session tokens。
- `compatibility.log`、`contracts.log`、`pg-fixed/probe.log`、`t1-snapshot/run.log` 的可读副本仅清理行尾空白与末尾空行；各自旁边的 `.raw.gz` 保留原始输出的完整字节，解压即可核对。其余归档日志未作格式改写。

## 实际结果

| 记录 | 结果 | 解释 |
|---|---|---|
| `pg-first/` | 3 PASS / 2 FAIL，另有 afterAll 清理失败 | 第一版测试错误地把 typed action 也发送为自由文字，获得 decision 而非 accepted；清理理由不符合既有 immutable-row 防护。完整失败日志保留。 |
| `pg-fixed/` | 5 / 5 PASS | 测试按已有 intent 走原 typed 路由，其他动作走原 free-text 路由，清理使用既有合成测试标记。没有给冻结 NLU 增词。 |
| `t1-snapshot/` | 13 / 13 PASS | 既有 12 项加新 1 项同快照正文测试。真实角色分工的临时 PostgreSQL 17.12；原有失败注入 SQL 会产生预期 ERROR 日志。 |
| `compatibility.log` | 7 文件 / 54 项 PASS | 为本次归档再次实际运行的兼容套件日志。 |
| `contracts.log` | 3 文件 / 19 项 PASS | 为本次归档再次实际运行；没有再次改写 snapshot。 |
| `contract-comparison.json` | 旧 26 个 schema 定义全部不变；新增 5 个 | 按 JSON 定义递归比较而非文本 diff；format 与 zod 元信息也相同。 |
| `legacy-visual-first/` | SETUP_FAIL | 第一次 package 默认浏览器参数包含 `--disable-web-security`，guest POST 403，未创建游戏。不是产品测试 FAIL 或 PASS。 |
| `legacy-visual-second/` | 缺口 REPRODUCED | 仅移除上述参数后，经真实 UI guest→创建存档→合法移动，未观察仍加载普通状态板；host 退出 0，源码保持 clean。 |

可合计的本目录候选测试为 **91 个通过项**（5 + 13 + 54 + 19）；其中新设计测试为 **6 项**（新文件 5 项、T1 新增 1 项）。初次 3 个 PASS 是同一 5 项套件的一部分，不再累加；schema 比较、旧身份检查和浏览器旅程也不混入测试项数量。独立反例、父代理整合门禁另计。

PG 两套 PASS 后，仅对新测试的调度屏障补了 fail-fast `Promise.race`，避免查询提前失败时挂起；这些原始 PG 日志对应该微小测试辅助修改之前的运行，产品实现相同。本轮最终门禁应覆盖提交后的测试字节。本目录保留该限制，不把日志倒签为最终提交运行。

## 后端验证范围

`player-experience.integration.test.ts` 使用真实 PostgreSQL 与真实 v1.2 规则、Hono 路由，认证入口采用明确的合成 owner resolver；该部分不冒充浏览器 cookie 认证验证。覆盖身份/修订一致、外 owner 拒绝、同修订晚到正文、消失机会的原幂等回执恢复、CAS、合法清障后首次观察、历史分页/重载、公开提供器隔离及响应预算。

T1 新测试检查实际 `repeatable read`、`read_only=on`，让 worker 在读者暂停期间真正提交正文，验证旧快照无正文与新同修订快照有正文同时合法；检查只读装配不创建生命周期对象，并保留原有加锁 story 路径。

## 旧视觉反例的精确边界

实际 Chromium `158.0.8127.0` 在旧固定源码上通过 UI 创建 guest 与权威存档，合法发送「去望气台」，获得 accepted revision 1。未执行观察，实际 `/view` 返回 `knownFacts=[]`、`currentFacts=[]`、`currentObservation=null`、无事实 anchors；DOM、HTTP、截图共同证明 `quality=webgl2`、`tier=T1` 的普通 `/tianguang/loc_wangqitai/approach.webp` 及相关图层被加载和显示。

`source/legacy-renderer.ts` 的 `platePath` 只有普通与 `-cleared` 两种资产选择；`source/legacy-TianguangScene.tsx` 把 `spec.clearance` 直接传入。证据证明未知状态被折叠为 false，并选择一套状态资产。截图已人工检视，显示望气台石岸、草木和水边；不能仅凭该 approach 镜头声称玩家肉眼读出了“堵塞”，也不能把它写成通用信息流证明或生产站观察。

第一次尝试脚本未逐字冻结；保留其原始结果与宿主日志，当前归档 runner 是第二次成功执行的脚本原样副本。第一次未取得游戏状态或成功截图。第二次没有手工注入 Origin、没有放松服务器检查；日志的 `request.headers().origin=null` 不足以证明网络层没有 Origin，不能据此推导额外结论。

## 复现命令

以下从 R05 仓库根目录运行，使用本机已有的 PostgreSQL 二进制目录；脚本只允许自己的 loopback 临时测试集群。不要指向真实数据库。

```sh
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgres/bin node scripts/dev/transcendence-r02.mjs --probe /absolute/new-output/pg /absolute/path/to/Nine-cloud-r05/docs/research/transcendence/round-05/run-backend-integration.mjs

JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgres/bin node docs/research/transcendence/round-03/t1-owned-fixture.mjs /absolute/path/to/Nine-cloud-r05 /absolute/new-output/t1 components

pnpm --filter @jiuxiao/api exec vitest run src/routes/games.test.ts src/routes/game-recovery.test.ts src/routes/player-world-view.test.ts src/routes/games-memory-recall.test.ts src/services/player-world-view-r02.test.ts src/services/prologue-v12-review-plugin.test.ts src/services/p1-nlu-runtime.test.ts
pnpm --filter @jiuxiao/contracts test
node docs/research/transcendence/round-05/evidence/backend/compare-contract-schemas.mjs .
```

浏览器复现需要旧固定提交的独立 clean checkout、已安装依赖及真实 Chromium。`browser-config.json` 保留实际参数和本次 `/tmp/chromium` 路径；在另一环境使用它的副本修改 executablePath。runner 会移除 `--disable-web-security`，不替换真实同源/CSRF 行为。必须在同一进程环境里启动拥有的 host 与浏览器；输出目录须不存在。

```sh
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgres/bin node docs/research/transcendence/round-05/evidence/backend/legacy-visual-baseline.mjs /absolute/path/to/clean-R03-checkout /absolute/new-output/browser /absolute/path/to/browser-config.json
```

真实本轮 PG binary：`/workspace/scratch/914b19e157a8/r01-tools/node_modules/@embedded-postgres/linux-x64/native/bin`。真实旧 checkout 与配置：`/workspace/scratch/914b19e157a8/Nine-cloud-r03-pinned`、`/workspace/scratch/914b19e157a8/r05-browser-config.json`。这些路径仅描述本次复现场景，不构成产品运行依赖。
