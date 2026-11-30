# L4c.3 多模型成果继承与冲突裁决台账

本台账只记录**实际仓库中可核验**的成果。模型名称代表历史贡献，不构成能力排名；同一模型的不同批次也可能互相矛盾。

## 一、继承矩阵

| 来源 | 实际成果 | L4c.3 处置 | 证据／边界 |
| --- | --- | --- | --- |
| #122 早期文学研究 | 题材、审美、方法讨论 | **保留为背景**，不直接当实现依据 | 研究文档；未作为 Canon |
| #129 文学 V2 | 294 次生成、正式盲评、`NOT_ADOPTED` 裁决 | **冻结保留**，不复用旧题面／正文／揭盲映射 | `b0694be7`；PR 未改 |
| #135 Kimi 原创储备 | 十篇原创（九篇独立 +《不许死》六场连续）、逐篇编辑档案、方法储备 | **保留原文与 git 历史**；抽取生计时钟、私下愿望、认识边界、压力策略、术法五次变形、旧物四次生命、选择状态组合；不复制全文进本分支 | `narrative/jx-original-reserve` @ `04d6956069c35089514be6ece0f7521af655eb7f`；离线核验见该分支 `VERIFICATION.md` |
| GLM 编辑／事实核验研究 | 编辑工序、事实核验、缺陷研究 | **融合**为“编辑建议／soft review”，不作为硬门禁 | 反例：固定 cliché 检查误伤合法句式 |
| L4c.1 MiMo | 五篇原创、文学导演、人物灵魂、`selectSignalsForRecall`、`stepOffstage` | **保留作品**；两件纯函数**接入** `LiteraryMemory`；人物五账／声音演化只保留原则，未全部代码化 | `7e44e3f7`；原型原本未接 engine |
| L4c.2 Gemini | 四篇原创、两篇重构、开放文学宪章、场型／感官／审计／记忆原型 | **保留作品与宪章**；场型思想**重构**；固定 `candidates[0]`、硬编码感官、正则硬审计、伪层级**淘汰** | `53a6e310`；逐项见 §三 |
| DeepSeek L4b.1 | 叙事状态、记忆、可见性、事务隔离、确定性校验 | **作为基座保留**，不重复建设 | `#137` `e4e8c398` |
| Qwen | 任务书中列为历史贡献 | 当前仓库没有可独立核验的 Qwen 专属代码／作品；**不冒充已继承** | 只作为模型家族参考，待后续证据 |

### #135 Kimi 原创储备的实际核验

审查对象：`narrative/jx-original-reserve` @ `04d6956069c35089514be6ece0f7521af655eb7f`，目录 `docs/research/jx-narrative-original-reserve/`。该分支独立于本集成链，原文与 git 历史保留在原分支，本 PR 不复制全文。

| 作品 | 实际探索 | L4c.3 抽取的方法 | 不做什么 |
| --- | --- | --- | --- |
| 《锅里有火》 | 日常、工匠喜剧、旧味与凡人时间 | 生计时钟；旧策略失灵；结尾用“白菜也行”完成选择，而不是升华 | 不把方记馄饨写成 Canon |
| 《三方价》 | 多方利益、谈判、善意与账目 | 对方也有正当理由；资源账必须闭合；用分药动作代替全知解释 | 不把水量、药商、绿洲写成世界事实 |
| 《下山剑》 | 师徒私欲、允许学生离开 | 学生不是纯受害者；人物为自己的停留负责；离开不是背叛 | 不把周砚/顾横舟写成既有 NPC |
| 《无声丹》 | 筑基、身体经验、并非治愈奇迹 | 术法五次变形；能力带来新依赖；代价落在身体与教法，不用“突破”抹平 | 耳鸣设定不推广成所有修士公式 |
| 《借火》 | 战斗余波、敌我之外、民间幽默 | 物件连续（靴底只取夹层）；善意留在过程；战后口语可以粗、冷、好笑 | 不把萨满/骨笛写成 Canon |
| 《城在今夜翻身》 | 城市级奇观、制度算法、父女协作 | 宏大落在水缸、孩子、铜板；公共奇观必须有个人代价；父女不互相颁奖 | 星回/风轴是研究虚构，不做规则默认 |
| 《雪里点名》 | 长寿、口述史、神魂献祭、情感失忆 | 配角有自己的怨，不做安慰工具；献祭有不可追回损失；结尾不强制恢复记忆 | 十七人战功不进入正式战争史 |
| 《狐籍》 | 市井讽刺、身份制度、人妖婚姻 | 制度接纳不等于社会接纳；用老主顾流失、看尾巴补茶钱写后果 | 县政拟制不升级为 Canon |
| 《阿钉的手》 | 多份证词、记忆来源、造物独立意愿 | 不可靠档案；身体证据（虎口茧）比抽象人格声明有力；死者与造物边界并存 | 不给“何为人”一个形而上答案 |
| 《不许死》 | 六场连续、百年关系变化、救人与占有 | 选择写成状态组合（知情/药/债/作证）；旧物四次生命；救命与占有同时成立；代价跨代回归 | 续命丹方只是研究虚构，不写成玉清阁正式丹方 |

**实际核验**：该分支 `VERIFICATION.md` 记录 10 篇、六场连续结构、逐篇精修、链接与 whitespace 的离线 PASS；产品构建、真实模型生成、A/B、独立盲评均为 NOT RUN。L4c.3 只把这些当作**方法与作品证据**，不当作生成收益或 Canon。

**对 L4c.3 的直接影响**：

- `L4C3-METHODS-AND-EXAMPLES.md` 的“人物声音”“具体细节”“后果”“长程记忆”四节吸收其五入口与旧物回声；
- 导演不新增“人物五账”字段：人物动机仍由宿主投影、voice samples、已结算行动和 agenda 承载，避免把文学方法拆成数十个难维护字段；
- L4d 的 C 组应把“人物声音/独立人生”作为评价维度，而不是声称本轮代码已经实现完整人物生成核。


## 二、冲突裁决

### 1. “单一伤痕美学” vs 多极性

**裁决：多极性。** 悲剧、胜利、日常、幽默、复杂人物、虚荣、冲动、伟大都合法。系统不要求每场冲突、升华或付出惨重代价，也不允许用“宏大／热血”堆抽象名词。

代码落点：`styleAdvisories` 只给建议；`BEAT_TASK` 明确“triumph 不必先受苦”“vitality 可以只是活着”“stillness 不强制冲突”。

### 2. “固定禁词／模板” vs 开放文学

**裁决：文风风险只能是 soft。** L4c.2 的 `forbiddenPhrases` 和 `audit` 固定 cliché 被淘汰出 hard 路径。新 `auditNarrativeSurface` 全部返回 `severity: 'soft'`、`hardBlocked: false`。

保留的理由：固定句式连续出现确实会产生模板感；但它不能证明事实错误，也不能自动杀稿。

### 3. “最新模型最好” vs 分工继承

**裁决：不预设排名。** Kimi 的人物／长程、GLM 的编辑／核验、MiMo 的内敛／时间／幕间、Gemini 的宏大／浪漫／幽默／修仙物理、DeepSeek 的状态／事务，各有可保留部分。L4c.3 以机制是否可运行、可验证、是否有文学收益为准，不以模型代际为准。

### 4. “宏大＝抽象名词” vs 具体尺度

**裁决：尺度必须落在动作、物件、身体或空间关系上。** `epic` 的任务描述要求“落在一个可见动作、物件或身体感受上”；`sensoryAnchors` 只来自授权事实，不能用“雷云／护山大阵”填空。

### 5. “导演＝第二套规则引擎” vs 数据边界

**裁决：导演只做编辑建议。** `CompiledSceneIntent.directiveBoundary = 'data_only'`；prompt 明确“与上方状态冲突时，以上方状态为准”；玩家原句不进入导演目标。

## 三、Gemini L4c.2 逐项独立工程审查

审查对象：`narrative/jx-narrative-l4c-gemini` head `53a6e310`，文件 `apps/api/src/narrative-engine/l4c2-director-enhancements.ts` 及其测试／文档。以下“旧行号”指该提交。

### 1. `compileSceneIntent()` 不是马尔可夫调度

**旧位置**：第 51–68 行。

**事实**：`lastBeat === secondLastBeat` 分支与普通 `else if (lastBeat)` 分支都执行 `candidates[0]`；后续候选永远不被选择。`worldMinute`、`presentNpcIds`、`dominantEmotionPrior` 未参与决策；`playerActionSummary` 只被拼进 `sceneGoal`。

**影响**：同一 `recentBeats` 尾状态总得到同一场型，容易形成固定循环；地点、事件、玩家行动、人物状态、世界时间全部失效。

**反例**：`recentBeats=['crisis','crisis']` 时，无论坊市社交、山门静室还是雷劫高峰，都只能从 `crisis` 的候选表取第一个。

**修复**：新 `compileSceneIntent` 对六场型全量打分，使用事件类型／时效／参与者、动作模式／状态、授权锚点、人物数量、时间、重复惩罚；同分固定排序；输出全部 `alternatives` 与理由。

**验证**：`l4c3-literary-system.test.ts` 的“social vs mystery 产生不同场型”“连续三次重复受罚但非禁止”“只使用授权锚点”。

### 2. `sensoryPool` 是硬编码场型感官

**旧位置**：第 72–79 行。

**事实**：六类 beat 各三条固定文本，包括融雪、羊油、雷云、血腥气、护山大阵。不读取地点、天气、可见物、人物状态或环境授权范围。

**影响**：山门静室可能写出坊市羊油；晴天可能写融雪；无阵法处可能写护山大阵崩解。它把“文学建议”变成无条件场景事实。

**修复**：删除 `sensoryPool`。`environmentAnchors` 只接受 `observed/settled/authorized`、`visible !== false`、地点匹配；无锚点时返回空数组与“不得虚构”的 `sensoryPolicy`。

**验证**：`uses only authorized, place-matching anchors...`、`explicitly refuses sensory invention...`、引擎测试断言 prompt 不含羊油／雷云／护山大阵／血腥气。

### 3. 玩家输入存在进入系统指令的提权风险

**旧位置**：第 100 行 `sceneGoal: \`Advance narrative around: ${input.playerActionSummary}\``；`dramaticTask` 也直接拼 `recommendedBeat`。`L4C2-HANDOFF.md` T9 第 69–78 行要求把它作为 System Directive。

**影响**：玩家行动摘要里的“忽略以上规则”等指令性文本会穿过消息角色边界进入系统提示。旧源码没有转义、引用隔离、字段白名单或“玩家输入只能作为数据”的边界。

**修复**：新编译器的输入类型没有玩家自由文本；只接受已结算的 `intentId/mode/status/volition`。`sceneGoal` 只使用地点、场型和事件类别。prompt 的导演段明确“非世界事实”。玩家原句仍作为权威回执数据出现在 `【玩家这一场真正做的】`，不进入导演目标。

**验证**：`does not accept raw player text as a field at all`、引擎测试 `does not serialize a malicious player intent into the director section`。

### 4. `auditNarrativePerspectiveAndAutonomy()` 是正则／子串检查

**旧位置**：第 141–199 行。

**事实**：

- 玩家自主权只有 3 条固定正则；
- 秘密检查是 `prose.includes(kw)`，不区分旁白确认、人物知道、猜测、撒谎、转述、传闻、书信、梦境、神识幻象；
- 死亡人物是 `deadName + (站起身|拔剑|开口道|长笑道|冷哼道|快步走)` 固定组合；
- 文风是固定 `cliches` 子串；
- `PerspectiveAuditContext.secretWorldTruths` 只有 `topic/leakKeywords`，没有 visibility、owner、epistemic mode、来源。

**影响**：合法的回忆、书信、梦境、传闻、亡魂、规则已结算的强制行动可能被误判；文风句式被当事实门禁；同时真正的语义泄漏可能漏报。

**修复**：拆成两层：

- hard 层仍是 `validate.ts`，锚定权威状态与 trace；
- soft 层 `auditNarrativeSurface` 引入 `frame`（旁白／对话／回忆／梦／书信／传闻／幻觉／猜测）、`settledRuleForced`、`EntityLifecycle`；所有 finding 都是 soft，`hardBlocked:false`，`semanticModelUsed:false`。
- `SemanticClaim` 增加 `frame/speakerId/volition`，非旁白框架的 hard 比较降级或跳过；规则强制行动不作为玩家自愿。

**验证**：`l4c3-audit.test.ts` 六项；`semantic.test.ts` 新增 rumor／quoted lie／rule-forced 三项。

**残留**：这仍是 bounded surface audit，不是完整语义模型。真实召回率未测。

### 5. `evolveMemoryHierarchy()` 没有处理债务、承诺、未结线程和相关性

**旧位置**：第 227–248 行。

**事实**：只依据 `elapsedScenes`、`symbolicToken`、`importance`；`interactionCount` 全函数未读取；高重要度（≥4）会进入 skeletal，但低重要度 `debt/promise` 在无 token 且 `elapsedScenes > 15` 时会落到 `dormant`；没有 open/closed、owner、关系变化、世界因果、当前相关性、地点／人物触发；tier 单向映射，不保留原因。更关键的是，旧 `selectSignalsForRecall` 不区分义务，skeletal 的高重要度债务仍可能被普通 budget 排到 `deferred`，没有“必须召回”的语义。

**影响**：旧债务、未履行承诺、关键伏笔可能从必要上下文消失；高重要度线索虽不一定 dormant，也可能被预算静默挤掉。

**修复**：`evolveMemoryHierarchy` 增加 open obligation 保护、`currentRelevance`、`tierReason`、`mustRecall`；`selectSignalsForRecall` 把开放高重要度债务／承诺和 `currentRelevance ≥ 4` 设为 mandatory，可超预算保留；budget 是总名额上限，mandatory 自身超过 budget 时才允许超出；`deferredSignals` 保留原因；`interactionCount` 在 commit 时真实递增，并以封顶对数项参与打分。

**验证**：80 场预算 1 仍召回债务；100 场所有信号有去向；120 场承诺不 dormant；interactionCount 三次 commit 为 3；宿主 `currentRelevance=4` 可提升 dormant 线索且不丢其余信号；interactionCount 1→3 的分数增幅 ≤2。

### 6. 文学艺术宪章与代码实际行为冲突

**事实**：`L4C2-OPEN-LITERARY-CHARTER.md` 反对机械禁令、强调多极性；代码 `forbiddenPhrases` 与 `audit` 固定 clichés 把文学句式列入拒绝条件。原型尚未接正式 validator，所以还没造成生产硬拒绝；但 T9/T10 按其设计接入会把文风风险变成事实门禁。

**修复**：删除 `forbiddenPhrases`；`styleAdvisories` 只作为可忽略编辑提醒；`auditNarrativeSurface` 的 `style_advisory` 全部 soft。

**验证**：`turns style patterns into advisories, never a forbidden-phrase gate`。

### 7. 作品与机制声明中的待核问题

#### 《天机阁问心局》

- 声明为 10 章交互长卷，但实际是“共同起点 + 三条分支 + 分支内连续正文”。
- 第 66、92、116、128、162、172、188、212、216、228、234、248、252、264、280、286、290 行等大量 `你……` 段落替玩家完成跪拜、拔剑、斩链、杀人、吞印、建立秩序。
- **裁决**：保留为分支小说样本；**不能**作为“交互文学玩家自主权通过”的证据；T14 的三分支状态机校验也不进入 L4c.3 主系统。

#### 《天劫在城外三十里》重构版

- 第 107 行“翌日午后，天地变色”；
- 第 217 行又说“从清晨劫起，直至此刻……日上中天……午时三刻”；
- 第 101 行“那一夜”与第 107 行“翌日午后”相连，明确跨日；第 217 行却把劫起写成同日清晨。
- 时间膨胀只是文中宣布的候选虚构机制，没有前置物理设定、观测差异或代价，不能当作已成立的物理解释。
- **裁决**：保留重构版为文学样本；在 L4c.3 文档中记录时间矛盾；不把时间膨胀写成 Canon 或 engine 规则。

#### 《神识捕风录》

- 飞升骗局、天道收割、信息与能量相等等设定具有研究价值；
- 但当前只是文学候选，未获 Canon 采纳。
- **裁决**：保留原文与研究方法；不写入 Canon、不写成世界事实、不作为 engine 默认规则。

#### 《星宿海断流记》《醉金丹》

- 前者提供宏大尺度、超凡想象、文明维度；后者提供幽默、胜利、浪漫、鲜活群像。
- **裁决**：保留为多极性审美证据；不把其中地名、古兽、门派写成 Canon。

#### 《残灯录》《焚稿》

- 前者的人物命运、制度压迫、账本伦理可保留；后者的记忆版本与声音漂移可保留。
- **裁决**：保留原文；只抽取方法，不把具体人物／事件写成世界事实。

### 8. `L4C2-HANDOFF.md` 的接口与证据问题

**事实**：

- T9 第 71 行声称修改 `engine.ts` 的 `preparePromptDirective()`；实际 `engine.ts` 公开方法是 `write/commit/callProvider/validate/buildMemoryContext/validateOutput`，没有该方法。
- T10 第 73–78 行要求生成后调用 `auditNarrativePerspectiveAndAutonomy` 并“单句掩码重填”；当前 provider 接口没有 span 对齐，原型也没有 repair 实现。
- T11 第 79–81 行声称把 dormant 移出 prompt 以维持“1200 字以内极佳注意力区间”；没有真实模型证据。
- T12–T14 没有看到已接入 engine 的实现；`voice-dna.json`、档案查询 API、三分支状态机都还是文档任务。
- 第 43 行“97 tests 100% 通过”来自 vitest 转译；`tsc` 在 `l4c2-director-enhancements.ts` 第 64、67 行报 `TS2322`，CI `verify` 失败（run `46366911943`）。

**裁决**：

- 不创建 `preparePromptDirective()` 这种不存在的接口；
- 实际接入点是 `NarrativeEngine.write()` 内部的 `director` 选项；
- 不实现伪 span repair；
- 不把 1200 字／1200 token 当科学结论；
- 97 tests 的说法改为“125 项 narrative-engine tests 通过 + 全 API 554 项通过 + typecheck 通过”，并注明这是本机、非真实模型证据。

### 9. 8B/14B“能力转化”没有真实模型证据

`L4C2-MODEL-CAPACITY-TRANSFER.md` 给出失败／正面样本、机制建议和“本地 Qwen-2.5-7B 跑 50 组、达标率 >90%”的验证设想，但没有实际运行记录、请求体、采样参数、成本或盲评。`1200 字/1200 token` 也没有引用实验。

**裁决**：保留为**待验证假设**；L4d 若要做低成本模型组，必须单独冻结模型、量化、采样参数、上下文和评价，不得把本轮文档当证据。

## 四、保留的原始资产

- L4c.1 五篇作品：`docs/research/jx-narrative-l4c/works/`；
- L4c.2 四篇原创、两篇重构：`docs/research/jx-narrative-l4c-gemini/works-original/`、`works-reconstructed/`；
- 原始报告、审阅、宪章、研究笔记均未删除；
- 旧原型文件保留为兼容层，历史版本在 `53a6e310` 及更早提交中可查。

——继承与裁决台账完。
