# 历代架构入口

每一节只负责把 Pro 带到该阶段的真实文档和源码。文学优劣以 [CROSS-GENERATION-ANALYSIS.md](CROSS-GENERATION-ANALYSIS.md) 和各阶段原报告为准。本页不重做那些结论。提交对照见 [HISTORICAL-CODE-INDEX.md](HISTORICAL-CODE-INDEX.md)。

二十项在每节里按同一顺序缩写。某一项没有独立证据时直接写明，不补造。

## L3，文学 V2

原文档在 `b0694be7` 的 `docs/research/jx-narrative-literary-v2/`。子阶段报告包括 `L2-L3A-REPORT.md`、`L3B-LIVE-REPORT.md`、`L3D-EXTENDED-SYNTHESIS.md`、`L3D-FACT-REVIEW.md`、`L3D-UNBLIND-ADJUDICATION.md`、`L3D-L4-HANDOFF.md`。

1. 目标是把摘要体改成可续读的文学叙述，并单独记录事实后果。裁决文档给出 `NOT_ADOPTED`。
2. 场型指导、适配和连续性分成三块，连续性当时未接存储。
3. `guide.ts`、`adapter.ts`、`continuity.ts`。
4. `apps/api/src/narrative-literary/`。实验脚本在该分支的 `scripts/experiments/jx-literary-v2`。
5. 产品回执进入指导与适配，生成叙述；连续性检查不写长期库。
6. 契约见 `technical-contract.md`、`runtime-guidance.md`、`literary-manual-v2.md`。
7. 研究在场、行动归属和持续声音。没有后文那种七核账本。
8. 研究全文记忆的代价。交接明确不把全文记忆当默认。
9. 场型指导，不是 L4c 的导演对象。
10. 严重错误大量发生在请求里已经给出的事实上。见事实复核报告。
11. 叙述体任务，比较过输出上限和温度。
12. 离线与有界在线 A/B。不是产品默认路径。
13. 正式 72 场加扩展 222 段。费用与分档记录在 `L3D-EXTENDED-SYNTHESIS.md`。
14. 到 17. 语言、节奏、续读、动作和身体感的观察，以及严重在场错误、`NOT_ADOPTED`，都只引用上述原报告和跨代分析，不在这里改数。
18. 未证明提高输出上限会自动改善，也未证明温度可以单独控住事实。
19. `b0694be7b86cc83622f6b0f0a189d3f03b50ecea`，PR #129 仍 OPEN。
20. L4 接手权威状态。L3 留下叙述任务和负向样本，不留下无权威生成。

## L4a 与 L4b.1

同一分支头 `e4e8c398` 同时包含 `L4A-ARCHITECTURE.md`、`L4B-IMPLEMENTATION.md`、`L4B1-VERIFICATION.md`。L4a 是架构稿，L4b.1 是该头上的实现与离线验证。没有更晚的独立 L4a 提交需要另找。

1. 把世界状态、在场和可见性做成可测试契约。
2. 投影、校验、暂存提交和回档隔离。
3. `engine.ts`、`project.ts`、`visibility.ts`、`validate.ts`、`memory.ts`、`store.ts`、`ledger.ts`、`semantic.ts`。此头没有 `literary-director.ts`。
4. `apps/api/src/narrative-engine/`。夹具运行器在 `apps/api/scripts/narrative-engine/run-fixture.ts`。
5. 规则结果投影给叙述者，未知保持未知，提交与回档走暂存。
6. `types.ts` 与 `L4B-IMPLEMENTATION.md`。
7. 在场名单是权威。没有 L4c 的人物内核。
8. 窗口不能淘汰长期开放信号。见架构稿。
9. 此阶段没有独立文学导演模块。
10. 完整 `presentNpcs` 才构成在场权威。
11. 引擎写作路径和结构校验，尚无 N3 的双协议。
12. 默认关闭，未接产品。验证记录在 `evidence/offline-verification.md`。
13. 原报告写 80 项引擎测试和离线回档。那是工程验证，不是文学盲评。
14. 到 16. 不要把离线测试写成文学胜利。已知边界是未接产品和未知不得冒充缺席。
17. 离线通过不能代替在线文学实验。
18. 真实玩家分支、长轨迹和文学收益都还没在这个头上验证。
19. `e4e8c398d06d06ca45f2b7d05732308260a08af1`，PR #137 仍 OPEN。
20. L4c 在这套状态引擎上加人物和导演。N3 继续使用投影和事务边界。

## L4c、L4c.2、L4c.3

三份头要分开读。

- L4c `7e44e3f7`：`L4C-LITERARY-METHODS.md`、`L4C-DIRECTOR.md`、`L4C-CHARACTERS.md`、`L4C-ENGINE-MAPPING.md`、`L4C-REPORT.md`，以及 `works/` 五篇。
- L4c.2 `53a6e310`：`L4C2-*.md` 与 `works-original/`、`works-reconstructed/`。
- L4c.3 `164b6480`：`L4C3-SYSTEM-DESIGN.md`、`L4C3-INHERITANCE-LEDGER.md`、`L4C3-VALIDATION.md`。源码出现 `literary-director.ts`、`l4c2-director-enhancements.ts`、`l4c3-literary-system.ts`、`l4c3-audit.ts`。

1. 从原创和编辑反推场型、视角和人物利益，再映射到引擎。
2. 导演识别机会并可以决定少写。人物有独立议程。叙述分层处理不可靠陈述。
3. 导演、记忆、审计和 L4c.3 文学系统文件。原型测试不等于生产。
4. 上列三个提交。融合关系以 `L4C3-INHERITANCE-LEDGER.md` 为准。
5. 状态投影之后，导演和人物材料进入提示，软审计不改权威。
6. `L4C-ENGINE-MAPPING.md` 对文件。Pro 仍需自己核对函数是否在 N3-H 头上仍被调用。
7. 七核、五账和幕间写在 `L4C-CHARACTERS.md`。L4e README 明确：未接成的完整人物内核不能当成已实现。
8. 动态开放信号和义务召回进入 L4c.3 设计。静态前史不等于多轮记忆。
9. `literary-director.ts` 从这一线开始。N2 后来打开的是这条已有导演，不是另一套。
10. 陈述、信念、传闻和客观事实在设计上分开。实现范围以验证报告为准。
11. 仍是引擎写作加诊断。没有 N3 的产品事务。
12. 原型测试。L4c 报告自评非采用。
13. 五篇作品和编辑记录是公开研究材料。它们不是 L4e.1 的 18 格。
14. 到 17. 多元审美、具体场景和人物利益是后续要选择性保留的方法。固定回收节奏和全场景同一指令是明确不继承的失败模式。
18. 真实长局、幕间真正改写世界、作者原型的生产能力都未验证。
19. 三个 SHA 见上。没有把这三支合并进 `main`。
20. L4d 在其后加语义审计。L4e 的 N2 臂打开导演、预算 24 的召回和只诊断的软审计。

## L4d 各轮

文档集中在 `e2fa168c` 的 `docs/research/jx-narrative-l4d/`。轮次不能混用：预注册、D2、D3、D5、D6、D7-R1、D7-R2 各有自己的 handoff。R2 根因是 `L4D7-R2-ROOT-CAUSE.md`。退出数字的离线复算写在 L4e README，因为复算发生在 L4e 提交里，原始响应仍留在私有存档。

1. 用事后语义提取和确定性比较检查正文是否违背权威命题。
2. 命题、事件 ID、hard/soft/unknown，以及独立评阅。
3. `semantic.ts`、`r2-semantic.ts`，加上既有 `validate.ts`。
4. 分支 `narrative/jx-narrative-l4d`。
5. 生成之后再提取命题并比较。比较器不写世界。
6. `L4D7-R1-AUDITOR-CONTRACT.md`、`L4D7-R2-TECHNICAL-ROUTES.md`。
7. 不新增人物内核。审计会误伤合法的不可靠叙述。
8. 不替代叙事记忆。
9. 审计不是导演。
10. 这一线的核心贡献是权威命题和证据保全。
11. R2 请求记录为 DeepSeek JSON 模式、2048 输出、温度 0.1。见 L4e README 的复算表，不要和文学生成协议混用。
12. 历史运行器与账本。L4e 明确旧付费门禁保持原样，没有被 L4e 替换。
13. R1 与 R2 的覆盖、precision、recall、hardFPR 以原报告和 L4e README 的复算表为准。两轮不能相加。
14. 到 16. 能留下可证明的命题方法。漏抽、绑定错误、支付方向、空推理占满输出、hardFPR 0.60 都是已观察缺陷。
17. B/C `NOT_ADOPTED`。A 仍是未做真实竞争的工程候选。恢复默认全篇在线 Auditor 或自动重写被后续阶段拒绝。
18. 小样本不能推出新审计器已经安全。
19. `e2fa168ccdd39bae79c7e6b23200bdef18b24e29`，PR #142 仍 OPEN。留出登记在 `holdout/`，只应读登记簿，不读封存题面。
20. N3 不把 B/C Auditor 带回默认路径。命题与事件 ID 的教训留在结算白名单里。

## L4e.1、N0、N1、N2

这三臂只有一个源码头：`920d6d1d`。`experiment/l4e.ts` 写着 `ARMS = ['N0', 'N1', 'N2']`。阶段说明在 `L4E1-PHASE-AMENDMENT.md` 和 L4e README 的七层对照表。统计见 [L4E1-PILOT-SUMMARY.md](L4E1-PILOT-SUMMARY.md)。

1. 把文学质量和事实安全拆开检验。先导 18 格只描述流程，不做采用。
2. 同一冻结题上比较产品适配器、状态引擎、状态引擎加文学模块。
3. N0 走产品 `story` 适配。N1/N2 走 `NarrativeEngine.write`。N2 额外 `director: true`、`memoryRecall.budget: 24`、`literaryAudit: true`。
4. `experiment/l4e.ts`、`l4e-pilot.ts`、`l4e-review.ts`。
5. 冻结回执进入对应臂，一次生成，不提交世界，不把别的臂的输出喂回来。
6. 单元格 ID 是 `task|slot|arm`。输出上限 2048。
7. N0 不注入引擎 `prior`。N1/N2 使用同一冻结前史。这不是多轮人物演化。
8. 只有 N2 做预算召回。预算 24，mandatory 保留。单场前史不是长期记忆证明。
9. 只有 N2 打开既有导演。先导六份 N2 记录的 `directorBeat` 都是 `vitality`，见先导摘要。
10. N0 重放授权 `context`。N1/N2 用 `projectForNarrator`。隐藏标签不得进生成端。
11. N0 是单篇正文。N1/N2 要 `<prose>` 与 `<trace>`，并做结构检查。软审计不改稿。
12. 先导 CLI 只在本地准入后使用。该头写明没有远端 CI，也没有生产采用。
13. 3 题 × 2 模型 × 3 臂。揭盲汇总在先导摘要。原私有包不上传。
14. 到 16. 数字和“不能归因到单个模块”的限制以先导摘要和阶段修订为准。N0 是薄的产品首稿适配器，不是完整生产回放。
17. 18 格不能决定探索或确认。空稿和传输失败不补跑。
18. L4e.2 的 144 格和 L4e.3 的 672 格都未执行，题库也未读取。
19. `920d6d1d50d563fa4327cc8192690432841259b6`。
20. N3 继承产品回执绑定和“一次生成”的纪律，另起事务、卷宗和策略开关。N3 不恢复模型重复权威 trace。

## N3

头 `6ca42ab4`。说明在 `docs/research/jx-narrative-n3/` 的 README、`acceptance.md`、`closeout.md`、`admission.md`。此头还没有 `transport.ts` 和 `hardened.md`。

1. 在签名的 P1 回合上做隔离叙事内核，并把可靠性、卷宗和离线 G1 预检收口。
2. 权威回执、白名单事实、场景编译、异步发布和分层记忆放进同一事务边界。
3. `n3/` 下的 `brief.ts`、`draft.ts`、`settlement.ts`、`repository.ts`、`runtime.ts`、`provider-wire.ts`、`g1-plan.ts`。
4. 见 [N3-N3H-SOURCE-MAPPING.md](N3-N3H-SOURCE-MAPPING.md)。读此头时不要把 N3-H 才有的传输文件算进去。
5. P1 提交成功后写不可变场景快照，再排队生成。失败保留规则反馈。
6. `packages/contracts/src/narrative-n3.ts` 的当时版本。
7. 场景编译已有人物视图的雏形。加固前的文学限制记在 Kimi 专项里。
8. K0–K3 的分层和上限写在 N3 README。原稿和供应商日志不进记忆。
9. 多轴导演由事件功能决定，艺术轴最多两支。危机优先。
10. 模型只见白名单。未知事件挂起文学交付。
11. JSON prose 与显式纯文本共用校验器。默认一次派发。
12. 只在回环地址和专用测试库启用。`JIUXIAO_NARRATIVE_N3` 默认关。
13. 原 G1 没有形成可配对样本。收口文档写明未知调用和协议失败。不恢复该实验。
14. 到 17. 工程上第一次把规则回执和叙事任务放进可回滚的产品链路。文学上没有可引用的成功盲评。日志、未知费用和恢复语义是失败来源，根因在 N3 头并未定死。
18. 序章没有多方交易、原生书信和真实分支，验收状态 `N3_BLOCKED`。
19. `6ca42ab46f62ef9acac20fef79aebf63bd0b256e`。
20. N3-H 从这枚提交继续，不另起内核。

## N1-R 与 N3-H

两者都在 `76994714`。N1-R 是 `n1rPolicy`，N3-H 是打开四项策略的 `n3Policy` 加 `directScene` 的加固参数。在线比较见 [N3H-G0-DEV-SUMMARY.md](N3H-G0-DEV-SUMMARY.md)。

1. 修传输、恢复、费用、配对和直接正文，并让文学编译能在真实产品链上跑完八格。
2. 同一权威、同一传输、同一发布。策略开关决定对照。
3. N3 的模块加上 `transport.ts`、`watch-rule.ts`、`hardened-control.mjs`、`n3h-run.mjs`。
4. 映射文档的模块表。
5. 派发、预约、发送、接收、校验、发布都在隔离库里留痕。发送后未知不重发。
6. `NarrativePolicy`、`DraftProtocol`、`NarrativeArtifact`。
7. N3-H 额外给人物压力和有因果的回声。N1-R 关掉。开发期自主只覆盖渡口值班。
8. 两路共享 K0–K3 存储。N1-R 不用增强召回。K3 不能升格为可见事实。
9. N3-H 打开导演。N1-R 关闭。空机会表仍可能写出菜单，这是裁决里的缺陷，不是未实现的声明。
10. 同一份结算白名单。时间、观察者和历史有效期仍是裁决点名的缺口。
11. 直接正文协议保留。锚点只允许显式来源。2B 出现锚点与自由台词重复。
12. `Play-N3.ps1` 可在模拟供应商下切 `simulated-n3h`、`simulated-n1r` 和 `off`。真实 G0 需要单独签名和预算，索引不是授权。
13. G0-DEV：8 次真实首稿发布，4 对，0 次重试拒稿。冻结裁决原文已归档。
14. 到 16. 交付均分和十维差以 G0 摘要的原数组为准。已点名的缺陷是共享引语、工钱与趟次、时间外观、历史淹没当前行动、内部术语和空机会菜单。
17. 原 G1 终止。在线故障注入没有在 G0 里真实触发。N3-H 对历史 N2 没有同条件证明。
18. 长轨迹、书信、多方交易、非根分支、生产默认开启都未验证。
19. `76994714fedaaea683fc3ee64c0cb87ad6293983`。其父工程提交是 `3563a9d28d19c8ec45baf85839bdbe9cf9262ea8`。
20. 这是目前最后一条可运行文学链。Omega 尚未开始。下一份实施任务书必须由 Pro 另写，不能把 ChatGPT 参考稿或本索引当成那份任务书。
