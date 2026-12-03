# 第 5 轮：三仓进入同一真实运行链路

用户日期：2026-12-02，America/Los_Angeles。原始机器证据为 UTC。状态：**已实现并验证的非生产工程候选；未合并、未部署。** 本轮完成后，十三轮专项剩余 **8 轮**。

## 结果与价值判断

本轮把 Nine-cloud、万象生和映界的实际代码接入同一主 API 和主页面。主仓仍是身份、权限、世界状态、事件、存档、事务和回执的唯一权威；万象生从授权后的公共体验生成可执行机会与回执纪念；映界从同一公共体验生成有条件准入的视觉计划。真实 PostgreSQL、Cookie 会话、HTTP、既有行动提交和 Chromium 渲染共同完成了闭环，没有另建模拟世界服务。

第 4 轮的局部伴随视觉候选为本轮提供了基础，但本轮的主要价值是修复并发读取及跨仓一致性。独立调度真实复现了旧普通读取在并发提交时失败、旧回执接口在 HTTP 200 中混合两个修订的问题。新提供器曾把正文复制成纪念，使合法大正文的组合响应超过限额；该反例也在本轮修复。主页面现在可以在新状态仍未返回时，根据已接受回执撤下旧画面，防止迟到读取、已解码旧图层及撤销后的私人响应重新进入当前界面。

用户从第 5 轮起追加的授权已纳入 [连续决策](DECISIONS.md) 与下一轮入口。本轮实际使用主代理加三位子代理：后端实现、两仓提供器与客户端审查、未参与产品实现的独立反例设计者。采用当前环境允许的 4 个并发槽位，没有虚构外部模型或审查人。

机会成本是没有再开一个玩法框架、没有生成新图或提出未经体验验证的文学优越性。本轮选择先让后续玩法能够共享可靠的状态、行动与后果入口。这个基础有明确工程收益；它本身不构成玩法原创性证明。

## 一、可审查候选与真实基线

| 仓库 | 本轮基线 | 候选 PR | 实际连接职责 |
| --- | --- | --- | --- |
| Nine-cloud | R04 `69b541b66ec24f2b4b36f251f24586e0cab10e47` | [Draft #155](https://github.com/L-core-dev-team/Nine-cloud/pull/155)，叠在 #154 | 原子读取、公共体验、唯一写入与回执、主 UI 和 renderer 生命周期 |
| Genesis-of-Destiny | R01 `375e1b1e6ac4f71a3ee966f4060702bd29c69e6e` | [Draft #3](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/pull/3)，叠在 #2 | 有界机会、原行动激活、公开回执纪念 |
| Yingjie | R04 `83cdeb196ea500dff5463c00b5ff45f3d6309789` | [Draft #6](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/6)，叠在 #5 | 当前公共见证与规则身份决定局部视觉准入 |

恢复时上述起点和历史 PR 未被合并或改写。R04 主仓最终 CI `46927147579` 已恢复为 success，原先报告中的写作时状态保留。正式站可信构建 SHA 仍未知。本轮不把 #127、R03 或候选分支当成生产版本，也不把映界原来领先 main 的 192 个提交误并到 main。

主仓产品代码检查点：本地 `dff8d3213b6e84c29554e650b4ee480e58194d46`，远端同树提交 `c15efb5d453b16099bb77adfdf7f2d126bbeff42`，tree `db3068eb577a5d13dc088c94ab938725f1169857`。后续证据、交接、扫描配置及显式 R05 测试门禁适配不改变该产品源码摘要。完整身份、远端状态与例外见 [candidate-identity.md](candidate-identity.md) 和 [verification.json](verification.json)，不要用一个移动分支名替代已测对象。

## 二、修复的根因及实际行为

### 1. 一个请求内部也会混合两个合法版本

旧实现对存档、最新回执、指定回执和故事的独立查询，可以跨过同一次正常写入。独立代理的固定旧运行时探针得到两个红例：普通读取发生 `GAME_CHANGED_DURING_READ`；回执恢复 HTTP 200 的外层仍为修订 0，内部回执已经是修订 1。这不是两个客户端显示不同旧数据，而是单个响应自身不一致。

现在 PostgreSQL 仓储用同一连接中的短 `REPEATABLE READ READ ONLY` 事务读取所有者存档、角色资料、最新/指定回执和故事。事务结束后才执行投影与两仓提供器，不持有数据库连接等待模型、网络或图像。旧普通读取、视图、故事和回执恢复也使用这条原子路径。固定的同一独立探针由 **2 FAIL → 2 PASS**。

这允许请求返回一致的旧修订；它不保证响应完成瞬间一定最新。客户端的修订准入负责防止旧请求覆盖已接受的新结果。设计依据和兼容性决定在 [ADR 0013](../../../adr/0013-coherent-player-experience.md)，具体红例在 [baseline-v2-atomic-read.json](evidence/independent/baseline-v2-atomic-read.json)。

### 2. 三仓共享公共体验，写入仍只经过原规则

新增 `GET /api/games/:saveId/experience`，保留旧 API。闭合核心契约携带 `schemaVersion: 1`、`saveId / branchId / ruleVersion / canonVersion / canonArtifactHash`、`revision`，以及经既有白名单 `playerSave` 派生的公开 game、view、story 和已授权 actions；不把原始服务端存档交给提供器。新端点要求能在同连接读取故事；无法提供该保证时明确拒绝，不用分开读取拼出貌似原子的响应。

万象生机会保留原 action ID、完整文本、公共 actor 与 typed intent。收取物品、任务和返回地点等原 typed 行动继续走 `/api/turns`，其它原文字行动走 `/api/games/:saveId/turns`；没有新增未经规则支持的文字别名。激活时捕获 revision、原请求和幂等键，断网重试直接重放原请求，即使机会已从当前列表消失。真实跨仓测试覆盖重复返回原回执、同键改文本/数量被拒、旧 CAS 被拒且无额外写入。

纪念来自已提交的公共回执与事件引用，点击只回看历史。万象生没有新的奖励账本、世界数据库或账户体系。它从设计阶段进展为实际被主后端调用的确定性模块，仍不是完整独立可玩世界。

### 3. 有界性必须在组合后成立

初版公共 schema 错把合法 `factExcerpts` 段落数组当成只能是字符串，真实内容因此 503；已兼容原有两种形状。随后独立大正文反例又暴露：核心 597,953 字节，纪念重复正文后组合到 **1,188,819 字节 / HTTP 503**。

修复后，完整原文留在 story；纪念使用最多 80 个 Unicode 码点的预览、稳定回执来源、有限事件引用及省略数量。`memoryWindow` / `opportunityWindow` 的省略数只统计本次收到的页或批次；更早历史由原 `nextBefore` 游标表示，不能当成全历史总数。最多 12 条纪念，Genesis 整体 24,000 字节，视觉 12,000 字节；核心上限 900,000，总响应上限 950,000 UTF-8 字节。过大的历史页保留完整最新条目，并提供 `nextBefore`；不截断回执或悄悄裁掉正文。

最终同一冻结反例得到 **601,668 字节 / HTTP 200**，两段各 98,000 字符、294,000 UTF-8 字节的原文均完整保留。早期中间版本的 601,624 字节不是最终 typed 提供器结果。详见 [最终大小反例](evidence/independent/final-dff8d321/budget.json)。

### 4. 当前画面必须随已接受的新事实退出

原主页面旧运行时的真实浏览器基线在移动到望气台、尚未观察时，`currentFacts=[]`、`knownFacts=[]`、没有观察锚点，却仍选择普通 approach 底片。可确认的问题是把未知归入 false 的素材分支；截图中有石、水、树，不能由此直接宣称人类必然读出“堵塞”或证明通用隐藏信息泄漏。

R05 映界提供器只接受已审的 v1.2 规则/Canon 身份与望气台 detail 镜位。未知或矛盾见证回退文字；堵塞时要求当前线索、目标与锚点一致，保留已审灰鸦层；清障时要求公开任务、障碍状态及 SceneSpec 一致，并退休旧鸟层坐标。清后鸟群位置未实现，caption 明确说明，不能把缺图解释为鸟不存在。

主 UI 用经过校验的身份、修订、镜位与层生成生命周期标识，不相信提供器随意填写的 token。接受新回执时立即提高修订下限、撤下旧投影，然后等待下一次 experience。相同修订可以补齐正文，空结果不能抹掉已到达的正文。已捕获的旧机会保持自己的 sourceRevision，不因刷新静默改成新 CAS。历史原回执和原文保持原样，回看不触发新的行动或把历史画面充作当前画面。

真实浏览器特意扣住清障后的下一次 experience：旧画面已经退出。随后释放**已经真实解码完成**的旧灰鸦层，当前 GPU 像素仍完全一致。最后注销真实会话，再实际送达先前延迟的私人 HTTP 200，页面没有复活旧私人内容。后两项分别检验 renderer 与账户生命周期，不只是比较模拟 token。

### 5. 固定依赖字节，保持工程与作者批准分离

主后端直接加载另外两仓的零依赖模块，要求两个明确绝对路径、entry 路径约束、realpath confinement 和确切 SHA-256。读取并校验的同一份字节通过 data URL 执行，避免检查文件后再从原路径导入造成时间差。公共核心先隔离复制并冻结，提供器只能追加受校验的 integrations，不能改写世界核心。

独立攻击覆盖篡改文件、带相同字节的 symlink 越界、校验后换文件、执行前副作用和下一次加载拒绝。该加载器用于受信任且已审代码，不是任意第三方插件的沙箱。

新工程身份为 `transcendence-r05-unified-runtime`，只依据本专项用户授权。旧 R03/R04 pin、冻结世界规则、历史回执和作者批准不改。历史 bundle 测试因 contracts index 的新导出而首次失败；修正后的测试明确断言实际新 bundle 不等于旧 pin，并仅验证去掉那一条精确导出后可重建旧摘要。它没有把新身份正规化为旧批准。生产环境配置 R05 提供器会拒绝；候选 UI 另需 `VITE_R05_EXPERIENCE=true`。

## 三、实际验证：按层说明，不相加制造总数

| 层级 | 本轮实际结果 | 范围与重叠 |
| --- | --- | --- |
| 全仓类型、构建 | PASS | 本地构建时 git manifest 仍标原 base + dirty；由源码摘要归属，不能称为干净 dff8 release build |
| 默认 Vitest | 1,126 PASS / 115 SKIP | world 37、contracts 19、content 27、scene 5、domain 142、web 355、API 541；跳过项未冒充通过 |
| 核心独立脚本/数据库 guard | 28 + 54；12 PASS | 无外部模型调用；guard 与后续 guard 套件有重叠 |
| 官方 PostgreSQL | 15 文件 / 63 PASS / 0 SKIP | 其中新增 experience 5；保留文件内部真实并发 |
| T1 真实 PostgreSQL | 1 文件 / 13 PASS / 0 SKIP | 含同修订晚到正文 1 新例；只在 owned fixture 安装 pending schema |
| 非实现者独立验收 | 6 组 / 17 PASS | 固定 dff8；540 源码/编译产物/声明文件前后摘要一致 |
| 三仓真实主页面 | 14 PASS / 0 页面错误 | Chromium 158.0.8127.0、真实 Cookie、PG 17.12、原行动协议、实际图层解码与 logout |
| 提供器 | Genesis 16，Yingjie 8 PASS | 零依赖组件测试；两仓远端精确 head 的专用 CI 均 success |
| 主客户端 | 17 PASS | 已包含在 web 355 中，不额外累加 |
| 其它本地发布检查 | guard 22、许可证 124 项、产物 592 文件 PASS | 7 个既有许可证审查项；产物 0 finding；不是生产批准 |

独立 17 项由原子快照 2、大小预算 1、跨仓行动/恢复 6、公共边界 2、真实三仓视觉 plan 1、模块加载 5 构成。内部 29 对私有字段差分是 schema-valid 的条件反事实，含阳性控制；不是 29 条合法玩家历史，也不是全系统非干涉证明。浏览器验收是主代理实跑，未声称独立代理另跑了浏览器。

浏览器最终达到 revision 8：6 条普通 UI 记录，另有一次为 CAS 反例执行的真实认证行动，以及一次实际提交后丢弃响应、按原 journal 恢复的 typed UI 行动。Node 24.22.3、Playwright 1.63.0；截图可见 [清障前](evidence/root/r05-browser-second/blocked-main.png)、[清障后](evidence/root/r05-browser-second/clear-main.png)、[注销后](evidence/root/r05-browser-second/session-retired.png)。

### 远端 CI 发现的版本接续遗漏

完整交付提交 `1de7660f9a8aa27ababd9feecbc095cefd06e4dd` 的 CI `47035702181` 实际为 **FAIL**：verify 42 个步骤成功、1 个失败、10 个跳过；main-only badge 按条件跳过。类型、unit、build、发布目标产物、真实容器构建/启动、官方 PG 63 和 T1 组件 13 已通过，但旧 T1 boundary 的 `beforeInstall` 仍导入 R03 身份，对正确 R05 身份逐字段比较失败，因此本次尚未进入宿主拒绝断言和后续浏览器门禁。[原始步骤与归属](evidence/delivery/ci-47035702181.json) 保留。

修复仅涉及 CI/验收入口：新增明确 `r05-boundary` / `T1_ADMISSION_R05_BOUNDARY=true`，选择 R05 常量继续逐字段严格核对；R03 模式与历史浏览器模式保持独立且互斥。没有从运行输出自动猜身份，没有修改生产 runtime、批准常量或历史作者签名。新开关只接受未设、`false`、`true`，其它值报错，避免拼写错误退回组件模式而假绿。

新的 owned PostgreSQL 实跑完成普通候选的真实访客、合法行动和 story 前置控制，再验证普通 T1、v1.2 T1 和历史 host approval 三项真实启动拒绝，五张表行数前后相同。历史 T1 正向浏览器路径仍是 `NOT_RUN_ON_R05`；该拒绝检查没有引入或冒称浏览器测试。原 R03 owned fixture 字节不改，R05 wrapper 单独归档在 [边界证据目录](evidence/backend/ci-boundary/)。非实现者另外实跑 4 组：原样透传的 spawn 观察器看见 4 次真实 API 启动及 3 个拒绝退出，显式 R03 模式仍拒绝当前 R05，6 项 CLI 与 3 项 helper 防误用控制通过。两份 owned PG 已关闭删除；这些补充组不加进原 17 项或 T1 13 组件。[独立记录](evidence/independent/ci-boundary-review/review.json) 如实保留运行时 49e6d42 + 未提交修复状态，另用 [逐字节绑定](evidence/independent/ci-boundary-review/commit-binding.json) 确认四个输入等于 117e200 的已提交 blob，不假称在后来 SHA 复跑。独立 wrapper 首次缺少括号的 SyntaxError 为 SETUP_FAILED/0 case，原脚本和记录保留。最终修复提交的 CI 需要在新的 exact head 实际执行，不能继承 `1de…` 已通过的步骤。

### 保留失败，不用最终 PASS 擦掉过程

- 官方 PG 初次 62 PASS / 1 FAIL：多个文件共享同一数据库，已有 Supabase 测试的全表账户计数从 28 变 26。证据不足以归因到某个删除者，不能报成认证产品漏洞。只将官方脚本设为 `--no-file-parallelism`，所有 63 断言和文件内并发保留；修正后完整一次 63 PASS。实测测试时长由 4.15 到 9.53 秒，不把两次样本当性能统计。
- 初次浏览器完成 7 项后，测试 harness 的 `unroute` 与未完成 `fulfill` 相撞；保存失败，加入 delivery completion 等待后完整重跑 14 PASS。该修正不涉及产品代码。
- 独立 loader 早期 setup 在编译 pin 仍为占位值时失败，旧脚本 finally 误写零 case PASS；原文件保留且旁注明确更正为 SETUP_FAILED，未计入通过项。最终脚本强制完整 5 case。
- 正文 schema、正文复制超限、typed action 测试误用文字、T1 已存在输出目录、旧浏览器启动参数导致的 Origin 失败，均保留原日志和解释，不把环境/setup 失败升级为产品漏洞。
- 原秘密扫描对产品检查点报 11 项，对已归档证据范围报 105 项。逐项核验为公开回执 UUID 和文件指纹后才做精确配置校准；原 FAIL、负控、新扫描与独立复核分别记录。新增例外只绑定 12 个确切路径与 96 组完整字段/值；实现者 96 正例 / 384 负例、非实现者独立 96 正例 / 672 负例均通过，含同一行额外模拟 apiKey 仍被检测；不是通用 UUID/hash 豁免。后续完整归档又检出保存的旧配置中两行公开 R03 策略字面量，保留这次 FAIL2，再仅对该确切路径和两条完整行校准；独立增量 2 正 / 8 负通过。最终配置共 13 路径、96 JSON 行 + 2 policy 字面量，原控制和原失败不回写。主仓初次远端 CI `47033591242` 因此失败，后续步骤 skipped。最终精确 head 状态以机器验证与实际 GitHub run 为准，不能借用前一 head 的结果。

首次完整交付中，包含当时根报告、连续记忆、两位代理归档与扫描配置的本地范围 `69b541b… → 61e02cce745931f3067207559e2bb95542f6beae` 已由主代理用正式 secret-scan wrapper 实跑 **PASS / 0 findings**；见 [最终完整范围记录](evidence/delivery/final-complete-range-scan.json)。该记录自身是后续证据，发布时对最终提交再扫，不把文件的自我描述当验证。T1 门禁适配后，包含全部修复/独立归档/更新报告的范围 `69b541b… → 2fdfe47b8edc5b37fe11d49a087e482194a9a007` 又实际 **PASS / 0**，见 [修正后完整范围记录](evidence/delivery/after-ci-repair-range-scan.json)。

扫描细节：[精确校准](evidence/backend/gitleaks-calibration/REVIEW.md)、[独立扫描复核](evidence/independent/gitleaks-review/review.json)、[两行增量复核](evidence/independent/gitleaks-review/POLICY-DELTA-REVIEW.md)。这些控制不加进原 17 项 PostgreSQL/HTTP 独立案例。

入口：[根验收](evidence/root/verification.json)、[最终 PG](evidence/backend/final-integration/verification.json)、[独立固定套件](evidence/independent/final-dff8d321/suite-manifest.json)、[复现](REPRODUCE.md)。

## 四、实现、验证与未完成分列

**已实现：** 原子体验和旧读取修复；真实跨仓提供器与字节身份；万象生机会激活与有界纪念；主 UI 单入口消费、原 typed/free-text 写入恢复；映界局部事实准入；已接受回执、同修订正文、迟到图层和账户退出的生命周期处理。

**已验证：** 上表各层的具体场景。单一主后端、真实 PostgreSQL、Cookie、HTTP 和主页面闭环成立。无新增生产迁移，无世界规则/Canon 语义变更，原 26 个契约 schema 保持相同，另增 5 个导出。

**仅假设：** 共享体验能提高未来内容迭代效率；主动立愿、角色自身意愿、可追溯后果与纪念的组合可能产生更好的体验。没有受控真人比较，不能把工程可运行升级成文学或商业优越性。

**未完成：** 完整万象生世界、NPC 自主运行和跨会话长期记忆闭环；清后鸟群、其它地点及宽镜位；新 UI 默认启用；多分支世界、再次堵塞、晚知早事等未支持规则行为。注销后迟到 refresh 可能把专用通知改成泛化的不确定提示，实际私人内容仍为空；这是未收口的小型提示文案竞态，不冒充完全消除所有 UI 竞态。

**NOT_RUN / 不可证明：** 外部模型调用、新图生成、真人试玩、文学优越性、完整账户/浏览器矩阵、通用非干涉、全供应链形式化证明、生产部署。H3B2S 旧 false admission **expected 0 / actual 1 的 FAIL 继续成立**。本轮局部新准入通过不能覆盖它。生产 SHA 未知。

## 五、剩余八轮的战略

保留 **2 轮**预算给最终整合、回归及独立产品验收；另外 **6 轮**按已证缺陷和玩家影响动态分配，不再按三个仓库平均切块。

第 6 轮默认转向共同写入之后的长期后果：事件如何进入人物记忆、叙事发布、取消/删除、重载和回执恢复，哪里已有最有价值的正确性缺陷或缺失能力。沿本轮同一权威边界补出一个真实后果闭环，并行审查其它后端高风险链路。若证据支持主动立愿/角色意愿的小型玩法候选，应明示新规则版本、可控对照与验收标准；不要为了概念先开第四个框架，亦不要悄悄改变被冻结规则。

下一轮不得用大量时间重做仓库考古；先 fetch 真实 head/合并/CI 差异，再读本轮机器记录。若更重要证据出现，可重排上述主攻点，但应说明机会成本。完整可直接发送入口见 [NEXT-ROUND.md](../NEXT-ROUND.md)。
