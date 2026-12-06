# 第 6 轮报告：让世界变化留下有时点、可恢复的后果

**本轮交付可运行的三仓非生产候选：玩家在渡口留下旧见证，离开、清障、返回并再次交谈后，当前正文与画面服从新事实，旧纪念保留原来的时点；原请求重试仍返回原回执与原文。与此同时，修复了正文发布的并发读裂缝、历史记忆查询受未来数据量影响，以及长时间合法交谈撞上事件上限三个后端问题。**

本轮按用户上传的完整 R06 启动文件接续，未重做 R01–R05。共十三轮，开始时剩八轮，结束后剩七轮。用户日期为 2026-12-05（America/Los_Angeles）；原始日志保留实际执行时间与时区，JSON 时间戳使用 UTC。授权继续允许自主隔离研发与候选提交；没有合并、部署、真实用户数据操作、付费模型调用或许可证变更。

主仓基线是实际 fetch 的 R05 PR155 head **2608cda256b157c54394993561111ce4f9539d3c**，不是 main。新分支为 **transcendence/r06-consequence-integrity**，叠在 R05 分支上。两个 provider 已分别交付 [Genesis Draft PR4](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/pull/4) 和 [映界 Draft PR7](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/7)，各自精确远端 head 的组件 CI success。主仓发布观察与 exact-head CI 在该候选 Draft PR 正文记录；本报告固定本地已发生的执行证据，不预填未来 CI 结果。[恢复记录](baseline.json)、[候选身份](candidate-identity.md)、[机器验证](verification.json)。

交付期间，一张较大 PNG 的完整 blob 上传两次长时间无返回，另一同量级 PNG 尚未完整提交；未出现权限或审批拒绝。最终将这两张纯证据原件存成六个不超过 256 KiB 的字节分片，完整重建实测与原 capture 逐字相等，原 SHA 和独立 manifest 保留。代码、像素和实验结果均未改动。独立代码树已保存为远端 **a7f1fbb7efd9bf950c682e0bd1329dcdbf3c1a81**；最终报告树在这个固定父提交上交付。[原件重建与传输观察](evidence/delivery/README.md)。

## 一、相比轮次起点，产品前进了什么

R05 已让三仓共享同一个真实主后端、权限与体验快照。R06 进一步把一段合法世界变化接到 NPC 授权记忆、确定性正文、历史纪念与视觉消费。新增能力的边界是一个明确版本、实际可玩的渡口切片：

| 时点 | 实际发生 | 应保留的不同含义 |
| --- | --- | --- |
| R1 | 在芦花渡与岑九当面谈落石，取得搁浅见证 | “当时仍搁浅”是岑九在 R1 获准知道的事实 |
| R2–R4 | 拾符、移动、在望气台观察落石 | 玩家新观察准入堵塞近景与既有鸟层 |
| R5–R7 | 到礁石小径、实际耗符、战斗清障 | 世界变为 clear；不向远处岑九广播新知识 |
| R8–R9 | 新观察已清障落石，回到渡口但未再谈 | 当前画面可以 clear；旧搁浅纪念继续属于过去 |
| R10 | 当面再次交谈，取得 clear 见证 | 正文说明船已不再搁浅，并明确限定旧记忆；两个历史见证可共存 |
| 重载与重试 | 真实刷新；按原 route、payload、key 重发 R1 | 当前世界不倒退；原 R1 receipt 和原文不重写；revision 不增加 |

这条链路实际经过 Chromium、主 CloudGame 页面、HttpOnly 会话、原生认证/HTTP、Hono 服务、自有 PostgreSQL，以及两仓固定入口字节。它不是 companion 页面或模拟后端。另一真实游客账号读取 experience/story/receipt 及重放原请求均被拒绝。完整十个合法回合、十二项检查通过，无页面未捕获错误。[浏览器原件与命令](evidence/browser/README.md)。

旧媒体晚到通过“先真实解码、再控制完成时机”构造：已解码的旧鸟层在清障后释放，不能盖回新画面。独立代理另对实际 HTTP capture 做变形，并在真实 CloudGame/IndexedDB/Chromium 下显式注入 HTTP fixture，验证同修订 null→正文→迟到 null 不抹掉已到正文。后一项是实际客户端配合响应夹具的验证，不能当作自然 PG/网络竞态。[独立补充](evidence/independent/supplement/SUPPLEMENT.md)。

## 二、正文发布：一次合法提交被误读成完整性故障

旧 publication repository 先读取 generation 状态，再读取 publication/source。PostgreSQL READ COMMITTED 下，两次 SELECT 可以看到不同的已提交快照。真实 worker 恰在两次读取间提交时，读者把旧 running 状态与新正文拼在一起，触发 NARRATIVE_MANAGED_INTEGRITY_FAILURE；实际 narration HTTP 曾返回 503。

实现代理在真实 PostgreSQL 查询返回处暂停读者，让真实发布事务提交，再恢复读取，复现四项失败。修复把 generation、publication 与 source 放入**同一条 SELECT 的语句快照**，保留来源/请求键/上下文/正文摘要校验及原生命周期锁。没有增加读路径写权限、排他锁或事务重试。选择单语句是因为要求恰好是同一 receipt 的状态与正文一致；不需要把所有读路径升级为更强隔离或锁住 generation。

实际基线为原十三项通过、四个新增反例失败；最终十九项通过，其中另含两个删除与读取的锁等待次序。通过 pg_stat_activity 和 pg_blocking_pids 观察真实等待，覆盖先删除后读、先读后删，删除后 publication 行为零。第二位未参与 publication 实现的代理又在固定 root 编译输入上独立执行这十九项；这是独立执行同一套测试，不是十九个新的独立设计。

范围限定为每个 receipt 的 generation/body 一致性。独立历史列表没有由此新增整页统一快照承诺；一个一致的 running 返回仍可早于送达时已经完成的发布。T1 正向 host 没有接入新 v1.3，只对受保护组件及真实拒绝边界做了验证。[publication 证据](evidence/publication/REPORT.md)、[T1 复验](evidence/t1-revalidation/README.md)。语句快照依据：[PostgreSQL 17 隔离文档](https://www.postgresql.org/docs/17/transaction-iso.html)。

## 三、记忆：把“过去知道过”与“现在仍可据此陈述”分开

### 3.1 先修复旧回合被未来数据量破坏的问题

仓库已有 throughRevision 查询能力，但 ServerTurn 的适配层没有传递第六参数。普通叙事先读当前全部页、执行 10,000 条上限，再按历史 receipt 筛选。于是未来产生的观察可以让 R1 重试无法重新构造原上下文，即使 R1 原回执仍完整。

非实现者独立探针先执行真实 R1 交谈，再插入明确标记的 10,000 条未来存储夹具。它们经过实际 schema、grant、外键与哈希链检查，但不是一万次真实玩家行动。旧实现的历史上下文与重试各执行 101 次 SELECT，SQL 返回共 10,101 条，因上限失败；错 owner 正控仍拒绝。相同探针在修复后为三项通过：SQL 直接限制 receipt.resultingRevision，只有一次查询、一条 R1 观察，原回执与历史上下文不变。

这是查询语义与容量边界的修复，不是某台机器的延迟 benchmark。当前 NPC 记忆仍有 10,000 条上限；本轮没有将它宣传为无限记忆。[独立基线](evidence/independent/BASELINE-EVIDENCE.md)、[固定候选验收](evidence/independent/CANDIDATE-ACCEPTANCE.md)。

### 3.2 新候选将时点语义放入显式上下文

新增 authorized-temporal-r06-v1，绑定 save/root/rules/throughRevision/clock。每项授权记忆携带 NPC、grant、event/revision、获知时间、channel/policy、memoryClass 与状态。历史事件、最近见证、被后见证替代、信念与未分类分别处理。迟到获知的早事不能被获知时间倒推出真实发生时间。

结构化话题 cue 只进入检索投影，保留原 decay/ranking 和遗忘政策，不篡改存储 summary。同值的新见证也替换旧 current head，但措辞为“后来已有更新的见证”，不会凭空推断事实发生了变化。原默认 provider、旧 T1 context v1、P4 检索政策和冻结版本保持原义。

### 3.3 持久前驱必须来自授权存储

新 v1.3 中，只有岑九在芦花渡、同地直接交谈且话题为落石时才产生严格五字段 ferryWitness。规则和 reducer 检查 NPC 在场、地点、真实行动前 ferryState，以及投影后的 minute/revision；公开回执只展示通过校验的见证，不将整份隐藏世界暴露给 provider。

旧 current-state 前驱从按 owner/save/NPC/root/policy/as-of 限定的持久授权 outbox 查询，不从短 journal 猜。新见证、旧见证 supersession 与存档、event、receipt、journal、outbox 在原事务中提交，继续依赖既有 CAS。持久 head 数量超过 64 明确失败，不静默漏掉前驱。

独立真实 PG 旅程让 R1 见证经过 346 次针对 npc_shuiyuya（灰羽鸦）的合法 talk 行动后真正离开 63,814 字节的 journal。R348 岑九同值更新仍找到持久旧 head，并把旧见证标为 superseded；新实例重试 R1 得到原 receipt、原 context、原确定性正文。随后暂停真实 head SELECT，让另一真实回合先提交 R349，CAS 失败者没有任何 event/receipt，胜者恰好一份 observation 与 supersession。原哈希链通过。另有真实 PG 注入 supersession insert 失败，验证整笔写入回滚及原请求可重试。

## 四、长时间游玩：有限投影与完整事件历史各负其责

独立代理使用真实 v1.2 规则与 reducer，连续执行同地合法交谈。旧实现实际接受 1,727 回合，在第 1,728 回合因 ENV_PAYLOAD_INVALID 停下；最后成功 event 为 255,876 字节。下一次必需的 before/after log delta 下界已到 256,024，超过 256,000 上限，早于原先直觉上的 2,048 条 log 限制。

新规则只将 interaction log 作为最近 256 条投影。完整事件和授权 outbox 继续保存历史。特别处理了裁剪边界：内部决策可用 255 条尾部拼入下一条，但发出的 delta.before 必须恢复为真实旧 256 条，避免“运行看似成功、重放却不接受”的缺陷。

独立代理在固定提交重新构建，完成 2,050 次合法规则转换，再把全部事件经 JSON 往返，从原始初态逐个重放；每个 revision 的状态一致，最高 log 为 256，最高实测 event 为 38,370 字节。故意把第 257 个 event 的 before 改短，真实 reducer 返回 DELTA_FACT_CONFLICT。

这是一条完整轨迹及其全量重放，不能记作 4,100 个独立测试；也没有把这 2,050 回合写入 PostgreSQL。PG 持久化证据来自另一个实际 349 修订旅程。冻结 v1/v1.1/v1.2 仍保留历史语义，容量修复属于明确新版本。[原反例及修正后的验收](evidence/independent/CANDIDATE-ACCEPTANCE.md)。

## 五、三仓如何共享权威，同时保留各自边界

主仓继续独占认证、所有权、存档、结算、事件、回执和事务。Genesis 与映界运行实际已审模块，接收同一公共 experience，未增加第二份世界数据库、companion 服务或通用事实图。

| 仓库 | R06 实际职责 | 固定边界 |
| --- | --- | --- |
| Nine-cloud | 新规则、直接见证、持久记忆前驱、事务与回执、统一 experience、客户端准入 | 唯一权威；root 世界；显式 test/development 候选 |
| Genesis | 从严格 current receipt 的直接交谈见证生成“当时仍搁浅/当时已脱浅”纪念 | 纪念源于 receipt；相反的迟到正文不能改其事实；没有自主世界模拟 |
| Yingjie | 新 v1.3 精确 rule/Canon/artifact tuple 的公共视觉消费 | 仍仅望气台 detail；其他地点 text-only；clear 退休旧鸟层，不推断鸟群消失 |

入口版本为 genesis-public-opportunities-r06-v1 与 yingjie-public-visual-r06-v1。各仓新增 runtime-r06，R05 文件原样保留。主仓明确配置两条 R06 roots，与 R05 配置互斥；读取并校验确切入口字节后以 data URL 执行同一份字节，保留防检查/导入时间差的机制。它不是任意不可信插件沙箱。

主 UI 显式 VITE_R06_EXPERIENCE=true。客户端检查匹配的 provider 对、新规则 tuple、严格见证字段、时间与历史标题/预览，保留同修订正文补齐。四份新回归来自本轮真实 HTTP capture；篡改 packet 的测试明确标记为变形输入，不声称真实后端输出过这些非法值。[provider 发布与 exact-head CI](evidence/provider-publication/verification.json)。

## 六、身份、审批与兼容性

新规则为 **prologue-v1.3-transcendence-r06-candidate**，Canon 仍为 1.1，artifact 不变。工程 scope 为 **transcendence-r06-consequence-integrity**，source 为 **sha256:176ca9853a38ce5e76a8fa8edab26fc4e75389f62d0cd24f0b64fee68956f5d1**；semantic 为 **sha256:6c58db46730662684f7688fcc028ccdb457fb5fc354f4a6874b91a4cba83e6a0**。

source 显式枚举生产源码、SQL 与配置输入，344 项 raw 文件并保留 35 项旧 AST 入口。新增 helper 不能逃出旧静态名单。十八项实际 loader 检查通过，其中十个改动文件及一个新 helper 的真实负控都在 import 前被拒。pin 自身由完整 Git tree 绑定，不制造自引用摘要。

旧作者批准、旧 R03/R05 identity、冻结规则、Canon 和回执均未改写为本轮批准。新 source 不等于旧 semantic approval。T1 boundary 使用明确 R06 mode：普通工程路径正控成功；普通/v1.2/v1.3 搭配 T1 均拒绝，旧 host approval 在 R06 树上拒绝，持久行数不变。历史 T1 正向 host/browser 是 NOT_RUN_ON_R06，不能借其旧批准把本轮确定性路径宣传成异步 T1 全贯通。

## 七、实际验证及未通过记录

| 执行层级 | 实际结果 | 解释 |
| --- | --- | --- |
| 全库 typecheck / build | PASS / PASS | 最终功能测试点 6e54e28；存在未跟踪证据文件，未伪称当时完整干净 release |
| 默认 Vitest | 1,155 PASS / 126 SKIP | contracts 19、world 37、content 27、scene 5、domain 142、web 359、API 566；跳过不能算通过 |
| 官方真实 PostgreSQL | 17 文件、68 PASS、0 SKIP | 旧 63 加记忆 wrapper 1、新见证 4；wrapper 的内部六项不再额外加总 |
| T1 publication | 19 PASS | 在独立执行中再通过；不是 19 项新增独立设计 |
| 严格身份检查 | 18 PASS | 11 个真实 loader 负控；不是完整供应链证明 |
| 独立历史记忆预算 | 基线 2 FAIL/1 PASS → 3 PASS | 真实 SQL/适配器与显式未来数据夹具 |
| 独立持久见证 | 6 PASS | 同一真实 349 修订 PG 旅程中的不同断言 |
| 独立长会话 | 2,050 转换及完整重放 PASS | 规则层，非 2,050 次 PG 持久化 |
| 真实三仓主页面 | 12 PASS / 0 页面错误 | 十回合、真实 Cookie/HTTP/PG/provider |
| 独立 captured-wire | 首遍 5、第二遍 2 PASS | 实际 capture 的变形实验 |
| 独立真实客户端 + HTTP fixture | 4 PASS / 0 页面错误 | 同修订迟到 null；后端响应是显式夹具 |
| Genesis | R05 16；R06 25 PASS | R06 中 16 继承、9 新增；发布执行总 41 不等于 41 新测试 |
| Yingjie | R05 8；R06 14 PASS | R06 中 8 继承、6 新增；发布执行总 22 不等于 22 新测试 |

上述工作区命令遵循仓库现有配置，排除 scene-studio 与 scene-gate；不是声称每个仓库目录都执行了所有模式。不将这些存在包含、重叠、复跑关系的数字相加成一个成果总数。[机器记录](verification.json)、[最终 gate 归档](evidence/final-gates/README.md)。

保留的失败包括：

- publication 原四项竞态反例与记忆旧实现反例。
- 独立长会话最初缺少 test 环境、错误 V2 envelope 的 setup 失败；早期 discovery 错把“没有抛异常”当成功，最终以每个请求都接受为准，记录真实 FAIL。
- 首次官方 PG 66 PASS/2 FAIL：一项错误使用 JSON.stringify 比较 JSONB 对象键序，改为 canonical 比较并核验原数据库 result::text 前后一致；另一项是 domain dist 未重建，完整 build 后恢复。没有把这两项包装成新产品基线缺陷。
- 首次全库测试因旧作者批准测试假设域导出恰好不增而失败。修正断言精确移除两个新增导出后仍得到原 pin，没有重签旧摘要或关闭门禁。
- 首遍浏览器整体 FAIL：十一回合后最早纪念被既有 10 KB 窗口合法省略，测试却等待它仍在 DOM。实际 R1 完整 story/receipt 原样存在。第二遍省去无必要中转，以十回合完成最短闭环；没有扩大预算。原八项已完成检查、未执行的末尾步骤和失败原件全部保留。

发布扫描也保留原始失败。gitleaks 8.30.1 在完整 R05→8e74a5f 范围报告 140 条 generic-api-key；逐条核实为 82 条公开回执 UUID 和 58 条实际文件摘要。仅增加 13 个精确路径与 129 条完整固定键值行的 AND 例外；同范围变为零，逐行换值、换字段、换路径各 129/129 仍报警。初版随机负控受扫描器自身熵/启发式过滤而只有 123/129，原配置也漏掉相同位置，已保留该夹具失败并使用足够熵的确定性变值重新完成。该校准不是最终交付范围扫描；全部文件入库后另扫，确切最终范围/结果随交付记录与 Draft PR 正文保存。[校准原件及边界](evidence/gitleaks-calibration/REVIEW.md)。

## 八、没有被本轮 PASS 消除的限制

**已实现且已运行验证**：上述 publication 修复、历史查询截止、显式时态上下文、新规则见证/事务 supersession、有界投影、三仓确定性消费与真实浏览器旅程。

**仅设计候选或未完成**：真实持久异步 T1 与 v1.3 上下文的端到端正向接线；当前记忆超过 10,000 条时的选择/容量策略；P4 历史槽直接召回 superseded current-state；更多人物、地点、镜位、后续再次堵塞、非 root 分支与迟知早事的真实玩法；全自主 Genesis 世界。

**保留失败**：历史 H3B2S false admission expected 0 / actual 1，仍为 FAIL。本轮没有重跑成通过，也没有让其他视觉通过项覆盖它。

**NOT_RUN / 不可验证**：外部模型、付费调用、新美术、真人文学/玩法对照、生产部署、可信生产 build SHA。正式站历史首页 HTTP200 不能证明本候选在线。有限反例不是通用非干涉、安全证明或统计稳定性结论。

实际 fallback 虽保持时点准确，仍有明显机械表达：“岑九望了望岸边”的旁白后接“我先前记下过：岑九…”。这只是一项文本审阅观察；没有真人体验证明其文学效果。可读时刻、旁白归属与来源展开值得受控小对照，不能为流畅抹掉必要时间限定。“机会卡改名”不构成原创性。

## 九、剩余七轮如何投入

R06 的价值判断是先建立可核验的长期后果，再增加角色自由与生成复杂度。否则更强模型会在错误的时点知识、不可恢复的回合或重复历史上生成更有说服力的矛盾。

R07 默认主攻：用明确新版本的上下文与非生产 paired runtime，把本轮合法见证/旧请求恢复接到持久异步叙事 publication，实际完成同修订发布、取消、删除、重载与三仓消费的一条正向链路；保留旧 T1 context v1 和旧批准，不简单放松 gate。并行研究 current memory 10,000 上限的真实可达性与最小选择方案、历史 H3B2S 的实际可达错误，不将它们等到最后才处理。

五轮（R07–R11）保持可调整的研发预算，两轮（R12–R13）保留整合与独立产品验收。按已证实缺陷/用户影响、跨仓收益和实现验证成本重排；可以推翻此默认路线，不冻结逐轮清单。文学和主动立愿/角色意愿候选仍需同事实约束的可玩对照与真实体验证据，不开第四个框架。

本轮真实并行是主代理加三个子代理：publication/provider/浏览器、memory/identity/发布、非实现者竞争反例；主代理完成规则/事务整合及最终裁决。未虚构更多代理或外部模型。持续授权、当前能力边界与完整启动指令见[连续记录](../README.md)与[第 7 轮提示词](../NEXT-ROUND.md)。
