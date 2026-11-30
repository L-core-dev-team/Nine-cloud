# L4d 成本预算与授权表（v2）

> 状态：**估算，不是账单；没有真实 API Key，没有付费调用。**
> 价格取自 2026-11-30 可查的公开牌价；实际账单以 provider 为准。正式运行前必须用 18 场先导校准 token、repair 率、缓存命中与失败率，校准后不得无记录地改预算。
> 人民币按 2026-11-30 中间价 **1 USD = 6.7080 CNY** 换算；provider 若以美元结算，另有汇兑与税费。

## 1. 实际产品模型与候选

产品默认 `story` 来自 `apps/web/src/ai-settings.tsx`：

- `mist` / `balanced` 等日常 preset：`deepseek-flash`；
- `longform` preset：`claude-opus-5-5`。

因此本轮选两个**不同家族**的真实模型，而不是同一家族的 Flash/Pro 冒充跨家族泛化：

| 槽位 | 角色 | 请求 ID / 协议 | 家族 | 公开价格（人民币/百万 token，输入/输出） |
|---|---|---|---|---|
| M1 | 产品强模型 | `claude-opus-5-5` / `anthropic-messages` | Anthropic | ¥26.832 / ¥134.16；缓存读 ¥1.3416 |
| M2 | 产品成本模型 | `deepseek-flash` / `openai-chat` | DeepSeek | ¥2.00 / ¥8.00（peak）；缓存 ¥0.04；off-peak ¥1.00 / ¥4.00 |
| Auditor | 独立语义审查 | `gemini-3.8-flash` / `gemini-content` | Google | 2026-12-31 前 ¥5.031 / ¥25.155；2027-01-01 起 ¥10.062 / ¥50.31 |

说明：

- `deepseek-flash` 的服务版本按公开资料记为 `DeepSeek-V4.1-Flash-1017`；旧名 `deepseek-v4-flash` 已下线但仍路由到同一版本。**服务端真实返回身份必须在先导中核验**；若返回既不是请求 ID 也不是声明版本，运行器按 `MODEL_MISMATCH` 停机。不能用客户端显示的模型名、倍率或额度代替 API 身份与价格。
- `claude-opus-5-5` 的自适应思考始终开启，transport 对该模型省略 `temperature/top_p`；冻结中这两个字段记 `null`，不能把被忽略参数当作实际采样。
- DeepSeek Flash 与 Pro 同属一个模型家族，**不得**把两者比较写成跨家族泛化验证。M1/M2 是 Anthropic/DeepSeek 两个家族。
- Auditor 用 Google 家族，和两个生成家族都不同；但“不同模型”不等于“独立评阅者”。正式采用还必须结合独立事实核验与人工/独立模型盲评，不能只依赖单一 auditor 自我证明。
- 以上是公开牌价，不是官方给本项目的报价；也未计税费、最低消费、额度包、失败重试和评阅者费用。

## 2. 计费公式与硬门禁

设 `G` 为主生成场数，`R` 为实际 repair 次数（每场最多 1 次），`I` 为平均输入 token/场，`O` 为平均输出 token/场，`U` 为审查调用数，`I_U/O_U` 为审查输入/输出：

\[
\text{GenerationCost}=\frac{\sum_{\text{model}} (G_{\text{model}} I P_{in}+G_{\text{model}} O P_{out}+R_{\text{model}} I_R P_{in}+R_{\text{model}} O P_{out})}{10^6}
\]

\[
\text{AuditCost}=\frac{(U_{run}+U_{eval})(I_U P_{in}^{aud}+O_U P_{out}^{aud})}{10^6}
\]

- 每个 provider 调用前按实际序列化请求体字符数 + `maxOutputTokens` 估上界；估算将超分项或全局上限时，**不发送**，记 `NOT_SENT`，停机。
- 生成、repair、运行时审查、评测审查、续跑、断点恢复、额外诊断共用一个全局账本；分项预算之和不得超过总授权。
- 每个 phase 另有调用数上限；续跑从 journal 已计调用中扣除剩余额度。
- 响应缺少 usage、费用未知、模型身份不符或缓存计费不明：停机，不重试、不猜测。

## 3. 预算假设（不是实测）

- `I_A=2,000`、`I_B=5,000`、`I_C=8,000`；repair 输入 `I_R=6,000`；
- 输出 `O=1,800`（与冻结 `maxOutputTokens` 一致，含 trace）；
- 审查输入 `I_U=6,000`、输出 `O_U=300`；
- 主实验 repair 率按 50% 估计；100% 作为上限场景；
- 长轨迹输入随记忆增长：50 场按 8,000，80 场按 10,000，100+ 按 12,000；
- 生成模型在两个槽位间均分；缓存按 0 计（保守）；DeepSeek 按 peak 计（保守）；
- 长轨迹 50 场推荐 **2 模型 × 3 臂**；80 场同样；100+ 可用 1 模型 × 3 臂做压力测试，不与 80 场混池。

## 4. 分项上限

| 项目 | 规模 | 主生成 | repair 上限 | 运行时审查 | 评测审查 | 估算总额（CNY） | 建议授权上限（CNY） |
|---|---:|---:|---:|---:|---:|---:|---:|
| 先导 | 3 备用题 × 3 臂 × 2 模型 | 18 | 18 | ≤18 | 18 | 6.89 | **15** |
| 正式主实验 | 24 题 × 3 臂 × 2 模型 | 144 | 144 | ≤144 | 144 | 55.11（50% repair）；72.36（100% repair） | **130** |
| 独立 auditor 验证 | V-dev 12 + V-final 12，含一次复跑 | — | — | — | 36 次审查 | 1.36 | **10** |
| 50 场轨迹研究 | 8 轨迹/50 场 × 3 臂 × 2 模型 | 300 | 150 | 300 | 300 | 132.11 | **220** |
| 80 场长局（未齐备） | 80 场 × 3 臂 × 2 模型 | 480 | 240 | 480 | 480 | 232.14 | **380** |
| 100+ 场压力测试（可选） | 100 场 × 3 臂 × 1 模型 | 300 | 150 | 300 | 300 | 158.06 | **260** |

正式主实验公开牌价区间约 **¥54–85**（低：50% repair、DeepSeek off-peak；高：100% repair、Gemini 2027 价）。建议按 ¥130 授权，剩余是价格/汇率/失败缓冲，不是可随意花的余额。

### 4.1 正式主实验费用拆分（50% repair，CNY）

| 项 | 金额 |
|---|---:|
| M1 Claude Opus 5.5 生成 + repair | 约 41.54 |
| M2 DeepSeek Flash 生成 + repair | 约 2.71 |
| Gemini 运行时 + 评测审查 | 约 10.87 |
| **合计** | **约 55.11** |

### 4.2 50 场轨迹费用拆分（CNY）

| 项 | 金额 |
|---|---:|
| M1 生成 + repair（平均 8k 输入） | 约 102.6 |
| M2 生成 + repair | 约 6.8 |
| Gemini 运行时 + 评测审查（600 次） | 约 22.6 |
| **合计** | **约 132.1** |

50 场是 8 条独立轨迹，不是一条 80 场；不得拼接、循环复制或把 50 场外推为 80 场。

## 5. 授权阶梯与总预算

| 阶段 | 包含 | 建议上限（CNY） | 约合 USD |
|---|---|---:|---:|
| A. 先导 + auditor 验证 | 18 场 + V-dev/V-final | 25 | 3.73 |
| B. 正式主实验 | 144 场 + repair + 全部审查 | 130 | 19.38 |
| C. 50 场轨迹 | 300 主生成 + 审查 | 220 | 32.80 |
| D. 80+ 场长局 | 480 主生成 + 审查（题线未齐备） | 380 | 56.65 |
| A+B+C | 不含 80+ | 375 | 55.91 |
| A+B+C+D | 全部 | 755 | 112.55 |
| 全部 + 10% 缓冲 | 价格/汇率/失败缓冲 | **831** | **123.87** |

建议分阶段书面授权：先 A，pilot 实测后锁定 B；C/D 单独批准。未批准 D 时不得用 B/C 余额自动开 80 场。

**评阅者费用未计入**：2 名独立评阅者 × 48 个 `task|sample` unit × 6 候选 = 576 次候选阅读；若使用付费模型评阅或人工付费，必须单列，不得藏在“其他”。

## 6. 需要用户提供的凭据

本阶段不要求提供；正式运行前只需以下三项，且只放环境变量，不写入仓库、命令行、日志或报告：

| 平台 | 用途 | 环境变量 |
|---|---|---|
| Anthropic Console | M1 `claude-opus-5-5` | `NARRATIVE_KEY_L4D_M1` |
| DeepSeek Platform | M2 `deepseek-flash` | `NARRATIVE_KEY_L4D_M2` |
| Google AI Studio（Gemini API） | 独立 auditor `gemini-3.8-flash` | `NARRATIVE_KEY_L4D_AUDITOR` |

还需要：独立运行者、独立批准者（不能与 operator 同一人）、独立评阅者（GLM 5.4 不担任本轮正式盲评）、书面预算授权。当前授权为 **0 元**，L3 的 5 元授权不继承。

## 7. 记账与审计

`journal.costs` 记录 `generationCny/generationCalls`、`runtimeAuditCny/runtimeAuditCalls`、`evaluationAuditCny/evaluationAuditCalls`、`totalCny`；每行 `calls[]` 保留请求 hash、字符数、HTTP 状态、延迟、servedModel、usage、缓存/推理 token、预算估算、实际费用和错误。所有 `NOT_SENT`、`HTTP_ERROR`、`TRANSPORT_ERROR`、`OUTCOME_UNKNOWN` 必须保留。

## 8. 不确定性

- token 是预算假设，不是实测；pilot 后替换。
- repair 率 > 50% 时成本上升；100% 按上限场景。
- C 的长期记忆会拉长输入；不得通过截断 mandatory 义务压成本。
- 2027-01-01 起 Gemini 价格翻倍；跨年运行必须重算。
- 真实 API 模型身份、缓存计费、服务端重试和最低消费尚未用 Key 验证；先导必须核验，失败即停。
