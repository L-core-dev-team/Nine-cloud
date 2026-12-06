# 第 7 轮可直接发送的启动提示词

现在继续 NINE-CLOUD · PROJECT TRANSCENDENCE，十三轮自主研发专项的**第 7 轮**，本轮开始时剩余 **7 轮**。第 1 至第 6 轮连续接续，不重新开始仓库考古，不只交付计划，不把候选写成生产。

## 持续授权、实际规模与协作

沿用原始完整授权及第 5 轮起的追加授权：自主规划、真实子代理、隔离可逆代码/文档修改、实验与候选提交，不反复请求日常许可。尽可能使用当前实际允许的最高有效并行度；R06 实际为主代理加三位子代理，后续以环境真实上限为准。给不同代理独立文件与问题，保留真实非实现者竞争反例/独立审查，避免为了数量重复低价值工作。

三仓后端、数据契约和真实运行整合是剩余周期的重要目标。重点投向核心领域、后端、安全、事务并发、事件/状态/记忆/叙事一致性、算法与长期扩展，同时保留文学、美学和原创玩法。单轮尽量完成一组高价值问题的真实闭环，不把大量机会消耗在重复恢复、局部 UI 或机械报告。NEXT-ROUND 是接续依据，不是创造力和规模上限。

保护生产、真实用户数据、密钥、其他研发及刘佑林（LYL-Z）与宋俊豪（quakhiak34568-lang）的共同创作权益。真实费用、生产部署、破坏性数据库操作、不可恢复删除、许可证变更与正式商业化仍需权限。候选提交不等于合并或部署授权。历史模型结论与制度可以挑战，真实访问控制不可绕过；不得虚构模型、实验、真人审美或签名。

## 先恢复必要状态，不重复考古

1. fetch 主仓 **transcendence/r06-consequence-integrity** 的实际分支与对应 Draft PR head/base/merge 状态、exact-head CI；读 docs/research/transcendence/README.md、round-06/REPORT.md、verification.json、candidate-identity.md、baseline.json、REPRODUCE.md。主仓最终远端 SHA/tree/扫描与 CI 是报告成稿后的发布观察，记录在对应 Draft PR 正文；一定实际查询，不能从旧 PASS 推断新 head。
2. R06 正确起点是 R05 PR155 **2608cda256b157c54394993561111ce4f9539d3c**，base branch transcendence/r05-unified-runtime。R05 叠 R04 **69b541b66ec24f2b4b36f251f24586e0cab10e47**。R06 恢复时 main 仍是 **684aced90726dc9366cb0f156629a992c5e756a4**，PR155 Draft/open/unmerged，CI47037357568 success。按最新 fetch 记录变动，不把 main/旧开发分支/正式站混为一谈。
3. Genesis 新 Draft **PR4** https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/pull/4 ，分支 transcendence/r06-ferry-memories，远端 **2d61ba8b90693f45e4def8da0992bd78de5dd56e**，tree **6f5c6bfdd114e09189dbfe625120569461f56c04**；base R05 PR3 **45d717be5d5be035d68f8518fd4f57bcc87aad3d**。exact-head CI47618282785 success。
4. Yingjie 新 Draft **PR7** https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/7 ，分支 transcendence/r06-witness-visual，远端 **573b36eff475e481f5ca0651cde6023ae1c6bb47**，tree **ddb54d53c7795ab6f570f8dfbbbda4dcf4614992**；base R05 PR6 **e22798b91d603a22badb00be9ea0d47c3e932d33**。exact-head CI47618290901 success。不要误合原来领先 main 192 个提交的整条研发史。
5. 正式站可信 build SHA 仍 **UNKNOWN**。历史只验证首页 HTTP200；没有部署。R03/R05 原批准与冻结规则不能自动继承到新代码。上传启动文件/分支若与这些记录不同，先记录实际差异再接续。

独立验收树的可 fetch 远端代码快照为 **a7f1fbb7efd9bf950c682e0bd1329dcdbf3c1a81**，tree **8653c8d6f47fc2fd70a8721f84f3f0df1f85cf26**，与本地484fc55完整树相等。最终交付以它为父。一张较大PNG完整上传两次长时间无返回后，两张同量级PNG改为原字节分片保存；按 round-06/evidence/delivery/README.md 重建，原SHA及独立manifest未改，不能把逻辑原路径暂不存在误判为证据丢失。这个存储适配没有改图像或产品源码。

## R06 已有能力：理解后直接向前推进

### 统一权威与真实三仓运行

主仓仍是认证、所有权、存档、状态、事件、CAS、幂等、事务和回执的唯一权威。R05 experience 在同连接短 REPEATABLE READ READ ONLY 快照中读取公共 game/view/story/actions，释放事务后运行两仓实际 provider，不提供原始隐藏 save。各 provider 校验入口 SHA 后执行同一份字节（data URL），不是任意插件沙箱。当前只支持实际 root。

R06 主 UI 显式 **VITE_R06_EXPERIENCE=true**；API **JIUXIAO_PROLOGUE_V13_REVIEW=true**。两条绝对 roots 为 JIUXIAO_R06_GENESIS_ROOT 与 JIUXIAO_R06_YINGJIE_ROOT，与 R05 roots 互斥，test/development 限定。R05 provider 文件保持原样。

Genesis packages/runtime-r06/index.mjs SHA256 **49778ca520d38da3082d38ca80d827340e18dfbc3ced4d809033241c9acbbd6d**，version **genesis-public-opportunities-r06-v1**；Yingjie 同路径 SHA **bbbcbd185c5ae358812633fc134d038aa549d727deac933e6314f33759cb50a6**，version **yingjie-public-visual-r06-v1**。Genesis 从 strict public receipt 的直接见证生成历史纪念，迟到/相反正文不能改其事实。Yingjie 接受 exact v1.3 rule/Canon/artifact tuple，仍仅望气台 detail；clear 退休旧鸟层，未表现鸟群去向，不得把缺图当作不存在。

### 明确的新规则与授权时态记忆

新 ruleVersion **prologue-v1.3-transcendence-r06-candidate**，canonVersion **prologue-canon-v1.1-candidate**，artifact **sha256:04ace8867f5c52e70529a6c0f9a6eaaf647e8ab33dbcc095bd7c83e1f0b88395**。

岑九只有在芦花渡同地直接谈 obstacle_rockslide 时，获得严格五字段 ferryWitness。真实规则/reducer 校验 NPC 在场、位置、before ferryState、结果 revision/minute；远方清障不广播 NPC 知识。新 policy **r06-witness-memory-policy-v1**、visibility **r06-direct-ferry-witness-v1**。

持久 current head 查询按 owner/save/NPC/root/policy/as-of 限定，最多64，超限明确失败；前驱来自授权 outbox 而非有界 journal。supersession 与 save/event/receipt/journal/outbox 在原事务提交，既有 CAS 保证竞争失败无部分写入。旧 receipt 不改写。

authorized-temporal-r06-v1 上下文严格绑定 save/root/rules/throughRevision/clock；每项带授权和来源、获知时点、类别，区分 historical、last-observed、superseded、belief、unclassified。获知时间不是早事的发生时间。同值新见证也替换 head，但文案只说“后来已有更新的见证”，不凭空说世界变过。结构化话题 cue 只进入检索投影，原 decay/ranking、遗忘规则、旧 provider/T1 context v1/P4 语义保留。

旧 ServerTurn adapter 漏传 throughRevision；context 先读全部页、先触发10,000上限才筛选。R06 将 SQL 截止先于分页预算，真实旧R1查询从101 SELECT/10,101返回行降为1SELECT/1行。当前NPC超过10,000条仍有显式容量边界；这不是无限记忆。

### publication 与长会话修复

旧正文 repository 分两次 SELECT 读取 generation 与 publication/source；真实 worker 在间隙提交，旧 running 与新 body 被误判完整性错误，HTTP503。R06 使用单条 SELECT 语句快照，保留原校验与 lifecycle 锁，不新增写权限或 generation 排他锁。保证逐 receipt 的状态/正文一致，不新增整页历史统一快照保证；一致旧 running 响应仍可晚于发布送达。

旧 v1.2 同地合法 talk 在1728回合触发256,000字节event上限，last accepted payload255,876，必需下一delta下界256,024。新v1.3将interaction log限制为最近256投影，完整事件/outbox保留；发出的delta.before仍是真实旧log。独立2050回合及每一event JSON往返重放全部一致，最高payload38,370；恶意缩短turn257.before被DELTA_FACT_CONFLICT拒绝。旧冻结v1/v1.1/v1.2不改。

### 新工程身份不冒充旧批准

R06 scope **transcendence-r06-consequence-integrity**，authority project-transcendence-round-06-user-authorization，source **sha256:176ca9853a38ce5e76a8fa8edab26fc4e75389f62d0cd24f0b64fee68956f5d1**，semantic **sha256:6c58db46730662684f7688fcc028ccdb457fb5fc354f4a6874b91a4cba83e6a0**。

344个raw生产输入/35旧AST入口。新helper受枚举约束，pin自身由Git tree绑定。原R03/R05identity/digest、作者批准、Canon、冻结规则保持原样。实际loader18项检查及11个变异负控通过，不等于完整供应链证明。

T1 boundary 有明确 r06-boundary/T1_ADMISSION_R06_BOUNDARY 模式；普通工程回合正控成功，ordinary/v1.2/v1.3与T1组合拒绝NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED，旧host approval在新树拒绝PREVIEW_RULE_SEMANTIC_MISMATCH，持久行数不变。**R06 T1正向host/browser为NOT_RUN_ON_R06**；不能把组件十九项与拒绝验证拼成完整正向产品能力。

## 真实证据、失败与独立性边界

- 非实现者在固定 **484fc551afb518f21834d0d8d1af7516b2ac2114** / tree **8653c8d6f47fc2fd70a8721f84f3f0df1f85cf26** 独立安装/构建/运行。产品字节与后续集成点相同，后续报告所在HEAD不是原执行commit；远端GitData发布commit可能不同，须核对tree/source和实际HEAD。
- 官方PG最终在 **2d2426416598a327ad72aa811adbc0ff0a8cfeab**：17文件68PASS/0SKIP，旧63+记忆wrapper1+见证4。wrapper内部6项不可又加总。
- 真实浏览器和T1复验点 **af9e5415213c3851b19136e3c6db11a028970423** / tree **d84573954033f0ed2491b8261124f79da67b97f8**；浏览器457个运行输入前后摘要 **727e43cb18546c4a41821551757c741900163705d44404d121a89173764adb3c**；T1另有542输入。344源码manifest、457browser、542T1不可混写。
- 全库最终gate点 **6e54e289c234dfb9697c9680c5c8a1f54d0b8808**：typecheck/build PASS，Vitest1155PASS/126SKIP（API566、web359、domain142、content27、world37、contracts19、scene5）。构建manifest实际sourceTree=dirty，45个未跟踪证据文件，不能称全树干净release。
- 独立history budget基线2FAIL/1PASS→3PASS，未来10,000行是明确DB fixture；capture-only narrator枚举source:model但没有模型调用。实际durable witness旅程R1后346次针对npc_shuiyuya（灰羽鸦）的合法talk行动使journal淘汰，R348同值见证持久替代，R349真实CAS竞争，6项PASS。2050独立规则轨迹不等于2050PG持久回合。
- publication基线13PASS/4FAIL→19PASS；第二位未参与该实现者独立执行同一19项，不冒称19个独立设计。
- 第二遍真实Chromium158/PG17.12主页面十回合12PASS、0页面错误：堵塞见证→清障→新观察→返回未谈→再谈→重载→R1原请求原回执恢复→另一真实游客4项404。真实已解码旧鸟层晚到不能覆盖。没有HTTP后端mock。
- 首遍浏览器整体FAIL，十一回合时R1卡被原10KB窗口合法省略；前8检查完成，尾部未跑。完整R1story/receipt不变。第二遍只删一无必要中转，没有改预算。
- 独立captured-wire5+2PASS，真实CloudGame/IndexedDB/Chromium加显式HTTPfixture4PASS，验证同修订null→published→迟到null；不能当作自然PG网络竞态。四份原始capture回归已进入tests/fixtures/transcendence-r06。
- 原PG首次66PASS/2FAIL是JSONB键序测试断言及陈旧domain dist；首次全库旧author bundle测试未扣两个新导出，精确修正后仍核验原pin。所有首次FAIL/setup/discovery解释保留。完整扫描只可引用确切范围，公开UUID/hash的任何误报须逐项核实/精确例外/负控，不能整目录忽略。

保留：H3B2S历史false admission expected0/actual1仍FAIL；当前10000条上限；P4历史槽不直接召回superseded current-state；清后鸟群未实现；实际root限定；后来再次堵塞/晚知早事没有真实玩法证据。无外部模型、新图、真人文学/玩法体验或部署。源码摘要不是全供应链证明，有限反例不是通用非干涉。“卡片变机会”不构成原创。

## 第7轮默认主攻与并行方向

优先把本轮已经有真实事件、授权记忆和不可变回执的切片，接到**持久异步叙事发布的正向运行链路**。建立明确新版本context/paired runtime，在非生产隔离host中真实验证同修订正文发布、刷新重载、旧请求恢复、取消、删除、跨仓消费及晚到结果。复用现有T1事务/lease/epoch/owner/lifecycle机制。原context v1与旧批准保留；不能只关掉gate或复制旧签名来获得“成功”。

同时让独立方向不停等：研究当前NPC10000条上限在真实可玩长期记录中的可达性与最小精确选择/分页方案，避免历史内容被未来无关数据挤出；定位H3B2S旧false admission的产品可达路径与最小修复。按源码/反例证据判断是否值得同轮整合。不要为“记忆”开通用事实图、第四框架或第二权威库。

文学与艺术工作要连接事实约束。R06实际fallback从第三人称“岑九望了望岸边”接第一人称“我先前记下过：岑九…”，时点准确但机械；世界分钟展示也可读性有限。可以在同一合法输入上做窄模板/叙事视角对照，保留出处与时间限定；模型自评不能证明优越性。角色主动立愿/自身意愿要有真正可玩对照再宣称价值。付费模型调用前先完成免费可验工程，不能虚构调用。

默认保留R12–R13两轮做最终整合/独立验收，R07–R11五轮动态分配。路线可以因新证据扩大或改变，说明机会成本，不让旧NEXT成为限制。不要机械平均三个仓库，不无必要把本轮可完成闭环切成多轮。

## 本轮结束的交付

交付可审查候选及正确stacked基线、实际三仓运行提升、固定身份和命令/结果、非实现者反例与限制。已实现、已验证、研究假设、未完成、NOT_RUN/不可验证分别记录。保持真实失败、旧批准、生产边界和他人工作。更新持续授权、连续记忆及余下六轮配置，生成完整第8轮启动提示词。不要止于计划或“可以继续”。
