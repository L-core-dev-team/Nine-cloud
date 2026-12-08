# Omega 实施后独立审查与修订

日期：2026-12-07（America/Los_Angeles）。审查依据为研究提交 `da4fbf9ddeb6feb35870797c4e712aae3d6e3420` 的 Pro 最终任务书、三仓实际源码及本轮独立运行。执行者为单一主代理，AI 子代理 0；真实生成调用 0，新增生成费用 ¥0。

## 1. 裁决

**D0–D8 的隔离候选工程具有实质实现，原报告不能扩展成“文学目标全部完成”。本轮发现并修复三类边界缺陷，完成独立数据库、React 组件和真实 HTTP 三仓验证；修订版本的真实浏览器验收及筛查包重新绑定仍待完成。**

当前接任状态：`POST_REVIEW_FIXES_VERIFIED_PENDING_LOCAL_BROWSER`。这不是对全部场景、任意模型或生产环境的正确性承诺。

原 `VALIDATION.md` 是原候选的历史验收记录，保留不改写；本文件及 `pro-review-evidence.json` 记录此次新增证据。[下一步指令](PRO-NEXT-STEP.md) 可直接交给本机 Astra 执行，无需另起架构研究或重做已通过且未变更的测试。

## 2. 已核对的版本

| 仓库 | 审查起点 | 已同步的修复代码提交 |
|---|---|---|
| Nine-cloud | `334015d124a38a22ee5128c56f4d0c98e39512b6` | `c4047f523f7f030be83af9cc3273a0506cc913aa` |
| Nine-cloud-Yingjie | `2530d5105abda6b379aa26246f4b600026bdee17` | `e254240f067166bb775accf155d69b3422a2957d` |
| Nine-cloud-Genesis-of-Destiny | `13eb9edf9e0f63fdb7d03684c509975688b2185c` | `ffc08584e6f82350c97c05a1cb5d0a77182a4755` |

三仓独立分支均为 `review/omega-post-implementation-20261207`。远端 tree 与本地索引逐一相同，已 fetch 回读 commit/tree 并核对干净工作树。后续主仓文档提交不改变上述修复代码候选。没有更新原 `codex/narrative-omega`、main、PR 或生产环境。

主仓 `fbe4ab6defdba0f87b91d7429aac916bf5048107 → 334015d1...` 的变更确实仅涉及五个实施证据/状态文件，未发现产品代码漂移。此次修复增加了新的产品代码，因此不得再用该旧比较声明涵盖当前分支。

## 3. 已修复的三类问题

### F1：正文阅读遇到临时故障后停止恢复，且更换 Canon 时存在旧内容展示窗口

位置：`apps/web/src/components/OmegaReading.tsx`。

原行为：已显示正文后，任一次轮询失败都会 `setPage(null)`，且 catch 不再安排下一次刷新。一次 503、网络中断或超时就会使正文消失，直到组件重新加载。此外，渲染出口只比较 saveId/revision，在同存档同修订更换 Canon 身份时，旧正文可在新请求完成前继续显示。

修复：仅对临时网络/超时及 408、425、429、5xx 重试读取，间隔 1、2、4、8 秒，随后至多每 15 秒一次；保留仍属于当前完整存档身份的已验证正文。授权、会话、身份或合同失败立即清空正文与已载入历史并停止该轮重试。渲染出口同步比较 branch/rules/Canon/artifact，旧请求完成也不能覆盖新存档。较高版本 revoked 仍能清除正文，迟到旧发布不能恢复它。

新增真实 React 生命周期/DOM 回归 `OmegaReading.test.tsx`：修复前 5 失败、6 通过；修复后 11 全通过。`happy-dom@21.0.4` 仅为锁定的开发测试依赖，不进入产品 bundle；它不代替真实浏览器证据。

### F2：映界可接受与展示外壳不一致的回执、事件和当前视图

位置：映界 `packages/runtime-r06/index.mjs::projectOmegaVisual`。

原行为：即使替换回执 saveId、事件来源或当前 view 身份，只要少数话语字段仍一致，也可取得 `eligible:true`。`events=null` 会抛异常；重复见证按数组次序取首项。

修复：完整核对回执的存档、分支、规则、回合、结果修订与 decision 修订；逐一核对事件的 RULES 来源、身份、相邻修订及唯一 ID；要求当前 view 同身份同修订，见证与对应 story 项唯一，数组有界。非法输入返回不可用。回调 token 包含完整 authority identity。原 R06 `projectVisual` 行为不变。

新增 `omega-scope.test.mjs`：修复前 4 失败、1 通过；修复后 5 全通过，连同原 14 项共 19 通过。该适配器仍依赖经过认证的主仓输入，不能仅凭哈希字符串证明回执真实性，也不授予访问权限。

### F3：万象生未验证完整发布身份就允许生成纪念预览

位置：万象生 `packages/runtime-r06/index.mjs::projectOmegaExperience`。

原行为：`status=published`、有文本但 `publication=null` 的输入仍可被收为纪念；非法状态/任务/生成方式组合也可能通过。

修复：在生成纪念之前检查发布状态、taskId、generationMode、policyVersion、receiptDigest，以及 publicationId/contentHash/bodyProtocol。未发布状态必须没有正文和 publication；未请求状态必须没有 task 且 mode=none。原回执与 scope 检查、原请求固定及 `requestNarrative:false` 均保持。

新增 `omega-publication.test.mjs`：修复前 2 失败、2 通过；修复后 4 全通过，连同原 25 项共 29 通过。这里验证合同身份与格式；内容哈希的真实性仍由主仓权威发布链负责。

## 4. 本轮实际验证

环境：Node v24.22.3、pnpm 11.19.0、PostgreSQL 17.11。数据库为回环地址上的独立 `jiuxiao_n3_test`，只含本轮合成开发账户与存档。没有使用用户 Windows 本机存档或生产库。

| 检查 | 本轮结果 | 能证明的范围 |
|---|---|---|
| 根 `pnpm typecheck` | PASS | 六个原命令包含的 workspace；不声称 scene-studio/scene-gate 已运行 |
| API 构建 | PASS | 已审查 API 源码编译；此次产品修复未改 API 源码 |
| Web 构建 | PASS | 修复后的产品 bundle 可以构建 |
| 5 个显式 N3 API 测试文件 | 29 PASS / 0 SKIP | 包括真实 PG、七个事务故障点、两个连接的锁等待/删除竞争、captured 恢复、单 writer 等 |
| Omega 合同 | 2 PASS / 0 SKIP | 原新旧身份及协议合同测试 |
| Web 相关 5 文件 | 38 PASS / 0 SKIP | 新阅读回归 11 项，加已有身份、缓存、传输与错误处理回归 |
| 映界 runtime-r06 | 19 PASS / 0 SKIP | 原 14 项及新增 5 项 |
| 万象生 runtime-r06 | 29 PASS / 0 SKIP | 原 25 项及新增 4 项 |
| 新实际 HTTP 三仓旅程 | PASS | 真实宿主、认证、PG 和新消费者，正文为离线夹具 |
| 本轮修订后的真实浏览器旅程 | NOT_RUN | 当前环境无可执行浏览器；下载返回 403，本机 Chromium 启动器缺少实际二进制 |
| 原 H 63 字节迁移、旧运行器 4 项及性能比较 | 未独立复跑 | 保留原报告证据，未把它们计入此次新运行结果 |
| 24 格原私有请求完整字节 | 未取到 | GitHub 有公开索引和哈希；用户 Windows 私有目录不在此环境 |
| 在线文学与独立读者 | NOT_AUTHORIZED / NOT_RUN | 新模型调用 0，新增生成费用 0 |

原数据库测试的规范命令包含 `--no-file-parallelism`。本轮早期首次遗漏 closeout 证据目录，出现 3 项 SKIP；随后并行运行触发测试 schema DDL 与另一文件事务竞争。补齐目录并按原规范串行复跑后，29 项全部通过。单个测试内部的真实双连接并发仍正常运行。这是运行条件纠正，不把非规范启动造成的 DDL 竞争包装成新增产品缺陷。

新 HTTP 脚本 `scripts/narrative-n3/omega-consumer-http-smoke.mjs` 实际完成：访客认证、匿名拒绝、留绳答复与正文发布、原动作重复回执、公共字段隔离、跨存档视觉拒绝、缺失发布身份的纪念拒绝、免约原请求重放、过期视觉回调、阅读进度、第 21 回合翻回第一回合原文、清档后世代增长。它使用同一实际宿主，明确不测试浏览器布局/可见性。

原浏览器脚本已补入临时 503 后保留正文和恢复轮询的检查，并允许 `PLAYWRIGHT_BROWSER_EXECUTABLE`；Windows 默认 Edge 保持。新增检查尚待本机执行，不能将脚本存在算成 PASS。

## 5. 对“37 项工程门均完成”的解释

原表的 37 个编号都已登记，源码与测试支持其中大量关键实现；它不意味着 37 个彼此独立、覆盖所有输入的证明。此次新增反例暴露的是原 X01/X03/X05 所覆盖范围之外仍相关的失败条件。

独立重跑支持的主要门包括：完整情境/协议编译，必要人物内容与预算拒绝，K2/K3 的访问与历史界限，承诺及 NPC 事件事务，单 writer，锁后墙钟校验，捕获后恢复，删除/迟到交错及三仓真实请求链。语义上“任意自然语言没有事实错误”、长期文学连续性、十维优势，始终不由这些测试证明。

旧浏览器验收仅适用于其原 testedCommit；本轮组件与 HTTP 证据可补充它，不能替代修订代码的本机浏览器复跑。真实历史迁移与性能证据本轮没有重测，报告中继续标明证据来源。

## 6. 文学筛查与预算审查

六类场景和 24 次首稿/12 个模型内配对符合任务书的最小开发筛查设计。当前冻结程序使用原 P1 可比事件和精确 H 的正式生成/渲染协议；不应把这个包解释为已检验新留绳规则的文学表达。新 NPC 事件若要比较，另按 `H-policy-on-common-host` 协议准备，不得与精确 H 临时混合。

原冻结哈希 `7e30fc748f692a9be6956cf47c7bba2852432f9ea7b9cb36f075b214ff6b5649` 保留历史身份。本轮没有拿到其私有字节，不能替实施者声称已独立重算。修复后的三仓版本应先完成零费用收口，再在新候选上重新冻结/核对包；不要在旧 JSON 中直接替换 candidateCommit 而保留旧签名冒称新冻结。

2026-12-07 已查阅官方价格页：GPT-6 Luna 标准输入/输出为 $0.10/$0.50 每百万 token；DeepSeek Flash 无缓存峰价为 $0.30/$1.20。原条件式 $0.0811008 的基础乘法正确，但不是签批总上限。OpenAI 同页还列缓存写入 $0.125、Fast 倍率及区域附加价；须按实际账户/配置确认适用项。读者费用尚未报价。输入 8192、输出 2048 是冻结条件，不是对任意供应商异常的账单保证。

官方来源：[GPT-6 Luna](https://developers.openai.com/api/docs/models/gpt-6-luna)；[DeepSeek Models & Pricing](https://api-docs.deepseek.com/quick_start/pricing/)。实际派发前再次核价、确认 served-model 允许列表及明确预算；本轮没有批准任何新收费调用。

## 7. 下一步

按 [PRO-NEXT-STEP.md](PRO-NEXT-STEP.md) 在本机接任三个修复分支，完成真实浏览器复跑与冻结包更新，提交可直接审批的读者/事实核查/预算材料。仅在这一步全部具体化后，才需要负责人决定是否授权 24 次开发筛查。正式文学采用、长轨迹、main 合并和生产发布仍是不同的验收项。
