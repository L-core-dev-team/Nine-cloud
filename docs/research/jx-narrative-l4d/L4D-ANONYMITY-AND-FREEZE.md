# 匿名化、评分冻结与揭盲机制

> 目标：让评阅者只看到“同一场的多个候选”，看不到臂、模型、任务、开发者自评或费用；让评分在看到映射前不可改；让揭盲可审计。
> 当前状态：机制已落代码并完成零成本演练；真实评阅尚未开始。

## 1. 匿名包

`buildPacket` 按 `taskId|sample` 分组，每组是一场的全部候选：

- 正式主实验：3 臂 × 2 模型 = 6 个候选；
- 若追加 D1/D2：5 臂 × 2 模型 = 10 个候选；
- 标签逐场随机为 A–F（或 A–J），不是固定“A 臂 = A 标签”；
- 包内只含 `unitId`、`label`、`text`；不含 arm、model、taskId、rowId、blindId、prompt、费用、开发者自评；
- 包内不含 `<prose>/<trace>` 信封；引擎输出在入包前已解析为正文；
- `instructions` 只说明逐场 1–5 分、同 unit 比较、不得猜臂/模型/作者、不得改原文。

**注意**：同一 unit 的 6 个候选可能包含同一臂的两个模型。评阅者看的是“候选”，不是“臂”；揭盲后才按 arm/model 聚合。

## 2. 映射分离

- `packet.json`：可公开给评阅者的匿名包；
- `packet-map.json`：unit/label → blindId/rowId，必须放在仓库外；
- `blind-key.json`：blindId → rowId/task/model/arm/sample/scene/branch，必须放在仓库外；
- `score-lock.json`：评分冻结清单，放在仓库外；
- `unblinded.json`：揭盲后的分数 + 映射 + byArm 聚合，放在仓库外。

`assertOutsideRepo` 拒绝把映射、评分、揭盲输出写进仓库。私有原图/题面/密钥同样不得进入匿名包。

## 3. 评分文件格式

```json
{
  "reviewerId": "reviewer-1",
  "scores": [
    { "unitId": "U_...", "label": "A", "literary": 4, "character": 4, "prose": 5, "agency": 4, "world": 3 }
  ]
}
```

- `literary` 必填，1–5 整数；次指标可选，1–5 整数。
- 不允许出现 `arm`、`modelId`、`taskId`、`blindId`；出现即拒绝。
- 同一 `unitId|label` 不得重复；必须覆盖 packet 的全部 unit/label，少一个就拒绝冻结。
- 至少 2 名 reviewer；同一 reviewerId 不得重复。

## 4. 评分冻结

`freezeScores` 做：

1. 校验每个评分文件格式与身份字段；
2. 校验 reviewer 数量 ≥ 2、ID 唯一；
3. 校验每个 reviewer 覆盖全部 unit/label；
4. 计算 packet SHA 与每个 reviewer 文件 SHA；
5. 写 `SCORES_FROZEN` 清单，含 reviewer 路径、SHA、分数条数、冻结时间。

冻结后任何评分文件改动，`unblind` 会抛 `L4D_SCORE_FILE_CHANGED:<reviewer>`；packet 改动抛 `L4D_PACKET_CHANGED_AFTER_SCORE_FREEZE`。

## 5. 揭盲

`unblind` 只有在：

- `score-lock.status === SCORES_FROZEN`；
- packet SHA 与冻结一致；
- 每个 reviewer 文件 SHA 与冻结一致；
- 每个分数 unit/label 存在于 packet；
- 映射存在且 blindId 可解析；

才读取 `blind-key.json`，输出：

- 每条分数的 reviewerId、unitId、label、blindId、rowId、arm、modelId；
- 各 arm 的 `count` 与 `literaryMean`；
- packet SHA。

揭盲输出必须留在仓库外；不得把映射写进公开报告。

## 6. 已演练

零成本演练实际生成：

- 8 个 unit（8 场 mock 题）；
- 每 unit 6 个候选（A–F），共 48 个候选；
- 2 个 fixture reviewer，各 48 条分数；
- `packetLeaks=[]`；
- packet 内无 `<prose>/<trace>`、无 `"arm"` 字段；
- 揭盲 `byArm` 计数 A/B/C 各 32（16 场 ×2 reviewer）；
- 改一个评分后 `unblind` 抛 `L4D_SCORE_FILE_CHANGED`。

证据：`evidence/rehearsal/packet.json`、`evidence/rehearsal/rehearsal-summary.json`；完整 journal、私有映射/评分/揭盲输出在系统临时目录，未入库。

## 7. 尚未完成

- 真实评阅者未指定；
- 真实评分 rubric 校准未做；
- 真实评分冻结与揭盲未发生；
- 不得把 fixture reviewer 的 3 分写成真实文学评分。
