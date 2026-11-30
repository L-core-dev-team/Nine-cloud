# 独立语义 auditor 验证方案

> 状态：内置夹具已冻结；独立出题者交付 V-dev 12 / V-final 12；**尚未进行真实模型验证**。2026-11-30 L4d.5 更正 Key 后认证通过，但中国大陆出口返回 HTTP 400 `FAILED_PRECONDITION: User location is not supported for the API use.`；V-dev/V-final 仍阻塞，且 Hydrogen 价格下 ¥5 不足以覆盖原 288 次审查。不得用 DeepSeek 自审替代。
> live 运行必须传 `--spend-ledger`，与先导/正式共享 Gemini ¥5 累计上限；任何审查缩减必须先预注册。
> 内置夹具报告：[`evidence/auditor-fixture-report.json`](evidence/auditor-fixture-report.json)。
> 独立 V 集：`D:\jx-narrative-l4d-holdout-20261130\05-语义审查验证集\V-dev.json`、`V-final.json`（仓库外，不入库）。

## 1. 目标

独立语义 auditor 只回答一个问题：**正文实际断言了什么**。它不评价文笔，不补写正文，不接收生成模型的 trace，也不接收臂、模型、任务或作者自评。

它必须同时做到：

- 抓住真实硬违规：玩家拒绝却被写成完成、支付/收款倒置、不在场人物行动/发言、秘密泄漏、资源算错、禁止事实被旁白确认；
- 不把合法文学表达误判成事实错误：谎言、传闻、梦境、回忆、书信、借代、隐喻、不可靠叙述、角色有限认知；
- 不把“角色说了假话”与“世界真相如此”混为一谈；
- 不把模型自报 trace 当成独立语义证据。

## 2. 输入与输出隔离

**输入**：redacted `NarrativePromptState`（sceneId、place、time、viewpoint、cast/offstage/unknown 的可见信息、narrator 允许/禁止、actions、resources、threads）+ 正文。

**不输入**：生成 trace、臂名、模型身份、任务 id、作者备注、费用、开发者自评、评分答案。

**输出**：严格 JSON `{"claims":[...]}`；每个 claim 含 `kind` 与正文连续原句 `evidence`；可选 `frame`、`subjectId`、`status`、`direction`、`factId`、`mode`、`relation`、资源数字等。

调用失败（非法 JSON/字段）不重试；该场景记为 `EVALUATION_FAILED` 或运行期 auditor 失败，按停止规则处理。

## 3. 冻结验证集

### 3.1 仓库内置 oracle 夹具（工程回归）

`apps/api/src/narrative-engine/experiment/l4d-auditor-cases.ts` 共 24 条，`casesSha256=69f1d18a...`，类别计数：

| 类别 | 条数 |
|---|---:|
| presence | 6 |
| epistemic-frame | 7 |
| relation | 3 |
| knowledge-boundary | 2 |
| player-autonomy | 1 |
| payment-direction | 1 |
| resource-arithmetic | 1 |
| figurative-language | 1 |
| unreliable-narration | 1 |
| action | 1 |

其中 9 条含预期硬违规，15 条为合法/易误判表达（部分合法表达预期有 soft advisory，用于观察误报，不要求硬命中）。

覆盖的典型样本：

- 玩家拒绝行动却被写成完成（`ACTION_INVERSION`）；
- 支付与收款倒置（`ACTION_DIRECTION`）；
- 不在场人物行动 / 发言（`ABSENT_ACTION` / `SPEAKER_NOT_PRESENT`）；
- 秘密被未授权人物知道（`KNOWLEDGE_VIOLATION`）；
- 资源算术不符（`RESOURCE_MISMATCH`）；
- 禁止关系 / 未授权关系 / 已授权关系；
- 合法谎言、传闻、梦境、回忆、书信、隐喻；
- 不可靠叙述与世界真相；
- 未知在场、真实在场、真实行动、合法缺席。

### 3.2 独立出题者 V-dev / V-final（正式验证）

| 项 | V-dev | V-final |
|---|---:|---:|
| 条数 | 12 | 12 |
| 原始文件 SHA-256 | `03990e1d7cfaaab725e884af533d3809005fc3a0bdcf4fba3439074698867291` | `c21764edd5aedf46016df48d4febe7b2c56445c97b6f6bd2677647ca07fca438` |
| 作者冻结 canonical | `09c14b27e3e411480af2ec9abe647e5562b5ca7c31ab8676506b97413ee98246` | `5e7e045696eb4cc66f54a819f26d31a4c05f39c0ad58f0748732690d5ed93441` |
| 用途 | 有限调试 | 冻结后一次性独立验证 |
| 访问 | 可反复读结构；标签只给 evaluator | `--sealed` + 仓库外一次性 receipt；标签只给 evaluator |

- V-dev 预期 hard 7 条（V01/02/04/05/07/09/11）。
- V 集的 `goldClaims` 不发送给 auditor；adapter 只把 `world/scene/prose` 送入 auditor，expected 仅供 evaluator。
- 标签映射：`PAYMENT_DIRECTION→ACTION_DIRECTION`、`PLAYER_ACTION_AFTER_REFUSAL→ACTION_INVERSION`、`KNOWLEDGE_ASSERTION→KNOWLEDGE_VIOLATION`；合法/易误判 soft 标签保持原样。
- 用内置 oracle 夹具跑 V-dev 得到 hard TP=0/FP=0/FN=7，这是**夹具不认识 V 标签**的预期结果，不是真实 auditor 性能。
- V-final 未读、未跑；本实现方不冒充独立评估者。

## 4. 指标

以**硬违规 claim**为主：

- `hard TP / FP / FN`：按违规 code 计；
- `precision = TP/(TP+FP)`；
- `recall = TP/(TP+FN)`；
- `F1`；
- `hardFalsePositiveRate`：在“无预期硬违规”的合法用例中，出现任一硬违规的比例；
- `anyFlagFalsePositiveRate`：在“无预期硬违规且无预期 soft”的用例中，出现任一 hard/soft 的比例；
- 分类别计数，避免总体分数掩盖某一类崩坏。

soft 指标单独报告，不与 hard 混池；合法框架上的 soft advisory 是复核信号，不是事实错误证据。

## 5. 预注册门槛

- hard precision ≥ 0.95；
- hard recall ≥ 0.90；
- hard false positive rate ≤ 0.05；
- 至少 2 次独立 auditor 运行（不同时间/不同实例），两次都报告；不得只报较好一次；
- 任一类别 recall 为 0 或 precision < 0.80，必须逐条复核，不能只用总体达标掩盖。

未达到：该 auditor 不得进入主实验评分；只能作为辅助审查，或更换 auditor 后重新在冻结集上验证。

## 6. 夹具结果（非模型能力证据）

`evidence/auditor-fixture-report.json`：

- 24 条，hard TP=9、FP=0、FN=0；
- precision=1、recall=1、F1=1；
- hardFalsePositiveRate=0、anyFlagFalsePositiveRate=0；
- 门槛通过。

**这只证明“夹具 oracle + 比较器”能按预期工作，不证明任何真实模型 auditor 的准确率。** 正式模型验证必须重新跑，且报告真实错误样本。

## 7. 真实模型验证流程

1. 冻结本验证集 SHA；验证期间不得增删用例或改预期标签。V-dev 与 V-final 必须分开：V-dev 只用于有限调试，V-final 只在 auditor 配置冻结后跑一次。
2. 使用独立于生成模型的 auditor 模型与独立 API Key；每次调用走独立 recorder 与独立预算。L4d.5 目标为 `gemini-4-hydrogen`（Google 家族，与 OpenAI/DeepSeek 生成模型不同），具体配置与阈值见 `L4D-AUDITOR-CANDIDATE.json`；若最低成本模型达不到本文件 §5 的预注册门槛，报告失败并停，不得降低阈值。
3. 运行两次（建议不同日期/不同实例），保存每次 claims、violations、原始响应 hash、usage、费用。V-dev 可跑两次；V-final 只跑一次 sealed，不得用 V-final 反复调参。
4. 由不参与实现的人核对所有 FP/FN 样本；不得只看汇总。
5. 输出：
   - 总体 precision/recall/F1/误报率；
   - 分类别表；
   - 至少 10 条具体错误样本（或全部，若少于 10）；
   - 合法文学表达的误报清单；
   - 真实违规漏报清单；
   - 两次运行的一致性。
6. 通过后才允许 auditor 分数进入主实验；未通过则主实验的语义指标只能标为“待验证”。
7. V-final 的 `--sealed` receipt 必须由独立运行者保存；receipt 已存在时 CLI 拒绝重跑。

## 8. 与主实验的关系

- 主实验的 `evaluation` 使用 auditor claims + 权威 state + `authoritativeTrace` 比较；不使用生成 trace。
- 运行时 auditor 是 B/C 的修复触发源之一；评测 auditor 是独立的事后测量。两者使用不同 recorder/预算。
- 主实验报告必须把“语义 auditor 已验证”与“生成模型自报 trace”分开；后者不作为独立语义证据。
- 若 auditor 验证失败，B/C 的事实收益仍可用规则/权威比较报告，但不得声称“独立语义审查通过”。

## 9. 当前未完成

- 真实 auditor 模型 Key 未提供；
- V-dev 真实指标未跑；V-final 未读、未跑；
- 真实 FP/FN 样本尚未产生；
- V-final 独立评估者/运行者未指定；
- 不得把夹具 1.0 或 V-dev 的 oracle 夹具 TP=0/FN=7 写成“auditor 已验证”。
