# L4d.5 分供应商成本预算与授权表（v4）

> 状态：**真实准入已发生；预算表仍是估算，不是供应商账单。** OpenAI 与 DeepSeek 已完成合成短探测；Gemini 更正后的 Key 已通过认证，但从中国大陆出口返回 HTTP 400 `FAILED_PRECONDITION: User location is not supported for the API use.`，尚未取得 `gemini-4-hydrogen` 的模型元数据或生成结果。OpenAI / Gemini 余额仍未知，DeepSeek 余额查询为 ¥59.48。所有已发生费用记入跨 journal 账本。
> 价格取自 2026-11-30 可查的公开牌价；实际账单以 provider 为准。正式运行前必须用 18 场先导校准 token、repair 率、缓存命中、推理 token 与失败率；校准后不得无记录地改预算。
> 人民币按 2026-11-30 参考汇率 **1 USD = 6.7080 CNY** 换算；provider 若以美元结算，另有汇兑、税费和最低消费。
> L4d.2 的 Claude 预算与授权已作废；本表不继承 L3 的 5 元授权。L4d.5 起 auditor 目标改为 `gemini-4-hydrogen`；旧的 Flash-Lite 数字只保留为历史对照，不能作为当前预算结论。

## 1. 三个供应商与选定模型

| 槽位 | 角色 | 请求模型 / 协议 | 家族 | 公开标准价（CNY / 百万 token，输入 / 输出） | 本轮金额上限 |
|---|---|---|---|---|---|
| M1 | 跨模型低成本对照 | `gpt-6-luna` / `openai-chat` | OpenAI | ¥0.6708 / ¥3.354 | **¥5** |
| M2 | 主力文学生成 | `deepseek-flash` / `openai-chat` | DeepSeek | ¥2.0124 / ¥8.0496（peak）；缓存命中 ¥0.040248 | **UNLIMITED** |
| Auditor | 独立语义审查 | `gemini-4-hydrogen` / `gemini-content` | Google | ¥10.062 / ¥50.31；缓存 ¥0.5031 | **¥5** |

关键边界：

- `gpt-6-luna` 是**OpenAI 最低成本跨模型参照**，不是 Claude Opus 5.5 的能力等价替代；正式结论只能外推到“OpenAI 低成本模型 vs DeepSeek Flash”。
- `deepseek-flash` 服务版本按公开资料记为 `DeepSeek-V4.1-Flash-1017`；实际服务端身份必须在准入与先导中核验。`deepseek-v4-pro` 的版本记为 `DeepSeek-V4-Pro-0813`，只作同家族能力上限研究，不能当作跨家族泛化。
- `gemini-4-hydrogen` stable，1,048,576 context，默认 max output 65,536，支持 structured outputs、thinking low/medium/high/xhigh；本专项审查使用 `thinkingLevel: low`、`maxOutputTokens: 512`。官方免费档存在，但免费档输入会被用于改进 Google 产品；**私有留出题面与原创正文不得送入免费档**。免费档只允许脱敏合成夹具，且需单独同意。
- Hydrogen 的 paid tier 为 USD 1.50 / 7.50 / 0.075 per Mtok（输入 / 输出含 thinking / 缓存）；按 6.7080 折算为 CNY 10.062 / 50.31 / 0.5031。它比旧 Flash-Lite 的输入贵约 6 倍、输出贵约 5 倍，原按 Flash-Lite 做的 ¥5 审查规模不能直接沿用。
- 以上是公开牌价，不是本项目报价；未计税费、最低消费、额度包、失败重试、人工评阅和汇率波动。
- OpenAI Flex、Batch、缓存等低价模式会改变 serving mode 或计价条件；未单独预注册前不得混入同一实验。

## 2. 计费公式与门禁

设 \(G\) 为主生成场数，\(R\) 为实际 repair 次数（每场最多 1 次），\(I\) 为平均输入 token/场，\(O\) 为平均输出 token/场，\(U\) 为审查调用数：

\[
\text{GenerationCost}=\sum_{\text{provider}}\frac{G I P_{in}+G O P_{out}+R I_R P_{in}+R O_R P_{out}}{10^6}
\]

\[
\text{AuditCost}=\frac{(U_{run}+U_{eval})(I_U P_{in}^{aud}+O_U P_{out}^{aud})}{10^6}
\]

运行器在每次请求**发送之前**按实际序列化请求体字符数 + `maxOutputTokens` 估上界；以下任一条件成立即记 `NOT_SENT` 并停机：

- 单阶段预算将超；
- 全局金额上限将超；
- 该 provider 金额上限将超；
- 全局、阶段或 provider 调用数将超；
- provider 未在预算表中配置；
- 冻结配置、模型身份或费用状态不一致。

**运行器门禁与供应商账单的区别**：运行器只能约束自己发出的请求，不能控制 provider 的实际计价、税费、汇率、缓存判定、最低消费、并发重试或账户侧扣费。`journal` 的费用是运行器按公开价与 usage 计算的审计值，不是 provider 账单；最终以 provider 控制台账单为准。若 provider 已扣费但响应丢失，运行器无法自动知道金额，必须暂停该批并保留回执。

**跨 journal 累计**：正式运行必须传入仓库外 `--spend-ledger`。每次调用先预留最坏估算，再按实际 usage 结算；未知结果按预留上限计入已花费。先导、正式、V-dev/V-final 与续跑共用同一账本，不能各自重新获得 ¥5。账本存在未结算 reservation 时下一次运行拒绝启动，必须由运行者 `reconcile` 后继续。

## 2.1 2026-11-30 真实准入实际费用

| 供应商 | 调用 | 实际/预估费用 | 结果 |
|---|---|---:|---|
| OpenAI `gpt-6-luna` | 合成短探测 1 次 | ¥0.000040248 | `PROBE_OK`，served `gpt-6-luna` |
| DeepSeek `deepseek-flash` | 合成短探测 1 次 | ¥0.0002334384 | `PROBE_OK`，served `deepseek-flash` |
| Google `gemini-4-hydrogen` | 0（认证通过，地区 400，未生成） | ¥0 | Key 被接受；`FAILED_PRECONDITION: User location is not supported for the API use.` 正式审计仍阻塞 |

以上已作为 opening spend 写入 `L4D3-SPEND-LEDGER.json`；不是估算省略项。DeepSeek 账户查询余额为 ¥59.48，但本专项金额仍按 UNLIMITED 授权记录，不能把余额当成无限额度。

2026-11-30 L4d.5 更正 Key 的实测：`GET https://generativelanguage.googleapis.com/v1beta/models/gemini-4-hydrogen` + `x-goog-api-key` 从中国大陆出口返回 HTTP 400 `FAILED_PRECONDITION`，不再是旧 Key 的 401。Google 已接受认证，但拒绝该地区使用；没有请求到达模型，因此未产生费用。必须从 Google 支持的地区取得模型元数据与付费 `generateContent` 证据，才能把 auditor 状态从阻塞改为可用。

## 3. 预算假设（不是实测）

- `I_A=2,000`、`I_B=5,000`、`I_C=8,000`；repair 输入 `I_R=6,000`；
- 输出 `O=1,800`（旧假设；L4d.5 正式 `maxOutputTokens` 已改为 8192 以容纳 thinking，实际输出按 2,500 估算更稳妥）；
- 审查输入 `I_U=6,000`、输出 `O_U=300`；
- 正式主实验 repair 率按 50% 估计，100% 作为上限场景；
- 50 场轨迹按平均输入 8,000/场；80 场按 10,000；100+ 按 12,000；
- 两个生成模型在 24 题上均分；缓存按 0 计（保守）；DeepSeek 按 peak 计（保守）；
- 不含评阅者费用、网络重试、账户最低消费和汇兑损失。

## 4. 分项估算（CNY）

### 4.1 先导：3 题 × 3 臂 × 2 模型 = 18 场

| 项目 | 50% repair | 100% repair（上限） |
|---|---:|---:|
| OpenAI `gpt-6-luna` | 约 0.14 | 约 0.18 |
| DeepSeek `deepseek-flash` | 约 0.34 | 约 0.46 |
| Gemini 审查（36 次） | 约 0.47 | 约 0.47 |
| **合计** | **约 0.95** | **约 1.11** |

### 4.2 正式主实验：24 题 × 3 臂 × 2 模型 = 144 场

| 项目 | 50% repair | 100% repair（上限） |
|---|---:|---:|
| OpenAI 生成 + repair | 约 1.04 | 约 1.40 |
| DeepSeek 生成 + repair | 约 2.72 | 约 3.68 |
| Gemini 运行时 + 评测审查（288 次） | 约 3.77 | 约 3.77 |
| **合计** | **约 7.53** | **约 8.85** |

正式 144 场不等于 144 次请求：主生成 144 + 最多 144 repair + 运行时审查 144 + 评测审查 144，调用数硬上限 660。

### 4.3 V-dev / V-final 审查

| 项目 | 调用 | 估算 |
|---|---:|---:|
| V-dev 12 + V-final 12（各一次） | 24 | 约 0.31 |
| 若 V-dev 调试复跑一次 | +12 | 约 0.16 |

V-final 冻结后只能正式跑一次；复跑预算不等于允许重复揭盲。

### 4.4 50 场轨迹探索：8 条独立轨迹 / 50 场 × 3 臂 × 2 模型

| 项目 | 双审查（运行时+评测） | 仅评测审查 |
|---|---:|---:|
| OpenAI 生成 + repair | 约 2.16 | 约 2.16 |
| DeepSeek 生成 + repair | 约 5.67 | 约 5.67 |
| Gemini 审查 | 约 7.85（600 次） | 约 3.92（300 次） |
| **合计** | **约 15.69** | **约 11.75** |

50 场轨迹的完整双审查会使 Gemini 超过 ¥5；若本轮只批准 ¥5，只能做“仅评测审查”的探索版，或另批 Gemini 预算。不得把仅评测审查版称为完整双审查。

### 4.5 DeepSeek Pro 同家族能力上限对照

| 项目 | 50% repair | 100% repair（上限） |
|---|---:|---:|
| `deepseek-v4-pro` 正式 144 场生成 + repair | 约 10.26 | 约 13.63 |
| `deepseek-v4-pro` 50 场生成 + repair | 约 21.38 | 约 28.51 |

Pro 只用于同家族上限研究，不替代 M1 的跨家族证据。

## 5. ¥5 / ¥5 / UNLIMITED 下的可行规模

### 5.1 正式主实验

- OpenAI 最坏约 **¥1.40**，低于 ¥5；Gemini 最坏约 **¥3.77**，低于 ¥5。
- OpenAI + Gemini 合计最坏约 **¥5.17**，低于作者裁定的合计 **¥10**。
- 加先导最坏约 ¥1.11 与 V 审查约 ¥0.31，OpenAI + Gemini 合计约 **¥6.13**，仍在合计 ¥10 内；OpenAI 约 ¥1.58，Gemini 约 ¥4.55，均低于各自 ¥5。
- DeepSeek 正式最坏约 ¥3.68，金额不限，但仍受 660 调用上限和阶段调用上限约束。

### 5.2 扩展研究

- OpenAI ¥5 可覆盖正式 + 先导 + 50 场轨迹生成（约 ¥3.74 合计），仍有少量余量；不得用它替代 DeepSeek 主力生成。
- Gemini ¥5 在正式 + 先导 + V 后只剩约 ¥0.45；50 场轨迹只能另批预算，或做仅评测审查版（约 ¥3.92）但必须与正式批分开授权。
- DeepSeek 金额不限，可承担 E1–E7 扩展；每批仍须有独立编号、样本量、调用上限和停止条件。

### 5.3 免费额度与余额

- OpenAI / Gemini 实际余额：**UNKNOWN**；不得通过反复付费试探读取。
- Gemini 免费档：只能用于脱敏合成夹具；私有题面、V-final、正式正文一律走付费档。
- 免费额度存在不等于本账户享有免费调用；以准入报告和 provider 控制台为准。

### 5.4 L4d.5 Hydrogen 真实价格与 ¥5 审查上限

Hydrogen 的审查调用按 `I_U` 输入 token、`O_U` 输出 token 计；输出价已含 thinking。单次审查成本：

\[
C_{audit}=\frac{I_U \times 10.062 + O_U \times 50.31}{10^6}\ \text{CNY}
\]

| 单次审查假设 | 单次成本（CNY） | ¥5 最多调用 | 288 次（原计划） | 144 次（仅评测） | 156 次（V-dev 12 + C 运行时 48 + B/C 评测 96） |
|---|---:|---:|---:|---:|---:|
| 1.5k 输入 / 300 输出 | 0.0302 | 165 | 8.69 | 4.35 | 4.71 |
| 2.5k 输入 / 400 输出 | 0.0453 | 110 | 13.04 | 6.52 | 7.06 |
| 3.5k 输入 / 600 输出 | 0.0654 | 76 | 18.84 | 9.42 | 10.20 |
| 5k 输入 / 800 输出 | 0.0906 | 55 | 26.08 | 13.04 | 14.13 |

结论（在正式数据产生前）：

- 原 `144 主生成 + 144 运行时审查 + 144 评测审查 = 288` 的 Gemini 调用，在 Hydrogen 价格下即使按最乐观的 1.5k/300 也需约 ¥8.69，超过 ¥5；按更现实的 2.5k/400 需约 ¥13.04。**原 288 次审查方案在 ¥5 内不可执行。**
- 仅 144 次评测审查，在 1.5k/300 时约 ¥4.35，已占满 ¥5 的 87%，没有空间做 V-dev 校准与 C 的运行时审查；在 2.5k/400 时已超 ¥5。
- 156 次方案只有把平均单次成本压到约 ¥0.032 才可能落在 ¥5 内；需要压缩 auditor 投影、限制 claims 输出，并在每次调用前按最坏 token 估算硬门禁。它不是“免费”的；若实际 token 超假设，会在发送前停机。
- 任何低于 288 次的方案都会改变审计覆盖。最低成本替代必须预注册，并明确写出：哪些臂不做语义审查、哪些只做本地确定性检查、哪些交独立人类评阅；不得把减少审查的版本称为完整三臂语义对照。
- **当前未选择缩减方案，也未执行正式审计。** 需要负责人在以下三者中明确选择：(a) 追加 Gemini 预算以保留 288 次；(b) 批准 156 次预注册缩减并接受覆盖损失；(c) 暂停正式实验，等待支持地区的 egress 与预算决定。

## 6. 授权建议

| 阶段 | 内容 | OpenAI 上限 | Gemini 上限 | DeepSeek | 总调用上限 |
|---|---|---:|---:|---|---:|
| A. 先导 + V 审查 | 18 场 + 24 次审查 | ¥2 | ¥2 | UNLIMITED | 80 |
| B. 正式主实验 | 144 + repair + 288 审查 | ¥5 | ¥5 | UNLIMITED | 660 |
| C. 50 场轨迹（另批） | 300 生成 + 审查 | ¥5 | ¥5（仅评测版）或另批 | UNLIMITED | 另定 |
| D. DeepSeek 扩展 | E1–E7 分批 | ¥0 | ¥0 | UNLIMITED | 另定 |

A+B 的 OpenAI + Gemini 合计在旧 Flash-Lite 价格下约 ¥6.13；换 Hydrogen 后，原 288 次审查按最乐观 token 假设已约 ¥8.69，按更现实假设约 ¥13.04，**超过 Gemini ¥5**。项目负责人已于 2026-11-30 书面授权 OpenAI ¥5、Gemini ¥5、DeepSeek UNLIMITED；正式付费调用仍需独立运行者与冻结 gate。Gemini 当前不仅受地区阻塞，预算也不足以覆盖原审查规模；两项都必须先解决。

## 7. 降级方案

- **OpenAI 无可用余额/模型不可用**：正式双模型实验不成立；可执行独立编号的 DeepSeek-only 子研究，但双模型正式采用证据不完整，必须明确报告。
- **Gemini 无可用余额/免费档不可用于私有材料/地区被拒**：不得用 DeepSeek 审查 DeepSeek 冒充独立审查；正式实验停在 auditor 阻塞，或另找独立付费 auditor 并重新预注册。不得用代理、VPN、第三方 HY 服务或伪造地区证据绕过 Google 的地区限制。
- **Hydrogen 超出 ¥5**：不得静默缩减审查次数或只审一个臂；必须在正式数据产生前预注册缩减方案并写明统计能力损失，或追加预算，或停止。
- **DeepSeek Key 不可用**：不得用 OpenAI 冒充 M2；正式实验停在 M2 阻塞；可做 OpenAI-only 工程演练，但不能作为文学采用证据。
- **余额低于建议上限**：以实际可用额度为约束，缩小样本或停止；不得自动充值、绑卡、购买套餐或提高账户上限。
- **价格/汇率变化**：任何未知费用按已花上限处理并停机；跨 2027 年必须重算 Gemini 价格。

## 8. 记账与审计

`journal.costs` 记录 `generationCny/generationCalls`、`runtimeAuditCny/runtimeAuditCalls`、`evaluationAuditCny/evaluationAuditCalls`、`totalCny`；每行 `calls[]` 保留 `provider`、请求 hash、字符数、HTTP 状态、延迟、`servedModel`、usage、缓存/推理 token、预算估算、实际费用和错误。所有 `NOT_SENT`、`HTTP_ERROR`、`TRANSPORT_ERROR`、`OUTCOME_UNKNOWN` 必须保留，不得删除失败样本。

## 9. 不确定性

- token 是预算假设，不是实测；先导后替换。
- repair 率 > 50% 时成本上升；100% 按上限场景。
- C 的长期记忆会拉长输入；不得通过截断 mandatory 义务压成本。
- 真实模型身份、推理 token、缓存计费、服务端重试和最低消费尚未用 Key 验证。
- 运行器预算门禁不等于 provider 账单控制；最终以 provider 账单为准。
