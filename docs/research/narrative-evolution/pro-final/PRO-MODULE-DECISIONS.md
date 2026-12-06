# Pro 模块继承、冲突消解与实施裁决

本表将历史来源落实到 **28项机制**，不是要求新建28个模块。唯一工程指令在[最终任务书](OMEGA-PRO-FINAL-IMPLEMENTATION.md)；这里保留每项的来源、真实实现、证据、后继、冲突、替代、代价和验证关系。预计收益均为工程推论，文学收益另待作品验证。

## 定位约定与证据等级

路径均相对所注明仓库；`n3/` 精确展开为 `apps/api/src/narrative-engine/n3/`，`engine/` 为 `apps/api/src/narrative-engine/`，`services/` 为 `apps/api/src/services/`。`新`明示拟新增文件/函数。同一简称始终绑定以下固定SHA，不能换为浮动main。

| 简称 | 固定提交 |
|---|---|
| V1 | `6241ca995e62221a256cc3601bd481178bb04b24` |
| L3 | `b0694be7b86cc83622f6b0f0a189d3f03b50ecea` |
| L4 | `e4e8c398d06d06ca45f2b7d05732308260a08af1` |
| C | `7e44e3f782609a356a1ebb53759a1131be21d17a` |
| C2 | `53a6e3100d8f45743bae6c0aaf2bb83b8a742877` |
| C3 | `164b64800a6d97fbec44dd0bfc8dc0f1b4c500c2` |
| D | `e2fa168ccdd39bae79c7e6b23200bdef18b24e29` |
| E | `920d6d1d50d563fa4327cc8192690432841259b6` |
| N3 | `6ca42ab46f62ef9acac20fef79aebf63bd0b256e` |
| H | `76994714fedaaea683fc3ee64c0cb87ad6293983` |
| R06 | `a90425b8307d24268b758faaa0afde974026ad2e` |
| YJ | `573b36eff475e481f5ca0651cde6023ae1c6bb47`（Nine-cloud-Yingjie） |
| GD | `2d61ba8b90693f45e4def8da0992bd78de5dd56e`（Nine-cloud-Genesis-of-Destiny） |

`源码`、`历史实验`、`原函数合成复现`、`推断风险`、`拟议设计`分别记录。源码可运行不等于产品已采用；历史文稿漂亮不等于代码造成效果。重要文件与哈希见[清单](evidence/core-source-manifest.json)和[历史阅读记录](evidence/history-read-manifest.json)。

## 裁决总览

| ID | 机制 | 裁决 | 统一归宿 |
|---|---|---|---|
| M01 | 短文学任务 | 恢复原则、融合重构 | 一个作者请求 |
| M02 | 声音与人物注意 | 改良继承 | 人物情境与内容配置 |
| M03 | 玩家意图/自主性 | 改良继承 | 行动焦点与规则结果 |
| M04 | 事实与权威投影 | 改良继承 | typed事实束 |
| M05 | 认知/披露 | 融合重构 | 授权视图与角色框架 |
| M06 | 暂存/提交/隔离 | 保留不变量、拒旧实现 | 同一持久事务 |
| M07 | 长期代价/开放义务 | 改良继承 | 规则事件/K2索引 |
| M08 | 表达连续性 | 选择性恢复 | 有界K3引用 |
| M09 | 七核/五账 | 选择性启用 | 内容与可执行意图 |
| M10 | 幕间议程 | 重设计 | 新规则回合末动作 |
| M11 | 文学导演 | 简化/默认关闭 | 单个可选cue |
| M12 | 条件机会 | 改良继承 | 合法机会与主仓执行 |
| M13 | 动作/空间/悬念 | 融合重构 | 当前情境材料 |
| M14 | 权威命题 | 改良继承 | 来源/限定/时态 |
| M15 | 通用Auditor | 线上拒绝、保留研究能力 | 独立作品复核 |
| M16 | SceneBrief | 融合重构 | 唯一冻结作者视图 |
| M17 | 完整限定/时间 | 新增统一机制 | 语义闭包编译器 |
| M18 | Q/F与正文 | 删除新写入拼接 | plain-text-v2 |
| M19 | 供应商协议 | 改良继承 | 单一wire适配 |
| M20 | 原响应捕获 | 改良继承 | 有界字节/计量证据 |
| M21 | 派发/成本 | 继承严格边界 | 持久attempt账 |
| M22 | 租约/并发 | 改良继承 | 同锁序与fence |
| M23 | 捕获后恢复 | 恢复到通用路径 | 无provider恢复器 |
| M24 | 不可变发布 | 选择移植 | N3唯一writer |
| M25 | 删除/版本/历史 | 融合重构 | root世代与历史重建 |
| M26 | 认知时间/见证 | 选择移植 | 同源历史证据 |
| M27 | 映界消费 | 选择移植 | 公开视觉adapter |
| M28 | 万象生机会 | 选择移植 | 只读机会/固定激活 |

## M01 · 短文学任务与一个作者

- **来源阶段/提交/入口：** L3 `apps/api/src/narrative-literary/guide.ts:literaryGuidance`、`adapter.ts`；E `engine/prompt.ts:buildLiteraryPrompt` 及 `experiment/l4e.ts`。
- **原目标/真实实现：** 给story短创作任务和授权场景；N1在统一引擎中生成prose+trace，并非原生只有正文。
- **已验证优势/运行：** L3正式轨迹有文学改善但未采用；历史N1组合均分最高，不能独立归因短prompt。N1/N2 runner实际运行。
- **缺陷/后继：** L3严重事实退化；trace负担延续到早期架构，H已更直接正文。
- **冲突/替代：** 长规范/多导演与自由表达竞争；替代是逐代prompt叠加，拒绝。
- **裁决：** 恢复短任务原则，在一个作者请求融合；旧trace不恢复。
- **Omega目标/预期收益：** `draft.makeAuthorRequest`；让模型集中表达人物和当下变化。
- **代价/实施：** 重写短系统任务、版本快照，保留事实/自由边界；无需额外调用。
- **验证：** P01/P03/C05及同底座真实作品；不能用prompt字数证明文学提升。

## M02 · 声音来自职业、责任与注意

- **来源/提交/入口：** V1 `docs/research/jx-narrative-literary-v1/literary-guide-v1.md`；E `engine/prompt.ts` 的前文/声音材料；C `L4C-CHARACTERS.md`。
- **目标/实现：** 让角色以不同利益、回避和语言习惯被识别；既有prompt提供voice样本，但大量深层方法仍是内容设计。
- **优势/运行：** 规范和原创作品支持方法示例；没有单模块A/B收益证据，N1有实际输入链。
- **缺陷/后继：** H可选人物材料会在导演之后被预算淘汰；压缩为通用职业标签不足。
- **冲突/替代：** 固定口头禅易趋同；替代“给每人一长篇私密档案”又破坏权限/预算。
- **裁决：** 改良继承相关职业限制、关注和有代价的取舍。
- **目标/收益：** `CharacterSituation`与内容指纹；增加具体材料和角色可辨识性。
- **代价/实施：** 作者提供有效内容，必要限定进完整bundle；不可用随机形容词填空。
- **验证：** 当前材料不被挤掉；长轨迹盲读辨认人物、检查同声，未验证前不宣称成功。

## M03 · 玩家意图、拒绝与自主性

- **来源/提交/入口：** L4 `engine/project.ts` 行动投影；H `n3/host.ts`、`settlement.ts`；`services/server-turn.ts`。
- **目标/实现：** 玩家输入经规则结算，叙述只消费已发生结果；H有真实开发宿主链。
- **优势/运行：** G0自主性H/N1R均4.25，是受限历史观测；规则权威有实装。
- **缺陷/后继：** 原输入可能被当成公共事实；正文仍可能替玩家信任、承诺或花钱。
- **冲突/替代：** 导演推进目标可能压过拒绝；替代全禁心理描写过窄。
- **裁决：** 明确意图、尝试、结果和volition，保留未选空间。
- **目标/收益：** `identifyCurrentFocus`和受控意图投影；当前行动不被旧史替代。
- **代价/实施：** 不把玩家raw话语新增进规则事件；公开发言与私下意图区分。
- **验证：** 拒绝/澄清不推进世界，文学评审标未选行动；类型不保证全文语义。

## M04 · 单一事实权威

- **来源/提交/入口：** L4 `engine/project.ts:projectNarrativeState`；H `n3/settlement.ts:compileSettlement/projectEvent`。
- **目标/实现：** 从已批准规则、内容指纹、回执与前后快照编译事件/资源事实。
- **优势/运行：** H实际链路，输入绑定和不变量可检查；不是自然语言事实完整证明。
- **缺陷/后继：** 文学描述过通用；旧P1身份硬锁不能直接读新NPC事件。
- **冲突/替代：** 让模型写trace/状态造成重复权威；通用宽松projector会越权。
- **裁决：** 改良为精确rule tuple registry及逐事件投影。
- **目标/收益：** `settlement.ts`+新`context.ts`；规则和表达清晰连接。
- **代价/实施：** 新profile自己的可信projector，未知事件withheld，不过滤绕开。
- **验证：** I02、C01/C04；合法资源链和版本错配必须真实拒绝。

## M05 · 认知、见证、披露与限定视角

- **来源/提交/入口：** L4 `visibility.ts/project.ts`；H `brief.ts:compileScene`、`repository.ts`授权outbox读取。
- **目标/实现：** 先过滤权限，unknown不等offstage；H知识确来自真实grants。
- **优势/运行：** 可追踪授权；缺陷是隐藏计数、先排序后过滤风险，holder knows被升shared。
- **后继/冲突：** N3保留知识类型，但出现隐式推断；全角色知识交集会损害信息差。
- **替代/裁决：** 拒绝向模型提供全部NPC私知；采用玩家获准输入+角色使用框架。
- **目标/收益：** `projectAuthorizedSource`、真实SpeechAct grants；保留玩家知而NPC不知。
- **代价/实施：** 叙述者可用、角色可陈述/转述/猜测分开；结果不伪造客观知识。
- **验证：** C03/C04及还债信息差、谎言听闻；输入隐私可测，角色语义仍需评阅。

## M06 · 暂存、冲突检测与原子提交

- **来源/提交/入口：** L4 `engine/store.ts`、`memory.ts:commit/rollbackTo`；H `services/npc-memory-turn-transaction.ts`。
- **目标/实现：** 按save/branch隔离暂存，校验后提交；旧实现为内存Map/数组，H为数据库事务。
- **优势/运行：** staged语义正确；旧原函数三反例已复现：事实负载误duplicate、回滚失open、校验失败部分写。
- **后继/冲突：** 旧文件仍在H树，未证主链调用；另起库会形成两份真相。
- **替代/裁决：** 拒绝复用旧内存存储，继承其作用域语义到H单事务。
- **目标/收益：** normalizeCommit/CAS/事件重放；完整payload哈希和原子性。
- **代价/实施：** 同事务写回执、事件、grants、save、journal、outbox。
- **验证：** W03/M01真实PG与失败注入；原函数反例不是PG验收。

## M07 · 长期代价与开放承诺

- **来源/提交/入口：** L3 `continuity.ts`旧代价选择；C3 `engine/memory.ts`义务召回；H `n3/repository.ts` K1/K2读取。
- **目标/实现：** 旧损失/未完信号不被最近消息覆盖；C3强制召回开放项可能不加相关性。
- **优势/运行：** 有真实选择代码和先导组合；没有独立证明年龄加权最优。
- **缺陷/后继：** recent限额可能决定可见历史，开放义务淹没当前动作；K2未成为完整规则承诺。
- **冲突/替代：** 全量召回与当前行动竞争；全删旧史则断因果。
- **裁决：** 改良为规则来源的持久K2、按目标精确检索。
- **目标/收益：** 新dynamics状态+`memory-selection.ts`，持久存在不等永远入prompt。
- **代价/实施：** 专用索引、resolutionEvent和目标revision重建；不依赖256条recent缓存。
- **验证：** M01/M02，旧承诺跨窗口与新旧版本分别正确。

## M08 · 已发表表达连续性

- **来源/提交/入口：** E `engine/prompt.ts`前文/声音；N3 `brief.ts:episodesFrom`260码点截段；H同函数引用回声收窄。
- **目标/实现：** 支持行文衔接与回声；N3截旧正文，H主要留授权引语，二者有不同损失。
- **优势/运行：** N1已有输入链，L3 prose探索有描述信号；没有证明无界回灌获益。
- **缺陷/后继：** 全段幻觉反馈；只留引用又损声音。policy前缀可能误回旧截段。
- **冲突/替代：** 自动摘要/模型清洗再引入调用和失真；只保事件不足以接续语言。
- **裁决：** 选择性恢复完整邻接短段+作者确认锚点；统一来源/权限/隔离。
- **目标/收益：** K3引用原publication，初始一段160但接口可调，sourceChecked不称semanticVerified。
- **代价/实施：** 受众变化默认不自动回灌，隔离同时失效未发送任务，拒绝写权威。
- **验证：** M03/M04、跨场长轨迹、假承诺自增强；风险高时关闭该功能而保留历史。

## M09 · 人物七核与多重关系

- **来源/提交/入口：** C `docs/research/jx-narrative-l4c/L4C-CHARACTERS.md`、`L4C-REPORT.md`；C3人物材料。
- **目标/实现：** 生计/私愿/盲点/时间/自述及恩怨债诺秘并存；主要为方法/原创设计，非完整生产状态。
- **优势/运行：** 公开作品展示不同寿命、旧物和关系复杂性；不计模型实验收益。
- **缺陷/后继：** 任意填满所有维度会增加空字段，H角色目标/行动仍不足。
- **冲突/替代：** 单好感分过贫乏；无界关系图/长私密档案过重。
- **裁决：** 选择真正影响行为的状态，稳定价值由内容给，目标/承诺由规则变。
- **目标/收益：** 新`narrative-dynamics.ts`+人物内容；选择背后有不同代价。
- **代价/实施：** 真实作者工作不可省；初版有限NPC/承诺准入。
- **验证：** W01/W02、两人物可辨识选择与拒绝；不能仅靠字段数量验收。

## M10 · 幕间与自主行为

- **来源/提交/入口：** C `literary-director.ts:stepOffstage`；C3 `memory.ts`接入；H `watch-rule.ts`。
- **目标/实现：** 玩家不来时角色也推进；旧原型按due转done，H watch只是隔离时间后果。
- **优势/运行：** 原型可执行；四done三events反例已复现。没有完整NPC生产动作证明。
- **缺陷/后继：** 到期即成功、显示截断丢事件；H尚无完整有代价行为闭环。
- **冲突/替代：** 文学侧agenda不能写世界；独立NPC数据库事务会破坏回合原子性。
- **裁决：** 重设计为新规则profile回合末纯函数选择/结算。
- **目标/收益：** `chooseNpcIntent/resolveNpcIntent`，真实资源/承诺/受众和原因事件。
- **代价/实施：** 严格P1适配、32事件预算、零RNG、完整batch；不在host guard追加。
- **验证：** W01–W06；世界时间在别处推进也唤醒，到期受阻不成功，critical过量全不提交。

## M11 · 可不介入的文学导演

- **来源/提交/入口：** C/C2/C3 director系列；E `experiment/l4e.ts`N2开关；H `brief.ts:directScene`。
- **目标/实现：** 按场景给节奏/审美方向；C2固定candidates[0]，C3权重，H继续有方向选择。
- **优势/运行：** N2组合改善部分事实观测，未分离director因果；六格vitality公开可见。
- **缺陷/后继：** 固定转移、无来源感官池、标签趋同、可选cue挤掉人物。
- **冲突/替代：** 每轮强制节拍与安静/胜利自由冲突；完全删除人物材料也不对。
- **裁决：** 简化为默认null、最多一条有来源craft cue；拒绝sensoryPool。
- **目标/收益：** `chooseCraftCue`只提供工艺帮助，空间事实仍必需。
- **代价/实施：** 版本策略和选择理由，初始80码点不当永久文学上限。
- **验证：** C06和必要消融；不用类别均衡证明多样性。

## M12 · 故事机会与玩家选择

- **来源/提交/入口：** N3/H `brief.ts`机会投影、`types.ts:StoryOpportunity`；GD `prepareActivation`。
- **目标/实现：** 由合法行动得到机会，供产品可选；当前不少机会只是UI按钮而非完整剧情系统。
- **优势/运行：** 与规则执行分开、已有消费接口；空机会场景仍可能生成菜单说明prompt责任错位。
- **缺陷/后继：** 过时机会/消费状态/冷却语义不足；不能把显示机会当已经发生。
- **冲突/替代：** 外部storylet状态机或模型造任务形成第二权威。
- **裁决：** 改良现有类型，前提/来源/expiry/消费明确；不强制正文呈现。
- **目标/收益：** 主仓affordance与新规则重验，借S01/S04思想。
- **代价/实施：** 小型条件字段、内容创作及固定激活，零额外模型。
- **验证：** X04；旧revision机会正常拒绝，不补奖励/再造请求。

## M13 · 动作、空间、危险与信息悬念

- **来源/提交/入口：** L3 guide；C3 `l4c3-literary-system.ts`；E `engine/prompt.ts`和N2导演。
- **目标/实现：** 将抽象成败落到身体、可用空间和未知后果；旧实现主要为提示材料。
- **优势/运行：** N2部分作品/组合有价值，无法把偶然采样与策略收益分离。
- **缺陷/后继：** “加动作/悬念”通用命令可能造危险、同构结尾；缺真实空间数据仍只能空泛。
- **冲突/替代：** 事后导演改世界破坏权威；纯账目又剥夺表现。
- **裁决：** 融合进当前材料，不另开动作生成模型。
- **目标/收益：** FactBundle中的位置/可达/风险，人物谁承担代价；让表达依条件生长。
- **代价/实施：** 只有内容/规则真实提供的空间才可约束，微动作保留广义自由。
- **验证：** 当前动作不被旧史淹没、空间不矛盾、真实读者评悬念与节奏。

## M14 · 有类型的权威命题

- **来源/提交/入口：** D `semantic.ts`、`r2-semantic.ts:compileAuthoritativePropositions`；H settlement。
- **目标/实现：** 将权威命题与文本判断对齐，有ID/来源/类型；旧推断可能把负delta视付款。
- **优势/运行：** 分类、定位和反例可复核；丹药消耗误payment原函数已复现。
- **缺陷/后继：** 极性混杂、时态/参与者丢失、未提及与矛盾易混；未变成可靠全篇校验。
- **冲突/替代：** 让LLM自行补全部事实会破坏权威；仅字符串黑名单不够。
- **裁决：** 改良事实编译而非照搬审稿问句。
- **目标/收益：** FactBundle predicate闭集、qualifiers、frame、typed SourceRef，付款由交易事件证明。
- **代价/实施：** 为每类predicate维护schema，初始内容和事件来源分开。
- **验证：** C01/C04，消耗/赠与/支付、said/true、旧/今对抗。

## M15 · 通用Auditor与独立核查

- **来源/提交/入口：** D语义模块、L4D7-R2根因；E L4e退出报告；C3 `l4c3-audit.ts`。
- **目标/实现：** 确定/模型审核自由文本；软audit只产诊断，R1/R2测试出现低precision与高hardFPR。
- **优势/运行：** 错误分类、证据留存、独立对照有实际研究价值；零可信万能审核证据。
- **缺陷/后继：** 误报会拒绝合法文学，UNKNOWN/coverage边界重要；H不应恢复多轮修稿。
- **冲突/替代：** 自动审核/重写会改变一次首稿目标并加费；完全无复核也不足。
- **裁决：** 正式在线拒绝万能Auditor，保留离线实验与人类事实复核。
- **目标/收益：** 结构/权限门确定执行，语义问题按证据和独立评阅处理。
- **代价/实施：** 真实评阅工作，未决不强行归零；不删历史失败。
- **验证：** §23严重/轻微/未决/合法创造分轨，误报与覆盖率分别报告。

## M16 · SceneBrief作为冻结情境

- **来源/提交/入口：** N3/H `types.ts:SceneBrief`、`brief.ts:compileScene`、`draft.ts:makeAuthorRequest`。
- **目标/实现：** 汇聚结算、人物、记忆、导演、机会再给作者；真实H调用链存在。
- **优势/运行：** 单一可哈希任务材料；可追踪某事实是否送达。
- **缺陷/后继：** 当前行动被历史/导演挤压，optional预算丢人物，gameMinute裸数字。
- **冲突/替代：** 复制N1/N2/N3各一份视图会重复信息与权威。
- **裁决：** 融合重构为当前行动→现场→人物→必要过去→可选材料。
- **目标/收益：** 一个`compileAuthorView`、一个manifest，增加单位输入意义。
- **代价/实施：** 整体wire预算含系统/人物/来源/协议；显式版本registry。
- **验证：** C01–C06、P04与实际输入诊断；格式清楚不代表自然语言已正确。

## M17 · 完整限定、时态与最小依赖闭包

- **来源/提交/入口：** H `brief.ts`角色硬编码及time字段；D命题失败；G0公开事实补证。
- **目标/实现：** 旧职业材料省去“一天一趟”，旧time没有完整语义，模型有晨暮误写。
- **优势/运行：** 问题有源码与公开作品评语证据；本轮人物预算/裸时钟合成复现。
- **缺陷/后继：** 加禁止词不能恢复缺失事实；全因果树又会爆prompt。
- **冲突/替代：** LLM摘要压缩可能再次丢量词，逐字符截断更危险。
- **裁决：** 新增统一语义组和有限meaningClosure。
- **目标/收益：** 新context模块，否定/数量/条件/时点/来源同进同出。
- **代价/实施：** K0来自内容指纹无需伪事件，游戏时钟映射有来源，required装不下发送前失败。
- **验证：** C01/C02/C05；权限闭包不公开秘密前件，不能虚构同义公开解释。

## M18 · 单一正文与话语送达

- **来源/提交/入口：** L3 generation-audit；N3/H `draft.ts:renderDraft`；R06 `p1-narrative-hints.ts`及调用入口。
- **目标/实现：** Q/F占位/补句保证关键原句；旧实现可能与模型自然对白双写。
- **优势/运行：** 结构可验证、旧历史可重放；H原函数已复现重复仍通过。
- **缺陷/后继：** 表面固定、重复、后台记录不等送达；旧talkLines并非已说。
- **冲突/替代：** 语义去重不可靠，正则全删伤合法重复；全部强制逐字引用仍控制句式。
- **裁决：** v2删除正文拼接，保留旧版本；必要信息独立默认可见。
- **目标/收益：** inner content原样发布、committed/eligible/free prose分离。
- **代价/实施：** 真SpeechAct在规则阶段选定，清除全部v2 hints入口，产品避免跨区冗余。
- **验证：** P01–P03，trim不改存储，口令默认可见，有意重复保留。

## M19 · 单一wire与协议身份

- **来源/提交/入口：** DeepSeek归档；H `provider-wire.ts:makeWireRequest/wireDraftProvider`、`draft.ts:parseDraft`。
- **目标/实现：** 直接正文、一次提取usage和content；JSON作为明确兼容协议。
- **优势/运行：** H开发G0真实调用链；拒稿也保留usage是已实现价值。
- **缺陷/后继：** plainformat硬编码v1，新v2会协议漂移；建议免本地JSON解析不可接受。
- **冲突/替代：** 第二套provider链/按内容猜协议不可靠。
- **裁决：** 改良一个wire适配；真实protocol/模型身份冻结。
- **目标/收益：** v2明确透传，v1兼容，结构/重复键本地严格校验。
- **代价/实施：** 更新支持的现有profile与offlineProtocol，凭schema保证不取消解析。
- **验证：** P04/R05，served model不符先留证后拒稿，不能污染比较对象。

## M20 · 原响应字节与完整性

- **来源/提交/入口：** GLM归档；H `transport.ts:httpExchange`、provider evidence。
- **目标/实现：** 有界收包与可追踪响应；当前TextDecoder字符串不是网络字节全保全。
- **优势/运行：** 原响应/usage存在，H实际派发；本轮源码观察不是网络事故复演。
- **缺陷/后继：** 容错解码可能替换字符，超限/截断不能称完整；敏感反射不得保留。
- **冲突/替代：** 无界收包/全部永久存储成本与隐私不可接受。
- **裁决：** 改良为bytes/hash/complete/decodeStatus，继续现有限额。
- **目标/收益：** 证据含义准确，可区分传输损坏与模型空稿。
- **代价/实施：** 私有有界存储、严格UTF8，脱敏标记不伪称原始全字节。
- **验证：** R05，坏UTF8/超限/反射敏感值/截断；无有效稿仍不漏usage。

## M21 · 一次派发、未知与费用账

- **来源/提交/入口：** Qwen/GLM归档；H `runtime.ts:NarrativeN3Worker`、`repository.ts:reserve/start/receive`、hardened-control。
- **目标/实现：** 持久发送边界后不重发；原attempt、requestHash与计量对齐。
- **优势/运行：** H G0八派发八交付无生成重试；未知账务有明确口径。
- **缺陷/后继：** 外部无幂等合同仍可能执行/收费未知，不能宣称全球exactly-once。
- **冲突/替代：** R06确定性重试语义不能用于收费生成；错误码不能证明NOT_SENT。
- **裁决：** 完整继承发送后保守边界，改良费用事实记录。
- **目标/收益：** 单一attempt/cost账，真实usage、冻结核算、预留和unknown分开。
- **代价/实施：** 未知占风险预算，迟到只追加对账，历史票据不可复用。
- **验证：** R04/R06；断线不重派、本地事务重试不包含provider。

## M22 · 租约、锁序与fencing

- **来源/提交/入口：** H `repository.ts:start/renew/receive/invalidate`；R06生命周期锁/ownership。
- **目标/实现：** lease分配工作，epoch/attempt拒绝过期写；当前时间函数混用和反锁序可见。
- **优势/运行：** 当前防陈旧绑定有实装；本轮lease/锁环为推断，未真PG复现。
- **缺陷/后继：** start等锁后now仍旧；receive job→cost对invalidate反序。
- **冲突/替代：** 只延长lease/无限retry不能解决，恢复发布也不能要求已清除lease。
- **裁决：** 同锁序、锁后墙钟、发送与捕获恢复分合同。
- **目标/收益：** account/save→job/publication→attempt/cost，稳定键顺序。
- **代价/实施：** 两连接故障夹具，纯DB有界重试，网络不持锁。
- **验证：** R02/R03，旧start不可发送，删除/收包无锁环及复活。

## M23 · 通用捕获后恢复

- **来源/提交/入口：** H `runtime.ts`与`apps/api/scripts/narrative-engine/n3h-run.mjs` existing分支。
- **目标/实现：** runner能补settle/ack/finish；worker reserve不领RAW_RECEIVED，finish要求settlement_ref。
- **优势/运行：** 历史G0有runner恢复；本轮原worker+repo桩复现中断后重启处理0。
- **缺陷/后继：** 产品worker与实验工具能力不同；不应解释为应再调用provider。
- **冲突/替代：** runner专属修补难以维持；第二恢复worker复制逻辑也易漂移。
- **裁决：** 恢复已有正确顺序到唯一通用协调器。
- **目标/收益：** 新`recoverCapturedAttempt`仅持捕获/计量/发布能力。
- **代价/实施：** 原attempt幂等结算、凭据核对、取消后仅对账；旧lease无关。
- **验证：** R01/V01真实PG各断点；providerCalls不增，账务/发布各一次有效结果。

## M24 · 不可变正文与发布所有权

- **来源/提交/入口：** H `repository.ts:finishOne`；R06 `narrative-publication-repository.ts:finalBody/presentationInTransaction`、ownership。
- **目标/实现：** 持久正文与首写者；R06 bytea/hash/长度和单SELECT读快照已实现。
- **优势/运行：** 代码与隔离报告可核；pending迁移非生产，R06持久T1正链尚未整合。
- **缺陷/后继：** 两线并行，generation_source deterministic与provider混用会虚标。
- **冲突/替代：** 两个publisher竞争同回执，或重算覆盖首稿。
- **裁决：** 选择移植R06不变量到H唯一writer。
- **目标/收益：** publication唯一键、同hash幂等异hash冲突，presentation envelope所有状态有版本。
- **代价/实施：** 明确迁移inventory/owner切换，v1解释冻结。
- **验证：** I03/R06/X01/X02；读不再生成，高版撤销null有效、旧null无效。

## M25 · 删除世代、历史重建与能力边界

- **来源/提交/入口：** H `repository.ts:invalidate/selectVisible`；`packages/contracts/src/event.ts` root约束；R06ownership。
- **目标/实现：** 删除/迟到隔离，旧正文历史可查；现有DomainEvent和normalizeCommit限定root。
- **优势/运行：** epoch fence与真实H恢复链；没有非root可玩fork证据。
- **缺陷/后继：** 字段写string容易假装支持分支；旧内存rollback不能还原open。
- **冲突/替代：** 降级schema会丢新状态；保留旧job又可能复活正文。
- **裁决：** 融合为root+目标revision只读重建，明确非root/可玩回档暂未实现。
- **目标/收益：** 原事件重建K2/认知，epoch与呈现版本分离，删除不阻必要对账。
- **代价/实施：** 关闭新路由作为回退，不把Omega存档硬塞旧P1。
- **验证：** M04/R07/V02，历史hash不变、旧世代不能发文，未支持branch明确拒绝。

## M26 · 时间化认知与真实见证

- **来源/提交/入口：** R06 `packages/domain/src/memory/narrative-evidence.ts`、`services/narrative-memory-context.ts`、`r06-ferry-witness.ts`。
- **目标/实现：** historical/last-observed/superseded及throughRevision先过滤；五字段见证与真实规则绑定。
- **优势/运行：** 有精确代码与候选报告，旧观察可保留而不当当前事实。
- **缺陷/后继：** learned时间非event时间，容量有限；H旧规则不产该payload。
- **冲突/替代：** 从Episode演员猜见证、先LIMIT再去未来都会错。
- **裁决：** 选择移植语义/SQL/见证验证，按新规则显式映射。
- **目标/收益：** 统一K1/知识投影，认识更新不等世界变化。
- **代价/实施：** source类型/时间字段/授权supersession接线。
- **验证：** M02/C04/X05；同值新观察更新head而不造新世界事件。

## M27 · 映界公共视觉消费

- **来源/提交/入口：** H `n3/extension-contract.ts:acceptsVisualCallback`；YJ `packages/runtime-r06/index.mjs:projectVisual`。
- **目标/实现：** 视觉从主仓公共体验和事实锚点产生；现有特定场景、root与精确tuple。
- **优势/运行：** R06真实消费代码；H VisualSceneIntent仍NOT_INTEGRATED，不能合称已完成。
- **缺陷/后继：** callback token不是auth；迟到旧图不能盖当前状态。
- **冲突/替代：** 视觉自行推世界、私读DB、宽松ruleVersion都不可取。
- **裁决：** 选择移植只读adapter，显式新候选能力。
- **目标/收益：** 同授权scope/revision/presentation fence，历史图与当前图分开。
- **代价/实施：** 主仓experience-providers核字节，宿主查会话/当前权限，顺序联调。
- **验证：** X03/X05，换账号/删除/新revision/晚callback均不误显示。

## M28 · 万象生机会与不可重复激活

- **来源/提交/入口：** GD `packages/runtime-r06/index.mjs:projectExperience/prepareActivation/matchReceipt/ferryWitnessMemory`。
- **目标/实现：** 机会来自合法actions；固定route/payload/idempotencyKey/revision，null回执是unknown，requestNarrative:false。
- **优势/运行：** 有受控消费入口和真实见证验证；不拥有auth/RNG/DB/世界事务。
- **缺陷/后继：** 特定五字段/规则tuple，不能假定H旧规则都兼容。
- **冲突/替代：** 超时造新key重复行动，或自动开第二次文学请求。
- **裁决：** 选择移植，执行仍回唯一主仓规则；保留unknown。
- **目标/收益：** 机会、人物意愿和玩家执行分开，历史观察不替当前。
- **代价/实施：** 新profile严格adapter、契约fixture和三仓精确SHAs。
- **验证：** X04/X05，unknown恢复只查原请求，旧机会重验，禁止重复派发/授奖。

## 组合后的取舍

上述机制合并成任务书的六个责任面：规则/人物、证据、情境、作者、运行发布、产品适配。它们没有各自的世界数据库或独立AI代理。固定来源/版本/授权越早明确，作者需要承担的非文学工作越少；但人物内容、模型语言能力与独立读者评价仍不能被程序替代。

本轮每项裁决已给出代价和反例。后续单主代理只在这些统一接口中实施，不再把Kimi/Qwen/GLM/DeepSeek清单分别重做一遍，不把历史测试全部重跑当作创新。若发现与真实新代码不符，记录证据和局部合同修正，保留唯一执行权威。
