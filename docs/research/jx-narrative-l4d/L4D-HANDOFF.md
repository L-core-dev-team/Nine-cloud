# L4d 交接与恢复断点

> 更新时间：2026-11-30（Asia/Shanghai）
> **2026-12-01 更新：本文件是 L4d.0/.2 历史交接。当前状态以 [`L4D6-HANDOFF.md`](L4D6-HANDOFF.md) 为准；Gemini 已停止，auditor 改为 DeepSeek V4 Pro 同家族模式。**
> L4d.2 状态：独立题库已接收并私有适配；T1–T6 门禁已修复并跑负例；仍停在 **API 凭据 + 预算授权 + 独立运行者/批准者入口**。
> 最新交接：[`L4D2-HANDOFF.md`](L4D2-HANDOFF.md)；本轮报告：[`L4D2-INTEGRATION-REPORT.md`](L4D2-INTEGRATION-REPORT.md)；准入审计：[`L4D2-ADMISSION-AUDIT.md`](L4D2-ADMISSION-AUDIT.md)。
> 本阶段没有发起任何真实付费调用。

## 1. 接任位置

- 仓库：`https://github.com/L-core-dev-team/Nine-cloud`
- 上游集成 PR：#141 `https://github.com/L-core-dev-team/Nine-cloud/pull/141`
- 上游分支：`narrative/jx-narrative-l4c-integration`
- 上游 head：`164b64800a6d97fbec44dd0bfc8dc0f1b4c500c2`
- 代码冻结点：`43e361927e7d33f4f07999b71ed4cd7235835b89`
- L4d 分支：`narrative/jx-narrative-l4d`
- L4d 工作树：`D:\Nine-cloud-wt\jx-narrative-l4d`
- L4d PR：GitHub Draft PR（stacked 在 #141 上；未合并 main）
- 候选代码 SHA：见 `L4D-ENGINEERING-FREEZE.json`

不得合并 #137/#139/#140/#141；不得为了 L4d 提前合并 stack。#140 仍是 Draft/UNSTABLE/verify 失败；#129 仍是 `NOT_ADOPTED`。

## 2. 本轮交付

### 2.1 代码

`apps/api/src/narrative-engine/experiment/`：

- `l4d-contract.ts`：8 场型、A/B/C/D1/D2 配置、任务契约、产品 baseline 输入、事实覆盖守卫、权威 trace；
- `l4d-recording.ts`：实际请求体、hash、HTTP 状态、延迟、servedModel、usage、缓存/推理 token、费用、预算门禁；
- `l4d-semantic-auditor.ts`：独立 auditor 调用，只接收 redacted 投影 + 正文；
- `l4d-runner.ts`：主实验/长局运行器，A 走产品路径，B/C/D 走引擎；断点、停机、盲映射、memory snapshot、费用账本；
- `l4d-packet.ts`：匿名包、评分冻结、揭盲、byArm 聚合；
- `l4d-freeze.ts`：正式题面/模型/预注册冻结清单；
- `l4d-mock.ts`：零成本夹具；
- `l4d-auditor-cases.ts`：24 条 auditor 验证用例；
- `l4d-auditor-eval.ts`：precision/recall/F1/误报率；
- `l4d-auditor-freeze.ts`：验证集冻结；
- `l4d-experiment.test.ts`：6 个端到端/单元测试。

`apps/api/scripts/narrative-engine/`：

- `l4d-rehearse.ts`：一键零成本演练；
- `l4d-audit.ts`：auditor 夹具/真实验证 CLI；
- `l4d-taskset.ts`：独立题面校验/manifest；
- `l4d-run.ts`：正式/ mock 运行 CLI。

修改：

- `types.ts`：`SceneAttempt`、`SceneResult.attempts`、recall metrics；
- `engine.ts`：attempts 与 recall metrics；
- `semantic.ts`：授权关系不误报。

### 2.2 文档

入口：[`README.md`](README.md)。

- [`L4D.0-ADMISSION-AUDIT.md`](L4D.0-ADMISSION-AUDIT.md)
- [`L4D-PREREGISTRATION.md`](L4D-PREREGISTRATION.md)
- [`L4D-AUDITOR-VALIDATION.md`](L4D-AUDITOR-VALIDATION.md)
- [`L4D-AUTHOR-INTERFACE.md`](L4D-AUTHOR-INTERFACE.md)
- [`L4D-COST-BUDGET.md`](L4D-COST-BUDGET.md)
- [`L4D-ANONYMITY-AND-FREEZE.md`](L4D-ANONYMITY-AND-FREEZE.md)
- [`L4D-RUNBOOK.md`](L4D-RUNBOOK.md)
- [`L4D-REHEARSAL-EVIDENCE.md`](L4D-REHEARSAL-EVIDENCE.md)
- `L4D-AUDITOR-FREEZE.json`
- `L4D-ENGINEERING-FREEZE.json`

## 3. 已验证

- API `typecheck` 通过；
- 新增 L4d 测试 6/6 通过；
- 零成本主实验 48 行、repair 演练、12/80/120 场长局、24 条 auditor 夹具、匿名包/评分冻结/改分拒绝均通过；
- A 输出纯正文；B/C 有 trace；attempts 两稿；费用 0；
- 长局断点恢复 `memory.before=6`（12 场，scene 7）；
- packet 8 units ×6 候选、无泄漏、byArm 可聚合；
- 现有 L4c.3 测试基线未在本轮重跑全量（待最终验证）。

## 4. 未完成/等待外部输入

1. **独立新题面**：已由 GLM 5.4 独立会话交付并私有适配（24 正式 + 3 备用 + 8×50 轨迹）；不再等待新题面；不得改写题面。
2. **API Key**：生成模型与独立 auditor 模型均未提供。
3. **预算授权**：L3 的 5 元授权不继承；本轮 0 元。
4. **独立 auditor 模型**：配置候选为 `gemini-3.8-flash`；真实 V-dev/V-final 验证未跑。
5. **两名独立评阅者**：未指定；评分 rubric 未校准。
6. **独立运行者/批准者**：未指定；正式 freeze 签署与执行由独立角色负责。
7. **真实 pilot**：未跑；18 场先导的平均 token、repair 率、缓存、失败率未实测。
8. **D1/D2**：未决定是否追加。
9. **80+ 长局**：没有真实连续题线；现有 8 条轨迹共 50 场，只能做 50 场探索性研究，不得拼接成 80 场。
10. **#140**：仍失败；不得声称已修复。

## 5. 恢复时先做什么

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
git status --short
git log -5 --oneline
corepack pnpm --filter @jiuxiao/api typecheck
corepack pnpm --filter @jiuxiao/api exec vitest run src/narrative-engine/experiment/l4d-experiment.test.ts
corepack pnpm --filter @jiuxiao/api l4d:rehearse
```

若远端变化，先 `git fetch`、`gh pr view 141`、`gh pr view <L4d PR>` 复核；不要凭旧截图判断状态。

## 6. 下一步入口

满足以下条件后才继续：

- 独立题面文件 + manifest + 独立性声明；
- 生成模型与 auditor 的 provider 配置、Key、价格、可用性核验；
- 正式预算授权；
- 两名评阅者与独立运行者；
- `L4D-FREEZE.json` 写入题面 SHA、预注册 SHA、代码 SHA、模型/采样、计划规模；
- 外部 V-dev/V-final SHA 与 sealed 入口已核验。

然后：

1. 真实 pilot（3 道备用题 ×3 臂 ×2 模型 = 18 场）校准预算；
2. 正式 144 场主实验；
3. auditor 两次独立验证（V-dev；V-final 由独立入口一次 sealed）；
4. 匿名包 → 两名评阅者冻结 → 揭盲；
5. 按预注册 v2 门槛裁决；未达标保留失败证据，不启用生产默认。

## 7. 禁止事项

- 不得修改 #127、UI、艺术资产、Canon、线上数据库或生产配置；
- 不得把原创研究设定写入正式 Canon；
- 不得合并 main 或部署；
- 不得复用 #129 私有题面；
- 不得在看到正式题面/正文后调优候选；
- 不得把夹具成功写成真实模型成功；
- 不得把模型自报 trace 当成独立语义证据；
- 不得把文学总分抵消严重事实错误。
