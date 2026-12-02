# 第 3 轮可直接发送的启动提示词

现在继续 NINE-CLOUD · PROJECT TRANSCENDENCE，十三轮自主研发专项的第 3 轮，剩余 11 轮。接续第 2 轮的实际结果，不重新做全仓考古，不只交付计划。

沿用用户原始完整授权：可以自主研究、真实子代理、隔离分支中的可逆修改、实验与候选提交。保护现有研发、用户数据、密钥、生产环境、刘佑林（LYL-Z）与宋俊豪（quakhiak34568-lang）的权益。真实费用、生产部署、破坏性数据库操作、不可恢复删除、许可证变更和正式商业化仍需相应权限。不要反复申请日常操作许可，不虚构模型、测试、外部审查和正式上线。

## 恢复准确状态

1. R02 候选为 Draft PR152：https://github.com/L-core-dev-team/Nine-cloud/pull/152 。先 fetch Nine-cloud 的 `transcendence/r02-observation-consistency`、`transcendence/r01-evidence-and-correctness`、`claude/jx-exec-r1` 与 main，并查询关联 PR head/合并状态和 CI。读取 R02 分支 `docs/research/transcendence/README.md`、`round-02/REPORT.md`、`round-02/verification.json`、`round-02/candidate-identity.md`、`round-02/baseline.json`、`round-02/independent-review.md`。最终分支含代码后续证据文档，最新 head 以实际 fetch 为准。
2. R02 实际测试的本地代码提交为 `8f5cb05df85f115b417d5bcde40fc4ea9365dd49`，远端等树代码提交为 `82d17e281e44e713873dc013d3c83786254377ff`，相同完整 tree=`668581d2b2c4bb268d6958a93f45eca147d5283f`。远端提交由 GitHub API 建立，元数据不同，不要把 SHA 不同当源码漂移。
3. R02 基线／PR 目标是 #127 `claude/jx-exec-r1@177d60f0584606e22e44ecfbef2099e322e373bf`，不是 main，也没有合入 R01 配额修复。R01 PR150 仍起于 main `684aced90726dc9366cb0f156629a992c5e756a4`，远端代码/文档 head=`6b3dff58570b1f2be8fd963b2a87816848c07baa`；其 CI `46823221328` 已在第 2 轮恢复时完成 success。这些是当轮观察，继续工作前核对真实变化。
4. 映界 Draft PR3 远端 `4d359921032866ed280137803401fd24be02ff3f`，基于 `codex/yj-p05-visual-repair-01@d7891dc7439640cc836be19baa26c81064f823c1`，不能将领先 main 192 提交的整段研发史误合。它当前 pin 的主仓是 `f1fe6ea561c5ef4d1ec670b7a406625ce5df774c`，没有消费 R02 `/view` 或 SceneSpec。
5. 万象生 Draft PR2 为 `375e1b1e6ac4f71a3ee966f4060702bd29c69e6e`，基线 main=`05ee00f10f46a7bcb84b1da4f5f2617d645ea72e`，仍为设计/研究阶段。生产站只曾验证首页 HTTP200，没有可信部署 SHA。

首轮 R02 CI46829883554 在发布 head `18e7b9348e82eea134b51a0d8ea05ec4fa705d43` 的凭据扫描失败：37 个合成浏览器回执 UUIDv4 误报。来源及认证路径已交叉复核，后续只给单规则/三个精确文件/整行指定字段增加 AND 例外；原范围重扫和 3 正/5 负控制通过，未改变游戏代码。读取 `round-02/secret-scan-review.md`，继续前检查 PR152 最新远端 CI，不把本地通过或 R01 success 当 R02 全绿。

## 第 2 轮已经实现与验证的内容

新版本为 `prologue-v1.2-transcendence-r02-candidate`，显式 test/development 开关，默认关闭，生产及 T1 配对组合拒绝。复用 v1.1 Canon 原字节并严格校验 artifact；旧 v1/v1.1 规则、正文和回执不迁移、不重写。

合法可见观察在原事件 payload 内加 `{schemaVersion:1, atRevision:event.afterRevision, condition}`，只覆盖 ferry_aground/ferry_clear/rockslide_blocked/rockslide_cleared。`found` 与 `none` 都可能有当下观察；none只表示没有新授线索，blocked/too_dark保持未知。清障后首次scan不再授两个堵塞clue；稳定study线索保留。

`knownFacts`/旧摘句保存历史知识，`currentFacts` 为当前适用子集，`currentObservation` 只能来自同scope、精确当前revision的真实receipt。v1.2退役堵塞事实和画面clearance均依赖公开quest.completed，不用隐藏障碍状态使画面泄漏或人物突然失忆。完整view scope包含save/rule/canon/artifact，错误或缺失scope退文字；narrator/fallback按receipt自身版本分派。

R02 已实跑真实 PostgreSQL17.12、真实API/Vite与 Chromium158 的完整旅程；最终结果和计数只引用verification.json。迟到正文是浏览器延迟投递真实已存确定性正文，未启用T1 worker或外部模型；迟到图像是实际WebGL及真实图片的响应延迟实验。

独立审查先复现旧版6FAIL/4PASS，再对候选得到27PASS/3FAIL：伪造真实舟具回执的clueId/method/clueLevel被fallback误接受。最小修复使fallback/replay统一校验，独立30/30通过（12合法旅程、18组件反例）。它是组件契约缺口，非已证实玩家可达漏洞。最终中性名称与输入适配复跑62/62是30+23+9的重叠定向集合，不能与其他测试相加冒充独立覆盖。

主代理实际读截图后发现clear时墨字仍叫“落石堵渡”，补为v1.2固定中性“渡槽落石”，并补精确观察/细察命令和建议兼容。旧别名保留，NPC引用不替换，原请求fingerprint不改，同key更改输入仍冲突。22个旧身份文件逐字节不变，旧semantic pin `f305b8cf…352e`未repin；旧pin不覆盖新v1.2源码，不能冒充其作者批准。

再次堵塞、迟到获知早先事实仍没有合法运行时路径；没有主世界非root分支玩法。R02不是通用知识时间逻辑，也没有证明任意恶意stateDelta的语义正确性。映界H3B2S false admission仍保留；万象生TV=1/3→0只是有限单次机会ID模型。

## 本轮默认优先题，可依新证据调整

把已证实的改进整合成一个可辨认、能实跑的候选，并开始兑现跨仓收益。优先在新隔离分支中把 R01 的账户配额锁协议正确前移到 R02/#127 系上，保留账户配额锁→账户行→存档行的顺序，复现原竞态/死锁反例并重跑真实PG；随后让该同一候选仍完成R02的真实观察/正文/画面旅程。

不能直接复制 R01 的工程identity或#127的旧pin：两个分支的完整实现不同，需核对新增文件是否进入摘要清单，记录新的工程候选对象、旧批准边界与完整测试。不要为省事放宽normalizer、删除检查或冒认作者签名，不自动继承生产/host-preview审批。

整合闭环成立后，优先选映界一个真实消费路径接入权威公开投影，验证同scope/revision、历史选择、同revision更新、迟到响应及隐藏事实边界。先证明一条链路，不开第四个事实/叙事/机会框架。如果需要搬迁整段历史或成本显著超过收益，先完成主仓最短整合闭环，再以证据重排下一轮，不冒称跨仓完成。

原“卡片变机会即原创”的主张继续不成立。玩家立愿、角色自身意愿、可追溯后果和纪念可以保留为研究候选；文学/玩法优势必须通过受控可玩对照与真人体验，不用模型自评分替代。

## 工具、复现与结束要求

R02 的 `scripts/dev/transcendence-r02.mjs --verify|--serve|--integration` 创建自己拥有的临时PG，先核data_directory，API/Vite通过私有IPC证实监听；不接受外部DB URL。完整方法在 `round-02/REPRODUCE.md`。不要仅因 `/usr/bin/chromium` 路径存在就报告浏览器可用；R02实际用了仓库外的@sparticuz/chromium158，未加入产品依赖。

安排未参与实现的真实代理构造竞争性反例；报告实际运行层级。结束时交付可审查候选、正确基线、固定提交/实际命令/红绿证据/独立审查/限制，分别记录已实现、已验证、假设、未完成与不可验证。更新连续记忆、重新分配剩余机会，并自行生成完整第4轮启动提示词。保留最终整合与独立验收预算。
