# R03 候选身份与批准边界

## 固定运行对象

主仓 base 为 R02 `7e4d7ae1d2a7bd2eb65b597910e344fee1ee23cd`，PR153 目标 `transcendence/r02-observation-consistency`。

- 代码首次本地提交：`c78b3e3f3d7af40cb9eab0144417b8d30dbbc896`。
- 实际 clean build、最终 PG/浏览器/T1 执行提交：`b6ca59b9e0003203615e504c76c6b8cfd4eb5ac5`。
- GitHub API 创建的同树远端代码检查点：`79dedeeac185d84abdf39c21a492ed048fbd87fd`。
- 完整相同 tree：`b02395d4c4136814121cbe17f38a99df57afd04c`。
- 后续证据、README、下一轮提示词与可移植 fixture 为独立交付增量，最终分支 head 以实际 fetch 为准，不伪造包含自身 SHA 的自指记录。

映界 PR4 基于 `4d359921032866ed280137803401fd24be02ff3f`，本地 `92c9f99cb493cc2afdd09e1dd0d45f969eb10df3` 与远端 `e6076a79e7f52d87a3cb0a691e266f8d715bae6b` 同树 `66e42405765c70c647225c04d6b51fbd6a44909d`。所有新增变更限于 `packages/playable-loop/companion-r03/`。最终仅两份说明文字修正的远端 head `4cd24e013b645a1396972493466111746457a08a` 与本地 `f15c8630749d5e0fe80a62e0666b01467c2d426a` 同树 `8d1b5f32b5f0aded9f796d31832608003c9cd18e`；e6076a79 继续作为代码/原始证据检查点。

## 三种不同含义的身份

1. **冻结规则 / 历史批准**：14 个冻结文件、原 P1 approval、原 normalizer 和两 Canon 等明确列举的 22 文件原字节保留。旧 pin 没有 repin；修改的 v1.1 factory 不计入保留清单。
2. **R03 工程源码身份**：原 35 AST 项 + 47 raw 项，source `sha256:9ddec0bb5d0afc255997c701e204e76b3420f83461edaed1e813ca92c0d669c3`，aggregate `sha256:cb25373b488824cc46f37ff16dbf94182eefa48a030cacee69042e2dbfe9aede`。这是本轮隔离候选身份，不是两位共同创作者的新签名。
3. **本次实际运行证据**：fresh build、实际模块路径与 dist SHA、自有 PG/data_directory、私有监听 IPC、真实 API 和浏览器。跨仓旅程对 1088 个选定 dist 文件做前后比较，aggregate `44fa8ec6dae381db3791f85a1d7e7200ebfa1844cbf22b2c43b6dd8ea63e7098`。它不等同于完整供应链或二进制防篡改证明。

pin-bearing `transcendence-r03-identity.ts` 无法自包含自身散列，精确原字节由完整 Git tree 和验证清单记录。显式清单不是任意传递依赖的形式化证明。修改绑定源码后必须明确重审身份，不允许自动生成新 pin 并当作自动批准。

## 映界固定关系

伴随消费者的九源摘要为 `sha256:f0bc0822a95fe327f11d148b8b38136ff3b7db83a2c761eb6ca0caac210d1519`，与 R03 主仓工程源码总摘要的范围不同，不能混用。其 `candidate.json` 同时要求完整 tree 等于上述主仓检查点，受跟踪工作区干净，NODE_ENV=test。

所以，主仓最终分支即使只增加报告，整体 tree 不同，也应拒绝直接作为伴随入口上游。复现应另建 pinned worktree；不要“修正”清单来绕过正常拒绝。

## 明确不继承

- production 与旧 host-preview 批准不继承；T1 + 普通 review / v1.2 组合在真实入口拒绝。
- 没有新 Canon 作者验收，v1.1 candidate 的 `receiptsComplete=false` 保持其实际含义。
- 映界旧 pin、三张 PNG、P05/B2/native-facts 与 H3B2S 不重新批准。
- 所有 PR 均为 Draft 候选，没有合并或部署。本轮身份不表示生产构建 SHA 已知。
