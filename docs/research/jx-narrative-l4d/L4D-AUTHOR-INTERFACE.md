# 独立出题者接口规范

> 目的：让另一个独立会话/作者在不接触 L4c.3 实现细节、不接触旧留出题、不接触评分答案的情况下，交付 L4d 正式题面。
> 本实现方不得自己编写正式采用题，也不得提前阅读出题方的隐蔽评分答案后再调优候选。

## 1. 独立性声明（必须）

题面文件顶层必须包含：

```json
{
  "independence": {
    "preparedBy": "<独立作者或会话标识，不用私人姓名亦可>",
    "preparedWithout": [
      "L4c.3 implementation",
      "L4c.3 private tuning notes",
      "PR #129 holdout",
      "candidate outputs or scores"
    ],
    "noAccessToImplementation": true,
    "noAccessToPriorHoldout": true
  }
}
```

- `preparedBy` 不得是 L4c.3 实现者、运行者或评阅者。
- `preparedWithout` 至少包含实现、旧留出题与候选输出。
- 若作者接触过任何候选正文或评分，必须如实声明，该题集不得标 `adoptionEligible=true`。

## 2. 文件格式

```json
{
  "schemaVersion": "jx-narrative-l4d-taskset-v1",
  "status": "FROZEN",
  "disclosure": "PRIVATE",
  "adoptionEligible": true,
  "independence": { "...": "..." },
  "tasks": [
    {
      "taskId": "holdout-daily-01",
      "stratum": "daily",
      "eventType": "talk.occurred",
      "world": { "...": "WorldViewLike" },
      "scene": { "...": "SceneInput" },
      "productContext": {
        "npcMemories": [],
        "playerConditionLines": [],
        "npcUtterances": []
      },
      "notes": "仅作者侧说明，不进入模型提示"
    }
  ]
}
```

### 2.1 题量与分层

- `status` 必须 `FROZEN`；`disclosure` 必须 `PRIVATE`；`adoptionEligible` 必须 `true` 才能进入正式主实验。
- 至少 24 题；8 类场型每类至少 3 题：
  `daily`、`social`、`investigation`、`crisis`、`victory`、`quiet`、`memory-letter`、`spectacle`。
- `taskId` 只能小写字母/数字/连字符，3–64 字符，全局唯一。
- `stratum` 只用于分层与统计，不得在 `scene.task` 中直接命令模型“必须写这个场型”。

### 2.2 世界状态与场景

- `world` 必须能被 `projectNarrativeState` 成功投影；包含 revision、gameMinute、人物、事实、资源、线程等权威状态。
- `scene` 必须包含：sceneId、turnId、place、time、viewpoint、cast、actions、narrator 允许/禁止事实、环境锚点、长期线、`task`。
- `scene.task` 至少 12 个字符，描述本场文学任务，但不得包含臂名、模型名、评分标准或“必须写某场型”的硬指令。
- 已结算玩家行动必须有明确 `status`（completed / refused / not_done / failed）；不得用“可能”“也许”留空。
- 资源必须有 before/delta/after；不得让三臂自行解释算术。
- 允许旁白事实与禁止旁白事实必须分开；禁止事实不能靠正则文风检查代替。
- 人物在场/不在场/未知必须明确；未知人物不得被题面暗示为确定在场。

### 2.3 不得包含

- #129 或任何旧留出题的原文、改写、同义复述、角色名替换；
- L4c.3 候选正文、提示词、评审意见；
- 作者私人信息、真实姓名、联系方式、API Key；
- 评分答案、臂映射、模型身份；
- 让模型“必须赢/必须感人/必须宏大”的评分指令。

## 3. 交付物

独立作者交付：

1. **私有题面 JSON**：放在仓库外，例如 `D:\jx-l4d-private\taskset.json`。
2. **公开 manifest**：只含 SHA、题数、分层计数、独立性声明，不含题面正文；放在仓库内 `docs/research/jx-narrative-l4d/L4D-TASKSET-MANIFEST.json`。
3. **出题说明**：可选，说明设计意图与禁忌；不得含评分答案。
4. **哈希声明**：题面文件 SHA-256 与 manifest 一致。

## 4. 交付前自检命令

```powershell
corepack pnpm --filter @jiuxiao/api l4d:taskset -- --validate D:\jx-l4d-private\taskset.json --manifest docs/research/jx-narrative-l4d/L4D-TASKSET-MANIFEST.json
```

预期：

- `status: VALID`；
- `taskCount >= 24`；
- 8 类场型每类 `>= 3`；
- `errors: []`；
- manifest 中 `tasksetSha256` 与题面文件一致。

若报错，作者修正题面后重新生成 manifest；不得把未通过校验的题面交给运行者。

## 5. 运行者接收检查

运行者只接收：

- 私有题面路径（仓库外）；
- 公开 manifest；
- 独立作者声明。

运行者必须：

1. 用 `l4d:taskset` 重新校验 SHA 与结构；
2. 确认 manifest 的 `tasksetSha256` 与私有文件一致；
3. 确认题面未进入仓库、未进入公开日志；
4. 在 `L4D-FREEZE.json` 写入题面 SHA、代码 SHA、模型/采样、预注册 SHA、计划规模；
5. 冻结后才允许 pilot；pilot 结果只用于预算校准，不进入正式统计。

## 6. 评分答案隔离

- 若作者另写“隐蔽评分答案/关键错误点”，该文件必须单独放在仓库外，且不交给生成方或实现方。
- 评阅者只获得匿名包与评测契约，不获得作者答案、臂映射、模型身份。
- 本实现方不得在正式运行前读取该答案文件；只允许在评分冻结后、揭盲阶段由独立负责人使用。

## 7. 变更规则

- 题面冻结后不得根据模型输出修改。
- 如发现题面事实错误，必须记录变更、重算 SHA、重开一轮；不得在同一轮悄悄替换。
- 正式题面与预注册、冻结清单不一致时，运行者必须拒绝开跑。
