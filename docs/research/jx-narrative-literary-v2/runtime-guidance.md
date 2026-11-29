# V2 运行时执笔指导与技术边界

实际代码源：`apps/api/src/narrative-literary/guide.ts`。本文件供作者审阅；工程以代码和聚焦测试为准，不把整份文学手册注入模型。

## 通用核心

> 从这一场里最难开口或最难下手的一件事写起，不复述状态表。让人物用他自己的办法争取他在意的东西，也让另一个人有自己的算盘；人物可以幼稚、误判、词不达意，不必句句准确。对白、心理、幽默、留白、直接抒情和宏大意象都可用，由这场的情况决定。句长随情势；少用“不是……而是……”式的纠正句，不用旁白替读者总结意义。事实、资源、位置和知情范围只取输入，失败也有内容，代价不得消失。写完当前场面即收束，把下一步留给玩家。

L2 修订说明：V2 原核心是一组原则（"让欲望进入动作"），低成本模型拿到原则后容易复述原则。修订版把入口改成动作（"从最难开口的一件事写起"），并直接禁止两种在原创校准里被证实会传染的惯性——格言式纠正句与旁白总结。字符数由 +276 增至 +361（见 `evidence/token-report.json`），仍远小于任何一段记忆。

## 场景段

场景只从已提交事件类型确定，不分析玩家自由文本来决定情绪。前缀匹配的对象是 `packages/domain/src/prologue-v1-rules.ts` 实际发出的事件：`move.*`、`cultivate.attempted`、`item.acquired / item.consumed / item.depleted`、`talk.occurred / talk.topic_learned`、`combat.resolved`、`observe.result`、`quest.*`。L2 修复前，`item.consumed`（产品里真正的"用掉了"事件）会落入 daily 并被要求写得轻快；现已归入 aftermath。`injury.*`、`world.calamity` 等前缀为 R1 规划中的事件族预留，规则未发出前不会触发。

| 场景 | 触发优先级与例子 | 执笔段 |
|---|---|---|
| combat | `combat.* / duel.* / attack.*`（现为 `combat.resolved`） | 先交代位置、先后与可感知目标，再写招式；选择须改变处境，伤势和消耗留在身体上。高手可以快，胜负依据不能消失。 |
| cultivation | `cultivation.* / cultivate.* / breakthrough.* / tribulation.*`（现为 `cultivate.attempted`） | 写修炼对呼吸、感官、时间或认知的具体改变；可以奇异宏大，仍须服从回执的境界、成败与代价，不另造功效。 |
| epic | `world.calamity / world.history / realm.war`（预留） | 以可感细节承接巨大尺度，让个人选择与众人行动相撞；长句、反复和升华可用，宏大须来自事件而非形容词堆砌。 |
| aftermath | `injury.* / death.* / resource.lost / resource.consumed / item.consumed / item.depleted / relationship.*` | 让损失进入动作、关系和环境，不急于解释意义；余波中允许生机、尴尬甚至不合时宜的玩笑。用掉的东西就是用掉了，正文里它留下的空位要能被看见。 |
| dialogue | `talk.* / dialogue.*`（现为 `talk.occurred / talk.topic_learned`） | 让人物按各自见识与目的说话；直言、停顿、转题和答非所问皆可，言外之意须有情境依据，不强迫每句藏秘密。一个人可以说错、误解对方，或只回答自己想答的那一半。 |
| daily | 其他已提交事件（现为 `move.*`、`observe.result`、`quest.*`） | 从生计、惯习或小误会进入；趣味来自人物性情与利益，不让日常承担生硬的世界观说明。修仙世界的日常有自己的价钱和信用：符纸、灵田的水、修士在凡人面前欠下的人情。 |

一场同时有交手和对白时优先 combat，避免对白段覆盖动作账；`combat.resolved` 与 `item.consumed` 同场亦归 combat，因为交手段本身要求"伤势和消耗留在身体上"。`talk.occurred` 与 `item.consumed` 同场归 dialogue（付钱是一种对话）。这里的分类只选择表达指导，不推断事件是否成功、不增加事件。

## 不进入运行时的内容

- 文学研究、作品名称和长篇方法说明；
- 公开校准正文和教学反例；
- 未公开题线的答案；
- 私有人设、原图、本机路径和其他存档正文；
- 根据玩家句子临时猜测的“你该写得悲壮/搞笑”。

## 模型无关与成本

核心与场景段都是短中文文本，不依赖某一供应商的专有协议。默认关闭时请求与基线逐字节相同；开启后仍使用同一底层模型配置、同一输出上限和同一传输协议。实际离线差异见 `evidence/token-report.json`（L2 修订后 +361 字符；cl100k +340，o200k +244），真实速度、费用和文学收益均为 `LIVE_NOT_RUN`。
