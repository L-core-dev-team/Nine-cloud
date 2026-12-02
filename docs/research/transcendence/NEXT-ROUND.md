# 第 4 轮可直接发送的启动提示词

现在继续 NINE-CLOUD · PROJECT TRANSCENDENCE，十三轮自主研发专项的第 4 轮，剩余 10 轮。接续第 3 轮已提交的实际候选和证据，不重新全仓考古，不只交付计划。

沿用用户最初完整授权：可自主研究、使用真实可用子代理、在隔离分支做可逆代码/文档修改、实验并提交候选；保护现有研发、用户数据、密钥、生产环境，以及刘佑林（LYL-Z）与宋俊豪（quakhiak34568-lang）的权益。真实费用、生产部署、破坏性数据库操作、不可恢复删除、许可证变更与正式商业化仍需相应权限。日常操作不再重复申请许可。严格区分已实现、已验证、假设、未完成、NOT_RUN 与不可验证。

## 先恢复真实状态

1. 主仓 R03 为 Draft PR153：https://github.com/L-core-dev-team/Nine-cloud/pull/153 ，分支 `transcendence/r03-integrated-runtime`，目标是 R02 的 `transcendence/r02-observation-consistency`，不是 main。先 fetch 实际 R03/R02/R01/#127/main，查询 PR head、合并与 CI；读取 `docs/research/transcendence/README.md`、`round-03/REPORT.md`、`verification.json`、`baseline.json`、`candidate-identity.md`、`REPRODUCE.md`、`r03-independent-summary.md` 与最后 URL/时点只读复核。最终分支含后续报告，最新 head 以实际 fetch 为准。
2. R03 主仓实际运行检查点：远端 `79dedeeac185d84abdf39c21a492ed048fbd87fd`，本地 `b6ca59b9e0003203615e504c76c6b8cfd4eb5ac5`，完整 tree 均为 `b02395d4c4136814121cbe17f38a99df57afd04c`。GitHub API 的提交元数据不同，不把同树的不同 SHA 当代码漂移。完整 unit 在先前同实现代码提交 c78b3e3 上运行；最终 clean build/PG/T1/两套browser在该固定检查点运行。源与执行对象以 verification 的分层记录为准。
3. 映界 R03 为 Draft PR4：https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/4 ，分支 `transcendence/r03-authoritative-companion`，代码与原始证据检查点远端 `e6076a79e7f52d87a3cb0a691e266f8d715bae6b`，本地 `92c9f99cb493cc2afdd09e1dd0d45f969eb10df3`，相同 tree `66e42405765c70c647225c04d6b51fbd6a44909d`。最终仅 README/REPORT 措辞修正的远端 head 为 `4cd24e013b645a1396972493466111746457a08a`，与本地 `f15c8630749d5e0fe80a62e0666b01467c2d426a` 同树 `8d1b5f32b5f0aded9f796d31832608003c9cd18e`；运行代码与原始证据不变。目标是 PR3 的 `transcendence/r01-yingjie@4d359921032866ed280137803401fd24be02ff3f`。不要误合原研发分支比 main 领先的 192 提交。读取 `packages/playable-loop/companion-r03/README.md`、`REPORT.md`、`verification.json`、`candidate.json`、独立证据和 browser 红绿证据。
4. 映界 candidate.json 精确绑定上述主仓运行 tree，九源摘要 `sha256:f0bc0822a95fe327f11d148b8b38136ff3b7db83a2c761eb6ca0caac210d1519`。**后来的主仓报告提交即使没改 runtime，完整 tree 也不同；直接用最新分支应被拒绝。** 复现用独立 pinned worktree。若下一轮换源码，重新审查并另立候选，不为通过门禁偷偷改写旧 pin。
5. R02 PR152 head=`7e4d7ae1d2a7bd2eb65b597910e344fee1ee23cd`，CI46830806358 已在 R03 恢复中观察到 completed/success；原记录的 pending 状态不回写。R01 PR150 head=`6b3dff58570b1f2be8fd963b2a87816848c07baa`；#127=`177d60f0584606e22e44ecfbef2099e322e373bf`；main=`684aced90726dc9366cb0f156629a992c5e756a4`，均是 R03 起点观察。R03 代码检查点自己的 CI46836246573 已在收尾观察到 completed/success；最终证据提交的后续 CI 必须查询真实结果，不能借 R02 success、本地 PASS 或中途 step success 冒称整个 head 通过；若失败，先定位真实回归。
6. 万象生 PR2=`375e1b1e6ac4f71a3ee966f4060702bd29c69e6e`，基线 main=`05ee00f10f46a7bcb84b1da4f5f2617d645ea72e`，本轮未改，仍无完整可玩运行时。正式站没有可信部署 SHA，不把任一研发 head 当线上。

## 第 3 轮已取得的结果与边界

R01 五文件配额协议已前移到 R02/#127：共同账户 quota advisory lock → 活跃账户行 → 存档行；保留 R02 叙事登记、取消、CAS、幂等和 COMMIT 不明后的重读。原三例复现 1999 > 1642 和实际40P01；修后三例通过。未参与实现的代理独立实际 PG 五组从3FAIL/2PASS到5PASS，root在最终检查点同探针再跑5PASS，含两种相反调度、其他账户进展、真实删除/替换、取消回滚/重试和迟到正文。它只保证当前计量字段，不是总磁盘容量或任意混合版本安全证明。

配额实现使旧摘要不再匹配。R03 新身份 `transcendence-r03-integrated-runtime` 仅为隔离工程候选；旧14冻结文件、旧approval/normalizer和另列清单共22文件逐字保留（不含修改过的v1.1 factory）。原35 AST项加47 raw绑定有重叠，不是82不同文件。source=`sha256:9ddec0bb5d0afc255997c701e204e76b3420f83461edaed1e813ca92c0d669c3`；aggregate=`sha256:cb25373b488824cc46f37ff16dbf94182eefa48a030cacee69042e2dbfe9aede`。loader移除旧reviewApproval再给工程identity；production、新旧身份混合和旧host-preview批准在新树上均拒绝。不要repin旧作者批准、放宽normalizer或继承生产审批。

source pin不是全部运行二进制防篡改证明；本轮另用干净检出fresh build、实际包解析、dist哈希、自有PG/私有监听IPC及实际旅程核验。五项真实源码变异被loader在导入插件前拒绝；compiled混装/全部依赖真实性不是形式化已证。

最终主仓官方PG14文件58项通过；标准Vitest1100PASS/109SKIP另列，core28项；身份10项；T1仓储/协议12/12。T1 boundary有普通review真实HTTP正控制和三项真实拒绝，五表行数前后1/1/1/0/0，不冒称全库字节不变。历史T1 preview-browser正例在R03是NOT_RUN_ON_R03，不能用旧approval强行变绿。原R02真实browser在同一R03上9检查/18合法行动通过，包括实际WebGL迟到图片；无外部模型。

映界新增的 companion-r03 是真实只读消费：主界面行动→已认证/view→主仓真实readView→/story?before=本次revision→纸面文字锚点。它不建新事实账本，不读私有DB，不重演世界。只有窗口实际捕获过的历史才有场景，未捕获的旧回合只读原正文；刷新后缓存重建。身份含save/root/rule/canon/artifact/upstreamTree及不透明会话scope。

独立代理发现先发请求晚读到新revision和同revision后来正文两反例：2FAIL/3PASS→同字节原始5PASS→扩断言后的同5PASS。按scope+权威修订推进；同修订旧ticket只能补正文，不能置换较新场景；失败水位不倒退，新失败使全部旧在途请求失效。不要退回“只收最后发出请求”。

真实跨仓browser又跑出切第二档后reload回第一档：7PASS/1FAIL，6真实UI行动。最小修复仅在成功接受授权响应后更新URL；无效/失败/迟到旧档不改。root看截图后将历史“当前投影”改为明确快照时点，不改原文/回执。同字节脚本最终9PASS、6行动、0页面错误；31组件=26实现者+5独立组，重复运行不累计。实际browser是同一认证会话两存档，跨账户auth切换只在组件层测过，不能扩大。

新入口仍 `UNAPPROVED_INTEGRATION_CANDIDATE`、sceneEligible=false、send=false。没有生成图片、迁移旧三PNG或批准native画面。**H3B2S false admission仍是原有语义FAIL；本轮文字入口PASS不能覆盖它。** 再次堵塞、迟到获知早先事实和非root主世界仍无合法运行时路径；万象生TV有限探针不是通用安全证明。

## 本轮默认优先题，可依新证据改变

优先查清映界旧 H3B2S false admission 的具体反例、最新实际可达链路和玩家影响，并让一条正式视觉呈现路径服从R03已证明的公开事实与时点约束。不要只更新静态报告、换一套评审标签，或把文字锚点预览改名成完整视觉能力。

从原始失败用例、真实SceneSpec/可见事实、图景输入与准入输出逐段找根因。至少安排一位未参与实现的真实代理设计竞争性反例：正确历史回忆应允许、错误当前画面应拒绝；未知不得当已知否定；同revision正文补齐不应触发错误场景回退；跨save/规则/Canon/artifact错配、迟到结果和真实scope切换必须各有边界。

先证明一个实际可玩的视觉闭环，再讨论通用架构。不为测试凭空创造未实现的分支、再堵塞或人物知情路径；若确需新语义，建立明确新版本并保留旧回放。不要把旧P05大段研发史自动搬来，也不再新增第四个事实/叙事/机会框架。

如果false admission仅限离线夹具或实际视觉接入成本显著超过收益，应记录可达性和机会成本，再改选一个受控的主动立愿/角色意愿/后果与纪念的最小可玩对照。文学和玩法优越性必须由真实对照与真人体验判断，不能用模型自评分或“卡片变机会”的形式宣布原创。下一步选择由本轮实际证据决定，非机械沿用计划。

## 工具、证据和结束要求

R03 REPRODUCE.md提供固定worktree、官方PG、独立五组、主浏览器、两仓owned旅程及portable T1 helper的实跑方法。本环境不同exec的loopback曾隔离，首跑0检查/0行动是SETUP_FAILURE；owned-journey把全部宿主与browser放同一受控子进程树后才完成真实红绿。别把目录存在或HTTP200当拥有正确宿主的证明。所有实例仅合成数据，无生产访问、外部模型或真实邮件。

根、实现者、交叉复核和独立对抗角色要准确记录。独立代理读取root浏览器日志不是自己另跑。保留真实红例、测试夹具错误、环境失败与未完成项；不要更改原证据以凑PASS。秘密扫描例外只能针对已证实合成字段的精确规则/路径/整行，不能泛排测试或证据目录。

本轮结束交付：正确基线的可审查候选；固定提交/真实命令/结果/独立反例/限制；分列已实现、验证、假设、未完成与不可验证；更新连续记忆和剩余机会；自行编写完整第5轮启动提示词。剩余十轮暂只给本轮默认目标和最后两轮整合/独立验收保留预算，其余七轮按新证据动态调整，不冻结全部日程。
