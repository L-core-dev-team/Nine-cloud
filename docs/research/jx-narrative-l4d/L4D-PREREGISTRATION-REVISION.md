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

## 当前状态

本轮仍为零成本工程准备，没有正式生成结果，也没有真实评阅数据。v3 的 SHA 在提交后写入冻结候选；任何后续变更必须另开修订并在正式数据前完成。
