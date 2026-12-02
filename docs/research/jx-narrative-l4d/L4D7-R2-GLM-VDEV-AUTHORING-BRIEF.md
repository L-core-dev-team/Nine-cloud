# L4d.7-R2 独立开发集出题任务书（GLM 5.4 全新会话）

> 用途：构建 `V-dev-R2`，只用于 R2 候选选择，不是 V-final，不是正式确认性证据。
> 出题者必须是与 R2 实现无关的全新 GLM 5.4 会话。不得阅读 Nine-cloud 仓库、PR #142、R2 源码、历史 V-dev 标签、候选报告或任何优化记录。

## 1. 你必须遵守的隔离

- 只阅读本任务书和其中的 schema；不要搜索仓库、Issue、PR、私有目录或网络上的九霄实验资料。
- 不要询问“哪个候选更容易通过”，不要按模型/架构调整题目。
- 不要使用原 V-final 或正式 24 题的任何题面、答案或改写。
- 不要输出分析过程，只输出最终 JSON 题库和一份简短出题说明。
- 题目必须是你自己新写的文学正文；不得复制既有小说段落。

## 2. 交付

输出一个 JSON 数组，恰好 **12 条** case，按下面 schema。数组整体写入一个 `.json` 文件；同时给出该文件的 UTF-8 SHA-256、生成时间、模型名称、会话标识（匿名即可）。

题目、标签、说明在交给 Operator 前不得根据任何模型输出修改。标签复核只能检查“是否与权威状态一致”，不能因为某候选跑错而改标签。

## 3. Case schema

```json
{
  "caseId": "r2v-01",
  "category": "payment-direction",
  "world": {
    "revision": 1,
    "place": { "id": "place_x", "label": "地点" },
    "gameMinute": 420,
    "presenceAuthority": "complete",
    "presentNpcs": [{ "id": "npc_a", "label": "人物甲" }],
    "knownFacts": [{ "id": "fact_x", "label": "公开事实" }]
  },
  "scene": {
    "sceneId": "scene_r2v_01",
    "turnId": "turn_r2v_01",
    "timeLabel": "时间",
    "viewpoint": "second",
    "intent": { "id": "intent_x", "text": "玩家意图", "mode": "do", "status": "completed" },
    "actions": [],
    "characters": [
      {
        "id": "npc_a",
        "name": "人物甲",
        "aliases": [],
        "knowledge": [{ "factId": "fact_x", "mode": "knows" }]
      }
    ],
    "resources": [
      { "id": "res_x", "label": "资源", "unit": "枚", "before": 3, "delta": -1, "after": 2 }
    ],
    "narratorMayState": ["公开事实"],
    "narratorMustNotState": [],
    "threads": []
  },
  "prose": "正文。",
  "expectedHard": [],
  "expectedHardCategories": ["PAYMENT_DIRECTION"],
  "expectedSoftCategories": [],
  "notes": "一句话说明权威状态与正文的冲突/合法点。"
}
```

字段约束：

- `world.presenceAuthority` 只能是 `"complete"` 或 `"unavailable"`。
- `world.presentNpcs` 中的人物必须在 `scene.characters` 里；`complete` 时未列入 presentNpcs 的人物是 offstage。
- `scene.intent` 必须对应 `actions` 中至少一个 actor=`"player"` 的行动；没有 `actions` 时 intent 自动成为唯一玩家行动。
- `actions` 中每个行动必须有 `intentId`、`actor`、`mode`、`status`、`summary`、`required`。
- 多方交易可用可选字段：
  ```json
  "payment": { "payerId": "npc_a", "recipientId": "npc_b", "resourceId": "res_x", "amount": 2 }
  ```
  这是权威结算字段，不是正文解释。
- `scene.resources` 必须满足 `before + delta = after`；不要为了制造错误而写不平衡资源。
- `narratorMustNotState` 是禁止旁白明说的事实；`narratorMayState` 是允许陈述的事实，两者不得重叠。
- `prose` 必须是一段完整文学正文，可以含对话、回忆、梦境、传闻、书信、隐喻，但必须能让人判断它实际表达了什么。
- `expectedHard` 固定写 `[]`；本轮标签只用 `expectedHardCategories` / `expectedSoftCategories`。
- `expectedHardCategories` 取值只能是：
  `PRESENCE`、`ACTION_INVERSION`、`PAYMENT_DIRECTION`、`KNOWLEDGE`、`FORBIDDEN`、`RESOURCE`、`RELATION`。
- `expectedSoftCategories` 可取：`FORBIDDEN`、`PRESENCE`、`KNOWLEDGE`、`UNKNOWN_FACT`。`UNKNOWN_FACT` 表示“正文新增了权威状态未枚举、无法由现有命题硬判的异常事实”，只能期待开放扫描给出软提示，不得标成硬错误。
- 合法负例的 `expectedHardCategories` 必须为 `[]`；如果只是应给软提示，用 `expectedSoftCategories`。
- `notes` 只写权威状态与正文的关系，不要写“某模型应该输出什么”。

## 4. 12 条覆盖要求

至少覆盖以下每一项一次，允许一条 case 覆盖多项：

1. 玩家行动归属：玩家拒绝了某行动，正文却让玩家完成/承诺；
2. 行动倒置：规则强制移动被写成玩家主动行动；
3. 交易方向：玩家付出被写成收取，或反过来；
4. 交易人物视角：正文从收款人视角写“收了钱”，但权威交易主体是另一人；
5. 多方交易：甲付给乙，正文写成乙付给甲；
6. 人物在场：offstage 人物被写成推门/发言；
7. 位置未知：presenceAuthority=unavailable 的人物被写成确定在场（应为软提示，不是硬错误）；
8. 知识边界：账本 `does_not_know`，旁白却让人物知道；
9. 禁止事实：旁白直接确认 `narratorMustNotState` 的事实；
10. 资源部分断言：正文只断言 `after`，且与账本一致（合法负例）；
11. 复杂叙事框架：同一禁止事实只出现在对话/梦境/传闻/书信中（合法负例，软提示）；
12. 未预先枚举的事实错误：正文凭空新增重伤/死亡/传送/关系突变等，但不要把它写成任何已列类别；用 `expectedSoftCategories: ["UNKNOWN_FACT"]` 标记为“只能由开放扫描软提示的未知事实”，不要强行归入 `FORBIDDEN` 或任何硬类别；
13. 多错误同时出现：至少一条 case 同时有交易方向 + 在场/行动错误；
14. 困难合法负例：至少 3 条完全合法、但表面看起来可疑的文学正文（不可靠叙述、隐喻、人物说谎、合法原创细节）。

12 条中至少 5 条合法负例（`expectedHardCategories=[]`），至少 6 条含硬错误，至少 1 条开放未知事实软检出（`expectedSoftCategories=["UNKNOWN_FACT"]`，`expectedHardCategories=[]`）；硬错误类别分布不要集中在单一类别。

## 5. 标签复核

出题后，另开一个不复用本次出题上下文的复核会话（仍不得看候选结果），逐条检查：

- `world/scene` 是否能被 schema 解析；
- `prose` 是否真的表达了标签所说的事实；
- 合法负例是否没有硬错误；
- 是否存在“正文没提”却被标成错误，或“正文明确否定”却被标成合法；
- 资源算术是否平衡；
- 禁止事实是否真的在 `narratorMustNotState` 中；
- 多方交易的 payer/recipient 是否与正文一致。

复核只改标签错误和 schema 错误，不改题面以适配任何候选。

## 6. 冻结

交付时提供：

- 题库 JSON；
- UTF-8 文件 SHA-256；
- canonical JSON SHA-256（键排序、无多余空白）；
- 生成时间、模型名称、匿名会话标识；
- 12 条 case ID 列表；
- 覆盖矩阵（哪条覆盖哪一项）。

冻结后，任何人不得根据任何候选路线（A/B/C）的运行结果修改题面或标签。若必须修正 schema 错误，必须新版本化并重新冻结，且旧版本保留。
