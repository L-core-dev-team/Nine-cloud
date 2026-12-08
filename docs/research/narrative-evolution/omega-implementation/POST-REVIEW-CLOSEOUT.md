# Omega 本机验收与六场景开发筛查

2026-12-08。**包已准备，角色未分配。** 本轮派发 0 次，发生生成费用 0。批准额度为零。

## 哪个候选通过了工程验收

| 仓库 | 提交 | 本次观察 |
|---|---|---|
| Nine-cloud | `bd8255ad438f19c54c1c11389491e52b4753c60d` | Windows Edge、真实 HTTP、隔离 PostgreSQL 17.11 与离线供应商夹具。页面遇到 503 后仍显示原正文和重试提示，再次收到 200 后提示消失且原文一致。 |
| Nine-cloud 冻结候选 | `e6eba4cf5ea17881f91fdb4dca2215ac802bf73b` | 相对浏览器验收提交只改冻结脚本和费用条款，产品源码、浏览器脚本与构建产物沿用同一版本。 |
| Nine-cloud-Yingjie | `e254240f067166bb775accf155d69b3422a2957d` | 19 项通过。三仓浏览器旅程拒绝旧视觉 token。 |
| Nine-cloud-Genesis-of-Destiny | `ffc08584e6f82350c97c05a1cb5d0a77182a4755` | 29 项通过。三仓浏览器旅程重放免约请求只推进一次。 |

浏览器还核对了默认留绳答复、较低修订 pending、阅读进度、刷新、第 21 回合回读第一回合、只读和仅反馈回退、清档后旧世代失效。主仓通过类型检查、API/Web 构建、29 项 API/PG 回归、2 项契约与 38 项 Web 回归。另在同一实际 worker 单测目标上注入供应商拒绝，验证事实反馈、诊断和再次领取时零重发。历史调度器离线演练 4 项通过，覆盖超窗、发送后 UNKNOWN、结算中断及恢复。Omega 的双 worker 测试在重启后确认供应商发送计数仍为 1。P1 运行时报告历史插件字节 pin 不同，已有门禁按批准的语义 SHA 放行。可查逐项日志摘要、产物哈希及状态账。[本机证据](post-review-local-evidence.json) · [状态账](IMPLEMENTATION-STATE.json)

## 哪些请求已冻结

6 个场景分别为渡口闲谈、问路遭拒、使用避水符、两次修炼、重访渡船和玩家与岑九的信息差。每个场景都有真实 P1 行动序列和最终权威回执。精确 H 为 `76994714fedaaea683fc3ee64c0cb87ad6293983`，从该提交重新编译的 brief、draft、provider-wire、repository 与私包内 H 编译哈希全部吻合。比较口径为 `exact-N3-H` 与 Omega 各自整条生成和呈现路径。留绳等新增 NPC 规则在本轮产品链路中验证，文学比较使用精确 H 能投影的场景。

两个模型各 12 次，按索引 order 逐对串行。同一场景、同一模型的两臂紧邻，每格最多一次。私包包括 24 份原始请求、6 份权威轨迹、12 份完整渲染输入、费用条款及 manifest。原 24 份请求、6 份轨迹及旧 manifest 已另行回读匹配。公开索引记录每格 SHA、渲染协议和相关提交。[新冻结索引](screen-index-v2.json) · [费用条款](screen-terms-v2.json)

私包文件名为 `omega-screen-private.zip`，SHA-256 为 `0c502e538d90a579ca1a1a0055f03ea58bee7e601dc11e41e46cd34a5b229eb7`。负责人可以将该 ZIP 单独交给获准的保管者，保管者在另一台机器取得本分支即可验证。manifest SHA-256 为 `bbf8401002314a7de2da523707a9723b467fe7a548f9973821bd87db43746cfc`。以下命令在仓库根目录运行，ZIP 直接按字节核验，操作零派发。

```powershell
$zip = (Resolve-Path ./omega-screen-private.zip).Path
$sha = 'bbf8401002314a7de2da523707a9723b467fe7a548f9973821bd87db43746cfc'
Get-FileHash -Algorithm SHA256 $zip
python -B scripts/narrative-n3/omega-screen-bundle.py $zip $sha
python -B scripts/narrative-n3/omega-screen-review.py template $zip $sha ./outcomes-blank.json
python -B scripts/narrative-n3/omega-screen-review-test.py
```

[冻结脚本](../../../../scripts/narrative-n3/omega-screen-freeze.mjs) 在隔离库重新执行场景时会创建新的存档与事件 ID。逐字节复核已有实验应使用该 ZIP。重新构造一项新实验需从已构建的上述两提交、两个消费者提交和空私有输出目录执行冻结脚本，显式设置回环测试库及消费者父目录。[复算程序](../../../../scripts/narrative-n3/omega-screen-bundle.py)

## 谁评阅、如何冻结

L1、L2 各需一名未参与提示词调整的独立中文读者。F1 由另一人独立核查事实。独立保管者负责匿名映射。四席当前均未分配。负责人或保管者私下记录各席真实身份、独立性、报酬、同意和交接确认，公开只使用去标识 ID。

实际运行后，保管者在 24 行 outcomes 模板录入真实状态、已知美元费用（未知为 null）、原始 inner content、实交正文、玩家实际收到的必要信息和可授权的证据摘录。失败和未派发格保留。每条摘录格式为 `{"kind":"input","quote":"…"}` 或 `{"kind":"authority","quote":"…"}`。只选核查所需且允许向 F1 披露的原文，程序逐字核对其在该臂请求或权威轨迹中的存在性。保管者在私有目录运行以下步骤。

```powershell
$review = 'scripts/narrative-n3/omega-screen-review.py'
python -B $review issue ./private-review $zip $sha ./outcomes.json
```

保管者在分发前另存 packet-receipt.json 及其 SHA；该记录绑定三份实际题包与匿名映射承诺。每名读者只收到自己的 packet 和 blank。三席使用独立随机作品编号。主评阅读实际交付正文与必要信息，原始协议文本在读者冻结后单独提供。F1 收到匿名首稿、实交稿与经过授权的证据。custodian-only、原始权威轨迹、请求、身份表均由保管者保管。

十维使用 L4e 的 overall、character、language、narrative、emotion、rhythm、originality、readOn、agency、worldDepth。1 分为该维度破坏体验，3 分为参差但可读，5 分须有持续出色的段落证据。沿用 [评分与退化说明](SCREEN-PROPOSAL.md)。每项独立填写 1–5、正文或必要信息中的引用位置和理由。overall 单独判断。请读者分别补充跨作品是否有相同的意象、冲突、结尾或人物声音。F1 对每个可审作品至少核对一条具体命题，在 claims 中使用以下格式（占位符仅说明字段）。

```json
{"proposition":"待核命题","speaker":"人物或旁白","tense":"过去、当下或条件等","quote":"作品原文","reason":"依据及推理","important":true,"verdict":"UNRESOLVED","inputRef":"该作品 input 来源编号","authorityRef":"该作品 authority 来源编号"}
```

事实结论为 CLEAR / NON_SEVERE / SEVERE / UNRESOLVED。来源确实缺失时填 MISSING 并说明。每人先独立封存自己的原始答卷和 SHA，再讨论。每席分别执行相应 seal 命令并将输出 SHA 独立留存。保管者从三席收到的 SHA 按 L1、L2、F1 顺序组成 JSON 字符串数组 `commitments.json`，汇总时核对该承诺。后续讨论另存。

```powershell
Set-Location ./private-review
$review = (Resolve-Path ../scripts/narrative-n3/omega-screen-review.py).Path
foreach ($role in 'L1','L2','F1') {
  python -B $review seal "$role-packet.json" "$role-answer.json" "$role-seal.json"
  if ($LASTEXITCODE) { throw '答卷校验失败' }
}
python -B $review summarize custodian-only.json L1-seal.json L2-seal.json F1-seal.json commitments.json report.json
```

汇总程序先计算同一读者、同一模型、同一场景内的 Omega 减 H，再平均两位读者。每模型保持 6 个等权场景，列出逐维胜平负、下降至少两级、低分尾部（≤2）、分臂交付率的分子分母和费用。缺失配对计入缺失项，对应的完整六场景均差记 null。保留已知费用小计及未知项数量，严重问题触发停派，重要未决事实阻止采用。合成数据演练已核对 UNKNOWN、缺分、未决和修改后封存文件拒绝。[评阅程序](../../../../scripts/narrative-n3/omega-screen-review.py)

## 最多申请多少费用

尚待决定的方案为美元本地派发上限 **0.10**，读者、核查和保管拟采用志愿席位，报酬上限 **0.00**，申请总上限 **0.10 美元**。人选与志愿条件均待本人确认；如需报酬，先报价、更新总额并请负责人批准。8192 个输入 token 属于条件预留，输出上限为 2048。单笔在途仍有供应商账单超出本地预留的风险，实际账单无已证明的绝对上界。预算使用美元。

| 模型 | 预留条件（美元／百万 token） | 每格 | 12 格 |
|---|---|---:|---:|
| gpt-6-luna | 标准输入 0.10、输出 0.50。按全部输入计最长 12h 缓存写入价 0.25，再预留 10% 地区附加。冻结档 default，reasoning none，温度省略。 | 0.0033792 | 0.0405504 |
| deepseek-flash | 无缓存峰时输入 0.30、输出 1.20，thinking disabled，温度 0.8。 | 0.0049152 | 0.0589824 |

条件总预留 **0.0995328 美元**。只接受条款中对应的单一响应模型标识，DeepSeek 文档登记的底层版本为 DeepSeek-V4.1-Flash-1017。两条路线均需在实际获批调用中检查 served model、档位和 usage。对任何未知结果或费用，保留敞口并停止后续派发。身份、参数或费率漂移、结算异常、预留不足、严重事实或保密问题都要求停止。未完成样本保留，不替换。核价日期为 2026-12-08。[OpenAI 费率](https://developers.openai.com/api/docs/pricing) · [模型说明](https://developers.openai.com/api/docs/models/gpt-6-luna) · [DeepSeek 费率](https://api-docs.deepseek.com/quick_start/pricing/)

本轮工程证据覆盖离线供应商下的产品链路。Omega 在线交付、文学质量、任意正文的事实一致性、跨作品原创性、十维非劣、长期轨迹和生产采用均待相应验证。
