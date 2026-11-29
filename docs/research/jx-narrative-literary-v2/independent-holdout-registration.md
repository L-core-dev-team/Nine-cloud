# 独立留出测试登记（不泄露题面）

状态：**FROZEN / LIVE_NOT_RUN**。本文件是 JX-NARRATIVE 文学专项下一轮真实模型 A/B 实验的公开登记，只含哈希、配置与纪律，不含任何题面内容（无标题、人物、场景、事实、数值）。完整题面、事实核对表与评测说明保存在仓库外独立本地目录，实验完成前不入库。

## 为什么需要新题

旧冻结题（`scripts/experiments/jx-literary-v2/frozen-holdout.json`）随 Draft PR 公开后已不再是未公开盲题（见 `evaluation-v2.md` 第二节「公开后限制」）。正式采用测试必须使用候选创作者从未接触过的新题。本登记对应的即该套新题。

## 冻结信息

| 项 | 值 |
|---|---|
| holdoutId | `jx-independent-holdout-20261129-v1` |
| 冻结时间 | 2026-11-29T07:52:57Z |
| 冻结工具 | `scripts/experiments/jx-literary-v2/holdout-freeze.mjs`（全部校验通过：场数、场序、事件类型、intent/facts、独立性声明、PRIVATE 未公开） |
| disclosure / adoptionEligible | PRIVATE / true |
| 题面存储 | EXTERNAL（仓库外本地目录，路径不随仓库公开） |
| 题面 SHA-256（holdoutSha256） | `6017d0c3919b301fb1595b69fb820cb8fea8ae2b479d6d301bd80edf3bf28f72` |
| 冻结清单 SHA-256（canonical JSON.stringify 口径，即账本 frozenManifestSha256） | `82eff044c4258cc75be64c752625a8e69baf5c377331daccd83f07db6b669f17` |
| 冻结清单文件字节 SHA-256 | `25770615694fde4f532fac250b2176c92471f1aa53a3b0aa7f2ddb2e3ba179a4` |
| 采用线 SHA-256（evaluation-v2.md 第四节，空白归一） | `22c62da20bfc5fd7e8ab79728f99c1c94b33794c0f7b1c169e843f9494deb4d7` |
| 候选绑定 commit（candidateSha） | `abc5438062b8996f50b4a225885c8c79d999d6d9`（narrative/jx-literary-v2） |
| 事实核对表 SHA-256（私有文件） | `35138f0598dd27385e72f148f6c8579cdb6e1976cecf81e8d8d324bd1e016566` |
| 评测说明 SHA-256（私有文件） | `df9a7954c2bdafd47fc2133b1649a1d13c49b4589a69e1243fa3a7cd6d85ae70` |
| 运行器账本 SHA-256（私有文件，72 行 LIVE_NOT_RUN） | `2dc22a01b2031aae99a54c1a74b92e2bfc9b9065962c968e68e41e1c8b1befc3` |

## 实验计划与配置

- 3 条原创轨迹 × 6 场 × 2 独立采样 × 2 arm（baseline / jx-v2）= **72 次生成**；可先做单对 12 次试跑。题材覆盖：日常人情与复杂人物关系；资源冲突、道德两难与不可兼得的选择；交手、失败、余波与跨场后果。与旧公开题在人物、物件、事件、数值上零重叠。
- 事件类型全部属于产品 `PROLOGUE_EVENT_TYPES`（13 种）集合，由冻结工具直接对照 `prologue-v1-rules.ts` 源码校验；未编造引擎不支持的类型。
- 冻结配置：openai-chat / deepseek-flash / DeepSeek-V4.1-Flash-1017 / reasoning off / temperature 0.8 / outputMaxTokens 700 / authorized-state。
- 必须随结果报告的已知差异：700 token 与 temperature 0.8 是实验预算选择，不是产品默认（`deployment/narrative.example.json` 为 4096、未设温度）。
- 轨迹、批次、零重试、预算、盲态、条件绑定等不变量全部沿用 `live-runner.mjs` 现有实现与 `technical-contract.md` L3a 契约，不为本套题放宽。运行经冻结清单驱动（`offline-report.mjs --manifest` 或注入式 `runExperiment`），题面与账本从仓库外读取，journal 与盲态密钥写在仓库外；不修改产品代码，不改动仓库内旧 `frozen-holdout.json` 与旧账本。

## 独立性声明

设计者：doubao-main-session-20261129（非候选实现者）。设计仅读取：Canon 运行时（34 条）、`PROLOGUE_EVENT_TYPES`、`technical-contract.md`、`evaluation-v2.md`、`live-runner.mjs`、`offline-report.mjs`、`holdout-freeze.mjs` 与草稿模板、旧账本结构，以及旧公开题面（仅用于查重避重）。**未阅读**候选文学指导（literary-manual-v2 / runtime-guidance / guide.ts）、原创校准作品、作者自评、L2 评阅、结论报告或任何已生成 A/B 正文。题面是实验输入，不是标准文学答案；未预写候选应当生成的正文。

## 留出与采用纪律

1. 实验完成前，完整题面与评分材料只向实验运行器提供必要输入；候选创作模型、其作者会话与任何调优流程不得接触。
2. 候选不得先根据新题调优再复测同题。候选如有改动，须重新冻结新版本并作废旧题（冻结工具以 HOLDOUT_ALREADY_FROZEN 拒绝静默覆盖）。
3. 题面一旦公开、泄露或用于调优即作废，复测另备新题。实验完成后是否公开由作者另行裁定。
4. 评分沿用 `evaluation-v2.md` 双遍盲读、六维 0–2 与预设采用线（本登记已绑定其哈希）；本套结果与旧公开题结果分开报告，不得混算同一证据。
5. 本登记不构成对 PR #129 的接管或评审结论；本次交付未调用付费 API，72 条全部 LIVE_NOT_RUN。