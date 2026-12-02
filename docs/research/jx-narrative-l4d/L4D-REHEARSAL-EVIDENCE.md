# L4d 零成本演练证据

> 运行日期：2026-11-30（Asia/Shanghai）
> 性质：**确定性夹具演练，不是真实模型文学实验，不是采用证据。**
> 付费：0 元；无外部网络请求。

## 1. 主实验演练

`l4d-rehearse.ts`：

- 8 个 mock 题（覆盖 8 类场型）× 2 个 mock 模型 × A/B/C 3 臂 = **48 行**；
- 48 次主生成；B/C 32 次运行时语义审查；48 次评测语义审查；
- 全部 `COMPLETE_UNREVIEWED`；
- A 无 trace，B/C 有 trace；A 输出无 `<prose>` 信封；
- 每行 attempts 记录 initial 稿；无 repair；
- 总费用 0。

文件：`evidence/rehearsal/rehearsal-summary.json`。完整 journal、blind key、评分与揭盲输出保留在系统临时目录，**不入库**，避免公开仓库提前泄漏臂映射。

### 1.1 L4d.2 CLI 演练（实际 `l4d:run`，不是仅单测）

在 `D:\jx-narrative-l4d-rehearsal-20261130\`（仓库外）实际运行：

| 模式 | 行数 | 生成 / 运行时 / 评测调用 | 费用 | 状态 |
|---|---:|---:|---:|---|
| main（8 mock 题×2 模型×3 臂） | 48 | 48 / 32 / 48 | 0 | COMPLETE_UNREVIEWED |
| long（12 场×3 臂×2 模型） | 72 | 72 / 48 / 72 | 0 | COMPLETE_UNREVIEWED |

journal SHA-256：main `4be3897b852f4a43133024d5e7337299e5cdb75a9951923a420c1de8aa95cbbb`；long `9a0076357c3ba5a7f3644adb97e94aefa6e9045bcd27374128d362f5f112b002`。blind key 同目录，不入库。

## 2. Repair 演练

单独 1 题、B 臂：

- 初始稿使用 `paymentInversionOutput`，出现 hard `ACTION_DIRECTION`；
- repair 稿使用 `validOutput`，hard 违规清零；
- 状态 `REPAIRED_UNREVIEWED`；
- attempts=2，generation calls=2。

文件：`evidence/rehearsal/rehearsal-summary.json`（repairDrill 段）。完整 journal 在临时目录，不入库。

## 3. 长局演练

单模型、A/B/C 三臂：

| 场数 | 行数 | 状态 | 最大 prompt 字符 | 证据 |
|---:|---:|---|---:|---|
| 12 | 36 | COMPLETE_UNREVIEWED | 2,573 | 摘要见 `long-summary.json`；完整 journal 在临时目录 |
| 80 | 240 | COMPLETE_UNREVIEWED | 2,990 | `long-summary.json`；完整 journal 在临时目录 |
| 120 | 360 | COMPLETE_UNREVIEWED | 2,999 | `long-summary.json`；完整 journal 在临时目录 |

记忆隔离：A 的 memory 为空；B/C 每臂独立，memory after 从 1 到 12/80/120。断点恢复另测：12 场中断后，scene 7 的 `memory.before=6`，scene 12 的 `memory.after=12`。

**这些数字只证明运行器与记忆隔离，不证明真实模型在 80/100 场后的文学连贯性。**

## 4. Auditor 夹具

- 24 条冻结用例；
- hard TP=9、FP=0、FN=0；precision=1、recall=1、F1=1；
- hardFalsePositiveRate=0；
- 门槛通过。

文件：`evidence/auditor-fixture-report.json`、`L4D-AUDITOR-FREEZE.json`。

**这是 oracle 夹具，不是真实 auditor 模型准确率。**

## 5. 匿名包与评分冻结

- 8 个 unit，每 unit 6 个候选，A–F 标签；
- 2 个 fixture reviewer，各 48 条分数；
- packet `leaks=[]`；无 `<prose>/<trace>`、无 `"arm"` 字段；
- 揭盲 `byArm`：A/B/C 各 32 条（16 场 ×2 reviewer）；
- 改一个评分文件后，`unblind` 抛 `L4D_SCORE_FILE_CHANGED`。

文件：`evidence/rehearsal/packet.json`；私有映射、评分、揭盲输出在系统临时目录，未入库。

## 6. 测试

- `l4d-experiment.test.ts`、`l4d-gate.test.ts`、`l4d-recording.test.ts`：**3 个文件 / 28 项通过**（L4d.2 时点）；
  - A/B/C 主实验 48 行、trace/信封/费用；
  - repair 两稿；
  - 长局断点恢复；
  - 预算前停机与 `NOT_SENT`；
  - auditor 夹具；
  - 评分冻结后改分拒绝；
  - 20 项 freeze gate 负例 + gate 失败时 fetch 0 次；
  - 2 项共享总预算/总调用负例。
- `tsc --noEmit` 通过（Node 24）。
- 新增外部 V 集入口已做 V-dev 结构检查；真实 auditor 未跑，V-final 未读。

## 7. 不能声称的事

- 不能声称 A/B/C 已有真实文学结果；
- 不能声称 C 优于 B 或 B 优于 A；
- 不能声称 auditor 模型已验证；
- 不能声称 80/100 场真实长局成功；
- 不能声称正式采用；
- 不能声称 #140 已修复；
- 不能声称 #129 已采用。
