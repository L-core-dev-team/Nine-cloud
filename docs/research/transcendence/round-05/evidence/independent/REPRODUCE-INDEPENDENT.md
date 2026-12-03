# 复跑 R05 独立验收

## 身份与范围

权威结果是 `final-dff8d321/suite-manifest.json`。主产品代码检查点为：

- main commit：`dff8d3213b6e84c29554e650b4ee480e58194d46`
- main tree：`db3068eb577a5d13dc088c94ab938725f1169857`
- Genesis HEAD：`8a3a9160e53a548a97e101109bbedb439c2834e0`
- Genesis entry SHA-256：`42b686532917aad6a96a22ed654984cf2e237cdde044ab09f883d021cd6fc3a9`
- Yingjie HEAD：`20b9c56286e016322bfdad38c4ea42233495d7f9`
- Yingjie entry SHA-256：`921c5d44f4fe51bd3ec5d1a6b741b7028d99361865aa29fec72fda9c9b29b204`

本目录是后续归档的测试与原始证据。它所在的文档提交不等于上面的产品代码检查点。wrapper 会检查 main HEAD 与产品源码，不能直接在移动到归档提交的 checkout 上用旧 HEAD 参数假称复跑。请建立一个独立的 detached worktree/checkout 指向产品检查点；探针本身可以从本归档目录读取。

发布连接器保留文件树，但重新生成了提交，因此本地执行 SHA 不一定能从远端 fetch。复跑可以使用以下已发布的等价代码点；必须先用 `git rev-parse HEAD^{tree}` 核对对应 tree，不得只凭分支名。下表是交付身份映射，**不是独立代理又在远端 SHA 上执行了一次测试**。

| 仓库 | 可 fetch 的远端提交 | 必须相等的文件树 |
| --- | --- | --- |
| Nine-cloud | `c15efb5d453b16099bb77adfdf7f2d126bbeff42` | `db3068eb577a5d13dc088c94ab938725f1169857` |
| Genesis | `45d717be5d5be035d68f8518fd4f57bcc87aad3d` | `60a34e4abb4ef8d2fcf9604a7e18f4aa0a5e7b92` |
| Yingjie | `e22798b91d603a22badb00be9ea0d47c3e932d33` | `10a52355efd42c68aa50da8a485a091c5a84fe40` |

`final-owned-suite.mjs` 的最后一个参数是实际 checkout 的 `expectedHead`，只要求它是 40 位提交 SHA 并与真实 HEAD 一致，没有硬编码本地 dff8 提交。使用远端主仓代码点时，请传 `c15efb5d453b16099bb77adfdf7f2d126bbeff42`，新运行会如实保存这个 SHA。原本地 17 项执行记录、540 文件清单和脚本字节保持原样。

## 前提

三个仓库分别检出上述本地身份或已核对 tree 的远端等价身份；主仓已按第 5 轮总复现说明安装锁定依赖并构建 API、contracts、content、domain、scene。实际原运行使用 Node `v24.22.3`、PostgreSQL `17.12`。Genesis 与 Yingjie 的零依赖 entry 不需要另建服务。

准备包含 `initdb`、`postgres` 等程序的本地 PostgreSQL 17 bin 目录。`scripts/dev/transcendence-r02.mjs` 会自行创建只监听 loopback 的临时实例，在建测试数据库前确认实际 data_directory 与自身拥有的目录相同，最后关闭子进程并删除目录。不要向探针提供生产 DATABASE_URL 或远程数据库。

## 可移植调用

以下均为占位绝对路径，请替换成自己的 checkout、工具与全新输出目录；命令不依赖原执行环境的 `/workspace/scratch/...`。本例使用已构建、HEAD 为远端 c15efb5d... 的主代码 checkout；若复用原本地 dff8d321...，只将最后一个参数改成该实际 SHA。

```sh
cd /absolute/path/to/main-code-checkout
NODE_ENV=test \
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgresql-17/bin \
node scripts/dev/transcendence-r02.mjs --probe \
  /absolute/path/to/new-owned-pg-logs \
  /absolute/path/to/this-evidence-directory/final-owned-suite.mjs \
  /absolute/path/to/main-code-checkout \
  /absolute/path/to/new-independent-results \
  /absolute/path/to/genesis-checkout \
  /absolute/path/to/yingjie-checkout \
  c15efb5d453b16099bb77adfdf7f2d126bbeff42
```

wrapper 与六份冻结 `.mjs` 必须位于同一目录。它按顺序运行原子快照 2 项、正文大小 1 项、跨仓请求/恢复 6 项、公共投影边界 2 项、三仓视觉 plan 1 项、实际模块加载 5 项，总计 **17 个实际案例**。不是 17 个独立研究者，也不把 29 对内部差分或 6 个内部 wire 拒绝再重复计数。

wrapper 只运行探针，不替你构建产品。它检查 API/core 源码、编译产物和 lock/package 声明的 540 文件清单是否前后保持一致，核对 provider entry、main HEAD 和六个脚本字节。清单精确范围可直接在脚本 `runtimeManifest()` 读到；它不表示浏览器资源或所有 node_modules 被逐文件审计。

## 结果与复验

成功时需要同时满足：

- owned PG 日志目录的 `host-result.json` 为 PASS，运行进程退出 0。
- 新结果目录 `suite-manifest.json` 为 PASS，六组结果齐全，实际案例 17/17 PASS。
- `runtimeStable`、`providersStable` 为 true，`main.head` 与 `finalHead` 都是指定检查点。
- 六子结果保持自身限制说明；owner resolver 是显式 fixture，不得把这些结果冒充登录 cookie 或浏览器像素验收。

`three-repo-visual` 在新结果目录保存四个真实 HTTP 公共 frame；`provider-loader` 使用该 blocked frame 并创建自己的 `loader-tamper-*`、`loader-symlink-*`、`loader-race-*` 临时攻击夹具。后者没有生产数据，可在保留报告后删除；归档不得带入它们的本地 symlink。原运行的实际清理证据见 `cleanup-verification.json`：11 次本代理拥有的 PG 临时目录均已消失、shutdown 已记录，没有对应进程；6 个 loader 夹具目录已删除。

原始 JSON 中的绝对路径是运行时真实证据，不为便于复制而改写。新运行会生成自己的路径、提交与字节清单。请使用新输出目录，保持本归档的原红/阶段绿/最终绿不被覆盖。

`ARCHIVE-MANIFEST.json` 保留最初归档提交 `88f08bc7405683284cbb0c557fd67a6780378c04` 的文件哈希。本说明随后增加了远端等价树复跑方法，所以本说明的哈希有意发生变化；原始执行证据及冻结脚本仍按最初清单核验。

## 保留失败的方式

`baseline-v2-atomic-read.json` 是固定旧 runtime 的两项真实竞态红例。`budget-red.json` 记录新契约误拒绝段落数组；`budget-red-after-schema.json` 使用保存的初版真实 Genesis entry，记录 1,188,819 字节导致 HTTP 503。最终 typed entry 对同一冻结大小探针返回 **601,668 字节 / HTTP 200**，完整正文没有被截掉。

`provider-loader-setup-raw.json` 是一次编译 pins 尚为全 0 的 setup 失败原记录。初版探针 finally 错把零 case 写成 PASS；`provider-loader-setup-interpretation.json` 明确更正，该次实际退出 1、未跑任何 case、不计 PASS。最终脚本已要求完整 5 case 且无 setupError。请不要用 glob 机械汇总每个 JSON 的 status 字段。

此验收是非生产候选的有限验证，不继承历史作者签名，不批准合入、生产部署或正式商业化。
