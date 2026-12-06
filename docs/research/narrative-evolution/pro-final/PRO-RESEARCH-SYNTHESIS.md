# Pro 全历史、源码与实验研究综合

**结论：以 N3-H 的一次派发与持久交付为底座，恢复早期的人物、声音和因果方法，重做情境与呈现责任；不恢复历代多套导演、内存库和 Auditor。** 最终架构与实施安排只由 [OMEGA-PRO-FINAL-IMPLEMENTATION.md](OMEGA-PRO-FINAL-IMPLEMENTATION.md)定义。本文件解释证据、勘误和选择，不是第二份执行任务书。

研究日期：2026-12-06。主代理亲自审查、综合与裁决；三个研究子代理分别辅助历史、运行/三仓、外部研究/实验方法。本轮未实施 Omega 产品、未执行新的文学生成、未访问私有留出题面。

## 1. 范围与真实覆盖

所有重要源提交完整 SHA 见[任务书第1节](OMEGA-PRO-FINAL-IMPLEMENTATION.md#1-精确起点和研究锚点)与[evidence/research-baselines.json](evidence/research-baselines.json)。研究资料母本为 `84e9ade85748113081987a1c2fe2ac962eb15421`；原 `c8a2e7e…` 已验证是其祖先。N3 `6ca42ab4…` 与 N3-H `76994714…` 本轮均已实际读取，不延续截图中“远端未同步”的旧状态。

| 资产 | 实际读取与分析 | 证据限制 |
|---|---|---|
| 统一研究入口 | README、准入、同步报告、独立委托、原21章任务书、历史/源码/三仓/四模型/实验索引全文 | 索引中列出不等于其中每个文件都逐行审计 |
| L0/L1/L2 | 原规范、生成审计、评价方法、L2/L3报告及交接；公开原创方法和选定作品 | 本地封存01–07原实录未读取；编辑成果不是生成实验 |
| L3 | adapter/guide/continuity、prompt相关链、正式事实复核和扩展总结 | 没有重新运行72/222输出或私有原题 |
| L4a/b/c/c2/c3 | projection/visibility/store/memory、engine、director、义务召回及软audit关键路径 | 代码可执行不等于部署；旧模块可达性只查了当前主路径相关范围 |
| L4d/e | typed proposition、语义比较、退出根因、N0/N1/N2 runner/先导路径、公开汇总 | 未读私有36格、18格原始日志；不重算不存在的原始逐格证据 |
| 原N3与N3-H | settlement/brief/draft/types、repository/runtime/transport/provider-wire、host/schema/watch、contracts与实际runner；选定测试与关闭报告 | 源码及报告复核；本轮没有运行全项目套件/真实PG或收费provider |
| 四模型研究 | Kimi、Qwen、GLM、DeepSeek归档设计、实现清单与原型；与H实装逐项对照 | 原型与建议不自动成为H能力；没再次开展同样专项实验 |
| 三仓 R06 | 公共experience、memory evidence、publication/ownership、规则包装、两个runtime消费入口及报告 | R06与H为平行分支；pending迁移非部署，特定tuple非通用能力 |
| 外部原始研究 | [21项原始来源](PRO-SOURCES.md)，注明全文/重点/摘要阅读范围、日期、成本与拒绝理由 | 文献效果不等于九霄效果；少数全文访问失败明确记录 |

[历史阅读清单](evidence/history-read-manifest.json)保留52个固定文件的阅读深度/范围，不把 tree-only 文件算已读；[核心源码清单](evidence/core-source-manifest.json)补充主代理与运行链的核对定位及字节哈希。清单不是安全审计认证，也不声称三仓每一个文件逐行穷尽。公开研究资料没有私有文学全文，无法重现独立人类评阅；这一限制在结论中保留。

本轮直接核对的 PR #129、#135、#137、#142 都是 open draft、未合并；对应 head 分别为 L3、原创储备、L4、L4d 固定提交。历史分支存在与 main 已采用是两件事。

## 2. 从早期文学方法到实际运行机制

### 2.1 L0/L1/L2：早期最有价值的是诊断纪律和人物方法

L3交接明确 L0为问题审计、L1为规范/原创/评价、L2为独立编辑精修，不能包装成三个部署的内核。L1把人物声音落到职业、责任、利益和选择，区分事实已经发送但未使用、被裁掉未发送、原本根本不存在。它也早已要求按整条轨迹评估，区分对新听众必要转述与对读者重复解释。证据：[L1文学指南](https://github.com/L-core-dev-team/Nine-cloud/blob/6241ca995e62221a256cc3601bd481178bb04b24/docs/research/jx-narrative-literary-v1/literary-guide-v1.md)、[评价方法](https://github.com/L-core-dev-team/Nine-cloud/blob/6241ca995e62221a256cc3601bd481178bb04b24/docs/research/jx-narrative-literary-v1/evaluation-protocol.md)。

更早的 [generation-audit.md](https://github.com/L-core-dev-team/Nine-cloud/blob/b0694be7b86cc83622f6b0f0a189d3f03b50ecea/docs/research/jx-narrative-literary-v2/generation-audit.md) 已记录：模型用了同义对白，后处理没找到逐字子串，便裸追加台词，造成重复与无归属发言。Omega把它上升为正文单写入者问题，不能只给2B再加一个去重正则。

L2精修增加生计制度、误解、具体关系和收束，是内容/编辑资产，不能当在线模型收益。恢复这些方法的成本主要在人物内容与情境投影，而非加更多评分器。旧手册不全塞进 prompt。

### 2.2 L3：确有文学改善，也有足以阻止采用的事实退化

[adapter.ts](https://github.com/L-core-dev-team/Nine-cloud/blob/b0694be7b86cc83622f6b0f0a189d3f03b50ecea/apps/api/src/narrative-literary/adapter.ts)、[guide.ts](https://github.com/L-core-dev-team/Nine-cloud/blob/b0694be7b86cc83622f6b0f0a189d3f03b50ecea/apps/api/src/narrative-literary/guide.ts)、[continuity.ts](https://github.com/L-core-dev-team/Nine-cloud/blob/b0694be7b86cc83622f6b0f0a189d3f03b50ecea/apps/api/src/narrative-literary/continuity.ts)组成短文学任务与授权材料适配，连续性优先旧代价和最近同地点，但当时未成为完整持久记忆链。

[正式交接](https://github.com/L-core-dev-team/Nine-cloud/blob/b0694be7b86cc83622f6b0f0a189d3f03b50ecea/docs/research/jx-narrative-literary-v2/L3D-L4-HANDOFF.md)记录72输出、六条配对轨迹，文学指标有改善，三对新增严重问题，结论 NOT_ADOPTED；12/13被指矛盾的事实实际已进入输入。这直接反驳“只要多召回一些就能解决”。222扩展仍是特定条件下的描述结果，不能证明全量 prose 记忆或更长输出上限普遍有效。

继承短创作任务、动作/身体/关系后果、广义表达自由；从程序确定授权与完整语义，作品语义仍独立检查。高模型能力可能更好利用材料，但不能用换模型掩盖输入遗漏。

### 2.3 L4a/b：权威与认知正确，旧内存实现不能原样恢复

[project.ts](https://github.com/L-core-dev-team/Nine-cloud/blob/e4e8c398d06d06ca45f2b7d05732308260a08af1/apps/api/src/narrative-engine/project.ts)明确世界在场名单及完整性：缺失可能是unknown，不一定offstage。visibility在provider前过滤是正确方向，但隐藏人数/知识条数仍进入下游prompt；L4c3召回/导演又可能先取完整cast。隐藏元数据及选择侧信道应从公开创作面移除。

[原 memory.ts](https://github.com/L-core-dev-team/Nine-cloud/blob/e4e8c398d06d06ca45f2b7d05732308260a08af1/apps/api/src/narrative-engine/memory.ts)有三个本轮执行原函数得到的反例：同commitId只比prose/sceneId而忽略事实负载；后状态覆盖open后回滚无法恢复；第二信号校验失败已经留下entry与第一信号。因此继承暂存/隔离/原子提交语义，实际统一到N3-H持久层与事件重放，不再保留第二个可写内存库。

这些文件仍在H代码树，但本轮对N3、services/routes相关调用检索没有找到旧LiteraryMemory/stepOffstage进入现行主链的证据。它们是恢复风险，不是已经证实的N3-H生产故障。

### 2.4 L4c/c2/c3：人物材料必须落成选择，导演必须能不工作

[L4C-CHARACTERS](https://github.com/L-core-dev-team/Nine-cloud/blob/7e44e3f782609a356a1ebb53759a1131be21d17a/docs/research/jx-narrative-l4c/L4C-CHARACTERS.md)的生计、私愿、盲点、压力反应、可变处、寿命与自述，以及恩怨债诺秘，提供有价值的人物分析；它不是七核五账完整可玩实现。原创储备的旧物、不同寿命、选择汇流后保留债/知情区别，也属于内容方法，不计模型表现。

L4c [stepOffstage](https://github.com/L-core-dev-team/Nine-cloud/blob/7e44e3f782609a356a1ebb53759a1131be21d17a/apps/api/src/narrative-engine/literary-director.ts)先将全部到期agenda完成，再截events输出；本轮四项议程/maxEvents3反例得到四done、三事件、下轮零补发。Omega把真实行为归规则，完整记账和显示预算分离，到期不等成功。

L4c2所谓Markov的两个分支都取candidates[0]；固定sensoryPool可能引入无来源气味/天气。L4c3把导演、义务召回、软audit组合，但开放义务的年龄权重可能挤占当前情境，审美轴常驻也会趋同。保留“何时介入”的接口，默认off、最多一个有来源cue；空间与人物材料不随director off删除。

### 2.5 L4d/e：保留验证科学，拒绝万能事后审稿

L4d命题ID、frame、事实来源和反例有价值。但[r2-semantic.ts](https://github.com/L-core-dev-team/Nine-cloud/blob/e2fa168ccdd39bae79c7e6b23200bdef18b24e29/apps/api/src/narrative-engine/r2-semantic.ts)会从资源负delta推付款；本轮“服用一粒丹药”得到hard payment_direction，证明类型推断不成立。不同问句的正反极性也混杂。引用连续子串不能证明语义判断正确。

[根因报告](https://github.com/L-core-dev-team/Nine-cloud/blob/e2fa168ccdd39bae79c7e6b23200bdef18b24e29/docs/research/jx-narrative-l4d/L4D7-R2-ROOT-CAUSE.md)中的precision .5/recall .333属于第二次V-dev、代码b80424c2；后续R2 B/C为.412/.400，合法题hardFPR均3/5、36次调用，见[L4e退出入口](https://github.com/L-core-dev-team/Nine-cloud/blob/920d6d1d50d563fa4327cc8192690432841259b6/docs/research/jx-narrative-l4e/README.md)。不同轮次不能合并成一项结果。本轮不重算私有36格。

最终只保留typed事实编译、未决类别、独立复核和有意义的确定性门。文学语义错误不假装被schema完全解决，也不无条件恢复LLM Auditor/修稿循环。

### 2.6 N0/N1/N2：简洁有效，组合收益没有单模块因果证据

[l4e.ts](https://github.com/L-core-dev-team/Nine-cloud/blob/920d6d1d50d563fa4327cc8192690432841259b6/apps/api/src/narrative-engine/experiment/l4e.ts)中N1/N2用同一NarrativeEngine，N2额外开director、memoryRecall预算24和literaryAudit。N1本来就有旧正文/声音样本，并且仍要求prose+trace；不能误写“无记忆纯正文”。soft audit在首稿后产出诊断，不改稿，不可能反向提高已生成首稿。

实际先导[l4e-pilot.ts:productStory](https://github.com/L-core-dev-team/Nine-cloud/blob/920d6d1d50d563fa4327cc8192690432841259b6/apps/api/src/narrative-engine/experiment/l4e-pilot.ts)确实调用真实NarrativeScheduler，但输入是冻结ProductSeed和上游稿，只跑一次story；没有完整实时产品、玩家会话及最终共享发布。因此“N0完全未走scheduler”与“N0是完整生产基线”都不成立。

六格N2 director均vitality是公开记录；源码存在完成/白天/多人加权及场型词表风险，但没有逐格私有输入，不能唯一归因。保留动作、空间、危险和有来源回声，拒绝整套默认打开。当前模型与内容质量仍可能成为瓶颈，无法由架构强制产生人物感情。

## 3. 历史文学成绩：描述性并列，不能横向排名

来源：[公开先导汇总](../L4E1-PILOT-SUMMARY.md)、[冻结G0裁决](../archive/g0/N3H-G0-DEV-FINAL-COMPARATIVE-VERDICT.md)。前者18格、三场景、两模型、三臂、两评阅；后者八稿、两场景、两模型、一次负责人转交的外部ChatGPT评语。规模、题目、协议、评阅与交付不同。

| 维度 | 历史N0 | 历史N1 | 历史N2 | G0 N1-R交付 | G0 N3-H交付 |
|---|---:|---:|---:|---:|---:|
| Overall | 1.4167 | 3.8333 | 3.5833 | 2.50 | 3.00 |
| 人物 | 1.6667 | 3.7500 | 3.7500 | 2.75 | 3.50 |
| 语言 | 1.6667 | 3.9167 | 3.9167 | 2.25 | 3.00 |
| 叙事 | 1.3333 | 3.8333 | 3.6667 | 2.50 | 3.00 |
| 情感 | 1.5000 | 3.6667 | 3.2500 | 2.00 | 2.50 |
| 节奏 | 1.8333 | 4.0833 | 3.8333 | 2.50 | 3.00 |
| 原创 | 1.3333 | 3.5833 | 3.4167 | 2.25 | 2.50 |
| 续读 | 1.4167 | 3.8333 | 3.8333 | 2.50 | 3.00 |
| 自主 | 1.5833 | 3.6667 | 3.5000 | 4.25 | 4.25 |
| 世界 | 1.4167 | 3.8333 | 3.5833 | 2.50 | 3.25 |

先导N2相对N1：输入10812/8141，增加32.81%；记账成本.045071125/.0401561725，增加12.24%；overall低0.25。冻结报告记载六对2胜4负，N1观测两严重、N2零严重。小样本零观测不是零风险，N1高均分不代表所有方面支配N2。[H acceptance中的历史严格交付漏斗事后描述](https://github.com/L-core-dev-team/Nine-cloud/blob/76994714fedaaea683fc3ee64c0cb87ad6293983/docs/research/jx-narrative-n3/acceptance.md)为0/6、2/6、2/6，先导汇总的“可交付”为6/6、5/6、5/6。两者分母都是每臂6格，区别在判定口径/漏斗阶段；不可交付首稿仍可能可读并参与评分，不能互相替代。

G0八行本轮已[程序复算](evidence/verify-public-statistics.mjs)，[输出](evidence/public-statistics.json)可重跑：H−N1R overall四对为1、0、1、0，均值+0.50。2B的最终渲染使语言/节奏各从3变2，因此臂均差各有0.25来自交付损耗，不能全归生成能力。外部评语并非独立人类面板，其会话并未被运行方见证。

G0报告的事实标签原为CLEAR0、NON_SEVERE1、SEVERE0、UNRESOLVED7。补证确认了工资次数限定、晨暮、人物自述/经历等轻微问题，但没有将全部未决变为已验证正确。本轮读取公开报告/公开引用片段，没有取得私有八份原稿并重做盲评。

G0内部记账：H 0.0085586875，N1R 0.00732290625，总0.01588159375；H输入约1574对1099（+43.22%），延迟15230对11455毫秒（+32.96%），成本+16.88%。这是冻结费率核算，不是当前报价或供应商支付账单。N3-H相对N2文学优势仍为 `NOT_ESTABLISHED`。

## 4. 原N3、四模型输入与N3-H实装

原N3把权威结算、SceneBrief、人物情境、四层记忆、机会、异步任务与版本绑定串在一起。其缺口包括强制资源句/带前缀引语、K3截取旧正文、当前意义材料不足、人物议程没有规则行为闭环，以及运行恢复问题。源码起点为[N3目录](https://github.com/L-core-dev-team/Nine-cloud/tree/6ca42ab46f62ef9acac20fef79aebf63bd0b256e/apps/api/src/narrative-engine/n3)。

四模型研究均是输入而非平行生产系统，完整归档见[原索引](../FOUR-MODEL-HARDENING-INDEX.md)。

| 专项 | 已有贡献与H吸收 | 本轮裁决和限制 |
|---|---|---|
| Kimi文学 | 事实/措辞解耦、人物意义、K3污染、NPC真实行为方向；H06/H07部分落brief/draft/watch | 保留场景意义与规则行为；不把watch侧表鸣铃当完整NPC生命；不恢复固定七类cue或把原Q全部追认已说 |
| Qwen执行/费用 | 配对推进、供应商隔离、未知费用追加对账、原attempt恢复 | 移入通用worker；旧八格票据/本机路径不复用；隔离事故不公开私有捕获 |
| GLM运行 | 传输生命周期、allowlist错误码、原响应/usage、late/finalize方向 | 原G1具体TLS根因证据不足；发送后未知保持未知，不按错误名武断重试 |
| DeepSeek协议 | 直接正文、usage先提取、身份与费用分离 | JSON兼容仍安全parse/拒重复key；不照搬厂商schema可免本地校验的建议，未核实厂商“整体替换空格”说法 |

H是必须保留的工程基座：真实开发宿主→provider→捕获→计量→异步正文，单次派发、删除世代、费用未知与恢复纪律均有价值。它不等于已正式生产部署，也没有证明任意游戏/长篇均成功。四模型源码映射见[原H01–H08](../N3-N3H-SOURCE-MAPPING.md)。

## 5. 本轮新发现与原函数复现

源码：[H brief](https://github.com/L-core-dev-team/Nine-cloud/blob/76994714fedaaea683fc3ee64c0cb87ad6293983/apps/api/src/narrative-engine/n3/brief.ts)、[draft](https://github.com/L-core-dev-team/Nine-cloud/blob/76994714fedaaea683fc3ee64c0cb87ad6293983/apps/api/src/narrative-engine/n3/draft.ts)、[runtime](https://github.com/L-core-dev-team/Nine-cloud/blob/76994714fedaaea683fc3ee64c0cb87ad6293983/apps/api/src/narrative-engine/n3/runtime.ts)、[repository](https://github.com/L-core-dev-team/Nine-cloud/blob/76994714fedaaea683fc3ee64c0cb87ad6293983/apps/api/src/narrative-engine/n3/repository.ts)、[transport](https://github.com/L-core-dev-team/Nine-cloud/blob/76994714fedaaea683fc3ee64c0cb87ad6293983/apps/api/src/narrative-engine/n3/transport.ts)。

| 发现 | 证据等级与结果 | 实施改变 |
|---|---|---|
| 自由正文已写同句，再出现Q标记仍通过并双写 | 原draft函数合成复现，输出出现两次；不是私有2B重演 | v2正文唯一写入者，必要信息独立默认可见 |
| 有限预算先留导演再丢人物 | 原makeAuthorRequest合成复现；原始gameMinute345缺明确时段 | 完整人物限定属于required；最终wire整体预算 |
| capture后settlement失败，重启worker不补结算 | 原worker控制流+按真实查询条件建的repo桩：重启处理0，providerCalls1，state RAW_RECEIVED | 通用recoverCapturedAttempt，无provider能力；不是再派发 |
| recovery只在G0 runner比较完整 | 源码直接观察n3h-run existing分支与worker差异 | runner与普通drain共用恢复器 |
| start使用now而renew/receive用clock_timestamp | 源码推断，未真PG复现 | 锁后墙钟租约判断；捕获后发布不再依赖旧发送lease |
| receive job→cost，invalidate cost→job | 源码推断锁环，未宣布线上死锁 | 生命周期统一锁序，真实两连接验收 |
| raw为解码字符串 | transport源码观察，不等于网络原字节 | 记录byteHash/完整性/严格解码，保护隐私删减 |
| holder knows在单NPC交谈被提升shared | brief源码直接观察；repository实际来自grant outbox | 明确披露；在场、听闻、事实为真分离 |
| Omega前缀可能退回旧逻辑 | draft/episodesFrom按startsWith('n3-h-')分支 | 显式版本registry，防旧K3截段与旧prompt静默返回 |
| 静态来源、pending版本、root分支边界 | 类型/事务/三仓源码与本轮红队 | SourceRef判别联合、所有呈现状态带版本、明确首版root |

[可复现脚本](evidence/reproduce-source-findings.mjs)与[实际结果](evidence/source-findings.json)运行历史源函数，含五份被执行源码哈希。历史memory三反例、offstage和payment均复现；H quote/context/worker三个案例也复现。合成输入不含私有文本，不证明端到端数据库行为，更不是Omega测试已通过。

## r06

## 6. 三仓不能用“都存在代码”代替整合

主仓R06 `a90425b8307d24268b758faaa0afde974026ad2e` 与H的merge-base是main `684aced90726dc9366cb0f156629a992c5e756a4`，不是H后续已合入的线。R06报告明确v1.3与持久T1正链尚未贯通；pending0027/0028不能称部署。选择性继承下列真实模块：

| 固定源码入口 | 可复用价值 | 不可混用 |
|---|---|---|
| [experience contracts](https://github.com/L-core-dev-team/Nine-cloud/blob/a90425b8307d24268b758faaa0afde974026ad2e/packages/contracts/src/experience.ts)、[player-experience](https://github.com/L-core-dev-team/Nine-cloud/blob/a90425b8307d24268b758faaa0afde974026ad2e/apps/api/src/services/player-experience.ts) | 同一授权快照供消费仓 | 同world revision不代表正文未变化 |
| [experience-providers](https://github.com/L-core-dev-team/Nine-cloud/blob/a90425b8307d24268b758faaa0afde974026ad2e/apps/api/src/services/experience-providers.ts) | 先核字节hash再导入同一字节；受信开发模块 | 不是任意第三方安全沙箱 |
| [narrative-evidence](https://github.com/L-core-dev-team/Nine-cloud/blob/a90425b8307d24268b758faaa0afde974026ad2e/packages/domain/src/memory/narrative-evidence.ts)、[memory-context](https://github.com/L-core-dev-team/Nine-cloud/blob/a90425b8307d24268b758faaa0afde974026ad2e/apps/api/src/services/narrative-memory-context.ts) | historical/last-observed/superseded；SQL先throughRevision再分页 | learned time不是event time；容量仍有界 |
| [publication repository](https://github.com/L-core-dev-team/Nine-cloud/blob/a90425b8307d24268b758faaa0afde974026ad2e/apps/api/src/services/narrative-publication-repository.ts) | bytea/hash/长度、单快照读取、不可变发布 | 原worker允许确定性重算，不能接收费LLM |
| [prologue-v13-review-plugin](https://github.com/L-core-dev-team/Nine-cloud/blob/a90425b8307d24268b758faaa0afde974026ad2e/apps/api/src/services/prologue-v13-review-plugin.ts) | 以新ruleVersion复用P1工厂并验证新见证的接线先例 | 不借其审批身份替Omega新规则背书 |
| [映界runtime](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/blob/573b36eff475e481f5ca0651cde6023ae1c6bb47/packages/runtime-r06/index.mjs) | 公共事实/锚点、当前视觉、精确tuple与回调约束 | 当前特定场景detail能力；token不是auth |
| [万象生runtime](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/blob/2d61ba8b90693f45e4def8da0992bd78de5dd56e/packages/runtime-r06/index.mjs) | 固定激活route/payload/key/revision；UNKNOWN不造新请求；真实五字段ferry见证 | requestNarrative:false；没有主仓权威写权；不把历史观察当当前 |

N3-H VisualSceneIntent仍标NOT_INTEGRATED。旧N3 binding.canonVersion实放artifactHash，R06分开semantic version和hash；不可spread复制。R06 ownership协议版本2与正文plain-text-v2也是两条版本轴。最终只选N3-H writer，吸收R06读/发布/见证合同，不让两套状态机同时写正文。

人物规则接线已经追到 `ServerTurnRules.decide/reduce`、`prepareTurn`、`prepareNpcMemoryTurn`、`commitAcceptedTurn`。guard在同事务内只冻结最终source，不能补世界事件。严格P1 schema、32个eventIds、旧settlement的规则身份锁、静态NPC位置和零RNG回执均是必须实装处理的限制，任务书19–20节逐一给出路线。

## 7. 本轮综合贡献与未被掩盖的代价

最终六项设计改变相互配合：完整事实束保语义；玩家授权与角色使用框架保信息差；有界规则目标/承诺创造真实人物后果；四层记忆统一到来源与选择；正文单写入者消除补句竞争；一次派发与通用恢复统一交付。这些是相对于本项目历史的综合贡献，不主张全球首创。

复杂度花在确实改变结果的地方：新的角色规则需要内容与事务工作；K3恢复部分文学接续也带来语义反馈风险；关键答复独立显示可能出现跨区域重复；严格非劣确认可能超出小预算。没有用更长prompt、更多agent、更多测试数量或模型自评掩饰这些取舍。

本轮红队促成的实质修订包括：来源联合不伪造事件、允许玩家/NPC信息差、K3隔离影响已排队任务、最终wire预算、捕获后恢复不要求旧lease、无正文也有呈现版本、root能力诚实收口、显式协议registry，以及完整场景簇统计。后续Astra只执行唯一任务书，零AI子代理，按D0–D8顺序留持久断点。

## 8. 历史勘误与最终证据状态

不修改冻结历史正文，以下是本轮追加解释：

1. L4d .5/.333不等于后续R2 B/C结果；轮次分开。
2. N0先导确实使用真实scheduler子路径，但不是完整生产基线。
3. G0评阅是一次外部转交ChatGPT评语，不称独立人类面板；8行复算不等于重读私稿。
4. N1旧路径有记忆和trace；恢复其自由不等于原样保留trace。
5. N3-H、R06和两个消费仓分别有真实资产，尚未构成已验证Omega。
6. 旧L4故障不能因文件仍在H树就称H现行故障；lease/锁序推断也不是本轮真PG复现。

本轮已经完成源码研究、公开统计复算、合成反例、外部来源审查、统一架构与最终任务书。**Omega产品实现、真实新作品评分、正式采用、生产部署均未完成也未冒称完成。** 研究分支的实际远端提交与回读结果由交付入口/最终回复给出。
