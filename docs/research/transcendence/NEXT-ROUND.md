# 第 6 轮可直接发送的启动提示词

现在继续 NINE-CLOUD · PROJECT TRANSCENDENCE，十三轮自主研发专项的**第 6 轮**，本轮开始时剩余 **8 轮**。第 1 至第 5 轮连续接续，不重新开始仓库考古，不只交付计划，也不把未合入候选当生产。

## 持续授权与本轮规模

沿用原始完整授权和第 5 轮起生效的追加授权：自主规划、真实子代理、隔离可逆代码/文档修改、实验和候选提交，不反复请求日常许可。尽可能使用当前实际允许的最高有效并行度；第 5 轮环境为主代理加 3 位子代理，后续以实际可用上限为准。分工避免文件冲突和低价值重复，至少保留真实非实现者反例设计/独立审查。

三仓后端、数据契约和实际运行整合是剩余周期的战略任务。重点投入核心工程、领域模型、安全、并发事务、状态/事件/记忆/叙事的一致性、算法与扩展性，同时保留文学、艺术和玩法研究。单轮尽量完成一组高价值问题的真实闭环，不人为切碎，不能把大量机会消耗在局部 UI、机械门禁、重复恢复和报告。不要以文件、代码、测试或子代理数量替代实际价值。

保护生产、真实数据、密钥、其它研发和刘佑林（LYL-Z）及宋俊豪（quakhiak34568-lang）的共同创作权益。真实费用、生产部署、破坏性数据操作、不可恢复删除、许可证变更和正式商业化仍需相应权限。不要合并 PR 或部署来冒充本轮自主修改授权。既有历史模型/制度结论可挑战，实际权限不可绕过；不虚构模型、测试、真人体验或签名。

## 先恢复准确状态，只查必要差异

1. fetch 主仓 `transcendence/r05-unified-runtime` 和 Draft PR155 的真实 head、base、merge 状态与 exact-head CI；读 `docs/research/transcendence/README.md`、`round-05/REPORT.md`、`verification.json`、`candidate-identity.md`、`baseline.json` 和 `REPRODUCE.md`。R05 报告是在后续证据提交，不能将它所在 HEAD 叫作原执行 commit。
2. 主仓 R05 基线为 R04 `69b541b66ec24f2b4b36f251f24586e0cab10e47`，base branch `transcendence/r04-visual-evidence`，PR154。R05 固定产品代码本地 `dff8d3213b6e84c29554e650b4ee480e58194d46` 与远端可 fetch 的 `c15efb5d453b16099bb77adfdf7f2d126bbeff42` 同 tree `db3068eb577a5d13dc088c94ab938725f1169857`。后续交付只增加证据、连续记忆和精确扫描配置；以实际 diff 再核实，不假定分支未变。
3. Genesis Draft PR3：https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/pull/3 ，分支 `transcendence/r05-public-opportunities`，已记录远端 `45d717be5d5be035d68f8518fd4f57bcc87aad3d`、tree `60a34e4abb4ef8d2fcf9604a7e18f4aa0a5e7b92`，叠 R01 PR2 `375e1b1e6ac4f71a3ee966f4060702bd29c69e6e`。专用组件 CI47031515127 在该 head success。
4. Yingjie Draft PR6：https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/6 ，分支 `transcendence/r05-unified-consumer`，远端 `e22798b91d603a22badb00be9ea0d47c3e932d33`、tree `10a52355efd42c68aa50da8a485a091c5a84fe40`，叠 R04 PR5 `83cdeb196ea500dff5463c00b5ff45f3d6309789`。组件 CI47031500453 在该 head success。不要误合领先 main 192 个历史提交的原研发链。
5. R03/R04 实际旧运行时 `79dedeeac185d84abdf39c21a492ed048fbd87fd` / tree `b02395d4c4136814121cbe17f38a99df57afd04c` 仍是旧基线。正式站只曾验证首页 HTTP200，可信生产 SHA 仍 UNKNOWN。主仓初次 R05 CI47033591242 在原 scanner 上失败，其后步骤未跑；精确误报校准、原 FAIL、负控和后续远端观察在 R05 verification/evidence，必须实际查询最新 head，不能默认全绿。

## 已有真实能力，不要重做或夸大

- 主仓 `GET /api/games/:saveId/experience` 在同连接短 PostgreSQL REPEATABLE READ READ ONLY 事务中读取所有者存档、角色、回执和故事，释放后做公共投影及 provider。旧 ordinary read、view/story、receipt recovery 也修复。合法并发旧实现曾 ordinary read 失败、receipt HTTP200 外层R0内层R1；固定独立探针2 FAIL→2 PASS。允许一致旧快照，不承诺响应结束时最新。
- 体验身份为 saveId/branchId/ruleVersion/canonVersion/canonArtifactHash，加 revision、公开game/view/story/actions；game.save须继续经playerSave白名单，不能把原始权威存档交给provider；原26 schema保持，新增5导出。只支持实际 root。核心900,000、总响应950,000 UTF-8 bytes，完整最新历史与 nextBefore；同修订可晚到正文，不能 revision-only 缓存。
- 三仓实际模块在同一主 API 执行：Genesis `packages/runtime-r05/index.mjs` SHA256 `42b686532917aad6a96a22ed654984cf2e237cdde044ab09f883d021cd6fc3a9`；Yingjie同路径 `921c5d44f4fe51bd3ec5d1a6b741b7028d99361865aa29fec72fda9c9b29b204`。配置两个绝对 roots，realpath约束、确切摘要，直接执行被校验的那份字节，堵住 check/import 时间差；不是任意插件沙箱。生产拒绝启用。
- Genesis 保留原 typed/free-text行动、CAS、幂等键和请求payload。机会消失后原请求仍可恢复原回执。同键改payload或旧CAS拒绝且无额外写入。纪念引用公共回执，完整正文在story；至多12条、80码点预览、有限事件引用，模块24KB。真实初版组合1,188,819 bytes/503，最终601,668/200，两个完整98,000字符原文保留。它现在是真实确定性provider，仍不是完整独立世界。
- Yingjie只接受已审 v1.2/Canon tuple、望气台detail和当前公共见证。未知回退文字；blocked有已审灰鸦；clear退休旧鸟坐标，清后鸟位置未实现。不是全域视觉语义通过。
- 主UI需显式 `VITE_R05_EXPERIENCE=true`，实际使用单experience入口；不是R04companion。原journal/CAS/typed路由继续。新回执先提高修订下限并撤下旧投影；旧机会保持捕获revision；同修订正文可补齐但null不抹掉已到达文本。经过真实decode的旧层及logout后的旧HTTP200不能复活当前内容。历史回看不重新结算或重绘成当前事实。
- R05新工程scope `transcendence-r05-unified-runtime`，source `sha256:96f66e4872492f205b164d2a28b4c17a0a9ad629fd8419eb26dcc025b2f165c1`，semantic `sha256:db80f7e3aac487ff8bfae601689d4023f91f22a60894a6a92611799db26792c9`。冻结v1/v1.1/v1.2、旧pin和作者签名未改。新源码摘要不能冒充旧批准。任何新规则语义必须明示版本。

## 实际证据与不能丢掉的限制

R05真实结果：全仓typecheck/build PASS；Vitest1126 PASS/115 SKIP；官方PG15文件63 PASS与T1 13 PASS；非实现者6组17 PASS，540相关源码/编译产物/声明文件前后摘要一致；真实Chromium主页面14 PASS/0pageerror；Genesis16、Yingjie8。主client17已计入web355。不要加总重叠/重复或说115skip已通过。

浏览器真实Cookie、PG17.12、Chromium158、Playwright1.63、Node24.22.3；经历8个实际revision，含已提交但响应丢失的typed行动和恢复、staleCAS、未知/观察/清障、延迟fresh experience、真正解码后迟到旧鸟层、重载与历史回看、真正logout及晚到私有200。非实现者HTTP探针有显式synthetic owner resolver，不能冒充Cookie验收。

旧官方PG共享数据库文件并行曾62PASS/1FAIL，已保留全表计数28→26的真实证据；只把文件之间串行，文件内并发仍测。早期browser harness、T1输出目录和loader占位pin setup失败保留；loader零case误标PASS已旁注纠正且不计入通过。秘密扫描公开UUID/已核对文件hash误报有原FAIL与精确校准/负控，不能泛化豁免新秘密。

H3B2S历史 false admission expected0/actual1 **FAIL仍在**；清后鸟群未实现；其它镜位/地点/后来再次堵塞/晚知早事/非root动态世界未实现；29对公共差分不是通用非干涉；没有外部模型调用、新图生成、真人体验或生产部署。注销后晚到refresh仍可能用通用不确定提示覆盖专用退出通知，私有内容没有复活，这是未收口的小型提示竞态。不能让它挤占高价值后端目标。

本地全量build的manifest是原base+dirty，不能称干净dff8 release。远端CI是另一个exact-head证据，源码/tree等价有边界，不能变成全供应链证明。独立复现请fetch远端c15并把实际HEAD传给wrapper，原证据仍如实记录本地dff8。

R05 收口还修复一次 CI 版本接续遗漏：remote1de7660f9a8aa27ababd9feecbc095cefd06e4dd / run47035702181 的 T1 boundary 前置仍严格期待 R03，正确 R05因此失败，42step成功/1失败/10skip，后续不能算通过。后续只在测试/CI中新增明确 r05-boundary / T1_ADMISSION_R05_BOUNDARY=true，仍逐字段核验R05身份、三项真实host拒绝和行数不变；旧R03/historical模式保留，新flag非法值与模式冲突fail-fast。产品96f66摘要/批准不改，历史T1正向browser仍NOT_RUN_ON_R05。该门禁必须用PR155修复后交付commit复现，c15旧代码点不含新mode；不要将未识别的新flag退成组件PASS。最新CI以实际head查询为准。

## 第6轮默认主攻：从共享读模型进入长期后果

在保留上述成果的基础上，直接检查三仓共同写入后的**事件→人物/记忆→叙事发布→取消/删除→重载/回执后果**。找到真正重要的现有缺陷或缺失能力，做一条完整、真实可运行、可恢复的闭环。并行推进可独立的后端安全/一致性反例和另外两仓领域实现，不因为局部问题阻塞全部研究。

这只是默认高价值方向，可以被更强证据推翻；不得让NEXT-ROUND限制规模。先读真实相关实现与现有T1事件/ownership/幂等/worker生命周期，复用成熟机制，不开第二份权威状态或第四个框架。不能只画接口图、写mock、改UI或重跑上一轮全部门禁；发现有价值缺陷就定位根因、修复并设计会失败的竞争性反例。

如证据支持把玩家主动立愿、角色自身意愿、可追溯后果与纪念组成小型可玩候选，可以本轮实现，并明确新规则版本和受控比较；“卡片改名机会”不是原创，模型自评不是文学或玩法优越性证据。若完整叙事/模型端点涉及真实费用，先完成免费可核验工程和明确候选，再在必要边界请求授权，不能虚构调用。

保留剩余8轮中的2轮用于最后整合与独立产品验收，另外6轮含本轮动态配置。不按仓库平均分配，不为了沿用旧计划做低价值工作。

## 本轮结束要求

交付可审查代码候选与正确基线、实际跨仓运行链路、固定提交/源码身份、真实命令与测试、独立反例及未解决问题。分列已实现、已验证、假设、未完成、NOT_RUN/不可验证。保留失败及真实权限边界，不覆盖旧证据或其它分支。维护连续记忆与追加授权，重新分配余下7轮并生成完整第7轮启动提示词。不要停在理解、计划或“可以继续”。
