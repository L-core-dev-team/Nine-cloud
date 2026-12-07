# 验证记录

D0 · 76994714fedaaea683fc3ee64c0cb87ad6293983。任务书本机 Git blob 2b1b4112e4c7eedead7ba2a8cbc7f28a1ca9e2de 与研究提交一致。Node 24.16.0，corepack pnpm 11.19.0，PostgreSQL 17.11。contracts/content/domain/api 均构建通过。

在独立临时数据库运行仓库 db:migrate 后，从 apps/api 运行 vitest run --no-file-parallelism，显式包含 n3.test、extension-contract.test、n3.integration.test、closeout.integration.test。4 文件 15 项通过，0 跳过。第一次在空库运行时两个 suite 缺 game_saves 表；保留了原日志。运行目录旁 validation/d0-ready-test.txt 为复跑输出，d0-test.txt 为迁移前输出。新增供应商派发 0。

D1–D8 验收矩阵当前为 NOT_RUN。

D1 基线合同解析与非法状态组合，contracts build 与 narrative-omega.test.ts 通过。主仓 v2 处于合同阶段，映界视觉消费与万象生激活消费均待 D7 固定版本验证。旧 reader 保留。

D2 · 候选 API build 通过，D2 定向及真实 PG 宿主测试 6/6，冻结 P1 语义校验通过，离线正文逐字发布到卷宗。 C/P 余项待集成验证，保留门禁。

D3 · 独立 PG 17 实测发表、授权阅读进度单调合并、隔离后历史原文保持、删除后阅读进度清除。 

D5 · 真实 PG17 两连接锁等待过期后零发送、零计量行；捕获后结算回调中断，重启普通 worker 原 attempt 结算并发布，累计仅一次模拟派发。 §21 允许提前修独立的恢复与租约缺陷。定向 4 passed，5 未选。

D4 · 独立 Omega 规则版本在 PG17 创建真实存档，P1 玩家正常对话后岑九立约，下一次修炼后两人争一根绳，只有一方取得，同修订两事件、重复命令原回执、模拟正文发表均已断言。 P1 原签署语义 SHA 保持。

D6–D7 · 主仓 API、web typecheck 已通过。PG17 + Edge 在实际认证会话执行留绳对话，必要话语可见，模拟供应商正文发表、刷新保持哈希，匿名读取被拒、删后卷宗为空。映界根据本修订已见讲话生成视觉意图，拒收换会话或下一回合的旧 token。万象生将冻结的原请求发回主仓，缺回执维持 unknown；真实 accepted 后 revision+1，正文 not_requested。没有媒体生成或在线模型调用。脚本见 scripts/narrative-n3/omega-host-smoke.mjs 与 omega-consumer-smoke.mjs。

D6 实际游戏页 · 构建 web 后，通过登录会话进入 /game/:id；同一真实回合的必要答复及已发布原文可见，刷新后原文精确相同。Edge 测试同时经过三个本地仓库，退出码 0。供应商为离线夹具。此项仅覆盖该场景。运行输出在隔离目录 validation/omega-product.log。

D3 渡口承诺 · 新建真实 Omega 存档，修订 1 见证立约、修订 2 分配绳索；按修订回查保留立约与处置的独立事件 ID。不同账号、分支、删除世代均无结果。经 API 取回后删除，旧世代返回 404。API build、定向 PG 用例及跨三仓浏览器用例通过。

M04/R06 定向 · 两次真实修炼回合，第二格已实际捕获离线回包，然后隔离其引用来源并结算。通用 worker 的发表事务扣留正文，保留原件，不再领取；不可变发表表新增 0 行。PG 测试通过。

D6 卷宗分页 · 在真实隔离存档累计到修订 21，Edge 主游戏页先显示 20 回合，点击“读取更早回合”后显示 21 回合，第一回合正文逐字相同，末页按钮消失。OMEGA_HISTORY_TEST=1、OMEGA_CONSUMER_TEST=1 同时开启，进程退出 0。

W03/C04 · PG17 隔离存档中分别在叙事任务、回执、事件、观察授权、认知修订、存档和记忆日志写入后注入数据库异常。7 次回滚均逐表比对原行，再以相同动作键正常完成一次。见证留绳形成 current-state 授权，履行时旧授权关联修订 2 的新事件。成功断言保存原立约修订、旧授权和新的有效授权。

D1/D2 最终请求 · 私有事务绑定 receipt、scope、来源和实际序列化请求哈希。模拟 HTTP 适配器与派发前预算使用完整供应商信封，发表时与传输记录核对。无 HTTP 的进程内夹具单独标记 fixture-input。21 回合隔离浏览器验证及三仓消费通过。

V02 运行方式回退 · 同一认证会话和同一存档在正常模式、只读、仅规则反馈、恢复正常四次启动中读取历史。只读写操作 503；仅规则反馈推进一个真实回合且正文 not_requested；恢复后仍能取回修订 1 的原始正文。启动脚本的 -Operation 接受 normal、read-only、feedback-only。

第 22.2 节 · 两个相同行动在同一 PG 库交替运行，60 个计入批次。N3-H/Omega 编译 P95 分别为 0.569/0.660 ms，事务内 seed P95 为 9.373/10.817 ms，查询 P95 为 9/10。两项 P95 比值均低于 1.2；CPU 批次 P95 均折合 2 ms。完整指标、编译文件哈希和夹具摘要见 performance.json。范围限两种行动、空叙事前史，未测跨机器 SLA。脚本为 scripts/narrative-n3/omega-performance.mjs，参数为已构建的冻结 N3-H 基线目录。

R03/R07 · 收到回包与删除在两个独立 PG 会话中以两种次序等待同一任务行锁，pg_stat_activity 确认真实阻塞。两种次序均成功结束，仅保留该 attempt 的零费用状态，任务、正文、表达来源、历史和读点不可恢复。D6 显式读点由实际游戏页按钮提交，单纯读取保持零，点击后按 Unicode 码点记录，刷新后仍为已读；同时通过回退和分页回归。

D3/D4/D5 · 真实存档行动显示玩家离开芦花渡时，两项人物分配仍结算且公开卷宗中无幕后管缆人。相同规则输入重复计算得到相同 NPC 事件，回放完整事件重建原状态；容量不足抛出错误。已授权当面话语携带 said 和来源事件，加入两条仅人物可见的记录不改变作者请求。独立命名空间模拟删前已发、删后计量回传：只凭 attempt 保留的计量完成一次结算，盲重入不额外结算，不重建任务。
