# L4d 预注册修订记录

本文件记录 `L4D-PREREGISTRATION.md` 在正式实验数据产生之前的修订。修订不降低事实门槛、玩家自主权门槛或统计严格度。

## v1 → v2（2026-11-30）

- 旧版本：`L4D-PREREG-v1`，SHA-256 `b6acf344d125f0ab4034b305f5c99e3487ef81d03eefa7e31520130709b16e12`。
- 新版本：`L4D-PREREG-v2`，SHA 在提交后由 `L4D-PREREGISTRATION-SHA256.txt` 与冻结清单记录。
- 触发原因：独立题库实际交付 3 道备用题而不是预注册原先假设的 4 道先导题；同时复核发现 P3 只在主指标章节写“P1 方向 + C 高于 A”，统计章节却没有定义 C−A 的风险差与文学差如何合成，属于可被事后解释的口径漏洞；失败样本、空正文、repair 失败和评阅缺失的 ITT 处理也未写死。

### 具体变更

1. **先导题量**：由“4 题 × 3 臂 × 2 模型 = 24 场”改为“3 道独立备用题 × 3 臂 × 2 模型 = 18 场”。明确不得从正式 24 题抽题先导；备用题另有用途时必须独立补题并重新冻结。正式 24 题、144 场主生成不变。
2. **P3 定义**：统一为 C vs A 的交集—并集检验：`D_fact(C,A)=p_hard(C)−p_hard(A) ≤ −10pp` 且 95% CI 上限 < 0；`D_lit(C,A)=mean_lit(C)−mean_lit(A) ≥ 0.30` 且 95% CI 下限 > 0；P3 的 p 值取两个单侧 p 的较大者。P3 作为第三个主检验进入 Holm，不把 P1/P2 的方向当作 P3 证据，也不另造总分。
3. **统计口径**：明确 task 聚类自助法、P1/P2/P3 的 Holm 校正、次要指标 BH FDR 0.10、ICC(2,k) 与 ICC<0.5 的双评阅者分开报告。
4. **失败样本 ITT**：`REJECTED`、空正文、无可用首次正文、repair 失败、`OUTCOME_UNKNOWN`、`NOT_SENT`、模型身份不明、费用未知均保留在计划单位中；有正文按正文评分，无正文记“非可评估”，单列计数，不能通过采用；不得删分母制造改善。评阅缺失只做标注清楚的 complete-case 敏感性分析。
5. **长局边界**：明确已交付为 8 条轨迹共 50 场，50 场只做探索性连续叙事研究；80 场及以上必须另有真实连续题线并单独冻结；禁止拼接、循环复制或用确定性夹具冒充文学实验。
6. **全局预算**：生成、repair、运行时审查、评测审查、续跑、断点恢复、额外诊断与评阅进入同一全局账本；分项预算之和不得超过总授权；未知费用停机；正式 144 场不等于 144 次请求。

### 未改变

- P1 的 10 个百分点硬门槛与 95% CI 上限 < 0。
- P2 的 0.30 分门槛与 95% CI 下限 > 0。
- S1–S5 安全一票否决。
- 两名不同模型家族评阅者、六候选随机 A–F、评分冻结后揭盲。
- 不启用生产默认、不合并、不部署。

## v2 → v3（2026-11-30，模型替换，仍无正式数据）

- 旧版本：`L4D-PREREG-v2`，完整内容冻结在 [`L4D-PREREGISTRATION-V2-ARCHIVE.md`](L4D-PREREGISTRATION-V2-ARCHIVE.md)。
- 新版本：`L4D-PREREG-v3`，SHA-256 `cbcc8b265e73542a7349a5ded47765614e05a071343065bac0c2edb7e188bc00`（由 `L4D-PREREGISTRATION-SHA256.txt` 记录）。
- 触发原因：作者确认实际可用凭据只有 DeepSeek、OpenAI、Google，Anthropic/Claude API Key 不可获得。Claude 槽位不能继续作为正式依赖；用 OpenAI 模型替代时必须限定外推边界，不能把它称为 Claude Opus 5.5 的等价替代。修订发生在任何正式生成之前。

### 具体变更

1. **M1 槽位**：`claude-opus-5-5` / Anthropic 改为 `gpt-6-luna` / OpenAI `openai-chat`，使用 `reasoning:"none"`，价格按标准价 USD 0.10/0.50 per Mtok 折算 ¥0.6708/¥3.354。
2. **M2 槽位**：保持 `deepseek-flash` / `DeepSeek-V4.1-Flash-1017`，thinking 默认开启；peak 价 USD 0.30/1.20 per Mtok 折算 ¥2.0124/¥8.0496，缓存命中 ¥0.040248。
3. **Auditor**：由 `gemini-3.8-flash` 改为最低成本候选 `gemini-3.1-flash-lite`，thinkingLevel low，输出上限 512；若 V-dev 能力准入不通过，按候选顺序尝试 `gemini-3.5-flash-lite`，仍不通过则报告阻塞，不降低预注册门槛。
4. **预算**：OpenAI 累计硬上限 ¥5、Gemini 累计硬上限 ¥5；DeepSeek 显式 `UNLIMITED`，不得用极大数字伪装。总金额因此为 `UNLIMITED`，但仍保留全局调用上限 660 与分阶段调用上限。
5. **外推边界**：正式结论只支持“OpenAI 低成本模型 vs DeepSeek Flash”的跨家族比较；不得外推为“Anthropic 前沿模型 vs DeepSeek”，也不得把 DeepSeek Flash/Pro 的同家族比较写成跨家族泛化。
6. **模型准入**：`gpt-6-luna`、`deepseek-flash`、`gemini-3.1-flash-lite` 都必须先通过官方身份/模型列表/价格/能力最小准入；服务端身份不符、费用未知或能力不达标即停止对应批次，不得静默换模型。
7. **未改变**：24 题、A/B/C 三臂、144 场主生成、18 场先导、P1/P2/P3 门槛、Holm、ITT、S1–S5、双独立评阅者、评分冻结与揭盲规则全部不变。

## v3 → v3.3（2026-12-01，DeepSeek 同家族 Auditor 替代，仍无正式数据）

- 旧版本：`L4D-PREREG-v3`，SHA-256 `cbcc8b265e73542a7349a5ded47765614e05a071343065bac0c2edb7e188bc00`。
- 新版本：`L4D-PREREG-v3.3`，SHA 在提交后由 `L4D-PREREGISTRATION-SHA256.txt` 记录。
- 触发原因：Gemini 官方 API 从中国大陆出口返回 HTTP 400 `FAILED_PRECONDITION`；负责人 2026-12-01 明确批准停止 Gemini 正式调用，改用 DeepSeek 官方 `deepseek-v4-pro` 作为语义 auditor，保留原有实验规模与审查覆盖。
- 本修订发生在任何正式生成、先导、V-final 之前；已有 E4a 仅为探索性。

### 具体变更

1. **Auditor**：`gemini-4-hydrogen` 改为 `deepseek-v4-pro`（`DeepSeek-V4-Pro-0813`），官方 `https://api.deepseek.com`，OpenAI-compatible chat，thinking enabled，`reasoning_effort=high`，JSON Output，`max_tokens=8192`。Gemini 正式调用为 0，不通过代理/VPN/第三方绕过地区限制。
2. **证据等级**：新增 `SAME_FAMILY_WITH_EXTERNAL_FACT_REVIEW`。DeepSeek Flash 与 Pro 同供应商/同家族，不得称为跨家族独立审查，不得把 Pro 判断当客观真值；必须保留原 `CROSS_FAMILY_INDEPENDENT` 模式，两个模式不得混用证据等级。
3. **三层机制**：确定性权威事实校验 + DeepSeek Pro 语义 claims + 非 DeepSeek 家族独立事实复核；复核覆盖全部 144 场，至少覆盖严重违规、主要分歧、安全风险和预先冻结的 24 场随机阴性样本。未完成复核时只能形成同家族限制候选。
4. **审查调用矩阵修正**：原“288 次审查”把 A 臂也按运行时审查计算，属于错误口径。A 臂无运行时语义 auditor；真实为 B/C × 24 题 × 2 模型 = 96 次运行时 + 144 次评测 = 240 次语义审查。不是缩减 B/C，也不是删除 A 的评测审查。
5. **预算**：OpenAI 维持 ¥5；Gemini 历史 ¥5 保留在账本但 0 次正式调用；DeepSeek 金额 UNLIMITED。DeepSeek Pro 采用官方 CNY 峰时价 ¥9.0/¥27.0/¥0.30 每 Mtok，高于 USD 换算值；阶段预算建议运行时 ¥20、评测 ¥30，触顶即停。
6. **共享凭据**：若复用 M2 的 DeepSeek Key，候选必须如实写 `credentialSeparation=SHARED_WITH_GENERATION`、`independentBilling=false`、`separateCredential=false`；不得伪称独立凭据或独立计费。
7. **未改变**：V-dev 12、V-final 12、18 场先导、24 题 × 3 臂 × 2 模型 = 144 场正式主生成、A/B/C 定义、P1/P2/P3、ITT、S1–S5、Holm–Bonferroni、task 聚类 bootstrap、ICC 与 auditor 门槛（precision ≥0.95、recall ≥0.90、FPR ≤0.05）全部不变。
8. **冻结**：新候选保持 `CANDIDATE_NOT_APPROVED`，直到负责人批准具体文件及 SHA；实现者不得冒充独立 Operator 或填写批准签名。

## 当前状态

截至 2026-12-01，DeepSeek V4 Pro 已完成真实合成夹具准入；正式实验仍为 0/18、0/144；V-final 未运行、seal 未创建/未消耗；无正式 journal、匿名包、评分、揭盲或文学采用结论。v3.3 的 SHA 在提交后写入 `L4D-PREREGISTRATION-SHA256.txt`；任何后续变更必须另开修订并在正式数据前完成。

## L4d.7-R1（2026-12-01，工程修复，不改预注册门槛）

- 第一轮 V-dev 因审查投影/契约缺陷失败（12/12 响应成功，TP0/FP1/FN7，约 ¥1.1127），失败证据与费用保留。
- 本轮只修复工程契约：独立 `projectForAuditor`、`l4d7-claim-contract-v1`、`l4d7-semantic-comparator-v1`、固定 binding。
- **未改变**：V-dev 12、V-final 12、A/B/C、18 场先导、144 场主生成、P1/P2/P3、ITT、S1–S5、Holm、bootstrap、ICC、Precision≥0.95、Recall≥0.90、hardFPR≤0.05 全部不变。
- 旧 L4d.6 冻结/候选在新提交后失效；新候选仍为 `CANDIDATE_NOT_APPROVED`，第二轮 V-dev/V-final 未执行。
