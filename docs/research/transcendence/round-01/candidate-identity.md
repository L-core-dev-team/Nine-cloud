# R01 非生产工程候选身份

状态：`DECISION / ENGINEERING_CANDIDATE`。适用范围：本轮候选分支中的精确本地 P1 review loader；未部署、未获得新摘要的作者共同签收、不是 host preview 发布批准。

## 授权与历史边界

授权来源为本次 PROJECT TRANSCENDENCE 第 1 轮用户指令：自主研究、可逆修复、候选实现和制度改进；保护生产、历史成果与作者权益。本轮代理据此审查并固定新的工程候选身份。记录这项工程判断不意味着 LYL 或 Bird 对新 SHA 重新作出了历史批准。

`P1_REVIEW_RULE_APPROVAL` 原名、原对象、原说明及 [2026-11-09 记录](../../../integration/2026-11-09-zod-semantic-approval.md) 保持原样。新增独立的 `P1_TRANSCENDENCE_R01_REVIEW_IDENTITY`，scope 为 `transcendence-r01`，性质为 `engineering-reviewed-nonproduction-candidate`。仓库中的 literal pin 和授权来源记录是审查及实现标识门禁，**不是密码学作者签名**：没有私钥签署，本轮新 SHA 没有作者共同签收。

精确的本地 `p1-prologue-plugin.js` review 路径选用新身份；`NODE_ENV=production` 仍在导入插件前返回不可用。未知 scope、历史 scope 冒用新摘要、新 scope 携带旧摘要，以及伪造身份性质或来源均被拒绝。正式 `preview-1` 入口继续绑定历史对象，不继承新工程身份；缺少 host approval、以新 pin 冒用 host approval 或用旧 pin 加载当前实现都不能放行。**旧 host-preview 批准会拒绝新源码树**；保留历史审批输入不构成历史发布链对本候选的兼容保证。

rule/canon/action/combat/memory policy 的版本元组不变；review scope 不写入存档、回执或事件，未引入回放版本迁移。修改的是持久化准入语义和对应的工程审查身份，不宣称所有运行语义与历史版本等价。

## 为什么原门禁拒绝是正确的

基线为 main `684aced90726dc9366cb0f156629a992c5e756a4`。配额与锁顺序修复为 `35600aa4198831131b4f17d28174569038f89667`。旧 source digest 已包含 `npc-memory-turn-transaction.ts`，因此为 accepted turn 增加共享 owner 锁会真实改变实现摘要。直接运行旧门禁得到 `P1_REVIEW_RULE_SEMANTIC_MISMATCH`，不是测试噪声。

该摘要采用显式文件清单，不自动追踪 import。只替换旧 pin 会遗漏新 `account-save-lock.ts` 的实现内容。因此本候选把共享锁模块与 `postgres-cloud-save-repository.ts` 一起纳入 source digest，保留旧清单全部条目和旧 normalizer。没有排除配额逻辑、放宽 AST 归一化或将失败改成警告。

| 身份 | 实现摘要 | 聚合语义摘要 |
|---|---|---|
| 历史 P1 | `sha256:bdca5ebb4f91ec82b3e9269f05c974e971bf886ccc03c55bdb75c30b00860057` | `sha256:8b938f92e0427ef03b44a7fe6cb90f8fb208e9ca7140a316dae187dfdd422006` |
| R01 工程候选 | `sha256:4576e6c27060aad51f96535e6d0131bfeb59bda03e5dbe9066ecaee8f60c6fcc` | `sha256:90061801f902a25f6d7f988f8c879b72128e563c6457327e91ba174208d3bb48` |

[机器证据清单](candidate-identity-manifest.json) 保存基线与候选的完整逐文件摘要，以及新增、变更、移除清单。旧清单中 31 项不变；4 项变更是回合事务、插件身份引用、review loader、摘要脚本自身；新增 2 项，无删除。摘要格式仍为 `jiuxiao-p1-runtime-ast-v2`，TypeScript compiler API 为 `6.0.2`。历史批准说明和 byte manifest 的原始文件 SHA 也保存在其中。

该 JSON 是可复算的证据，**不是运行时批准输入**。loader 只接受代码中独立固定的 literal SHA，不读取 JSON 将任意新计算结果自动批准。未来任何受绑定逻辑的修改仍会改变摘要并触发拒绝，必须重新说明差异及适用授权；生成清单本身不提供授权。

## 验证与复现

定向验证覆盖真实 loader 对候选的接受、规则 payload 变化拒绝、scope/pin/性质/来源冒用拒绝、生产在导入前拒绝，以及 host preview 的独立门禁。另在临时完整 source 树中改变共享锁的实际 SQL 参数，重算整体 source 和聚合摘要，验证原固定 pin 拒绝该 AST 变化。清单测试同时校验两个新增边界文件确实被绑定，实际候选摘要与静态 pin 一致，delta 与基线/候选逐文件清单一致。

```sh
node scripts/p1-rule-semantic-source-digest.mjs
pnpm --filter @jiuxiao/api typecheck
pnpm exec vitest run apps/api/src/services/p1-review-rule-approval.test.ts apps/api/src/services/turn-runtime.test.ts apps/api/src/services/rule-semantic-fingerprint.test.ts apps/api/src/services/preview-release-runtime.test.ts
```

定向命令实际通过：4 个测试文件、170 项测试、0 跳过；API TypeScript 检查通过，`git diff --check` 通过。未执行的全套或生产验证不由本文代为声明。`scripts/build/t1-authority-ci.mjs` 的负例预期改用新工程 pin，但 PENDING T1 patch 仍必须被真实 loader 拒绝；没有将该 patch 改为已批准。

实际执行该 T1 脚本时，原 `t1-authority.PENDING.patch` 在新增 owner 锁附近发生上下文冲突，尚未进入其语义拒绝断言。原补丁原字节保留，另提供 [R01 上下文适配副本](t1-authority.transcendence-r01.PENDING.patch)：只改变一个 hunk 的坐标和 3 行上下文，所有补丁新增/删除代码逐字一致，owner 锁仍位于 account/save 锁之前。脚本明确选择此仍为 PENDING 的副本，没有任意补丁 fallback。机器清单保存两份原始 SHA 和相同的新增/删除代码 SHA；测试复核它们。独立代理核对了逐字差异、`git apply --check` 与应用后的锁位置。

适配后在专用 loopback PostgreSQL **17.12**、合成数据库及 disposable 源码副本中实际运行 T1 脚本，退出码 **0**。PENDING 实现摘要为 `sha256:4a11017fa4cb84c57859ef7f21fdc00cbc40697b469520445c06c3f116cae747`，聚合为 `sha256:6d922a45ec2aa721e889fdee8898bdfd335f37765367c212cb427b8addd179be`；真实 loader 按新工程 pin 精确拒绝，回执为 `rejected_by_exact_local_loader`。随后 `narrative-publication.integration.test.ts` **7/7 通过**；专用临时数据库、角色和源码副本已清理，PG 已停机。旧补丁应用失败与适配后成功是两次不同实验，均保留原始日志，不能把第一次改记为成功。完成该适配后，前述 4 文件 170 项定向测试及 API tsc 再次通过。

## 后续与回退

正式发布仍需针对最终完整实现独立办理对应权限及 host artifact，不能把本记录作为生产批准文件。review 身份切换可以独立回退；回退后带配额修复的源码会再次被旧 pin 拒绝，这是一致性保护。若需回到历史可运行状态，应在隔离候选中一起回退相应实现，而不能保留变化并静默放宽门禁。历史记录和源摘要清单应继续保留。
