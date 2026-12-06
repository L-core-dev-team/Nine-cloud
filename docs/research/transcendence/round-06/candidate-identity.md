# R06 候选身份与实际执行点

这是隔离的非生产工程候选，不是作者对旧摘要的新签名，也不是生产/host-preview 批准。Git commit 身份、源码摘要、实际编译运行输入和远端 CI 是不同证据，不相互替代。

## 恢复基线

| 仓库 | R06 起点 | 正确堆叠关系 |
| --- | --- | --- |
| Nine-cloud | 2608cda256b157c54394993561111ce4f9539d3c | R05 PR155，base 为 R04 69b541b；R06 叠 R05，不能直接误合 main |
| Genesis | 45d717be5d5be035d68f8518fd4f57bcc87aad3d | R05 PR3，R06 PR4 叠其上 |
| Yingjie | e22798b91d603a22badb00be9ea0d47c3e932d33 | R05 PR6，R06 PR7 叠其上；原研发链领先 main 192 提交的问题未消失 |

主仓 main 恢复时为 684aced90726dc9366cb0f156629a992c5e756a4。三条历史 PR 未合入且未被改写。生产 build SHA UNKNOWN。[原始观察](baseline.json)。

## 不变的产品身份

| 字段 | 值 |
| --- | --- |
| scope | transcendence-r06-consequence-integrity |
| authority | project-transcendence-round-06-user-authorization |
| source SHA | sha256:176ca9853a38ce5e76a8fa8edab26fc4e75389f62d0cd24f0b64fee68956f5d1 |
| semantic SHA | sha256:6c58db46730662684f7688fcc028ccdb457fb5fc354f4a6874b91a4cba83e6a0 |
| ruleVersion | prologue-v1.3-transcendence-r06-candidate |
| canonVersion | prologue-canon-v1.1-candidate |
| canonArtifactHash | sha256:04ace8867f5c52e70529a6c0f9a6eaaf647e8ab33dbcc095bd7c83e1f0b88395 |
| memory policy | r06-witness-memory-policy-v1 |
| witness visibility | r06-direct-ferry-witness-v1 |
| narrative evidence | authorized-temporal-r06-v1 |

source manifest 为 344 个 raw 输入，保留 35 个 legacy AST 入口，自动枚举实际生产树和 SQL。测试/证据文档不混入生产源码摘要；pin 本身由完整 Git tree 绑定。脚本 scripts/transcendence-r06-source-digest.mjs --check 校验 source，scripts/transcendence-r06-identity-check.mjs 通过真实构建 loader 检查十八项及十一个负控。

## 主仓实际执行提交

| 证据 | 实际 HEAD | tree / 说明 |
| --- | --- | --- |
| 非实现者独立构建、PG 反例、长会话全重放 | 484fc551afb518f21834d0d8d1af7516b2ac2114 | 8653c8d6f47fc2fd70a8721f84f3f0df1f85cf26 |
| 官方 PG 最终 68 项、首遍浏览器 | 2d2426416598a327ad72aa811adbc0ff0a8cfeab | 46f6ce1638000c2a204dd017750fc4c58e668065 |
| 第二遍实际三仓浏览器、T1 复验 | af9e5415213c3851b19136e3c6db11a028970423 | d84573954033f0ed2491b8261124f79da67b97f8 |
| 最终全仓 typecheck/build/test、四份新 HTTP fixture 回归 | 6e54e289c234dfb9697c9680c5c8a1f54d0b8808 | 产品源码与上列相同；测试和证据有后续提交 |

各点 product source 相同，不表示完整 Git tree 相同。浏览器 457 个实际编译/脚本/provider 输入前后摘要为 727e43cb18546c4a41821551757c741900163705d44404d121a89173764adb3c；T1 复验另记录 542 个输入。344/457/542 是不同 manifest，不混称“所有文件”。

后续归档与报告 commit 不是原执行 commit。最终全库 gate 时有未跟踪的 baseline/独立证据，故不宣称完整干净 release；相应状态已保留。最后只读审查比较独立验收点至 7872ed9f765a304e685f21162f18d3795d192643，344 个生产输入与 identity pin 均逐字一致。

本地开发历史与通过 Git Data 发布的远端可能 commit SHA 不同。发布保留两个远端 commit：以 R05 base 为父的 code snapshot，tree 等于独立验收点 484fc55；再以它为父的最终完整交付。仅创建最终分支与一个 Draft PR。分别实际 fetch、核对两对完整 tree 相等，再将 local/remote SHA、tree、完整范围 scan 和 exact-head CI 写入 Draft PR 正文。不能只凭摘要就称两者同一 commit。新主仓分支为 transcendence/r06-consequence-integrity。

## 两仓已发布候选

| 字段 | Genesis | Yingjie |
| --- | --- | --- |
| Draft | [PR4](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny/pull/4) | [PR7](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/pull/7) |
| branch | transcendence/r06-ferry-memories | transcendence/r06-witness-visual |
| actual remote HEAD | 2d61ba8b90693f45e4def8da0992bd78de5dd56e | 573b36eff475e481f5ca0651cde6023ae1c6bb47 |
| complete tree | 6f5c6bfdd114e09189dbfe625120569461f56c04 | ddb54d53c7795ab6f570f8dfbbbda4dcf4614992 |
| implementation/test checkout | 2b3acd5adfbb492214fcd0317b6b89e19a11984d | 5b1e4485477211474992f8b85173d5083333b94c |
| packages/runtime-r06/index.mjs SHA256 | 49778ca520d38da3082d38ca80d827340e18dfbc3ced4d809033241c9acbbd6d | bbbcbd185c5ae358812633fc134d038aa549d727deac933e6314f33759cb50a6 |
| provider | genesis-public-opportunities-r06-v1 | yingjie-public-visual-r06-v1 |
| exact-head CI success | 47618282785 | 47618290901 |

发布版本在实现点之后只增加专属 CI workflow，provider 字节不变；实际 fetch、tree equality 与差分证据在 evidence/provider-publication/verification.json。两个配置 roots 都必须是本地精确版本的绝对路径；R05/R06 配置互斥。

## 保留的旧身份

冻结 v1/v1.1/v1.2 的规则/内容、Canon 与原作者批准字节保留；v1.1 factory 的工程身份准入适配有明确窄改，不等于每个旧 wrapper 文件逐字未改。R03/R05 identity 和 digest 实现原样留存，不将新实现冒充旧批准。当前 source 与旧 aggregate 不匹配是预期拒绝，不应“修复”为放行。新 v1.3 在 test/development 显式启用，production 拒绝；T1 正向历史 host 在 R06 为 NOT_RUN_ON_R06。
