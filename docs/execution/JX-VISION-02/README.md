# JX-VISION-02 执行台账与恢复入口

这是 JX-VISION-02 实施阶段唯一的进度入口。方案本身见 [最终方案](../../design/JX-VISION-02/final/README.md)；本页只记录授权、决定、已做的事和真实证据。任何会话中断后从本页「恢复入口」继续。

## 1. 授权依据

- 2026-11-26，作者在 PR [L-core-dev-team/Nine-cloud#124](https://github.com/L-core-dev-team/Nine-cloud/pull/124) 的授权评论（LYL-Z，2026-11-26T15:29:55Z）和执行命令中批准全面实施：设计与工程由 Claude 自主决定；取消双作者签收和阶段性再批准；批准使用现有及已授权的 GPU；批准 P1 冻结与升级、ADR 0009、CI 门禁重构、正式产品开发；合并和发布按既有权限和验收流程推进。
- 这份授权**不包括**：新增付费（须另给预算）、外部账户的管理员权限、不可逆的生产数据操作、跳过平台安全机制。缺少的凭据或资源在第 5 节列为需求，其他工作照常进行。
- §2 保留 Claude 依据原授权作出的决定。2026-11-27 作者在接任命令中将项目执行权转交 GPT-6.2 / Codex，并指定模型手动切换。历史签署保留原文。

## 2. 决定登记（对应最终方案 12 §1 的 D1–D12）

| # | 事项 | 决定 | 依据 |
|---|---|---|---|
| D1 | 境界顺序 | **炼体→炼气→筑基→结丹→元婴→化神→合体→大乘→渡劫**（化神在合体之前） | 已核对原始材料：`docs/acceptance/2026-10-02-LYL-decisions.json` 的 `rulesConflict` 写明签署规则表（E5）是化神在前、Canon 原稿是合体在前，并要求作者明确裁决；LYL 于 2026-10-03 明确更正为化神在前（`docs/FINAL_HUMAN_GATES.md`）；`docs/九境五域世界书依据表.md` 写明“原稿不回写，现行规则以作者更正为准”；`packages/content/src/realm-order.ts` 已按更正实现。所以这不是新裁决，而是确认作者已有的裁决。Canon 原文不改；神识表采用 06 §1 的选项乙（交换最后两行）。 |
| D12 | P1 冻结 | 批准（作者授权）。`prologue-v1` 冻结为只读，修复进入新规则版本 | 授权表 |
| D2 | 双作者签收 | 取消，不恢复。锁定文件通过“新版本 + 台账登记 + CI”升级，旧版本保留 | 授权表 |
| D3 | 算力 | 使用作者现有的本地 GPU（2026-11-27 起由本地会话执行）；不租用、不付费，除非另给预算。云端阶段没有 GPU，只用 CPU 验证了 Blender + CC0 原型；该路线是推荐路线，不是唯一许可路线（ADR 0009） | 授权表；云端 `nvidia-smi` 不可用 |
| D4 / D11 | 叙述持久化、AIGC 标识、备案 | 技术上实现保存、导出、删除与显式/隐式标识；生产保存期限与备案适用性**没有法律意见前不在生产开启**，功能以开关隔离，不阻断其他开发 | 授权表要求“实际合规”，不得虚构法律意见 |
| D5 | 五域地理与九霄历法 | Claude 自主创作，作为“兼容扩展”登记在新 Canon 版本中，不改 Canon 1.0 原文 | 授权表 |
| D6 | 避水符语义 | 选 (a)：战斗时“持有或已使用”避水符都算准备充分 | 授权表；最终方案 12 §1 |
| D7 | 线索名称 | 渡槽淤浅、船底芦籽、舟具反捆、落石堵槽、石缝新草；规则：两个名词加一个状态，取自线索原文 | 授权表；最终方案 12 §1 |
| D8 | ADR 0009 与 CI 门禁修订 | 批准 | 授权表 |
| D9 | 合并顺序 | 见第 3 节 | 授权表 |
| D10 | 规模化存储 | 序章阶段画板放 Pages；R2 等付费存储需另给预算 | 授权表“新增付费仍须明确预算” |

## 3. 整合记录

| 步骤 | 内容 | 结果 |
|---|---|---|
| 1 | 合并 #119（角色卡酒馆整合，head `9c0724f`，CI 通过） | main `331df35` |
| 2 | 合并 #120（方案 E，head `767ad5d`，CI 通过；线上已是同一代码的 `c4c672f` 构建） | main `8652afb` |
| 3 | 合并 #121（VISION-02 研究，仅文档，head `4f1c314`，CI 通过） | main `559119d` |
| 4 | #124（最终方案）与 #123（仓库整理）经 #126（`claude/integrate-123`）合入；6 个导航文件的冲突已解决；12 份旧设计文档的“仅研究、不实施”横幅改为现行方向 | main `684aced`（PR #126 头 `a0d54fb` 的 CI 通过，树相同） |
| 5 | R1 执行分支 `claude/jx-exec-r1`：main + 缺陷 9、8、3 + P1 冻结与 ADR 0009–0011 + 交接包 | 本地全绿；草稿 PR #127，CI 交接时运行中 |

未处理：#122（文学研究，独立）、#125（审计摘要）、#87、#91（早期未合并 PR，待核对）、dependabot 各 PR。核对之前不关闭、不删分支。

## 4. 任务台账

下表保留 E0 接任时的执行记录。现行 R1 状态与验收证据见 §7，分支恢复命令见 §6。R0–R5、X1–X14、缺陷和替换项的原始范围见 [handoff/03](handoff/03-覆盖台账.md)。

| 阶段 | 任务 | 状态 | 证据 |
|---|---|---|---|
| E0 | 整合 PR 栈、建立本台账 | DONE | main `684aced` |
| R1 | 缺陷 9：CI 提前返回 | DONE | `f50671e`；变异测试 |
| R1 | 缺陷 8：群聊多人模式提示与解析不一致 | DONE | `7802590`；单测 12/12，card-real-play 40/40 |
| R1 | 缺陷 3：访客会话绕过 Turnstile | DONE（验证不完整） | `5917962`；单测、集成、auth-login-ui 通过；2026-11-27 复核 `CloudSettings.tsx`：游客升级渲染 Turnstile、无令牌时禁用发送、发送后重置令牌。真实 Turnstile 与真实邮件 NOT RUN（需生产配置） |
| R1 | 缺陷 4：每回合全量验证事件链 | DONE（服务端） | `055bb659`（审阅自 `b4eeb4c`，补撤权与升级测试）；迁移 0030 的备份与回滚见 [migrations/0030](migrations/0030-turn-event-chain-checkpoint.md)。本机 Node 24.16 + PG17：typecheck、test（api 495）、build、migrate×2、migration-upgrade、integration 55/55、P1 e2e 通过。**生产迁移未执行**。P2 本机 IndexedDB 侧仍每回合全量校验与重放（序章存档短，影响小），另列一项 TODO |
| R1 | 缺陷 7：导航后重读 localStorage 镜像 | DONE | `a6e007b3`；`foundation.cjs` 新增回归：镜像写失败 → 导航 → 再提交，无冲突且显示 IndexedDB 修订。旧代码上该断言失败，新代码上通过。注：本机 Windows 上 `foundation.cjs` 在更后面的“世界书返回后恢复滚动位置”断言超时，未改动的基线同样超时（本机既有问题，Linux CI 通过） |
| R1 | P1 冻结（X14） | DONE | `618e09f`；ADR 0010 |
| R1 | ADR 0009、0011 | DONE（文档） | `618e09f` |
| R1 | 合并分支验证 | 本地 DONE；CI 见草稿 PR #127 | `claude/jx-exec-r1` @ `d22b078`：typecheck、test（web 319、api 494、domain 141）、build、integration 54/54、migration-upgrade、P1/P2 e2e、auth-login-ui 全部通过（Node 22、PG16） |
| R1 | preview-1 规则批准格式 v2（解除 R1 之后 API 上线的阻塞） | DONE（代码）；宿主安装 BLOCKED（需服务器权限） | `91cafab0`；校验器单测 7 项；用生成的 v2 文件实际加载已构建的 P1 插件成功，篡改插件哈希被拒；ADR 0010 补记；`deployment/README.md`“规则批准文件” |
| R1 | 本地环境检测与基线 | DONE | [local-environment.md](local-environment.md)；PR #127 基线 CI run 45929785918 通过 |
| R1 | P2 本机事件链增量校验 | TODO | `authoritative-turn-store.ts` 每次提交都 `readAndVerifyHistory` |
| R1 | 新规则版本：缺陷 1、2、5、6 | TODO | |
| R1 | CI 门禁重构（渲染依赖登记表、数据与安全检查） | TODO | |
| R1 | `packages/world`：九霄历与天文（只影响表现） | DONE | `c517297c`，合并 `dca93d84`；37 项单测。芦花渡（30°N，标准子午线以东 15°）序章历元：日出 04:57、日落 17:03、正午 11:00 高度 59.67°，与规则 05:00 开局、17:00 入暗一致 |
| R1 | CI 隔离缺陷：`runtime-controls` 集成测试无条件过期全部限流行，并行时重置游客邮件池计数 | DONE | `bf2e8c61`（PR #127 CI run 45932289433 失败的根因） |
| R1 | 回合提交与叙述分离、可见性视图、`packages/scene` | TODO | |
| R2 | 天光序章：资产套件、渲染、言落、摘句为证、多形态界面 | TODO | |
| R3–R5 | 卷宗、天文季节、地图、神识修炼、社会 | TODO | |

**接任核验与工程断点**见本页 §6 和[源码核验与 R1 七步顺序](handoff/08-接任核验与R1顺序.md)。

## 5. 需要作者提供的资源

| 需求 | 用途 | 现状 |
|---|---|---|
| GPU | AI 局部增强、快速渲染 | 本机 CUDA、OptiX、ControlNet 已实测，详见[环境记录](local-environment.md)。完整基础模型及 X1(b) 留待 R2 |
| 法务意见 | D4、D11 的生产开启 | 未提供；相关功能以开关隔离 |
| 真机、真人玩家、Cloudflare 凭据、API 服务器访问 | X3、X6、X8–X10；发布 | 见 [handoff/05 §5](handoff/05-接续步骤与资源.md) |

## 6. 阶段交接与恢复入口 · 2026-11-27

执行线沿用 [Draft PR #127](https://github.com/L-core-dev-team/Nine-cloud/pull/127) 的 `claude/jx-exec-r1`。接任使用独立工作树，新任务分支可用 `codex/` 前缀。E0 时 main 样本为 `684aced9`。每次切换先运行以下只读核验及抓取，在干净的独立工作树以实际 PR head 为基线：

```sh
git fetch --no-prune origin
gh pr view 127 --json state,baseRefName,headRefName,headRefOid,statusCheckRollup
git rev-parse HEAD
git rev-parse origin/claude/jx-exec-r1
git status --short --branch
```

本地 HEAD、远端跟踪 ref 与 PR head 应一致。若当前目录另有工作，在原仓库另建独立工作树，例如 `git worktree add -b codex/jx-r1-next ../jx-r1-next origin/claude/jx-exec-r1`；在新目录核对三者后开工。在 PR #127 仍为执行线时，用 `git push origin HEAD:refs/heads/claude/jx-exec-r1` 正常快进同步；并发前移时先重新抓取和审查。

| 接任成果 | 提交及核验范围 |
|---|---|
| 云端以后八项提交 | `06b327b8..64ca7ddf` 共 8 个，含一个合并提交。缺陷 4 服务端、7、批准格式 v2 和世界包均已进入执行线。[逐项审读](handoff/08-接任核验与R1顺序.md) |
| 遗留门禁 | [恢复提交 bc534a33](https://github.com/L-core-dev-team/Nine-cloud/commit/bc534a3304791174d78b5aa5a0188f7d51da6f90)，远端分支 `codex/recovery-jx-r1-guards`，父节点 `055bb659`。6 个跟踪修改及 12 个新文件已单独保存。4 组 Node 测试共 20 项及离线响应头检查通过。生产工作流接线、契约升级回放、完整 CI 另验。 |
| T1 兼容 | [0e2e3b56](https://github.com/L-core-dev-team/Nine-cloud/commit/0e2e3b56cb16ff6a98ba88117a69b7c32f815053) 修正 pending overlay 与 0030 校验接口的组合，只在专用测试库模拟原生回合登录权限。保留全审、增量检查、事务边界与旧加载器拒绝。 |
| 工程基线 | Windows、Node 24、PG17：冻结安装，类型、单测、构建、隔离迁移两次、旧库升级、P1 候选浏览器旅程（13 请求、15 事件、2 授权）。其中已提交的 `0e2e3b56` 独立重跑 typecheck、test、build、PG 集成 55/55、T1 8/8、逻辑备份还原。API 普通单测 452 通过、102 跳过；数据库组另行运行。Windows 全套 e2e 在 `foundation.cjs` 的世界书返回滚动位置断言超时。 |
| 远端与本地范围 | [冻结时各分支 SHA、相对 PR head 的提交数和 PR verify](handoff/2026-11-27-remote-refs.tsv)。入场时远端 152 个分支、126 个 PR、其中 17 个 OPEN；[接任恢复依据](handoff/README.md)记录了独立工作与 CI 历史。 |
| 工具与资产 | [环境、实测与复现](local-environment.md)。作者参考原图和模型留在私有环境。 |
| 发布状态 | #127 仍为候选。此次只读取正式站公开资源，build-manifest 路径返回 HTML，线上 API 与迁移版本未知。生产数据库迁移 0030、T1 启用、宿主 v2 安装本轮 NOT RUN。 |

**当前工程断点**见 §7。每次恢复先核对本段命令输出以及 §7 中最新已验提交。[任务依赖、源码入口与逐项完成条件](handoff/08-接任核验与R1顺序.md)

阶段顺序以作者最新指令为准。E0、E1–E1.2 已交付。新 Business 的 Sol Xhigh 执行 E2、R1；原 Plus 的 Astra Xhigh 独立终审 R1。随后为 Business Astra Xhigh 做 R2，Plus Astra Xhigh 审 R2，Business Sol High/Xhigh 做 R3，Business Astra Xhigh 做 R4，Business Astra/Sol 做 R5，最后由 Astra 最高可用强度完成总验收。本轮结束点为 R1 整体达到验收条件并交独立终审。

## 7. E2 接续与 R1 独立终审入口

**E2 与 R1 的执行候选记录见下表，独立终审结果及 R2 恢复入口见 §8。** 当前的工程工作树以 §6 核对。CI 以 PR #127 当前 head 对应的检查为准。较早的失败与局部工作树证据保留在各自日期和提交下。

| 范围 | 候选实现与已核验证据 | 终审重点和外部边界 |
| --- | --- | --- |
| E2 | 独立环境复跑 Full Strict 20/20、exit 0，N1–N10 和 P1 全过。ComfyUI 换种子实际采样 8 步，解码新图。14 份 safetensors 结构通过，7 份生效权重 SHA 重算，CUDA、WSL CUDA、Blender OptiX、GLB、KTX2、FFmpeg 均实测。E1.2 与 E2 说明由 `e21b6a97` 整合至执行树。 | [E2 证据](e1/e2-acceptance.md)。原 #128 保留独立，生产无变更。高分辨率 Qwen、完整材质出图、RenderDoc 等按 R2 相应实验验收。 |
| R1-A 门禁和 X14 | 恢复提交 `bc534a33` 的内容经检验移植，构建、双发布物扫描、契约快照、旧档往返、依赖审计、响应头、隔离测试库、密钥扫描及反例均接入日常命令和 CI。14 份冻结文件仍符合锁，六条金样与回放保留。 | 查看 [CI](../../../.github/workflows/ci.yml)、[基线约定](migrations/contract-snapshot-baseline.md)、[repin 记录](p1-repin-log.md)。密钥扫描只输出有界发现数、经 Git 解析的提交摘要和固定诊断。渲染依赖登记随首次引入 three.js，旧视觉门禁及行为断言继续生效。 |
| R1-B 玩家可见性 | `WorldView`、可见增量与事件在 API 输出构造。创建、读取、回执恢复、故事、账户导出及外部模型入口过滤内部状态。证物引用只能选已知事实，去重排序参与幂等，规则和回放不读取引用片段。 | [ADR 0012](../../adr/0012-回合证物与可见性边界.md)。核对真实 JSON、未知/远处 NPC、隐藏线索、同键更换证物和跨账户负例。 |
| R1-C 叙述 | 待签 T1 隔离组合复用提交事务、writer fence、租约与发布。提交后立即返回稳定句柄，浏览器以同一回合身份只读领取正文。隔离 PG 11/11 覆盖并发、重复提交、续领、过期 attempt、所有权及删除回读。 | [待签组合与历史依据](../../integration/remaining-closeout-20261119/CLOSEOUT.md)。T1 新路径只用确定性渲染；现有生产默认路径继续按原宿主策略运行。真实模型接入 T1、逐段引用审阅和上线批准仍待。 |
| R1-D 版本与存档 | P1 14 项冻结摘要保留。v1.1 独立修 1、5、6，HTTP 边界修 2。实测同一隔离 PG 的旧版、新版确认、重试和重新启动。候选 worldbook 只由对应存档读取，实际摘要与浏览器内容均验证。服务器事件链增量与迁移 0030 保留。P2 独立 Chromium 实测 100 回合的 reducer 调用从 5150 降至 167，并覆盖跨标签 CAS、旧 IDB 和完整导出。 | [兼容与 Canon](migrations/prologue-v1.1-canon-candidate.md)。P2 会话加速沿用已验证前缀；保持头与记录数的旧行直接篡改，到周期全审、重载或导出才拒绝。R1 v1.1 为隔离候选，正式 Canon 与批准仍按原有流程。 |
| R1-E 场景 | `packages/scene` 根据实际游戏时钟调用 `packages/world`，返回日月、场景、三个视口的安全区和文字替代。已知事实绑定当前可见对象。地理与时钟源于 P1 可见投影，随机种可复算。 | SceneSpec v0 以对象 ID 交接，原方案的世界坐标、真实锚点命中和渲染降级由 R2 依实际镜头资产验证。天气字段目前为空，动态天气在 R3 接入。R2 先做 X1(b)、X2、X3。 |
| R1-F 历史回归 | 原构建在模拟同一任务内滚动再触发字体加载时从 280 px 归零。修复后独立 Windows 双视口和真实完整 foundation 通过。清晰化夜间大厅次级文字底色和日间境界徽记文字，两处分别触发过约 3.3:1 和 3.99:1 的采样负例。 | 历史 Linux 云档点击超时未复现，隔离 Mailpit + PG + Windows 浏览器 4 次通过。保留原断言，继续看同 head CI。 |
| R1-G 验收与上线 | 隔离 PostgreSQL 集成、迁移升级和逻辑恢复、旧 P1 浏览器旅程、T1 组合和双版本候选已分别在执行线上验证。Windows 测试记录与 GitHub 同一 head 的检查分开查看。 | 真账号邮件、真实 Turnstile、零配置陌生玩家验收、生产 0030/新宿主批准、T1 正式准入、保留期限及备份政策均留待各自证据。当前 PR 为候选。 |

**按原方案逐项审查**。以路线文档第 3 节的 R1 行和接任七步为范围。缺陷 9、3、8、4、7 与 X14 追溯 §4。缺陷 1、2、5、6、P2 和新规则对应 R1-D。权威回合、投影、场景、数据规则对应 R1-B 至 E，治理方案的 R1 数据与安全组对应 R1-A。T1 模型文本的逐段证物与归档政策、R2 的资产和真机场景实验分别按后续阶段验收。[路线](../../design/JX-VISION-02/final/11-实施路线与验收.md) · [接任七步](handoff/08-接任核验与R1顺序.md) · [数据契约](../../design/JX-VISION-02/final/08-全栈架构与数据契约.md) · [仓库治理](../../design/JX-VISION-02/final/10-制度门禁与仓库治理.md)

**Astra 的审查顺序**。从 [PR #127](https://github.com/L-core-dev-team/Nine-cloud/pull/127) 顶部核对当前精确提交及检查，再复查双版本实际宿主、旧档兼容、隐藏事实负例、证物幂等、T1 队列与删除围栏、P2 审计边界，最后用冻结规则、视口、L0–L5 接口和作者裁决检查 R2 输入。独立终审完成后按 §6 切换阶段。

## 8. 独立终审与 R2 入口

从[独立终审记录](r1-independent-review.md)恢复。先核对 [PR #127](https://github.com/L-core-dev-team/Nine-cloud/pull/127) 与其同提交的 verify、CodeQL 及终审回执。作者切换模型并下达 R2 命令后，从 X1(b)、X2、X3 开始。

## 9. R2 可玩候选与独立终审

[试玩、录像、门禁与研究成果去向](r2-tianguang.md)汇集三地十二镜、真实序章存档旅程、六时刻色差以及本机 GPU 测量。[Draft PR #127](https://github.com/L-core-dev-team/Nine-cloud/pull/127) 记录精确候选提交和同提交 CI。下一阶段由原 Plus · Astra Xhigh 独立审查艺术与工程；移动真机、读屏与真人理解度分别验收。

## 10. R2-A+ 三种画境的同档复评

从[艺术复评候选](r2-art-revival.md)进入试玩、三端对照、同机位晨昏、有声走局与工程回执。[艺术遗产审查](revival-heritage.md)记录原始设计、私有参照和基线问题。现阶段交付独立终审所需的候选及证据。
