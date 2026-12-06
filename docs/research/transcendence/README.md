# PROJECT TRANSCENDENCE — 连续研发记录

**第 6 轮已完成“世界变化→NPC 授权见证→时态记忆→正文/历史纪念/视觉→重载与旧请求恢复”的真实三仓切片，并修复正文发布竞态、历史查询预算错误及长会话事件超限。交付均为隔离非生产候选，未合并、未部署。** 共 13 轮，本轮结束后剩 **7 轮**。用户日期 2026-12-05（America/Los_Angeles）；原始日志保留实际执行时间与时区，JSON 时间戳使用 UTC。

- [R06 完整报告](round-06/REPORT.md)、[验证与计数边界](round-06/verification.json)
- [实际恢复基线](round-06/baseline.json)、[固定候选身份](round-06/candidate-identity.md)、[复现与本地试玩](round-06/REPRODUCE.md)
- 主仓候选分支：transcendence/r06-consequence-integrity，叠 R05 PR155；实际远端 head、tree equality、发布扫描及 exact-head CI 见该分支 Draft PR 正文，接续时必须重新 fetch
- [Genesis Draft PR4](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/pull/4)、[映界 Draft PR7](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/7)
- [完整第 7 轮启动提示词](NEXT-ROUND.md)

## 当前已运行的能力与架构

主仓是认证、所有权、存档、世界状态、事件、CAS、幂等、事务与回执的唯一权威。R05 的 GET /api/games/:saveId/experience 用同连接短只读 PostgreSQL 快照装配公共 game/view/story/actions，释放事务后运行两仓已固定的真实 provider。R06 沿用这一结构，没有第二份世界数据库或 companion 服务。

新规则 **prologue-v1.3-transcendence-r06-candidate** 增加岑九在芦花渡同地交谈的直接见证。世界在远方清障后，不自动广播 NPC 新知识；再见面时新见证替换持久 current head，旧见证保留其原时点。授权前驱来自持久 outbox，超出短 journal 仍可找到。supersession 与原 save/event/receipt/journal/outbox 同事务提交；CAS 竞争和注入 SQL 失败均验证无部分写入。

新 authorized-temporal-r06-v1 上下文区分历史、最近见证、superseded、信念与未分类，严格绑定 receipt 的 scope/revision/clock。历史查询在 SQL 分页之前限制 throughRevision，修复未来数据量让旧回合叙事失效的问题。当前 10,000 条上限仍在，不宣称无限记忆。原 T1 context v1、P4 与冻结规则不被悄改。

新 interaction log 仅保留最新 256 条投影，完整事件与授权历史保留。独立合法规则轨迹完成 2,050 回合及逐事件重放；原 v1.2 在 1,728 回合因 256,000 字节 event 上限拒绝。实际 PG 的另一条 349 修订旅程验证 journal 淘汰后仍能持久 supersede、恢复 R1、拒绝 CAS 失败者。

publication 的 generation 与正文/source 改为同一 SQL 语句快照，修复真实 worker 提交夹在两次 SELECT 中间时的错误 HTTP503。旧权限、删除生命周期锁及完整性核验保留。十九项真实 PG publication 测试通过，也由另一位未实现该修复的代理独立执行。它仍不是新 v1.3 的 T1 正向 host 贯通。

Genesis runtime-r06 从严格公共 receipt 生成“当时仍搁浅/当时已脱浅”历史纪念；相反迟到正文不能更改它。Yingjie runtime-r06 接纳精确 v1.3 tuple，仍只在望气台 detail 表现已知当前地形，clear 退休旧鸟层。主 UI 显式 VITE_R06_EXPERIENCE=true；R05/R06 roots 互斥，provider 入口校验后执行同一份字节。

## 固定身份与验证

R06 source 为 **sha256:176ca9853a38ce5e76a8fa8edab26fc4e75389f62d0cd24f0b64fee68956f5d1**，semantic 为 **sha256:6c58db46730662684f7688fcc028ccdb457fb5fc354f4a6874b91a4cba83e6a0**。344 个 raw 生产输入和 35 项旧 AST 入口绑定新候选；旧作者批准与 R03/R05 pins 原样保留。新 source 不继承生产或 host-preview 批准。

独立验收点为 484fc551afb518f21834d0d8d1af7516b2ac2114；真实第二遍浏览器与 T1 复验点为 af9e5415213c3851b19136e3c6db11a028970423；最终全库 gate 点为 6e54e289c234dfb9697c9680c5c8a1f54d0b8808。各点生产字节一致，但完整 tree 不同。报告所在 HEAD 不是原测试执行提交。

本地 typecheck/build PASS，默认 Vitest **1155 PASS/126 SKIP**；官方真实 PG **17 文件68 PASS**；T1 publication **19 PASS**；identity **18检查 PASS**。真实三仓浏览器 **十回合12 PASS/0页面错误**。独立历史预算 **2FAIL/1PASS→3PASS**，持久见证 **6PASS**；另有明确层级的 captured-wire 5+2 与真实客户端/HTTP fixture 4。这些包含、复跑和轨迹数字不加成一个“总测试数”。

Genesis 远端 **2d61ba8b90693f45e4def8da0992bd78de5dd56e**，CI47618282785 success；Yingjie 远端 **573b36eff475e481f5ca0651cde6023ae1c6bb47**，CI47618290901 success。入口 SHA、完整 tree 及 actual fetch equality 见 [provider 发布记录](round-06/evidence/provider-publication/verification.json)。

原 FAIL 与 setup/oracle 修正均保留：publication 四反例；长会话早期判据误宽；首次官方 PG 的 JSONB 键序断言与陈旧 dist；首次旧批准测试遗漏新增导出；首遍浏览器在 R11 错误要求被 10KB 窗口合法省略的旧卡仍在 DOM。第二遍只去掉多余中转，没扩大预算或改写旧回执。

## 未解决问题与结论边界

- 历史 H3B2S false admission **expected 0 / actual 1，FAIL 保留**。
- 新 v1.3 与持久异步 T1 正向 host 尚未贯通；R06 实际浏览器使用原同步确定性正文归档。组件通过与 host 拒绝不能合称正向产品能力。
- 当前 NPC 查询仍有 10,000 条上限；2,050 规则回放不是 2,050 PG 回合。P4 历史槽不直接召回 superseded current-state。
- 只有实际 root 世界；后续再次堵塞、晚知早事、非 root 分支没有用合成状态冒充玩法完成。
- 视觉仍是望气台 detail，清后鸟群位置未实现；未知与未表现不等于已知否定。
- Genesis 是真实确定性提供器，尚非完整自主人物世界。文学措辞仍机械，未做真人对照；机会牌改名不构成原创。
- 外部模型、新图生成、真人体验与生产部署 **NOT_RUN**；可信生产 SHA **UNKNOWN**。有限差分不是通用非干涉，源码/hash/tree 不是完整供应链证明。

## 第 5 轮起持续有效的追加授权

自主规划、真实子代理、隔离可逆修改、实验与候选提交，不重复请求日常许可。尽可能使用当前环境实际允许的最高有效并行度，避免重复低价值工作与同时编辑同文件。本轮实际为主代理加三位子代理；后续以真实可用上限为准，保留未参与实现者的竞争性反例。

三仓后端接口、数据契约、认证、权限、世界状态、事件、记忆、叙事、玩法和视觉的真实运行整合，是剩余周期的重要目标。重点投入后端、代码审查、安全、并发、算法、长期一致性和扩展性，同时保留文学、美学与原创玩法。每轮完成高收益完整闭环；不以代码行、测试/代理数量或报告数量替代实际价值。不要让重复恢复、局部 UI 或机械门禁消耗主体预算。

保护生产、真实用户数据、密钥、其他研发，以及刘佑林（LYL-Z）与宋俊豪（quakhiak34568-lang）的共同创作权益。真实费用、生产部署、破坏性数据库操作、不可恢复删除、许可证变更和正式商业化仍需相应权限。不要把候选提交授权扩大为合并/部署。历史制度可审视，实际权限不可绕过。所有旧失败、签名和身份保留。

## 余下七轮的当前配置

R07 默认把已获准的时态上下文接到明确新版本的持久异步叙事 paired runtime，真实覆盖同修订发布、重载、旧请求恢复、取消/删除与两仓消费。并行判断当前 10,000 记忆上限的可达性/最小选择策略，以及 H3B2S 的真实产品错误。若证据指向更高价值路线，可以调整，说明收益和机会成本即可；NEXT-ROUND 不是规模上限。

R07–R11 五轮保持弹性，R12–R13 两轮留给全局整合与独立产品验收。不平均分仓库，不冻结逐轮日程；文学/角色主动意愿等候选须有事实约束与可玩对照，不另造第四个框架。

## 历史记录不改写

- [R05 报告](round-05/REPORT.md)、[verification](round-05/verification.json)、[PR155](https://github.com/L-core-dev-team/Nine-cloud/pull/155)。R06 恢复时 R05 head2608 的 CI47037357568 success；不回写 R05 原先各失败时点。
- [R04 报告](round-04/REPORT.md)、[PR154](https://github.com/L-core-dev-team/Nine-cloud/pull/154)，R04 旧浏览器与组件结果不算 R06 新执行。
- [R03 报告](round-03/REPORT.md)、[PR153](https://github.com/L-core-dev-team/Nine-cloud/pull/153)；旧 runtime79dedee/treeb02395 与旧批准保留。
- [R02 报告](round-02/REPORT.md)、[独立审查](round-02/independent-review.md)；冻结规则和原回执保留。
- [R01 固定入口](https://github.com/L-core-dev-team/Nine-cloud/blob/6b3dff58570b1f2be8fd963b2a87816848c07baa/docs/research/transcendence/README.md)、[PR150](https://github.com/L-core-dev-team/Nine-cloud/pull/150)；配额锁修复和原 PostgreSQL 证据保留。
- 映界 PR3 基于原研发链，不要误合领先 main 的 192 提交；PR4→5→6→7 依次堆叠。Genesis PR2 的有限 TV=1/3→0 探针仍只是研究证据，PR3→4 是实际 provider 候选。
