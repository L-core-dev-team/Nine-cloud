# PROJECT TRANSCENDENCE — 连续研发记录

**第 4 轮已交付一个实跑的局部视觉候选，仍未合并、未部署。** 共 13 轮，本轮结束后剩余 9 轮。用户日期 2026-12-02（America/Los_Angeles）；机器证据使用 UTC。

- [第 4 轮报告与机会分配](round-04/REPORT.md)
- [机器可读验证、计数与限制](round-04/verification.json)
- [实际恢复起点](round-04/baseline.json)
- [候选身份与批准边界](round-04/candidate-identity.md)
- [复现与本地试玩](round-04/REPRODUCE.md)
- [主仓 Draft PR154：仅文档](https://github.com/L-core-dev-team/Nine-cloud/pull/154)
- [映界 Draft PR5：实际局部视觉候选](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/5)
- [完整第 5 轮启动提示词](NEXT-ROUND.md)

## 目前真正交付的对象

主仓实际运行仍是 `79dedeeac185d84abdf39c21a492ed048fbd87fd` / tree `b02395d4c4136814121cbe17f38a99df57afd04c`。R04 用干净检出 frozen install / fresh build 和真实 owned PG/浏览器运行，未改规则、Canon、正文、回执、数据库或 R03 工程身份；未把 R03 的完整 unit/PG 历史成绩算成本轮重新执行。

映界执行代码远端 `00ac87298502a94bc376739b57d86bd3df311e72` 与本地 `9d58084815454cc27706c539de3cd4806657252e` 同 tree `626ecafa6f349e8ffe30e3a1aee8b17c80176c12`。最终报告与原始证据远端 `83cdeb196ea500dff5463c00b5ff45f3d6309789` 与本地 `2c93c7a32f8be8f4b19b500a1e5c7827fc9a6496` 同 tree `23aa980d527769d5754849fe501a89eed3589527`。PR5 叠在 PR4 `4cd24e013b645a1396972493466111746457a08a` 上，不是 main。

新入口只接受望气台 detail 近景。未知回退文字；落石当前线索/目标/锚点一致后可见堵塞及灰鸦；清障公开见证一致后可见清后地形；捕获的正确历史可回看，重载后的未捕获历史只有原文。当前/历史、身份、scope 与修订约束真实 renderer 生命周期，迟到图像与旧层不能跨选择复活。同修订正文补齐保持画面。

真实最终浏览器 **12 PASS / 7 行动 / 9 截图 / 0 页面错误**；组件 **67 PASS = R03 保留 31 + R04 实现者 25 + R04 独立 11**。非实现者的最终证据复核为 ACCEPT_WITH_LIMITATIONS，不是另跑完整浏览器。实际两档在同一认证会话，不能扩成完整跨账户矩阵。

**三项限制继续醒目保留：** H3B2S expected 0 / actual 1 的旧语义 FAIL；清障后鸟群位置未实现，只有局部地形呈现；主仓原天光消费者尚未使用本轮准入。两张底片延迟检查直接观察原字节响应释放后的 GPU 稳定，只有鸟层另外记录真实 decode 完成。三次失败旅程、窄探针模板误标签、设置失败与原始日志均保存。

## 身份、授权与交付边界

映界 pin 指向主仓完整运行树。后来只增加报告的主仓 head 仍是不同 tree，不能直接替代运行 pin，也不能偷偷改旧 pin 放行。R04 新视觉候选状态仍为 `UNAPPROVED_INTEGRATION_CANDIDATE`；旧 native 的 sceneEligible/send/dispatch 限制不改，旧作者批准不成为新摘要签名。生产 SHA 仍未知。

用户授权自主研究、真实子代理、隔离可逆修改、实验和候选提交，不重复申请日常许可。保护生产、真实数据、其他研发成果以及刘佑林（LYL-Z）与宋俊豪（quakhiak34568-lang）的权益；真实费用、部署、破坏性数据操作、不可恢复删除、许可证和正式商业化仍需相应权限。

每轮先 fetch 实际 head、合并状态与精确提交的 CI，再读 verification。R03 最终交付 `10df973dff066fe98df28a5e2e9b45f53c5f6ddc` 的 CI46840399320 在 R04 已确认 completed/success；历史 pending 不回写，不借给新 head。R04 的最终 PR/CI 以实际提交和查询为准。源码摘要、构建产物和受控进程证据不是全部供应链形式化证明。

## 历史证据保留原位

- [R03 报告](round-03/REPORT.md)、[验证记录](round-03/verification.json)、[身份](round-03/candidate-identity.md)、[复现](round-03/REPRODUCE.md)、[PR153](https://github.com/L-core-dev-team/Nine-cloud/pull/153)。R01 配额锁已前移到 R02 派生运行候选，历史官方 PG58、独立五组与 R02 浏览器九组/十八行动属于 R03 的实际执行，不在 R04 重计。
- [R02 报告](round-02/REPORT.md)、[验证](round-02/verification.json)、[独立审查](round-02/independent-review.md)。PR152 的 head `7e4d7ae1d2a7bd2eb65b597910e344fee1ee23cd` 和 CI46830806358 成功已在 R03 恢复时确认。
- [R01 固定入口](https://github.com/L-core-dev-team/Nine-cloud/blob/6b3dff58570b1f2be8fd963b2a87816848c07baa/docs/research/transcendence/README.md)、[PR150](https://github.com/L-core-dev-team/Nine-cloud/pull/150)。保留原分支与正式审查关系。
- 映界 PR3 基于 `codex/yj-p05-visual-repair-01@d7891dc7439640cc836be19baa26c81064f823c1`；PR4 叠 PR3，PR5 叠 PR4。不把 192 个历史提交误并到 main。
- 万象生 PR2 `375e1b1e6ac4f71a3ee966f4060702bd29c69e6e` 本轮未改，仍为研究/设计阶段；TV=1/3→0 的有限探针不升级成通用安全证明或完整运行时。

## 当前判断与剩余九轮

画面来源正确与画面可在此时展示是两项不同要求。初版八组 PASS 漏过宽镜位石堆的语义授权；真实看图和独立反例才促成收窄。当前的 reader、公开投影与 renderer 已足够证明最短闭环，无依据扩建通用事实图。

第 5 轮默认先复现主仓原天光消费者，再做最小整合，缩小原主页面与伴随候选的行为差距；必要时另立工程身份，不继承批准或改写旧 pin。暂给该目标 1 轮，最终整合与独立验收保留 2 轮，另外 6 轮不冻结。文学、角色意愿和主动立愿方向仍需真实可玩对照与真人体验，模型自评分不能代替。未支持的再次堵塞、晚知早事、非 root 世界不靠合成测试冒充能力。
