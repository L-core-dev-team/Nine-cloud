# ADR 0013：同一数据库快照中的公开游戏体验

状态：R05 非生产工程候选。没有改变已签规则、历史回执、数据库迁移或生产批准。

## 问题与决定

旧主页面分开读取游戏、可见世界、历史正文和行动建议。即使每个单独字段合法，它们也可能来自不同已提交修订；旧 `read` 自身的存档与最新回执查询还可能因正常并发提交触发 `GAME_CHANGED_DURING_READ`。回执恢复接口的两次独立读取也可能返回比外层修订更晚的回执。

新增 `GET /api/games/:saveId/experience`。PostgreSQL 仓储在一个短 `REPEATABLE READ READ ONLY` 事务、同一连接中读取所有者存档、公开角色资料来源、最新回执及有限历史正文；恢复接口可在同一快照中读取指定幂等键。事务释放后，才进行玩家可见投影、场景生成、行动建议合成和可选跨仓提供器调用。事务内没有模型、HTTP 或正文生成。它可返回一个仍一致的旧快照，不保证响应完成瞬间的最新状态。

新闭合核心契约 `PlayerExperienceSchema` 包含 `schemaVersion:1`、身份五元组、修订、原公开 `game`、`view`、`story` 和 `actions`。身份为 `saveId/branchId/ruleVersion/canonVersion/canonArtifactHash`；当前仅支持已实现的 `root`。校验器核对存档、可见世界、场景站位和历史回执的身份与修订，保持 `factExcerpts` 原有字符串或段落数组形状。相同 ID 的完全相同行动合并；内容冲突则拒绝输出。

`game.save` 必须由既有 `playerSave` 白名单投影生成。提供器接收分离出的公开核心，只能在 `integrations` 中增加候选表达，不能改写核心。该边界不证明上游行动建议对所有隐藏状态均非干涉。

## 兼容性与有界性

- 旧 API 保留。正式 PostgreSQL 的 `read` 与回执恢复优先使用原子快照；旧内存接口继续兼容，不能据此声称具有原子 `experience` 能力。缺少同连接正文端口时，新端点明确返回 `EXPERIENCE_SNAPSHOT_UNAVAILABLE`。
- 原 `StoryArchive` 增加同连接读取；T1 v2 新增只读正文装配，保留原 ownership、摘要与字节校验。原 `history/story/presentation` 的生命周期锁协议不被替换；新方法只供父只读快照使用。
- 允许相同游戏修订稍后出现正文。修订不是整个体验响应的缓存版本，响应使用 `private, no-store`。
- 核心最多 900,000 UTF-8 字节，总响应最多 950,000 字节。历史页保留完整最新条目，用 `nextBefore` 继续读取更早部分；不截断回执或静默丢弃正文。单条无法装入时明确失败。
- 行动仍交给现有 `ServerTurnService` 的幂等和 CAS。已有 `acquire_item/quest/return-to-location` 建议携带 typed intent，继续走 `/api/turns`；其它原文字建议走 `/api/games/:saveId/turns`。不得把 typed 建议改成未获规则支持的新文字别名。重试保存原请求，不先检查机会是否仍出现在最新列表。
- 五个新 schema 是增量导出，原 save/event/receipt schema 与历史规则版本保持原样。没有存档升级或历史回执重写。

## 验证边界

`player-experience.integration.test.ts` 使用真实 PostgreSQL、真实 v1.2 判定与提交以及 Hono 路由；其中身份解析器是明确的进程内合成 fixture，不替代真实 Cookie/浏览器验收。T1 新用例在原隔离角色测试内证明正文可以在旧快照暂停时由 worker 提交，而旧快照仍保持原值、刷新后在同修订读到正文。独立代理的调度反例、候选失败与修复结果另存于 R05 证据。

数据库依据：[PostgreSQL 17 Transaction Isolation](https://www.postgresql.org/docs/17/transaction-iso.html)。READ COMMITTED 的快照按语句变化；REPEATABLE READ 的连续查询共享事务快照。这里没有把它表述为写入 SERIALIZABLE、安全非干涉或生产部署证明。
