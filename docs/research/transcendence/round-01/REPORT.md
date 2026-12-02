# PROJECT TRANSCENDENCE · 第 1 轮研究与工程交付

日期：2026-12-01（America/Los_Angeles）。机器日志时间为 2026-12-02 UTC。状态：**候选研发与研究成果；没有合并 main、生产部署、付费模型调用或真实玩家数据操作。** 本文件的最终验收数字以 [verification.json](verification.json) 和所链接原始日志为准。

## 1. 本轮结论与可审查交付

本轮完成了三个仓库及主要活跃研发线的事实基线，深入验证了存档一致性、映界快照连续性与隐藏信息的机会抽样边界。落地两个修复候选（主仓包含两个独立根因）、一个有限研究探针，并将一个跨规则、文字与视觉的真实矛盾保留为下一轮主攻目标。**没有完成全部文件逐行审计，也没有把研究探针当作产品实现。**

| 交付 | 起点与目标 | 实际性质 |
| --- | --- | --- |
| 主仓 transcendence/r01-evidence-and-correctness | main@684aced90726dc9366cb0f156629a992c5e756a4 | 账户配额并发与锁顺序修复；非生产工程候选身份；本专项连续记忆 |
| [映界 Draft PR #3](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/3) | codex/yj-p05-visual-repair-01@d7891dc7439640cc836be19baa26c81064f823c1 | 迟到整局快照与同 scope 修订倒退修复；不是把此前 192 个提交合入 main |
| [万象生 Draft PR #2](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/pull/2) | main@05ee00f10f46a7bcb84b1da4f5f2617d645ea72e | Python 标准库精确有限探针；无游戏运行时、经济或正式规则变更 |
| [规则—文字反例](evidence/observation-staleness.json) | #127@177d60f0584606e22e44ecfbef2099e322e373bf | 真实规则执行，四项矛盾复现；尚未修复 |

映界发布提交 4d359921032866ed280137803401fd24be02ff3f 的树 ab6b87f31add459078231a9cc53d13e1a46f9e52 与已测本地提交 a0bd9ca139198619ba2d0b85a5bd6706bb2b282c 完全相同。万象生发布提交 375e1b1e6ac4f71a3ee966f4060702bd29c69e6e 的树 53ad2047b9f5f699e864e2451ad61be097052537 与本地 626cea8d33703a5d0a66cbdc8bd9f034dc90a206 完全相同。GitHub 连接创建提交导致元数据/SHA 不同，不能声称测试运行在未曾检出的远端提交上；相同树是这次交付的内容等价证据。

## 2. 不能把 main、候选与线上混为一谈

[baseline.json](baseline.json) 固定了三个仓库的起点、177/57/1 个原始远端分支及主仓 37 个开放 PR 的 head/base。它是定时点清单，不是工作覆盖率。

- 主仓 main 有真实的服务端权威回合、幂等键、CAS、事件/回执、存档和记忆事务。应保留这些已经建立的能力，而不是为新研究另起一个事实引擎。
- #127 的 WorldView/SceneSpec 与序章 v1.1、#143→#148 的艺术候选、#137→#139→#140→#141→#142 的叙事候选、#145→#146→#147→#149 的酒馆候选分别位于不同分支栈。PR 正文中的旧 SHA 与实际 head 已有不一致；评审必须固定真实 head。
- 映界 main 只有 16 份初始化文件，实际 P05 候选领先 192 个提交。检查 main 然后得出“映界没有实现”会错；把候选全部叫做已集成能力同样会错。P05 实际仍有固定上游 f1fe6ea...、本机 PG、专用目录、三张预审图与限定路线的边界。
- 万象生原始 25 个文件主要是设计、两项免费合成夹具和设计完整性检查器。原标记 IMPLEMENTATION_NOT_STARTED 是准确的；完整性检查 PASS 不表示账本、抽样器、共鸣或事务已实现。
- SaveEnvelopeV3 能表达非 root 血缘，不等于主世界可玩反事实分支已实现：ActionIntent、事件和回执仍限定 root，PG 层明确以 SAVE_BRANCH_NOT_READY 拒绝非 root。酒馆故事分支是另一系统，不应相互替代能力声明。

正式站只做普通只读 GET：[访问证据](evidence/website-readonly.json)。首页返回 200；/build-manifest.json 同样返回 200，却是完全相同的 SPA HTML/hash。**没有取得可信生产构建 SHA，没有登录或实际游玩验收。** HTTP 成功不证明某个 PR 已上线。

## 3. 主仓：真实数据库中的配额穿透与死锁

### 3.1 配额检查没有覆盖所有写入者

旧云存档 create/replace 已持有账户 advisory lock，但接受的权威回合使用另一条事务路径，没有取得同一把锁。两条路径可以同时读取仍在限额内的账户用量，分别判定写入合法，然后一起提交超额数据。

新增 [account-quota-concurrency.integration.test.ts](../../../../apps/api/src/services/account-quota-concurrency.integration.test.ts) 使用真实 PG 查询、实际服务/仓储和可控查询后屏障，不提供伪造数据库结果。两种相反次序在旧实现中都将存档计量写到 **1999 字节，限额 1642 字节**。这些是合成测试字节，不是生产损失或真实用户数据。

### 3.2 替换存档与账户生命周期锁顺序相反

旧 replace 先锁存档，再通过 live_account 检查取得账户锁；账户关闭/删除先锁账户，再处理存档。两者构成等待环。控制调度下数据库实际返回 **40P01 deadlock detected**。回归测试复用了账户→存档的锁顺序，不是完整邮箱验证/删除流程的端到端测试；相邻账户生命周期测试另行运行。

### 3.3 实际修复与边界

新增 [account-save-lock.ts](../../../../apps/api/src/services/account-save-lock.ts)，让现有会增长配额计量数据的回合和云存档写入共享同一账户事务锁。顺序明确为：

1. 账户级事务 advisory lock。
2. 有效账户行锁。
3. 存档行锁、容量检查和写入。

[cloud repository](../../../../apps/api/src/services/postgres-cloud-save-repository.ts) 把 live-account 检查提前；[accepted turn transaction](../../../../apps/api/src/services/npc-memory-turn-transaction.ts) 在读容量和改存档前取得同一锁。正常提前返回、异常回滚与成功提交均结束事务，释放事务锁。

独立审查逐项检查了 accepted/nonaccepted turn、账户删除/到期、trash/restore/retention。其结论是当前应用写入路径没有新锁环；不是对所有未来 SQL、进程崩溃或任意部署的形式证明。[审查记录](evidence/quota-independent-review.md)

必须保留的实际边界：

- 配额覆盖 snapshot、memory_policy、character_profile，并非数据库磁盘总量；事件、叙事和 outbox 不因本修复自动计入。
- 所有现有参与者必须采用同一锁协议。后续直接 SQL 或新写入者仍需遵守；混跑新旧服务时旧路径仍可能竞态。未来部署需要协调，但本轮未部署。
- 同账户写入会串行化。原 guarded accepted turn 已取得账户 UPDATE 锁；本轮未做吞吐量基准，不宣称性能提升。
- KEY SHARE 不能独自阻止所有非键 UPDATE；此处安全论据依赖实际账户生命周期先取 FOR UPDATE，不能夸大单个锁的强度。
- #127、#137、#142 所读 cloud repository 与旧 main 同 blob；本轮修复尚未自动前移到这些候选。

PostgreSQL 官方文档说明事务 advisory lock 的生命周期、应用需自行遵守的性质与统一锁顺序对避免死锁的作用：[Explicit Locking, PostgreSQL 17](https://www.postgresql.org/docs/17/explicit-locking.html)。

### 3.4 为什么完整 gate 曾失败，以及如何处理

第一次完整 pnpm test 真实失败：API 428 PASS / 1 FAIL / 102 SKIP。P1 精确语义门禁拒绝旧批准摘要与新增锁逻辑的实现摘要不匹配。[原始失败日志](evidence/default-suite-before-candidate-identity.log)

这里的“语义指纹”实际上包括一份运行源码 AST 清单。原 35 个清单项中仅 npc-memory-turn-transaction.ts 改变，就足以改变身份；新共享锁模块还未在清单中。只复制错误信息中的新 SHA、排除 persistence 或抹去锁调用都不充分。

本轮采取明确的非生产工程候选身份路径，保留历史作者批准对象、旧 SHA 与来源，不继承历史“共同签署”措辞。新共享锁与 cloud repository 共同纳入实现清单。生产与 host preview 不能从本轮候选研发授权自动获得批准。具体对象、最终精确摘要、差异与负例见 [candidate-identity.md](candidate-identity.md)。身份变化是真实的接受/拒绝及并发语义变化，不应称为纯格式漂移。

保留历史批准不表示含新补丁的树能够沿用旧发布授权：现有 host-preview 审批仍应拒绝该新树。本轮可运行范围是隔离的非生产工程候选；历史试玩发布链需要另行审查实际实现身份。这是明确边界，不是未发现的兼容保证。literal pin 与来源记录也不是密码学作者签名。

新增边界验证还实际运行了 T1 待批准补丁流程。第一次运行因旧 hunk 上下文与 owner 锁冲突而失败；保留原件，新建仅改一处坐标/三行上下文的 PENDING 副本，新增/删除代码逐字相同。适配后在真实 PG 17.12、临时源码副本上执行成功：真实 loader 仍精确拒绝待批准身份，随后该临时变体的 narrative-publication 7 项通过。此结果是兼容负验收，不是批准 T1，也不与主仓 56 项相加为 63 项产品测试。[失败](evidence/t1-before-context-adaptation.log)、[成功](evidence/t1-after-context-adaptation.log)、[独立审查](evidence/semantic-independent-review.md)。

更一般的判断是：AST 指纹固定了一个待审实现对象，却不证明这个对象正确。规则批准也不能替代运行中的状态、文字和视觉一致性验证；本轮已批准历史路径中的观察反例正说明这一点。

## 4. 映界：已提交的世界不能被迟到读取覆盖

原 player.js 的轮询与行动后 GET /game 各自覆盖全局 game。旧轮询捕获 R1，行动后已经显示 R2，随后旧响应到达，可以将当前正文、地点、按钮和交给图片模块的输入退回 R1。locked 仅阻止发起新轮询，不能取消已经在途的响应。此处是客户端视图倒退，不是服务端数据库回滚。

修复统一 refresh：动作开始失效此前读取；仅比已经应用的请求序号更新的快照可应用；同 scope 的权威 revision 不得下降。同修订的分析更新、新 scope 的低修订起步、慢网进展和历史选择保留。

独立审查具有实质作用：第一版五项均过，但复核者构造“后发请求读到更旧 revision”使其失败。宿主多个 await 表明请求开始顺序不等于读取快照顺序。补充该反例与正例后，最终八项在基线上为 4 FAIL/4 PASS，修复后 8 PASS；主审与独立审查重跑通过。[映界报告](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/blob/4d359921032866ed280137803401fd24be02ff3f/docs/reports/TRANSCENDENCE-R01-refresh-order.md)；[独立复核](evidence/yingjie-independent-review.md)

这些是执行真实 player.js 的最小 DOM/网络边界模拟。没有实际浏览器、图像解码、新 PG 游玩或模型调用。同 scope 手工回退旧备份后当前应重载页面；宿主暂无页面内 reset。既有 H3B2S 语义 FAIL（一条 false admission）被重现并保留，没有用其他通过项掩盖。

## 5. 尚未修复的关键矛盾：世界已经通了，第一次看仍说堵着

在 #127 精确提交上，用 [observation-probe.mjs](observation-probe.mjs) 执行真实创建、规则判断和 reducer：

- 合法创建 → 移动至渡堤 → 与守障目标战斗，真实状态成为 ferryState=clear、obstacleState=cleared。
- **此前没有观察该目标**，第一次扫描渡口时仍生成 clue_ferry_stuck，并写“船吃水太深，蹭着淤泥靠不上岸”。
- 再移动到望气台，第一次扫描落石仍写“石从上游下来，堆在渡槽口”。
- v1 和 v1.1 各有上述两项；对应新回执修订分别是 R3、R5。不是把旧历史拿来当新状态，也没有手工伪造状态。

SceneSpec 在已清障条件下能够抑制落石锚点，却仍绑定渡口旧 clue；v1.1 标签为“渡槽淤浅”。原探针直接向纯函数传入与真实状态一致的 obstacleCleared=true，不是 HTTP 路由测试。独立复核另外按 games.ts 的实际表达式计算该值，并核对八个相关构建产物与源码重新编译结果一致，排除本次关键路径的陈旧 dist 干扰。完整结果见 [observation-staleness.json](evidence/observation-staleness.json) 和 [独立观察审查](evidence/observation-independent-review.md)。

映界既有 C4 回执已经记录过旧上游类似问题；本轮的贡献是沿最新 #127、两种规则版本及视觉绑定做了独立可运行再确认，不冒称此前无人发现。

根因方向是观察目标无条件映射旧 clue，以及 fallback/视觉锚点把 clue 的存在当成当前事实。修复不能只在映界靠关键词删句，也不能改写过去 receipt。应明确当前事实、曾经观察和仍有效知识的关系，维护规则版本和历史重放。

## 6. 万象生：未知不等于不存在

现有免费 NON_CANON_SANDBOX 夹具包含两个机会定义，权重为 1 与 2。探针构造两个公共视图完全相同、秘密“旧宗门痕迹是否存在”不同的世界，只观察一次机会 ID。

错误候选在玩家无权知道之前按秘密过滤池，导致可见结果分布变化。总变差距离定义为 TV(P,Q)=1/2·Σ|P(x)-Q(x)|。枚举精确有限等概率原子后，错误方案 TV=1/3；基于公共视图并区分 unknown 与 known-false 的候选为 TV=0；合法调查揭露后公共视图不同，允许 TV=1/3 的分化。

这不是抽取奖励的通用证明。候选把未知时的条目理解为“调查机会”，不是已保证存在的奖励；若产品定义改成保证实体奖励，该建模前提必须重新审查。精确有理数/最小公倍数枚举不使用 Monte Carlo 或真实 PRNG。相同种子逐项相等是比同分布更强的充分条件，不是安全所必需。

[代码与结果](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/tree/375e1b1e6ac4f71a3ee966f4060702bd29c69e6e/research/r01-observation-equivalence) 只证明这个有限模型的一次观察；未覆盖时序、错误码、日志、连续操作、模型文字、并发、共鸣、完整调用轨迹或生产系统。Genesis 仍无完整运行时，F0–F3 没有因此完成。

## 7. 原创突破应当在哪里验证

把卡片叫做机会、让获得后的卡片继续参与故事，本身不足以建立新颖性。万象生 FINAL 中“传统卡的生命周期在获取时结束”的泛化前提应修正。Mega Crit 的 [Slay the Spire 官方介绍](https://www.megacrit.com/games/) 本就以构筑使用为核心；Failbetter 的 [Fallen London 官方路线图](https://www.failbettergames.com/news/fallen-london-august-2024-roadmap) 直接讨论机会牌作为故事开端/后日谈入口，以及玩家为保持好牌池反而回避故事的激励问题。这些先例不否定万象生，但把举证重点移向真正的机制差别。

值得验证的候选是：玩家主动立愿，人物保留自身意愿，世界后果来自实际事件，纪念可倒查因果。示例可控制在两个角色、三件物、一项互斥承诺、三种结局，比较静态奖励、普通机会推进和主动立愿三种机制。控制素材/画面质量，观察玩家能否解释成本与后果、是否作出不同选择、愿意回顾什么。**本轮未做人类游玩实验，没有宣称该候选更好或全球首创。**

艺术表达不应被简化成永远陈述同一事实。角色可以记错、隐瞒，叙述可以含混，历史画面可以保留旧河道；关键在于系统能够区分角色误信、授权未知、曾经如此和程序失配。可验证的世界为文学保留复杂性，而不是用机械正确性替代文学。

## 8. 验证矩阵与复现

归档日志仅将当前 workspace 的绝对路径替换为 <workspace>，并清理行尾/文件尾空白；命令、失败和结果内容保留。所有实际命令/退出状态在 [verification.json](verification.json)。最后一轮完整默认命令链在身份实现提交 50e5ff9c3a0a654c4cf10b87711446219d4df591 上通过。build 如实记录该 HEAD 与尚未跟踪的报告/证据文件，之后仅归档这些证据，没有再改变实现。更早 35600aa 工作树的通过运行不被反写成新提交测试。主要证据：

| 验证 | 结果与范围 |
| --- | --- |
| 主仓旧实现三项新 PG 反例 | 3/3 FAIL；两个超限次序与实际 40P01，[日志](evidence/quota-before.log) |
| 修复及相邻 PG 回归 | 6 文件/27 PASS，[日志](evidence/quota-and-adjacent-after.log) |
| 官方 API integration | 14 文件/56 PASS/0 SKIP，[日志](evidence/postgres-integration.log) |
| 独立 PG 再运行 | 新 3 项及相邻 13 项 PASS，是 56 的子集，不相加 |
| 主仓默认全套 gate | 首轮因历史语义摘要拒绝而失败；最终 typecheck/test/build 均退出 0。API 439 PASS/102 SKIP，Web 319 PASS，contracts/content/domain 17/25/133 PASS；保留原失败记录 |
| 身份/生产/preview 负例 | 4 文件/170 PASS，独立复算/复跑；最终新增补丁断言复核 13 项属于其子集 |
| T1 上下文兼容 | 旧 patch 原件保留，临时 PENDING 变体仍拒绝；后续 7 项 PASS，单独计数 |
| 映界新增行为回归 | 基线 4 FAIL/4 PASS → 修复 8 PASS；两位复跑不是新增样本 |
| 映界既有 H3B2S | 语义 FAIL，1 false admission，原失败保留 |
| 万象生 | 探针精确断言与设计检查通过；Runtime NOT_RUN |
| 观察矛盾 | 最新 #127 v1/v1.1 四项复现；没有修复通过声明 |
| 浏览器/模型/上线 | 本轮 NOT_RUN / 0 调用 / 0 部署 |

主仓环境：Linux、Node v24.22.3，实际 pnpm 11.25.0；仓库 packageManager pin 为 11.19.0，锁文件未改。数据库为用户目录启动的真实 PostgreSQL 17.12，127.0.0.1 专用合成测试库，迁移与测试在同一执行生命周期完成，finally 停止数据库。临时 npm 提供二进制，不加入产品依赖。依赖安装使用冻结锁文件。

标准可复现入口：在新建的专用本地测试 PostgreSQL 中，配置 DATABASE_URL 为该测试库，执行 pnpm --filter @jiuxiao/db db:migrate；再以 TEST_DATABASE_URL 指向同库执行 pnpm --filter @jiuxiao/api test:integration。默认 pnpm test 没有 TEST_DATABASE_URL 时跳过相关集成测试，不能把默认 PASS 当数据库证据。三个新回归已加入正式 integration 列表。

要复现旧实现红例，可在独立工作树检出本报告固定的 main 起点，只加入新增测试文件，按同一真实 PG 入口运行该文件；预期 3 项失败，不应用生产修复。主仓静态/默认/构建入口为 pnpm typecheck、pnpm test、pnpm build。观察探针需先构建指定 #127 工作树的 contracts/content/domain/world/scene/api，再以 NODE_ENV=test node <本轮目录>/observation-probe.mjs <该工作树绝对路径> 运行。映界新增入口为 node --test packages/playable-loop/test/player-refresh.test.mjs。万象生入口为 python scripts/probe_observation_equivalence.py 与 python scripts/verify_design.py。

官方 Playwright Chromium 下载返回 403 Site Unavailable，未尝试绕过。未将 DOM 模拟、源码编译或历史截图冒充实际浏览器验收。早期夹具/环境配置失败日志未作为缺陷红例计数；保留的 quota-before.log 是修正夹具后真正复现的红例。

## 9. 剩余十二轮的动态投入原则

第 2 轮默认解决第 5 节的事实时点一致性，形成实际可玩的纵向闭环；若远端已有修复，应验证并转向剩余缺口，而不是重复造补丁。[完整启动提示词](../NEXT-ROUND.md)

此后按证据重新配置：先衡量缺陷与玩家影响，再估跨仓收益、实现成本及验证成本。至少保留两轮用于跨仓集成和独立验收，不把所有机会都消费在功能扩张。文学/人物/长期记忆应通过受控场景与完整因果回路评估；美学需看实际渲染及交互；世界模型与经济需有可证伪假设和边界；扩展多个昂贵模型前先有单路径基线、失败归因及成本证据。

暂不承诺余下每轮的固定主题。停止条件是某方向无法给出明确用户收益、需要用越来越复杂的例外维持、或验证成本超过当前价值。已经好的事务与回放体系继续复用，既有 NOT_ADOPTED/FAIL 结论保留，不因新计划而重命名为成功。

## 10. 交接、回滚与未完成事项

本目录及三个候选 PR 是连续记忆，临时运行目录不是长期依赖。下一轮先刷新 head，再判断本轮补丁是否需要前移；不覆盖他人分支，不将所有 Draft 当成整合待办。

主仓与映界修复无数据库迁移，撤销候选提交可回退；万象生仅增研究文件。回退也会恢复已证实缺陷，不应把“可回滚”说成“没有代价”。本轮新候选不得自动通过生产/host-preview 门禁。

未完成：观察矛盾的版本化修复、真实浏览器联调、线上源代码识别、主要研发线的集成、独立长期文学/玩法体验、全量安全与性能评估、经济/成本实验，以及未读文件和分支的深审。这些是后续工作的明确边界，不是本轮成果的隐含能力。
