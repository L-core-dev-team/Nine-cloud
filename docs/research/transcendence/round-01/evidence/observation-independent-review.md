# R01 规则—正文矛盾探针独立复核

审查者：`/root/yingjie_audit`。日期：2026-12-01（America/Los_Angeles）。仅只读审查、临时目录编译比对与内存探针；未修改任何仓库，未运行浏览器、数据库、HTTP 服务或模型。

## 结论

在 `Nine-cloud-r01-observation@177d60f0584606e22e44ecfbef2099e322e373bf` 独立运行 root 的 `docs/research/transcendence/round-01/observation-probe.mjs`，输出 `INCONSISTENCY_REPRODUCED`，四项反例成立。另编写独立内存调用序列，断言首次观察、当次回执及真实路由 clearance 条件，结论一致。

| 规则 | 新观察 | 状态与修订 | 矛盾正文 | SceneSpec 独立检查 |
| --- | --- | --- | --- | --- |
| v1 | 清障后首次 `obj_ferry/scan` | R3，`ferryState=clear`、`obstacleState=cleared`、quest completed | `clue_ferry_stuck` 正文仍称船“靠不上岸” | 仍将该 clue 绑定到 `obj_ferry`；标签“芦花渡 · 环视” |
| v1 | 清障后首次 `obstacle_rockslide/scan` | R5，同上 | `clue_rockslide` 正文仍称石堆在渡槽口 | 清障过滤已抑制 rockslide fact anchor，仅天空 ambient；不是此 anchor 仍显示 |
| v1.1 | 清障后首次 `obj_ferry/scan` | R3，同上 | 同 v1 静态正文 | 仍绑定 `obj_ferry`；标签更明确地称“渡槽淤浅” |
| v1.1 | 清障后首次 `obstacle_rockslide/scan` | R5，同上 | 同 v1 静态正文 | rockslide fact anchor 已抑制；knownFacts 仍包含“落石堵槽” |

这些是规则事件/确定性正文与场景契约层证据，不是实际浏览器像素或生产站点证据。SceneSpec 的 fact anchor 只证明可绑定对象及标签，不证明渲染器已经画出了堵塞，也不意味着输出生成图像。

## 为什么不是非法 state 或历史回忆误判

- 初始存档由真实 `AuthoritativeGameService.create` 与插件 `initialState` 创建；内存 repository 仅返回创建成功，不自行构造 state。
- 状态只经 `prepareTurn` 调用真实规则 `decide` 和 `reduce` 演进：前往作业位 → combat 清障 → 首次渡口 scan → 前往望气台 → 首次落石 scan。每步均为 `prepared` 且 receipt decision `accepted`，revision 每次加 1。
- combat 后独立断言两状态已清障、quest completed，且 `observationLog` 为空。
- 每次待测 observe 之前，独立断言该 target 从未出现在 observationLog，相关 clue 尚未拥有；之后 observe 事件为 `result=found`，event.afterRevision、receipt.resultingRevision 等于当次 R3/R5。
- 因而引用的是当次首次观察的新回执，不是把清障前旧记录作为新叙述。根因与 `resolveObservation` 的静态 clueId 选择、已知性去重，以及 fallback 直接按 clueId 读取固定 text 一致。
- 探针直接构造本地模块 runtime，未执行完整 `loadTurnPlugin` 部署/语义审批加载链。因此不能推断正式生产规则已开放，或当前站点实际运行该路径。

## 源码与构建一致性

使用仓库安装的 TypeScript `7.0.2` 对当前源码编译到系统临时目录，与被探针读取的 `dist` 比较（只去掉 sourceMappingURL 尾注与首尾空白）。以下八个 JS 内容均 MATCH：

1. `apps/api/.../p1-prologue-plugin.js`
2. `apps/api/.../prologue-v11-review-plugin.js`
3. `apps/api/.../player-world-view.js`
4. `packages/domain/.../prologue-v1-rules.js`
5. `packages/scene/.../index.js`
6. `packages/content/.../prologue/prologue-v1.js`
7. `packages/content/.../prologue/prologue-v1.rulebook-candidate.js`
8. `packages/content/.../prologue-v11.js`

最终临时编译命令均退出 0。content 是 composite 工程，临时单包比较明确使用 `--composite false --declaration false --sourceMap false --incremental false`；未改原工程配置。相关源码与执行产物相符，未发现旧构建造成这些反例。

## 精确源码边界

- `packages/domain/src/prologue-v1-rules.ts:511–556`：observe 依据 target 的 scan/study clueId、是否已知、是否过暗判断新发现；没有按 ferry/obstacle 当前状态选择有效的观察内容。
- 同文件 `:651–660`：清障任务完成将 `ferryState` 设为 `clear`。
- `apps/api/src/services/p1-prologue-plugin.ts:125–136`：当次 `observe.result` 为 found 时直接读取 clue 的固定 text。
- `apps/api/src/services/prologue-v11-review-plugin.ts:43、65` 附近：v1.1 继承基础 `narrativeFallback`；新规则版本不自动产生时态更新后的正文。
- `apps/api/src/services/player-world-view.ts:110–140`：knownFacts 从 clues 累积集合产生，无有效修订区间；v1.1 替换标签。
- `apps/api/src/routes/games.ts:69–83`：路由按已知 clue 提供静态 `factExcerpts`；真实 clearance 条件是 `view.quest.length > 0 && game.save.state.facts.obstacleState === 'cleared'`。独立序列在四个节点计算该表达式均为 true，与 root 探针注入 true 的条件一致，但本轮未发 HTTP 请求。
- `packages/scene/src/index.ts:26–52`：place + visibleObjects + knownFacts 控制绑定；clearance 仅跳过 obstacle_rockslide，未跳过渡口旧 clue。

## 下一轮设计应使用的反例

1. **先观察后清障**：R1 看见堵塞、R2 清障。R1 历史正文必须保持原样；R3 当前观察不能继续断言堵塞。不要通过删除 clue 抹掉已知历史。
2. **先清障后第一次观察**：本轮路径。没有旧知识也不能凭固定 clueId 产生当前堵塞事实；仍应允许观察已清理的渡槽、遗留痕迹或明确历史推断。
3. **清障后明确回忆旧景**：同一段正文可以合法引用“此前石堆堵槽”，但必须带历史语境，不能成为当前场景绑定。
4. **直到 R5 才获知 R1 发生的事**：区分事实生效修订/发生时间与玩家获知修订。历史事实不能因为获知晚而被当成 R5 新发生的世界变化。
5. **分支与复访**：root 在 R2 清障、另一个从 R1 分叉的分支尚未清障，两者必须各按分支和有效修订解读，不能共用“最新 clue 状态”。
6. **状态恢复或再次改变**：若后续规则允许新的堵塞，应创建新事件及有效区间，而非使旧 clue 的首次发现去重永远禁止重新观察。

建议下一轮先定义可机械验证的事实有效期和来源接口，再决定叙述策略；不要只在图层隐藏文字矛盾，也不要全局禁用历史观察。当前权威状态、玩家知识历史、当次感知与叙述使用目的需要分别可识别。
