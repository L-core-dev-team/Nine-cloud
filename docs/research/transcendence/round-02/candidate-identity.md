# R02 非生产候选身份

## 可审查坐标

| 对象 | 固定身份 |
| --- | --- |
| 仓库 | L-core-dev-team/Nine-cloud |
| 基线／目标分支 | `claude/jx-exec-r1@177d60f0584606e22e44ecfbef2099e322e373bf`，PR127 |
| R02 候选分支 | `transcendence/r02-observation-consistency` |
| 实际测试的本地代码提交 | `8f5cb05df85f115b417d5bcde40fc4ea9365dd49` |
| 远端等树代码提交 | `82d17e281e44e713873dc013d3c83786254377ff` |
| 二者相同的完整代码树 | `668581d2b2c4bb268d6958a93f45eca147d5283f` |
| 规则 | `prologue-v1.2-transcendence-r02-candidate` |
| Canon | `prologue-canon-v1.1-candidate`，复用原文件字节 |

远端通过 GitHub Git-object API 创建，因此本地／远端提交元数据与 SHA 不同；完整 tree 必须一致。最终分支还包含后续证据文档提交；其实际 head 和 tree 对照保存在关联 Draft PR 的交付检查点。下一轮先 fetch 最新分支与 PR，不把本文代码提交误认成最终文档 head。

授权来自 PROJECT TRANSCENDENCE 第 1、2 轮用户明确授权的隔离、可逆候选研发。性质为工程候选，没有生产部署、host-preview 放行或作者新摘要共同签收。Git 记录及 SHA-256 是内容身份，不是密码学作者签名。

## 启用与兼容

候选需要 `JIUXIAO_PROLOGUE_V12_REVIEW=true`、`NODE_ENV=test/development` 和原基础 plugin loader；默认关闭。V11/V12 开关互斥，生产与 T1-V2 配对运行拒绝。候选 plugin 不带旧 `reviewApproval`，不把旧审批转成 v1.2 批准。

新建存档记录新规则版本和复用 Canon 的实际 artifact hash。v1/v1.1 仍保留兼容 runtime；存档选择按 rule/canon/memory policy，v1.1/v1.2 还要求 V3 信封与精确 Canon 字节摘要。回执正文独立按回执版本选择 renderer，不按当前首选规则重释历史。旧创建幂等 key 返回原存档，没有自动迁移或换版本。

没有更改数据库迁移、共享 save schema、branch 支持范围或原先冻结的 14 个文件。额外核对 v1.1 plugin/content、复用 Canon、旧批准及其门禁等，合计 22 个身份文件与基线逐字节相同，详见 [独立身份核查](evidence/independent-identity-final.json)。

冻结摘要仍为：

```text
sha256:6bc7b69dfb0b4375e67add179c4a6d718b331066bd49bea7ef5f324b1117eab1
```

#127 原语义实际值与 pin 仍为：

```text
sha256:f305b8cf1d5dad46ce7197f9f5fea85b50cc2c9193a8eb2301dc6f18d55c352e
```

旧摘要的显式清单没有自动覆盖新增 v1.2 文件。**它只证明原底座未漂移，不能作为新规则的批准摘要。** 新实现由上述完整代码树、版本身份、[改动文件摘要](candidate-manifest.json) 与实际测试证明所约束；若后来整合 R01 配额修复，须重新计算并审查整个候选，不能照抄 R01 或 #127 pin。

## 发布和整合边界

本候选的 Draft PR 目标是 `claude/jx-exec-r1`，不直接针对 main 搬入整段研发历史。PR150 的配额与锁修复尚未包含在本树；映界 PR3、万象生 PR2 也未自动整合。本轮不合并或部署。

已存的旧回执不改，旧 v1/v1.1 的过时观察仍按原版本重放。玩家若要体验修正，应在此非生产宿主创建 v1.2 新档。正式迁移、真实 T1/model 接入和生产批准均属后续独立工作。

## 发布后扫描修正

Draft [PR152](https://github.com/L-core-dev-team/Nine-cloud/pull/152) 初始发布 head 为 `18e7b9348e82eea134b51a0d8ea05ec4fa705d43`，初始交付 tree 为 `71ce99ce2a860405debb3c9c4da03c0642394b1c`。首轮 CI 凭据扫描命中已核实的浏览器请求 UUID，后续增加精确规则例外、真实正反控制与证据记录；该跟进提交没有改动游戏代码。最终完整交付 tree 因扫描/文档文件变化而不同于初始 tree，不能混用。最新 head、对应本地提交及等树核验在 PR 检查点中；详情见 [扫描复核](secret-scan-review.md)。
