# R06 真实三仓浏览器闭环

**第二次执行 PASS：12 项检查、10 个真实合法回合。第一次执行 FAIL 保留：完成 8 项检查、提交 11 回合后，测试错误地要求已被有限窗口省略的旧卡仍在 DOM 中。** 没有扩大纪念预算，也没有修改 provider 或世界规则来改变这个结果。

这是实现代理执行的 Chromium → 主界面 → 原生 Cookie 认证/HTTP → 独占 PostgreSQL → 两仓已固定 provider 的验收。它不是独立审查、真人体验、生产能力、新模型或新图片验证。独立代理对实际 wire 的其他反例另行记录。

## 固定身份与实际运行

| 项目 | 第一次 | 第二次 |
|---|---|---|
| 主仓 HEAD | `2d2426416598a327ad72aa811adbc0ff0a8cfeab` | `af9e5415213c3851b19136e3c6db11a028970423` |
| 主仓 tree | `46f6ce1638000c2a204dd017750fc4c58e668065` | `d84573954033f0ed2491b8261124f79da67b97f8` |
| 开始时 tracked 修改 | 无 | 无 |
| 新规则 | `prologue-v1.3-transcendence-r06-candidate` | 相同 |
| 产品工程 source SHA | `176ca9853a38ce5e76a8fa8edab26fc4e75389f62d0cd24f0b64fee68956f5d1` | 相同 |
| 运行输入总摘要 | `4b2b321403ec698fdbfc928f59a79acc21e2ae9fca6aa70da32c288c870be948` | `727e43cb18546c4a41821551757c741900163705d44404d121a89173764adb3c` |

两次实际 provider checkout 为 Genesis `2b3acd5adfbb492214fcd0317b6b89e19a11984d`、Yingjie `5b1e4485477211474992f8b85173d5083333b94c`。入口 SHA 分别为 `49778ca520d38da3082d38ca80d827340e18dfbc3ced4d809033241c9acbbd6d`、`bbbcbd185c5ae358812633fc134d038aa549d727deac933e6314f33759cb50a6`；对应 `genesis-public-opportunities-r06-v1` 和 `yingjie-public-visual-r06-v1`。后续专属 CI/发布记录提交没有在这两次执行中冒充实际 checkout 身份。

Node `24.22.3`，PostgreSQL `17.12`，实际 Chromium `158.0.8127.0`。浏览器来自本地已有 `@sparticuz/chromium@158.0.0` 缓存，解压入口 `/tmp/chromium`，不是声称官方下载成功。使用软件 GPU 配置，明确移除 `--disable-web-security`；完整实际参数见各次 `browser-config.json`。没有把这些测试参数称作生产浏览器部署配置。

主进程逐一核对四个 `@jiuxiao/*` 实际解析路径指向当前工作树 dist；457 个编译后运行文件、锁文件、执行脚本和 provider 入口纳入输入摘要。第二次前后摘要逐字一致；第一次失败后诊断时，457 项仍逐一匹配开始时 manifest。只读源码、报告及测试夹具的并行整理不表示运行产物变化。

原始命令及显式环境变量在 [first/invocation.json](first/invocation.json)、[second/invocation.json](second/invocation.json)。等价命令为：

```sh
NODE_ENV=test \
JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgresql/bin \
JIUXIAO_R06_GENESIS_ROOT=/absolute/path/to/Genesis-r06 \
JIUXIAO_R06_YINGJIE_ROOT=/absolute/path/to/Yingjie-r06 \
PLAYWRIGHT_BROWSER_EXECUTABLE=/absolute/path/to/chromium \
PLAYWRIGHT_CHROMIUM_ARGS='<browser-config.json 中的 args JSON 数组>' \
node scripts/dev/transcendence-r06.mjs --verify test-results/new-r06-verification
```

须使用相应固定主仓提交并从本地源码构建；输出目录必须为空。runner 自行创建只属于本次运行的 `jiuxiao_test_transcendencer06`，核对 PostgreSQL data_directory 后才迁移，不接受外部 DB URL。API `18746`、主界面 `15176` 都通过子进程 IPC 确认确由本次进程绑定。第二次 `ownedProcessesStopped=true`、`ownedClusterRemoved=true`，没有遗留测试数据库或服务。

## 实际结果

第二次序列中的关键时点：

| 修订 | 实际行动与结果 | 时点约束 |
|---|---|---|
| R1 | 从真实机会选岑九话题，提交搁浅见证 | 原始回执/正文与「第 315 分钟……当时仍搁浅」纪念保留 |
| R2–R4 | 真实类型化拾符，移动望气台，第一次观察落石 | 未观察时无图；观察后当前落石锚点与旧近景/鸟层获准 |
| R5–R7 | 前往礁石小径、实际耗符、真实 combat/quest 清障 | 没有向岑九广播 ferryWitness；当前清地形无旧堵塞锚点 |
| R8 | 原地新观察已清障落石 | 当前 clear 图与旧 aground 纪念共存，各自绑定原修订 |
| R9 | 回芦花渡但尚未重新交谈 | 保持 text-only，不重写旧见证 |
| R10 | 再次直接交谈 | 新 clear 正文、明确限定的旧记忆，以及「第 465 分钟……当时已脱浅」新纪念 |

实际 R10 正文为：

> 岑九望了望岸边：这次见到的船，已不再搁浅。
> 我先前记下过：岑九在芦花渡与你交谈时，看见渡船仍搁在浅处。后来已有更新的见证，这段旧记忆不能再当作眼前的事实。

之后真实重载仍得到同一世界和两张历史纪念；以**原 route、原 payload、原 request key** 重试 R1，获得原回执与原正文，世界停在 R10。另一独立浏览器 Cookie jar 先取得真实游客账号，其 experience/story/receipt 三项读取及原请求重放均返回 `404`；未登录请求为 `401`。页面未出现未捕获错误。

媒体反例仅延迟真正 `HTMLImageElement.decode()` 完成后的旧鸟层结果，没有伪造图片、网络响应或数据库行。世界通过真实操作清障后，释放旧解码结果不能把鸟层盖回；当前 GPU 截图前后摘要相同。该层级是测试控制媒体完成时机下的真实浏览器验证，不是自然网络故障统计。

## 保留的第一遍失败与实际限制

首遍多走了一步「礁石小径 → 返回同一望气台本地点」。R10 时十张卡共 9,794 字节；R11 新交谈后，原 10KB 纪念窗口合法省略 R1，留下 R2–R11。`memoryWindow={pageCount:11,omittedCount:1,hasMore:true}` 与输出一致。等待旧卡显示的测试因此超时，整次仍为 FAIL；重载、精确重试和异账号检查在首遍未执行。

[实际窗口诊断](first/first-run-window-diagnostic.json) 对**当时已取得的真实 R1/R11 HTTP 返回**做逐值断言：R1 完整 story、receipt 和正文仍原样返回，只有卡片窗口省略。它不是失败后重新访问已销毁数据库，也不是把失败改成产品 PASS。首遍 R1/R10/R11 wire 保留为 gzip 原件。

第二遍只删去这个多余中转，实际执行十回合，最终窗口为 `pageCount:10,omittedCount:0,hasMore:false`。完整历史仍由 story 持有；本候选没有无限保留卡片的能力。也没有新世界分支、完整自主 NPC 世界、新美术或文学优越性结论。

## 证据索引与读取

- [second/browser-result.json](second/browser-result.json)：12 项真实检查、完整十回合的原始记录文件名及 receipt/prose 摘要；各 `turn-NN.json.gz` 是对应完整请求与响应的无损压缩原件。
- [second/host-result.json](second/host-result.json)：实际三仓身份、进程版本、输入前后摘要、关闭/删除确认。
- [first/browser-result.json](first/browser-result.json)：保留原 FAIL、已完成检查与 timeout stack；不覆盖失败原因。
- [manifest.json](manifest.json)：全部保存文件的原始/存储 SHA 与字节数，gzip 解压逐字核对，以及对应提交下脚本与实际输入 manifest 的摘要比对。

R1/R4/R7/R10 公共快照复用主仓 `tests/fixtures/transcendence-r06/` 下同名文件，其字节与这次实际 HTTP capture 已逐一核对；[manifest.json](manifest.json) 记录四个准确路径与 SHA。R10 重载 capture 与 R10 初次 capture 字节完全相同，复用一份。额外的 R8 clear 和 R9 未新交谈快照在本目录第二次证据中保留。API、PostgreSQL、迁移、Vite、浏览器和 guard 原始日志以 `.gz` 保存，使用 `gzip -dc <path>` 读取，不重新编写日志内容。

只保留三张实际截图：[堵塞近景](second/blocked-main.png)、[清障近景原件的字节重建说明](../delivery/README.md)、[打开历史列表后的视口](second/both-historical-witnesses.png)。清障原 PNG 因交付调用长时间无返回，以可精确重建的分片保存，原 SHA 与原 manifest 不变。第三张当前滚动视口可见顶部 R1 旧卡；两张历史卡共存由同次 DOM 读取与完整公共 wire 验证，截图没有同时拍到列表底部 R10 卡。截图经实现代理实际目视核对，不能替代真人审美/文学评价。
