# 三仓接口与阅读边界

查询日期：2026-12-06。三个仓库都是公开库。本轮只读映界和万象生，没有推送，也没有改它们的文件。

## 主仓 Nine-cloud

- 仓库：https://github.com/L-core-dev-team/Nine-cloud
- 默认分支 `main`：`684aced90726dc9366cb0f156629a992c5e756a4`（2026-11-27，合并 #126）。
- 文学研究不要从 `main` 读。用 [历史源码索引](HISTORICAL-CODE-INDEX.md)。
- 与另外两仓相关的现行契约在 N3-H：
  - `packages/contracts/src/narrative-n3.ts` 的 `NarrativePresentationPort`、`VisualSceneIntent`、`NarrativeSceneScopeV1`。
  - `apps/api/src/narrative-engine/n3/extension-contract.ts` 的 `acceptsVisualCallback`、`projectLetterFor`、`projectTransfers`。
- N3 README 写明：当前 `VisualSceneIntent` 绑定回合和修订，映界对接状态是 `NOT_INTEGRATED`。导出的卷宗 JSON 不能回灌为权威事件。

## 映界 Nine-cloud-Yingjie

- 仓库：https://github.com/L-core-dev-team/Nine-cloud-Yingjie
- 公开元数据：默认分支 `main`，描述是随文字剧情变化的视觉游玩模式。
- `main` 头：`62f3260fc391ea10349bd792c1c77875e76665c7`（2026-11-19，开工任务书）。这份 README 仍写着早期私有仓库地址，并写“尚无可运行的映界应用”。那是 `main` 的文档状态。
- 后续工程不在 `main` 上。公开分支包括 `codex/yj-01` 到 `codex/yj-13`、`codex/yj-p02` 至 `yj-p05`，以及 `transcendence/r01-yingjie`、`r03-authoritative-companion`、`r04-authoritative-visual`、`r05-unified-consumer`、`r06-witness-visual`。
- 本轮抽到的 `transcendence/r06-witness-visual` 头是 `573b36eff475e481f5ca0651cde6023ae1c6bb47`。Pro 若要判断映界实现进度，必须另取该分支和 `main` 的差异，不能用开工 README 代替。
- `docs/repository-baseline.md` 把主仓核查钉在 `1bd7bb5ff6e6221378a7cb1292e559fb19bfbfbc`。那早于 N3-H。视觉接入不能假设自己已经消费 N3-H 的 `VisualSceneIntent`。
- 阅读顺序以映界 `main` 的 `docs/task-briefs/YJ-START-01-project-kickoff.md` 为规划入口，以 `transcendence/r06-witness-visual` 为本次看到的最新视觉分支名。

## 万象生 Nine-cloud-Genesis-of-Destiny

- 仓库：https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny
- `main` 头：`05ee00f10f46a7bcb84b1da4f5f2617d645ea72e`（2026-12-01）。README 状态是 `DESIGN_BASELINE_PUBLISHED / HANDOFF_READY / IMPLEMENTATION_NOT_STARTED`。
- 设计入口是 `docs/design/FINAL.md`。与文学直接相关的是 `docs/design/03-NARRATIVE.md` 和 `docs/design/06-ARCHITECTURE.md`。
- README 的边界句：九霄世界规则决定事实；万象生提供机会与合法行动；文学与视觉呈现已授权的事实。AI 不直接发放权益、不决定概率账本、不替玩家行动。
- `main` 之外还有 `transcendence/r01-observation-equivalence`、`transcendence/r05-public-opportunities`、`transcendence/r06-ferry-memories`。本次抽到的 `r06-ferry-memories` 头是 `2d61ba8b90693f45e4def8da0992bd78de5dd56e`。
- 仓库声明初期不修改主仓、文学候选、映界和生产数据库。N3-H 也没有把万象生接进运行时。

## 研究时的依赖方向

主仓持有权威回合、存档修订和 N3-H 呈现契约。映界消费视觉意图，但 N3-H 文档仍写未集成。万象生设计自己的机会与行动循环，并声明事实权留在九霄规则。三套导演、三套记忆或三套结算都不能从“仓库同时存在”推出“已经共用一个运行时”。

Pro 比较接口时，至少同时打开：

1. N3-H 的 `narrative-n3.ts` 与 `extension-contract.ts`。
2. 映界 `main` 的需求文档，以及 `transcendence/r06-witness-visual` 的实际代码。
3. 万象生 `docs/design/03-NARRATIVE.md`、`06-ARCHITECTURE.md`，以及 `transcendence/r06-ferry-memories` 是否已经超出设计基线。
