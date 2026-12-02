# R04 身份与批准边界

R04 主仓只提交研究记录，不改运行源码。**报告分支 head 不等于实际运行 pin。**

| 层 | 固定身份 |
|---|---|
| 主仓文档基线 | `10df973dff066fe98df28a5e2e9b45f53c5f6ddc` / tree `59d6aba3d5c414625be795ba2d699603673ec0ef` |
| 主仓实际运行代码 | `79dedeeac185d84abdf39c21a492ed048fbd87fd` / tree `b02395d4c4136814121cbe17f38a99df57afd04c` |
| 映界 R03 基线 | `4cd24e013b645a1396972493466111746457a08a` / tree `8d1b5f32b5f0aded9f796d31832608003c9cd18e` |
| 映界 R04 远端代码 | `00ac87298502a94bc376739b57d86bd3df311e72` |
| 映界本地实际执行 | `9d58084815454cc27706c539de3cd4806657252e` |
| 上述映界代码相同 tree | `626ecafa6f349e8ffe30e3a1aee8b17c80176c12` |
| 新视觉候选 ID | `transcendence-r04-public-visual` |
| 状态 | `UNAPPROVED_INTEGRATION_CANDIDATE` |

## 摘要不能混为同一范围

- R03 主仓工程 source：`sha256:9ddec0bb5d0afc255997c701e204e76b3420f83461edaed1e813ca92c0d669c3`；aggregate：`sha256:cb25373b488824cc46f37ff16dbf94182eefa48a030cacee69042e2dbfe9aede`。本轮运行源未变。
- 映界 R03 reader 九源摘要：`sha256:f0bc0822a95fe327f11d148b8b38136ff3b7db83a2c761eb6ca0caac210d1519`，旧 pin 未改。
- 映界 R04 覆盖实际 renderer/world/media 入口的 21 源摘要：`sha256:5957ae536048e50997108d52b4407dc1d1a87bfcfb6188c48fb4d92c70b14a12`。
- 媒体 manifest SHA256：`9a69eeef92c896addf675ca759f39a8a7c51a11a809ef67b6ae2a74a4ec0a14b`。
- 最终浏览器脚本 SHA256：`35e1b27930f51e710c22d2f39788866e8bbacf851bef9b6437d31dc653f9216e`。

不同摘要对应不同输入集合，不相互替代。原始 owned-result 列出 1088 个选定构建文件及实际视觉 bundle；哈希不是全部供应链真实性或像素语义正确性的证明。真实测试进一步验证了公开状态与呈现时点，但只有一个已审近景。

## 批准仍然属于原对象

用户授权本专项的隔离研究、可逆修改、实验和候选提交。它不等于刘佑林（LYL-Z）或宋俊豪（quakhiak34568-lang）对新摘要的签名，不继承历史生产或 host-preview 批准，不变更许可证或商业条件。

旧 native 的 `sceneEligible=false`、`send=false` 与 dispatch 边界不改。本候选使用实际 renderer 的局部公开事实准入不能被写成旧 native 正式验收。生产部署 SHA 仍不可确认。

映界 PR 的目标必须是 `transcendence/r03-authoritative-companion`；主仓文档 PR 的目标是 `transcendence/r03-integrated-runtime`。不得把本轮误合到 main，或顺便合入映界原研发分支领先 main 的 192 个历史提交。未合并、未部署均需持续保持真实状态。

如果 R05 改主仓运行源码，重新计算并审查新工程身份，保留冻结规则、历史回放与旧批准对象。不要为让最新文档 tree 通过而改写 R04 或 R03 pin。
