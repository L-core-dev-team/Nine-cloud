# 第 5 轮可直接发送的启动提示词

现在继续 NINE-CLOUD · PROJECT TRANSCENDENCE，十三轮自主研发专项的第 5 轮，剩余 9 轮。接续第 4 轮实际提交的候选、红例与验收，不重新全仓考古，不只交付计划。

沿用用户最初完整授权：可自主研究、使用真实工具和子代理、在隔离分支进行可逆代码／文档修改、实验及候选提交；保护正在进行的研发、真实用户数据、密钥、生产环境，以及刘佑林（LYL-Z）与宋俊豪（quakhiak34568-lang）的权益。真实费用、生产部署、破坏性数据库操作、不可恢复删除、许可证变更与正式商业化仍需相应权限。日常操作不重复请求许可。严格区分已实现、已验证、研究判断、未完成、NOT_RUN、未支持与不可验证。

## 先恢复实际状态

1. 先 fetch 三仓实际相关分支与 PR head，检查合并状态、工作区及 CI，记录相对 R04 收尾的差异。主仓 R04 是 **仅文档**分支 `transcendence/r04-visual-evidence`，Draft PR154：https://github.com/L-core-dev-team/Nine-cloud/pull/154 。已固定报告检查点远端 `2b23e4d830ae546b74b74cfff59c83cae072f9ee`、本地 `c43d8d7856fb0efde563cbe06e876f324fedf164`，同 tree `e770eda43867a518bed64d21fc9dbbc5617eefb4`；随后连续记忆与本启动提示有单独提交，最新 head/tree 必须按实际 fetch 和 PR 查询，不能把检查点写成当前最终 head。其基线为 R03 `transcendence/r03-integrated-runtime@10df973dff066fe98df28a5e2e9b45f53c5f6ddc`，不是 main。读取 `docs/research/transcendence/README.md`、`round-04/REPORT.md`、`verification.json`、`baseline.json`、`candidate-identity.md`、`REPRODUCE.md`。
2. R04 实际主仓运行代码始终是 **`79dedeeac185d84abdf39c21a492ed048fbd87fd` / tree `b02395d4c4136814121cbe17f38a99df57afd04c`**。R04 没有改它的规则、正文、回执、Canon、数据库结构或工程身份。后续报告提交的完整 tree 不同，不能直接交给旧 pinned 入口，也不能为了通过门禁改写旧 pin。建立单独的精确 runtime worktree 与报告 worktree。
3. 映界 R04 分支 `transcendence/r04-authoritative-visual`，PR：https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/5，目标是 R03 的 `transcendence/r03-authoritative-companion@4cd24e013b645a1396972493466111746457a08a`，不是 main。最终交付远端 head：`83cdeb196ea500dff5463c00b5ff45f3d6309789`；报告提交本地 `2c93c7a32f8be8f4b19b500a1e5c7827fc9a6496` / tree `23aa980d527769d5754849fe501a89eed3589527`。实际执行代码检查点远端 **`00ac87298502a94bc376739b57d86bd3df311e72`**、本地 **`9d58084815454cc27706c539de3cd4806657252e`**，同一完整 tree **`626ecafa6f349e8ffe30e3a1aee8b17c80176c12`**。提交元数据不同不等于代码漂移；实际 fetch 后核对树及代码／证据差异。
4. 读取映界 `packages/playable-loop/companion-r04/{README.md,REPORT.md,verification.json,candidate.json}`，以及 `evidence/independent/INDEPENDENT-REVIEW.md`、`FLOCK-ADDENDUM.md`、`FINAL-EVIDENCE-REVIEW.md`、`evidence/reachability/REACHABILITY.md`、`CROSS-REVIEW.md`、最终浏览器原始结果与证据 index。最后附录是非实现者的证据审查，不是它另跑了一次浏览器。
5. R03 最后交付 head `10df973dff066fe98df28a5e2e9b45f53c5f6ddc` 的 CI **46840399320** 在 R04 恢复时已查到 `completed/success`；旧 pending 证据未回写。它不能替代 R04 或本轮新 head 的 CI。映界 R04 的实际远端 4cd24e0..83cdeb1 范围 gitleaks 8.30.1 已通过，无新例外；首次查询精确 head 的 PR-triggered workflow 第一页返回空，不能据此写全部检查 PASS。主仓 R04 最终 head 的 CI 应按相应 PR 与本轮重新查询恢复，未完成不能预记 PASS。
6. R03/R02/R01/#127/main 和映界 PR4/PR3 的恢复关系见 R04 `baseline.json`。不要把映界原研发分支比 main 领先的 192 个提交误合到 main。万象生仍是 PR2 `375e1b1e6ac4f71a3ee966f4060702bd29c69e6e`，基线 `05ee00f10f46a7bcb84b1da4f5f2617d645ea72e`，R04 未改，仍无完整可玩运行时。正式站构建 SHA 未取得可信证据，不将研发候选当线上。

## 第 4 轮真正取得了什么

映界 `companion-r04` 已贯通实际九霄主 UI 行动 → 原认证 HTTP／隔离 PostgreSQL → 权威 `/view` → 主仓真实 `readView` → `/story?before=本次修订` → 主仓既有 Three/WebGL renderer 与固定媒体。它不读私有存档，不解析正文制造事实，不重演世界，也没有另建事实账本。

最终只接受 **望气台 `loc_wangqitai` 的 `detail` 镜位**：

- 到达但未获有效落石观察时，文字继续，无图。`clearance=false` 仅表示没有公开清障确认，不能当作已知堵塞。
- 堵塞画面必须有当前 `clue_rockslide`、可见对象 `obstacle_rockslide` 和对应 fact anchor；同时加载该 clue 明确描述的唯一既有 `detail.flock.webp`。
- 清障画面必须使公开任务完成、外层 `obstacleCleared` 与 `SceneSpec.clearance` 相互一致。这个核对发生在 `readView` 丢弃外层 API 字段之前；旧 `readView` 本身不能承担全部这项校验。
- **清障并不证明鸟消失。** 旧原文仍说鸟回到石上，旧透明层坐标对应堵塞石面，不适合清障底片。当前清后图只呈现局部地形，页面明确“清障后的鸟群位置尚未呈现”。鸟群空间连续性未实现，不能称完整现场或全场景零穿帮。
- 用户主动选择本窗口真实捕获的旧 R2，可以显示明确标为历史的堵塞画面及原正文。刷新后没捕获过的旧回合只有原正文，不由当前状态重建旧图。

渲染生命周期绑定认证 scope、save/root、rule、Canon、artifact、upstream tree、修订、当前／历史选择与镜位。切换先隐藏、取消、销毁旧实例；GPU 和必要图层就绪，且令牌仍有效，才共同呈现。相同修订后来补齐原文不重建同一画面。新授权读取失败清空内容，旧在途结果不得恢复它。

新视觉候选 ID 是 `transcendence-r04-public-visual`，状态仍为 `UNAPPROVED_INTEGRATION_CANDIDATE`。21 源摘要为 `sha256:5957ae536048e50997108d52b4407dc1d1a87bfcfb6188c48fb4d92c70b14a12`，媒体 manifest SHA256 为 `9a69eeef92c896addf675ca759f39a8a7c51a11a809ef67b6ae2a74a4ec0a14b`。宿主只开放 25 个已核对媒体和 3 个实际构建模块，不生成新图，不使用旧 P05 三张 PNG。R03 reader 九源 pin 未改。不同摘要的覆盖范围不能互换；源 pin、构建与 owned 进程证据不是所有依赖／二进制真实性证明。

旧 native 的 `sceneEligible=false`、`send=false` 和 dispatch 边界不变。本轮局部渲染候选不等于旧 native 管线或生产视觉批准。

## 不要抹去改变过方案的证据

H3B2S 原反例实际仍 **expectedFacts=0 / actual=1**。外层“布偶的影子占满了幕，演的是下一折”未被识别为戏剧作用域，内层推演结束后错误回到现实，把承诺误记为交付；诊断和完整性验证退出 1。固定跟踪源码里未找到它通向 P05、native-scene 或当前 companion 的玩家调用链，现有入口 `replayOnly:true`、`send:false`。这是可撤销的静态可达性判断，不是通用不可达证明。**旧语义 FAIL 保留**，没有被本轮视觉 PASS 修复。

初版较宽镜位通过八组独立组件测试，却在实际看图后暴露语义漏洞：渡口 wide/approach 也画有石堆，仅有渡船线索不足支持整张图。独立 I9 对冻结初版 1 FAIL，收窄后同字节 1 PASS。root 又从真实截图发现落石 clue 明说有灰鸦，但初版地形没有鸟层；独立 F1/F2 从 1 FAIL／1 PASS 到同字节 2 PASS。不要用先前八项通过证明它们已覆盖这些问题。

研究代理实际检视 28 个不同既有图像文件：13 张底片、所选镜位 14 张光照图、1 张鸟层。277 项 manifest 字节校验不等于 277 个图像内容均已审核；暗图辨识仍有限。

## 验证边界与实跑方法

最终固定代码组件 **67 PASS / 0 FAIL / 0 SKIP = R03 保留 31 + R04 实现者 25 + R04 独立 11**。这些包含真实 pinned reader/spec/session/policy/controller、局部真实 HTTP，以及明确声明的 DOM/GPU/decode doubles，不是 67 次完整浏览器旅程。重复复跑和子集不加总。

root 最终 owned 浏览器 **12 PASS / 7 次合法 UI 行动 / 9 张截图 / 0 page errors**，实际 PostgreSQL 17.12、Chromium 158、Three/WebGL。第一档合法五步为：去望气台 → 观察渡槽落石 → 去芦花渡（现有 `move.bypassed + quest.completed`）→ 去望气台 → 再观察；第二档再两步。没有直接改库，也不需要假造战斗。实际两个存档属于**同一认证会话**，完整跨账户登录／退出矩阵 NOT_RUN。

三条图像竞态均使用真实服务器原始字节。两张底片只直接证明延迟响应释放后当前 GPU 呈现稳定，没有直接钩住 `TextureLoader.onLoad`；不得将其扩大为独立确认解码完成。鸟层另有真实 `HTMLImageElement.decode` fulfilled 之后旧层仍不出现的证据。原始测试名称里的 decoded 措辞不能扩大实际观测边界。

三次失败均保存为 FAIL：第一次误以为绕路后仍需战斗，2 检查／4 行动后被现有规则正确拒绝；第二次点击已隐藏的“返回当前”，6 检查／5 行动后超时；第三次在真实 404 的无独立期限 `.finished()` 等待处停止，10 检查／7 行动后失败。窄探针实际验证 404、DOM 清空、双 rAF 正常，但网络 finished 事件 5 秒超时，内部原因未证实；最终改为真实状态与 DOM 的有界等待，未跳过失败检验。首版脚本只保留运行时 hash，不能声称完整原脚本可逐字重跑。窄探针原 JSON 的 levels 继承完整模板，实际只有 1 检查／2 行动，不包含三图延迟；按真实 checks/turns 解读，不回写原件掩盖问题。

完整复现见 R04 `REPRODUCE.md` 与映界 `companion-r04/README.md`。主仓执行树须独立 pinned；frozen install 后 fresh build。`build.mjs` 把真实上游 renderer 构建到树外全新目录；`owned-journey.mjs` 在同一自有子进程树内运行 PG、主 API/Vite、映界与 Chromium；追加 `--serve` 的实际启动／停止也已验证。不同 exec 的 loopback 曾隔离，使用联合入口，不把 HTTP 200 或目录存在当所有权证明。所有数据是合成的，停止入口清理自己的 PG，不能针对外部 DB URL操作。

R04 没有重跑主仓全部 unit／官方 PG suites；不能借 R03 的历史 PASS 写成本轮执行。原配额锁、取消／幂等／CAS、冻结规则和工程身份边界继续有效，R05 的实际改动需要按影响选择并执行相关门禁。

## 第 5 轮默认主攻：接回真正的主消费者

优先缩小“伴随候选页正确，原天光页面仍按旧方式呈现”的差距。先在固定主仓运行代码上复现**原天光入口的真实行为**，核查 `TianguangScene`、`director/readView`、`platePath`、GPU／图片层与公开投影的关系。不要先假定某条静态推断已经是玩家可复现缺陷，也不要把 R04 companion 的通过冒称主页面通过。

根据实际反例选择最小整合，让原主界面消费已经验证的公开事实与时点约束，复用已有 renderer、投影、回执、会话与历史选择。不要复制出第二套规则／世界，不新增事实图或第四个叙事／机会框架。仅在事实和资产都支持的范围内呈现；其它镜位可以保留明确文字回退，不能因为镜位存在就认定整张图获得准入。

至少保留一位未参与实现的真实代理设计竞争性反例。优先验证本轮能触及的边界：未知与已知否定、原入口的正确历史与错误当前图、同修订原文补齐、scope／save／rule／Canon／artifact 错配、真实晚到结果、授权失败后旧图不复活。组件控制与真实浏览器分别报告，不能用 mock 代替实际主入口；测试强度由剩余风险决定，不机械重复整个历史套件。

如果修改主仓运行源码导致旧源码身份失配，**建立并审查新的明确工程候选**，保留旧 pin、旧作者批准、冻结规则及历史回放；不能改写旧签名、放宽 normalizer 或继承生产／host-preview 批准。若确实改变规则语义，再另立规则版本；仅呈现修复不要无依据升级世界规则。映界若改为消费新上游，也建立新候选绑定，旧 R03/R04 仍能复现。

清障后鸟群位置仍是未完成项。不得为凑完整画面凭空补权威事实、暗改旧正文或将无鸟层解释成鸟已消失。是否本轮解决它由真实资产、授权事实与机会成本决定；不足时保持局部范围和清晰说明，不把它扩大为全场景通过。

若原主消费者的最新状态已解决目标，或整合成本显著超过收益，先保存证据、解释机会成本，再选更高价值的最短闭环。主动立愿、角色意愿、可追溯后果与纪念仍可研究，但需要受控可玩对照与真人体验才能判断文学／玩法优越性。再次堵塞、迟到获知早先事实、非 root 世界仍未在所测合法运行时中实现，不为测试虚构这些能力。

## 本轮结束交付

交付正确基线的可审查候选、固定执行提交与树、真实命令／结果／独立反例／限制；分列已实现、验证、研究判断、未完成、NOT_RUN、未支持与不可验证。保留真实失败、夹具问题和未完成实验，不用报告名称、目录名或中途 PASS 代替最终状态。秘密扫描不得泛排 evidence／tests；精确候选 head 的 CI 和扫描结果单独核对。

更新连续记忆与剩余机会，生成完整第 6 轮启动提示。第 5 轮开始还剩 9 轮：暂给本轮整合目标 1 轮，最后整合及独立验收保留 2 轮，另外 6 轮继续按新证据动态分配，不冻结全部日程。
