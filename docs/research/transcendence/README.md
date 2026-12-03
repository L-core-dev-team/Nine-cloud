# PROJECT TRANSCENDENCE — 连续研发记录

**第 5 轮已把三个仓库接入同一真实主后端与主页面，交付隔离的非生产工程候选；未合并、未部署。** 共 13 轮，本轮结束后剩余 **8 轮**。用户日期 2026-12-02（America/Los_Angeles），机器证据使用 UTC。

- [第 5 轮报告：问题、改动、收益与限制](round-05/REPORT.md)
- [机器可读验证与远端观察](round-05/verification.json)
- [实际恢复起点](round-05/baseline.json)、[持续授权与决策](round-05/DECISIONS.md)
- [固定候选身份](round-05/candidate-identity.md)、[复现与本地试玩](round-05/REPRODUCE.md)
- [主仓 Draft PR155](https://github.com/L-core-dev-team/Nine-cloud/pull/155)、[万象生 Draft PR3](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/pull/3)、[映界 Draft PR6](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/6)
- [完整第 6 轮启动提示词](NEXT-ROUND.md)

## 现在实际可运行的边界

主仓仍是认证、权限、存档、世界状态、事件、事务与回执的唯一权威。新 `GET /api/games/:saveId/experience` 用短 PostgreSQL 同连接只读快照装配 game/view/story/actions；事务释放后，调用万象生和映界真实的已审零依赖模块。机会经原 typed/free-text 路由、CAS 和幂等协议结算，纪念指向原公共回执，画面由同一公共体验准入。主 UI 显式启用 `VITE_R05_EXPERIENCE=true` 后消费这一入口，没有新世界数据库或 companion 服务。

实际修复包括：旧普通读取与回执恢复的跨修订响应；合法 factExcerpts 段落数组被误拒；机会纪念复制长正文导致 1.19 MB / 503；旧机会被刷新偷换 CAS；新回执已接受但旧画面等待刷新才退出；迟到图层、同修订正文与注销后的旧私人响应准入。每项的真实反例、证据强度与限制见报告。

主产品代码本地 `dff8d3213b6e84c29554e650b4ee480e58194d46` 和远端 `c15efb5d453b16099bb77adfdf7f2d126bbeff42` 同 tree `db3068eb577a5d13dc088c94ab938725f1169857`。后续主仓报告/扫描配置提交是交付后代，不是原执行 commit。源码 pin 为 `sha256:96f66e4872492f205b164d2a28b4c17a0a9ad629fd8419eb26dcc025b2f165c1`。

Genesis 远端 `45d717be5d5be035d68f8518fd4f57bcc87aad3d`，Yingjie 远端 `e22798b91d603a22badb00be9ea0d47c3e932d33`。两仓组件 CI 已在这些确切 head success。主仓初次远端 CI47033591242 在原秘密扫描规则上 FAIL，后续 skipped；公开证据误报的精确校准、负控和后续 head 的实际 CI 状态分别记录，不能借用其它提交成绩。首次交付含当时全部报告/归档的本地完整范围 69b541b→61e02cce 已实扫 PASS/0；[证据](round-05/evidence/delivery/final-complete-range-scan.json)保留确切身份，最终远端状态另查。

## 本轮验证与保留限制

本地全仓 typecheck / build PASS；默认 Vitest **1126 PASS / 115 SKIP**；真实官方 PostgreSQL **63** 与 T1 **13**；非实现者独立 **6 组 / 17 项**；真实主页面 Chromium **14 项 / 0 页面错误**；Genesis **16**、Yingjie **8**。客户端 17 已包含在 web 355 中，重复复跑、内部差分及 guard 子集不另加成大总数。

独立探针使用真实 PG/规则/HTTP，另有显式合成 owner resolver；真正 Cookie/浏览器由主代理旅程验证。固定独立套件的 540 文件前后摘要一致。实际浏览器释放真实已解码旧鸟层、延迟实际 experience、实际提交后丢弃响应以及注销后真正送达旧私人 HTTP200，均保存证据。并未运行外部模型或真人体验。

以下限制不能被新 PASS 覆盖：

- H3B2S 旧语义 false admission **expected 0 / actual 1，FAIL 保留**。
- 视觉仅望气台 detail；清后鸟群位置未实现。缺失图层不能当作世界中不存在。
- 万象生是实际确定性提供器，尚不是完整独立游戏或自主角色世界。
- 非 root 世界、后来再次堵塞、晚知早事等未支持行为没有靠合成状态冒充完成。
- 新消费者只在显式候选模式启用；生产 SHA 未知，没有部署。
- 有限公共状态差分不是通用非干涉，源码/构建摘要不是完整供应链证明；文学优越性与原创玩法价值尚待真实受控体验。

完整交付 `1de7660…` 的 CI47035702181 又发现旧 T1 boundary 仍逐字段期待 R03 身份，实际 R05 被拒；该 run 为 FAIL，后续门禁被跳过。已以明确 R05 mode 修正测试入口，保留严格身份和原三个拒绝边界，产品 runtime/旧批准不改。新 flag 非法值不能静默退回组件模式。原失败、独立反例及修复后的实际 head 验证各自保留；[详情](round-05/REPORT.md)。

## 第 5 轮起持续有效的追加授权

用户要求每轮使用环境实际允许的最高有效并行度，充分推进三个仓库的后端接口、数据契约、身份、世界状态、事件、记忆、叙事、玩法及视觉运行整合；重点发挥后端、审查、安全、事务、算法和一致性能力，扩大单轮真实价值。不要将轮次消耗在重复恢复、局部 UI 或机械文档，不以代码量/测试量伪装进展。本轮实际为主代理加三个子代理，后续以届时真实上限和可并行任务为准。

可自主规划、真实子代理、隔离可逆修改、实验和候选提交，不重复申请日常许可。保护生产、真实数据、其它研发成果以及刘佑林（LYL-Z）与宋俊豪（quakhiak34568-lang）的权益。真实费用、生产部署、破坏性数据操作、不可恢复删除、许可证变更和正式商业化仍需相应权限。历史制度不能自动覆盖用户较新的明确授权；实际访问控制与必要安全边界继续有效。

## 历史证据与身份不改写

- [R04 报告](round-04/REPORT.md)、[验证](round-04/verification.json)、[主 PR154](https://github.com/L-core-dev-team/Nine-cloud/pull/154)、[映界 PR5](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/5)。本轮恢复主仓 69b541b 的 CI46927147579 success，不回写旧报告的当时状态。R04 原 12 项浏览器、67 项组件属于 R04，不算本轮新执行。
- [R03 报告](round-03/REPORT.md)、[验证](round-03/verification.json)、[PR153](https://github.com/L-core-dev-team/Nine-cloud/pull/153)。R03/R04 旧执行对象 `79dedeeac185d84abdf39c21a492ed048fbd87fd` / tree `b02395d4c4136814121cbe17f38a99df57afd04c` 保留作基线。旧 pin、作者批准、生产/host-preview 批准不继承到 R05。
- [R02 报告](round-02/REPORT.md)、[验证](round-02/verification.json)、[独立审查](round-02/independent-review.md)。冻结规则和原回执保留；新候选若改变世界语义须明确版本。
- [R01 固定入口](https://github.com/L-core-dev-team/Nine-cloud/blob/6b3dff58570b1f2be8fd963b2a87816848c07baa/docs/research/transcendence/README.md)、[PR150](https://github.com/L-core-dev-team/Nine-cloud/pull/150)。配额锁修复及原 PostgreSQL 记录保留。
- 映界 PR3 基于 d7891dc 的原研发分支，PR4→PR5→PR6 依次堆叠；不要把原来领先 main 的 192 提交误并。Genesis PR3 叠在 PR2，旧 TV=1/3→0 的有限探针仍仅为研究证据。

## 剩余八轮的当前配置

保留 2 轮做最终整合与独立产品验收，其余 6 轮动态分配。第 6 轮优先检查并贯通共同写入之后的长期后果：事件、人物记忆、正文发布/取消/删除、重载与可追溯回执；根据真实缺陷选择完整闭环，同时并行推进其它高收益后端问题。文学和主动立愿/角色意愿可作为有明确版本的小型可玩对照候选，不先建第四个框架，也不把机会牌改名当原创。

每轮先 fetch 实际分支、PR head、合并与精确提交的 CI，再按差异接续。计划可以改变，但须有收益与机会成本依据。完整交接在 NEXT-ROUND.md，不能把它当能力上限。
