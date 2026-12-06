# N3-H 工程交付

本分支从 `6ca42ab46f62ef9acac20fef79aebf63bd0b256e` 独立开发。默认关闭 N3。本机试玩使用真实 P1 规则、Hono、PostgreSQL 和模拟供应商。生成实验复用同一套事务、worker、供应商适配器、发布及卷宗逻辑。正式付款需要为 G0-DEV 单独签名。

## 四项专项的工程裁决

下表中的文件位置除特别注明外均在 `apps/api/src/narrative-engine/n3/`。

| 问题与来源 | 证据及复现范围 | 实施裁决与代码 | 验证依据 |
|---|---|---|---|
| H01 · GLM，OpenAI 原调用缺少响应 | 原 G1 有派发及未知费用记录。旧捕获缺少定位断点所需的传输信息，原故障根因未定。回环 HTTP 可复现响应体中断 | 采纳生命周期追踪。`transport.ts/httpExchange` 保留派发时间、请求指纹、客户端及服务端标识、状态与部分响应。仅记录允许的错误码。应用层超时保留 TIMEOUT | 回环真实套接字、模拟 TLS/代理/限流、无凭据官方入口连通性分别留证 |
| H02 · GLM、Qwen，恢复和重复发布 | PostgreSQL 中实测发后无回包、收包后未结算、并发发布与删除后迟到 | 合并到 `runtime.ts/drain`、`repository.ts/receive、finishOne`。同次 attempt 才能交付，超时后保留权威反馈，计量可独立迟到。正文发布及 K3 写入在同一事务，各实验路线共用存档删除边界 | 恢复专项、隔离宿主浏览器、原路线回归 |
| H03 · Qwen、GLM，未知费用锁死后续研究 | 原 G1 的未知项已按预留入账。对账三分支在隔离账本用测试签名复现。原调用真实账单待查 | `scripts/narrative-n3/hardened-control.mjs` 和共享 `experiment/l4d-spend-ledger.ts` 实现只追加裁决、证据及前驱绑定。实际扣费、未扣费均须供应商凭证。负责人可对本张 G0 票据明确接受原未知敞口。费率、历史计数、预留及每格占用均受门禁约束 | 并发预留、裁决重放与后续官方凭证、账本及费率漂移测试 |
| H04 · Qwen，先集中派发造成配对丢失 | 旧 G1 有 4 次派发、3 份首稿、2 份文学交付。新宿主在单供应商丢回包下，保住另一供应商的两对 | `apps/api/scripts/narrative-engine/n3h-candidate.mjs、n3h-run.mjs` 用同一 P1 回执生成两路，交错供应商、随机冻结配对内次序。失败格保留。范围分为格、供应商和全局 | 八格完整模拟、异常分支模拟与中断恢复 |
| H05 · DeepSeek，正文受多余 JSON 字段拖累 | 原拒稿已有结构证据。独立文本及原生 schema 夹具覆盖协议边界 | `provider-wire.ts、draft.ts` 将默认协议改为直接返回正文，支持原生结构化路径，一次提取。渲染只校验显式锚点和可见来源，自由旁白仍需事实复核 | 传输专项与原协议定向回归。真实供应商接受率待 G0 |
| H06 · Kimi，资源播报、台词前缀与被动人物限制正文 | 新开发场景用实际结算和共同历史编译两路请求。此前文学样本保持封存 | `brief.ts/compileScene、directScene` 与 `draft.ts/makeAuthorRequest` 将数字回执独立呈现，提供当次写作任务及允许原话，按场景决定节奏。N3-H 额外提供人物压力、选择机会及有因果依据的回声 | 两场分别检验多项结算及岑九对既往交谈的认知，四组共享字段相等 |
| H07 · Kimi，旧正文污染人物记忆或替玩家推进事件 | 历史 K3 的无来源摘录不能作为可见事实。真实开发规则在 P1 时钟推进时登记鸣铃 | `brief.ts/episodesFrom` 保留 K1 经历、K2 义务与合法 K3 回声的不同权限。K0 当前权威结算直接来自规则。`watch-rule.ts/advanceWatch` 把值渡记时人的一次交接班接入同一事务，限定在渡口才可见。机会只建议已开放的行动 | 事务唯一性、隔离检索、回包后删除、规则回执及实际请求 |
| H08 · 跨专项，呈现与世界分叉 | 真实宿主可刷新和重开卷宗，删除后接口返回空，P1 存档仍可读。外部 R4、映界未联调 | 复用 `packages/contracts/src/narrative-n3.ts` 与 `extension-contract.ts/acceptsVisualCallback`，让图文绑定同一存档、分支、修订、场景、任务和删除纪元，仅下发可见线索 | 浏览器实测、修订和删除后的回调拒绝。外部集成限于契约 |

文学增强比较采用整条路线的组合效应。两路共享作者可见的规则结算、玩家表达、关键历史、可用人物事实和同一模型配置。当前 NPC 自主机制只覆盖开发版渡口值班。已通过的百回合真实规则轨迹沿用原证据，本次另测事务、恢复、归档与权限。P1 语义门禁和规则包 PIN 通过，既有插件编译字节诊断仍显示漂移。

## 在本机试玩与回退

在此工作树的 PowerShell 中运行下列第一行。试玩地址为 `http://127.0.0.1:19284`。Ctrl+C 结束当前宿主，再选另一行启动。隔离数据库位于本机 15574 端口。关闭叙事后仍可读取原 P1 存档。

~~~powershell
.\scripts\narrative-n3\Play-N3.ps1 -Mode simulated-n3h
.\scripts\narrative-n3\Play-N3.ps1 -Mode simulated-n1r
.\scripts\narrative-n3\Play-N3.ps1 -Mode off
~~~

## 签署与后续验证

外部交付目录的 `approval.json` 绑定本地提交及 Git 树、实跑 JS、八格请求、费率、预算、对账选择和有效期。只读核验使用 `node apps/api/scripts/narrative-engine/n3h-run.mjs inspect <候选目录>`。原 G1 的不确定费用可以随这次授权认列。若先取得供应商账单，用 `scripts/narrative-n3/reconcile.mjs prepare` 和 `apply` 绑定证据、准确金额及负责人签名，再重新绑定候选。既有账本保留历史原貌。

签署后的 G0 开发筛查使用 `node apps/api/scripts/narrative-engine/n3h-run.mjs run <候选目录>`。运行时要求受控进程提供两家**新**凭据和核实后的 `N3H_VERIFIED_EFFECTIVE_FX`。单次调用后先保全响应和结算，再决定是否继续。批准最多八次，预算 ¥0.30，八格条件性预留 ¥0.198656。供应商可能对在途请求收取超过预留的费用。没有供应商账单的计量只作为按冻结费率核算的金额。

原 G1 终止。Qwen 审查曾暴露三格首稿，原盲评包保持封存。G0 开发证据须先确认服务身份、usage、费用、正文与产品交付。其后才可另行裁决独立新题的 G1-H，长期 G2 和生产采用分别审批。本分支没有真实文学评分。
