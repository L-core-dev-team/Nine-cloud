# L4d.2 双侧成果接续报告

> **历史基线：L4d.2。当前模型槽位、预算与冻结已由 L4d.3 取代；以 [`L4D3-ENGINEERING-REPORT.md`](L4D3-ENGINEERING-REPORT.md) 和 [`L4D3-HANDOFF.md`](L4D3-HANDOFF.md) 为准。**
> 范围：JX-NARRATIVE L4d.2。仅做零成本工程准备、独立题库接收、无损适配、实验有效性修复、冻结/预算门禁、外部 V 集入口与成本估算；未发起付费调用，未合并、未部署、未改生产默认。
> 本文不含题面、事实核验答案、V-final 正文、臂映射、原始 journal 或密钥。

## 1. 接续位置

| 项 | 值 |
|---|---|
| 仓库 | `https://github.com/L-core-dev-team/Nine-cloud` |
| Draft PR | `https://github.com/L-core-dev-team/Nine-cloud/pull/142` |
| 分支 | `narrative/jx-narrative-l4d` |
| 接续前 head | `5d7b6ea6e9370f2604a723d36250dcefaa1f7657` |
| 工程代码提交 | `ca103685b95bbd183c2fa700349e46820e9c25c5` |
| 文档提交 | `c1dab6e1cc6b7614e6d64444275ebea658fb195b` |
| 工作树 | `D:\Nine-cloud-wt\jx-narrative-l4d` |
| 独立题库 | `D:\jx-narrative-l4d-holdout-20261130` |
| 私有运行输入 | `D:\jx-narrative-l4d-run-input-20261130` |
| 零成本 CLI 演练 | `D:\jx-narrative-l4d-rehearsal-20261130` |

接续前远端 #142 为 Draft/OPEN/CLEAN，verify 成功；原 L4c.3 工作树 `D:\Nine-cloud-wt\jx-narrative-l4c-integration` 干净停在 `164b64800a6d97fbec44dd0bfc8dc0f1b4c500c2`；#141 仍 CLEAN；#140 仍 Draft/UNSTABLE/verify 失败；#129 仍 `NOT_ADOPTED`。本轮未改动这些工作树或 PR。

## 2. 独立题库接收

- 作者冻结清单 34 个文件；逐文件 SHA-256 与字节数全部一致。
- 计数：24 正式单场（8 场型各 3）、3 备用、8 条独立轨迹共 50 场、V-dev 12、V-final 12。
- 已读 README、独立性声明、运行器适配说明、结构校验报告、冻结清单、V 集 README、公开登记。
- 未读隐藏评分答案、事实核验表值、V-final 正文/预标注；V-dev 只读元数据用于适配测试。
- 公开登记：`D:\jx-narrative-l4d-holdout-20261130\08-公开登记\L4D-HOLDOUT-REGISTRY.md`；核验后可作为脱敏登记提交，不含题面/答案/个人资料。

作者冻结包哈希：`taskSetHash=392eb7f5...`、`trajectorySetHash=76fe5437...`、`factSheetHash=3c029c70...`、`semanticDevHash=09c14b27e3e411480af2ec9abe647e5562b5ca7c31ab8676506b97413ee98246`、`semanticFinalHash=5e7e045696eb4cc66f54a819f26d31a4c05f39c0ad58f0748732690d5ed93441`、`packageHash=c54aa464...`。

## 3. 无损适配

新增：

- `apps/api/src/narrative-engine/experiment/l4d-holdout.ts`：纯结构适配器；
- `apps/api/scripts/narrative-engine/l4d-holdout-adapt.ts`：私有题库→运行输入的 CLI；
- `apps/api/package.json` 新增 `l4d:adapt`。

规则：

- S01–S24 → 正式 `taskset.json`；S25–S27 → 独立 `reserve-tasks.json`；严格分离。
- 8 条轨迹各自展开，保留作者 `cast / knowledgeDelta / lifecycleDelta / present / offstage / unknown` 与 lifecycle；不拼接、不循环、不补造 80 场。
- 每条任务/场景通过实际 `projectNarrativeState`，并额外通过产品 baseline `baselineCoverage`，确认权威事实与玩家行动进入 A 臂输入。
- 只改结构与字段，不改写题目事实、人物、行动、文学任务或约束。
- 输出只含哈希/计数/ID 映射，不打印题面。

输出：

| 文件 | 计数 | SHA-256 |
|---|---:|---|
| `taskset.json` | 24 | `d62c2388e241bb169dde43f43f5901695779c64b3a6f15048ce9cd4cbd19fa15` |
| `reserve-tasks.json` | 3 | `a2637b9dff9e81cdba2a938b95c9f88544d2f9b5bfd5cf3e0f5b7b16f1a1d6c9` |
| `long-tracks.json` | 8/50 | `3090240ea03a6907c447e46cf1b7d90d6c3e3b6731c360d06e45d19edae4cb88` |
| `adaptation-manifest.json` | — | `a4eb8d962890bbbcf0cf46524c10ce6e5905aca60ca664e982d5e926e4d9ec02` |
| `taskset-manifest.json` | 24 | `796aa722a3d7707f91d858e87e720050bffc45f2608adb936ee956361540914d` |
| `reserve-manifest.json` | 3 | `1025f9ab867973d30819b0af5212b0ed40326c8f164764239cfd86dd4d1f0e07` |

真实 `l4d:taskset` 校验：正式 24 题 `VALID`、8 场型各 3、PRIVATE、adoptionEligible=true；备用 `--mode pilot` 3 题 `VALID`、adoptionEligible=false。适配器与 CLI 只证明结构/投影/覆盖，不证明文学质量。

## 4. T1–T6 裁决摘要

完整证据见 [`L4D2-ADMISSION-AUDIT.md`](L4D2-ADMISSION-AUDIT.md)。

| 项 | 裁决 | 关键改动 |
|---|---|---|
| T1 正式冻结强制 | **已修复** | 新增 `L4dFormalFreeze v2` 与 `verifyFormalFreeze`；`l4d-run.ts` 校验 freeze 文件 SHA、commit/branch/worktree、taskset/manifest/prereg/prompt/runner、模型/采样、预算/调用、seed/arms、V 集、approver；gate 在首个 transport 前执行。20 项 gate 负例 + fetch 0 次测试。 |
| T2 独立语义验证 | **已接入** | 内置夹具保留；`l4d-audit --cases V-dev/V-final --subset dev/final`；V-final 需 `--sealed` + 仓库外一次性 receipt；标签只给 evaluator。V-dev 结构通过；V-final 未读。 |
| T3 先导题量 | **已修订** | 预注册 v2：3 备用题 × 3 臂 × 2 模型 = 18 场；不从正式 24 题抽题。 |
| T4 P3 口径 | **已修订** | C−A 事实风险差 ≤−10pp + 文学差 ≥0.30，交集—并集检验 + Holm；ITT 明确 rejected/空正文/repair 失败/缺失评阅。 |
| T5 全局预算 | **已修复** | 共享 `L4dBudgetLedger`；总分项预算 + phase 调用 + 总调用硬上限；续跑从 journal 累计；负例证明第二次调用不发送。 |
| T6 长局边界 | **边界明确** | 8×50 仅做探索性；80+ 另需真实连续题线，禁止拼接/循环/夹具冒充；不阻塞单场准备。 |

## 5. 代码与测试证据

新增/修改的核心文件：

- `apps/api/src/narrative-engine/experiment/l4d-gate.ts`（v2 freeze + verify）
- `apps/api/src/narrative-engine/experiment/l4d-gate.test.ts`（20 项负例）
- `apps/api/src/narrative-engine/experiment/l4d-holdout.ts`
- `apps/api/src/narrative-engine/experiment/l4d-recording.ts`（共享账本、phase/total 调用门禁）
- `apps/api/src/narrative-engine/experiment/l4d-recording.test.ts`（2 项共享门禁）
- `apps/api/src/narrative-engine/experiment/l4d-runner.ts`（formalGate、总预算/总调用/phase 上限）
- `apps/api/src/narrative-engine/experiment/l4d-contract.ts`（pilot 3 题）
- `apps/api/scripts/narrative-engine/l4d-run.ts`（正式 freeze 构造 + gate + CLI）
- `apps/api/scripts/narrative-engine/l4d-audit.ts`（外部 V 集/sealed）
- `apps/api/scripts/narrative-engine/l4d-taskset.ts`（pilot/formal manifest）
- `apps/api/scripts/narrative-engine/l4d-holdout-adapt.ts`

验证：

- TypeScript `tsc --noEmit`：通过（Node 24）。
- L4d experiment 测试：3 个文件、28 项通过。
- Gate 测试：20 项通过，含“gate 失败时 fetch 未调用”。
- Ledger 测试：2 项通过，含总调用/总费用共享上限。
- 真实 CLI mock 主实验：48 行，generation 48/runtime 32/evaluation 48，总费用 0，`COMPLETE_UNREVIEWED`。
- 真实 CLI mock 长局：72 行（12 场×3 臂×2 模型），总费用 0，`COMPLETE_UNREVIEWED`。
- 真实 `l4d:taskset`：正式 24 / 备用 3 均 `VALID`。

## 6. 零成本演练产物

| 产物 | SHA-256 |
|---|---|
| `D:\jx-narrative-l4d-rehearsal-20261130\main\journal.json` | `4be3897b852f4a43133024d5e7337299e5cdb75a9951923a420c1de8aa95cbbb` |
| `...\long\journal.json` | `9a0076357c3ba5a7f3644adb97e94aefa6e9045bcd27374128d362f5f112b002` |

`blind-key.json` 也在该仓库外目录；不提交、不公开、不进入玩家包。

## 7. 成本与授权入口

完整表见 [`L4D-COST-BUDGET.md`](L4D-COST-BUDGET.md)。

| 项目 | 估算 | 建议上限 |
|---|---:|---:|
| 18 场先导 + 审计 | ¥6.89 | ¥15 |
| 独立 auditor V-dev/V-final 验证 | ¥1.36 | ¥10 |
| 144 场正式（50% repair） | ¥55.11 | ¥130 |
| 50 场轨迹（2 模型×3 臂） | ¥132.11 | ¥220 |
| 80+ 场（题线未齐备） | ¥232.14 | ¥380 |
| A+B+C（不含 80+） | ¥375 | — |
| 全部 + 10% 缓冲 | **¥831** | — |

公开牌价：Claude Opus 5.5 ¥26.832/¥134.16 每百万输入/输出；DeepSeek Flash peak ¥2/¥8、off-peak ¥1/¥4；Gemini 3.8 Flash 2026 年内 ¥5.031/¥25.155，2027 起翻倍。1 USD=6.7080 CNY（2026-11-30）。这些是估算，不是账单；实际以 provider 为准。

本阶段需要的凭据（现在不需要提供，正式运行前设置）：

- `NARRATIVE_KEY_L4D_M1`：Anthropic `claude-opus-5-5`
- `NARRATIVE_KEY_L4D_M2`：DeepSeek `deepseek-flash`
- `NARRATIVE_KEY_L4D_AUDITOR`：Google Gemini `gemini-3.8-flash`

还需：独立运行者、独立批准者（≠operator）、两名独立评阅者、书面预算授权。当前授权 **0 元**；L3 的 5 元授权不继承。

## 8. 未完成与停止点

- 没有真实 API Key，未跑真实 pilot、V-dev 指标或 V-final sealed。
- 没有独立批准者签署 v2 freeze；模板仍是 `DRAFT_TEMPLATE`。
- 没有独立运行者/评阅者；GLM 5.4 已参与出题，不承担本轮正式盲评。
- 80+ 长局没有真实连续题线，只有 8×50；不得拼接/复制/夹具冒充。
- 50 场真实轨迹研究未执行；本轮只完成适配与运行准备。
- 远端 PR #142 将在本轮提交后更新；提交后以实际 head 为准，不凭旧 head 假设。
- 未修改 JX-VISION-02、#127、R2/R3、UI、美术资产、正式 Canon、线上数据库、生产配置；未合并、未部署。

## 9. 恢复入口

```powershell
Set-Location 'D:\Nine-cloud-wt\jx-narrative-l4d'
$env:PATH = 'C:\Program Files\nodejs;' + $env:PATH
node -v   # v24.x
git status --short
git log -1 --oneline
```

先读：

1. `docs/research/jx-narrative-l4d/L4D2-HANDOFF.md`
2. `docs/research/jx-narrative-l4d/L4D2-ADMISSION-AUDIT.md`
3. `docs/research/jx-narrative-l4d/L4D-RUNBOOK.md`
4. `docs/research/jx-narrative-l4d/L4D-PREREGISTRATION.md`
5. `docs/research/jx-narrative-l4d/L4D-COST-BUDGET.md`

正式运行入口（未授权前不要执行）：见 `L4D-RUNBOOK.md` §5。冻结模板见 `L4D-FORMAL-CONFIG-TEMPLATE.json`。独立 V 集入口见 `L4D-AUDITOR-VALIDATION.md` 与 `L4D-RUNBOOK.md` §3。
