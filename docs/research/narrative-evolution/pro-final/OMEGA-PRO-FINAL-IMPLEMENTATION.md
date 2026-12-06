# JX-NARRATIVE-OMEGA · 唯一正式实施任务书

**九霄历代文学架构综合、人物与因果机制、可靠交付及三仓应用整合**

编制日期：2026-12-06。编制与最终裁决：本轮主代理 Pro。研究辅助：历史源码、运行时与三仓、外部研究与实验方法三个研究子代理；本文件由主代理亲自综合编写，未委托子代理代写。

**文档状态：`DESIGN_READY_FOR_SINGLE_AGENT_IMPLEMENTATION`。Omega 产品代码尚未实施；文学优势尚未验证。** 本轮已完成的是固定提交研究、原函数合成反例、公开统计复算、架构裁决与工程任务设计。本文中的“应、必须、实现”均为后续工作要求，不能被引用成已完成能力。

本文是本轮唯一工程执行权威。此前 `OMEGA-CHATGPT-REFERENCE.md`、四模型原型、历史任务书和本目录的研究附件是来源与解释；冲突时，以本文明确标明的适用范围为准。原世界规则审批、内容授权、数据生命周期、预算及生产权限不因文档优先级而被绕过。

## 0. 执行约束、成功定义和交付边界

```text
IMPLEMENTATION_MAX_AI_SUBAGENTS = 0
IMPLEMENTATION_OWNER = one main Astra agent
IMPLEMENTATION_BASE = 76994714fedaaea683fc3ee64c0cb87ad6293983
ADDITIONAL_GENERATION_API_BUDGET_THIS_ROUND = 0
PRODUCTION_DEPLOYMENT_AUTHORIZED = false
MAIN_MERGE_AUTHORIZED = false
CREATE_PULL_REQUEST = false
```

后续 Astra 全程单主代理：不得启动、恢复或接管旧 AI 子代理，不得把模块交给其他模型/会话代写，不得用多个 AI 工作树规避此约束。允许编译器、数据库、测试进程、只读检索和无 AI 的并行构建。全部技术裁决、代码修改、集成与最终验收由同一主代理负责。遇到额度中断按第 25 节恢复，不能仅凭聊天摘要继续。

本轮及未获得新生成授权的后续开发，只运行离线夹具、纯函数、隔离数据库和模拟传输测试。既有 G0、G1、G1-H、G2 票据一律不能转作新预算；不重启旧封存实验。第 23 节是一套以后可审批的新验证协议，不是已经批准的调用额度。

最终工程目标是：**一套稳定权威规则，一份有来源且语义完整的创作情境，一次正文创作，一个发布所有者，以及能够留下真实后果的人物与世界。** 保留自由文学表达、安静日常、失败、胜利、悬念和不可靠话语的合法空间。不得为实现模块而强制每场冲突、每轮回忆、每段伏笔或固定结尾。

“历代最优、十维突破”是优化方向。正式采用要求工程不变量通过、真实作品与强对照达到预注册标准；不能由测试数量、架构图或本任务书宣布。阶段完成可以是工程完成而文学证据不足，必须分别报告。

## 1. 精确起点和研究锚点

### 1.1 固定提交

| 资产 | 精确提交 | 使用方式 |
|---|---|---|
| Nine-cloud main | `684aced90726dc9366cb0f156629a992c5e756a4` | 本轮读到的主线；不是 N3-H 实施基线 |
| 原研究资料 | `84e9ade85748113081987a1c2fe2ac962eb15421` | 本文证据母本；原入口提交 `c8a2e7e43701b7c1195d7ac7e9fffdd6b11c4ad3` 在其历史中 |
| L1 文学规范 | `6241ca995e62221a256cc3601bd481178bb04b24` | 人物声音、评价分类与文学资料 |
| L3 | `b0694be7b86cc83622f6b0f0a189d3f03b50ecea` | 文学指导、连续性与正式退出 |
| L4a/b.1 | `e4e8c398d06d06ca45f2b7d05732308260a08af1` | 权威投影、知识、记忆原型 |
| L4c | `7e44e3f782609a356a1ebb53759a1131be21d17a` | 人物、幕间、召回 |
| L4c.2 | `53a6e3100d8f45743bae6c0aaf2bb83b8a742877` | 不宜直接继承的导演原型 |
| L4c.3 | `164b64800a6d97fbec44dd0bfc8dc0f1b4c500c2` | 导演、义务召回、软审稿融合 |
| 原创储备 | `04d6956069c35089514be6ece0f7521af655eb7f` | 创作方法与公开作品；不是模型效果实验 |
| L4d | `e2fa168ccdd39bae79c7e6b23200bdef18b24e29` | 命题、语义审核与失败经验 |
| L4e / N0/N1/N2 | `920d6d1d50d563fa4327cc8192690432841259b6` | 组合策略与先导对照 |
| 原 N3 | `6ca42ab46f62ef9acac20fef79aebf63bd0b256e` | 内核原实现、失败链路 |
| N3-H 工程起点 | `3563a9d28d19c8ec45baf85839bdbe9cf9262ea8` | 硬化演进核对 |
| **N3-H 实施基线** | **`76994714fedaaea683fc3ee64c0cb87ad6293983`** | 新建实施分支的精确起点 |
| 主仓 R06 | `a90425b8307d24268b758faaa0afde974026ad2e` | 只按本文选择性移植；不得整线覆盖 N3-H |
| 映界 main / R06 | `62f3260fc391ea10349bd792c1c77875e76665c7` / `573b36eff475e481f5ca0651cde6023ae1c6bb47` | 设计背景 / 实际视觉只读消费模块 |
| 万象生 main / R06 | `05ee00f10f46a7bcb84b1da4f5f2617d645ea72e` / `2d61ba8b90693f45e4def8da0992bd78de5dd56e` | 设计背景 / 实际机会与历史见证消费模块 |

三仓地址：[Nine-cloud](https://github.com/L-core-dev-team/Nine-cloud)、[Nine-cloud-Yingjie](https://github.com/L-core-dev-team/Nine-cloud-Yingjie)、[Nine-cloud-Genesis-of-Destiny](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny)。N3-H 与主仓 R06 的共同祖先是上述 main；二者是平行分支，不能把各自存在的能力视作已整合。

### 1.2 后续开始工作

1. 读取本文件、[研究综合](PRO-RESEARCH-SYNTHESIS.md)、[机制裁决](PRO-MODULE-DECISIONS.md)及目标工作树内真实 `AGENTS.md`、项目结构地图、仓库状态和治理文件。
2. 清点现有工作树与未提交文件；不重置、不清理他人的修改。为本任务建立一个独立实施工作树，直接以 N3-H SHA 为基线。
3. 确认 SHA 可读、内容指纹一致、已有代码与本文件引用函数仍对应；若远端前进，先记录差异，不自动改为最新提交。
4. 建立第 25 节的状态账。先完成现存关键测试的基线记录，再改代码。已有失败归因到基线，不能偷偷更改测试以获得全绿。
5. 本文路径均为真实已读路径或显式标记的**拟新增路径**。不做大规模目录改名；保留 `n3/` 作为工程实现位置，不为了 Omega 名称复制第二套内核。

## 2. 研究给出的技术裁决

### 2.1 历史优势的统一归宿

| 历史资产 | 进入 Omega 的实际机制 | 明确舍弃的做法 |
|---|---|---|
| L0/L1/L2 | 输入、作品、呈现三者分别查证；声音来自职业、利益与注意；原创编辑作为内容资产 | 把编辑结果当真实生成采用证据 |
| L3 | 简短创作任务、当轮动作、长期代价、有限已发表表达连续性 | 用更长提示词补全部问题、逐字裸追加 |
| L4 | 单一规则权威、未知与不在场分开、授权在写作前完成 | 恢复存在回滚/原子性缺陷的旧内存库 |
| L4c / L4c3 | 人物多重关切、有界独立议程、因果召回、日常与胜利同样合法 | 固定情绪轮换、无依据感官素材、每场强制导演 |
| L4d | 命题来源、角色和时态框架、错误分类、独立复核 | 万能在线 Auditor、语义正则硬门、自动修稿循环 |
| N1 | 继承其简洁创作情境与自由空间，在 Omega 中取消旧 trace 职责 | 恢复旧 N1 让模型兼写权威 trace 的负担 |
| N2 | 空间中的动作、代价的承受者、有来源的悬念与回声 | 全量记忆、导演叠加、把生成后软诊断归功于首稿 |
| N3 | SceneBrief、事实/义务/表达分层、条件机会、完整绑定 | 架构字段多就视为能力完整 |
| N3-H | 一次外部派发、原响应与计量、异步发布、删除世代、断点恢复底座 | 实验运行器专属恢复逻辑、引语双写、情境事实被裁成半句 |
| R06 三仓 | 当前/历史见证、不可变正文、writer 所有权、公共只读投影 | 将确定性可重算 worker 改接收费生成服务 |

详细的源提交、实装、验证、后续继承情况、冲突、成本和验收见机制裁决 M01–M28。它们最终落入下文一套实现，不同时启用历代 director、memory store 和 publisher。

### 2.2 本轮发现改变了原参考稿的哪些决定

1. **从“修复引用去重”改为正文单写入者。** 新协议完全取消 Q/F 正文插入。重要规则信息有独立的玩家可见责任，不靠模型猜测也不靠散文末尾补句。
2. **从“补充上下文”改为选择后补全必要语义。** 先找当前行为所需命题，再保全其量词、否定、时点、条件与来源；不展开全部世界因果祖先。
3. **从“更多记忆更连贯”改为按用途分流。** 世界历史、人物认知、未履承诺和读者已读表达各有来源与失效规则；旧正文不得升级为世界真相。
4. **从“角色标签”改为可执行目标与承诺。** 新规则候选允许人物在世界时间推进时做有代价的选择，能拒绝、放弃和改变策略；文学只表现合法行为。
5. **从“多轮补救”改为一次创作、可恢复本地交付。** 捕获后的结算恢复必须进入通用 worker，而不是只在 G0 runner 有效。
6. **从“N3-H 与 R06 直接合并”改为显式契约移植。** 一套生成与发布状态机，多个只读消费适配器；版本轴、付费派发和确定性重算不能混用。

这些是本项目的综合设计贡献，不主张全球首创或已经取得文学收益。

## 3. 证据边界和不得重写的历史结论

采用四种记录：`SOURCE_OBSERVED`（固定源码/报告直接可见）、`REPRODUCED_SYNTHETIC`（本轮合成输入复现）、`INFERRED_RISK`（源码推断而未真实复现）、`PROPOSED_NOT_IMPLEMENTED`（本文设计）。每条验收结果另写环境、命令、退出码、输入/输出哈希。不能把这四种混为“已经验证”。

本轮的[源码探针](evidence/reproduce-source-findings.mjs)执行了原历史函数和 N3-H 原 draft/worker 控制流；[结果](evidence/source-findings.json)证明旧记忆回滚/冲突/原子性问题、幕间漏事件、消耗被误编译为付款，以及 N3-H 引语双写、可选材料排序、捕获后恢复缺口。worker 使用仓库状态桩，并非真实 PostgreSQL 故障演练；旧 L4 模块未证明在 N3-H 主链被调用。租约时钟和反向锁序仍是 `INFERRED_RISK`，后续要用真实两连接验证。

冻结 G0 文档的 SHA-256 必须保持：

```text
f93f42bda6f0f4e870b98045a876ed06b4f8350098284cd816d5ca67dd173d04
```

公开八行评分已由[统计脚本](evidence/verify-public-statistics.mjs)复算，不能称重读八份私有原稿。N3-H overall 3.00、N1-R 2.50，四对差为 `+1,0,+1,0`；只有两场景、两模型和一份负责人转交的 ChatGPT 评语，评阅会话未被运行方见证，不能称独立人类盲评。语言、节奏的交付差各有 0.25 来自 N1-R 的 2B 渲染退化。原事实分类 `CLEAR=0, NON_SEVERE=1, SEVERE=0, UNRESOLVED=7`；补证确认若干轻微问题，未将其余全部清零。

历史 N1 3.8333、N2 3.5833 与上述 H 3.00 属不同设计、题目、评阅、协议与交付环境，不构成跨代排名。`N3_H_VS_N2_LITERARY_SUPERIORITY_NOT_ESTABLISHED` 继续有效。L4d 旧报告的 .5/.333 是第二次 V-dev，后续 R2 B/C precision .412/.400，不能混轮。N0 先导走冻结输入的 story/scheduler 子路径，并非完整生产产品对照。

未读取未授权全文、原始私有题面、私库或密钥；不为补齐研究而打开 holdout。公开报告引用的片段只作该报告证据。N3-H 的真实 G0 交付属于隔离开发宿主，完整生产能力、复杂分支、多方交易、书信等仍须逐项验证。

## 4. 唯一总体架构

```mermaid
flowchart TD
  A[玩家意图与世界时间] --> B[规则事务与人物行为]
  B --> C[回执、事件、认知授权]
  B --> D[同事务叙事任务]
  C --> E[授权过滤与完整情境编译]
  D --> E
  E --> F[一次文学正文生成]
  F --> G[响应捕获、计量与唯一发布]
  G --> H[读者表达记忆]
  H --> E
  C --> I[公共体验投影]
  G --> I
  I --> J[主界面、映界、万象生]
  J --> A
```

图中的回路不能越权：J 返回的是行动提议，仍由 B 重新验证；H 返回的是可撤销表达材料，不是事实；F 没有 B 的写入能力。画面和文学失败不能回滚已经成功的游戏行为。

实现分为六个职责，都是普通函数、类型、数据库事务和现有 provider 适配器：

| 职责 | 唯一责任 | 不得承担 |
|---|---|---|
| 规则与人物行为 | 行动结算、资源、时间、合法披露、承诺和目标状态 | 根据生成正文追加世界真相 |
| 证据投影 | 同一 revision 下的事实、时态、视角与来源 | 重新裁决规则结果 |
| 情境编译 | 当前行动优先、完整命题、有关人物与记忆 | 将导演偏好写成行动事实 |
| 作者协议 | 一次输入，一次自由正文输出 | trace、资源核算、工具调用、知识写入 |
| 运行与发布 | 派发边界、捕获、计量、恢复、不可变正文 | 把未知外部结果重派成确定失败 |
| 产品适配 | 默认必需信息、历史正文、当前视觉、合法机会 | 多仓分别持有世界权威 |

不新增向量数据库、图数据库、消息集群、在线规划服务或通用 agent 框架。关系与因果用带来源的 ID 边和 PostgreSQL 索引即可；需要它们时由真实性能/表达问题另立证据，不能提前堆入依赖。

## 5. 系统不变量

下列是需要代码与测试共同约束的正式合同，不是提示词口号。

1. **世界写入唯一**：只有合法规则事务改变状态；模型、导演、K3、映界和万象生不能直接写。
2. **权威先于表达**：正文对应已提交回执；无正文仍有完整玩法结果。
3. **授权先于选择**：权限过滤在召回、排序、导演、预算之前；隐藏事实存在与数量也不能改变公开情境。
4. **语义组不可拆**：命题与影响其含义的条件、数量、否定、时态、来源一起进入或整体不进入。
5. **过去不等于现在**：获得知识的时刻、事件发生时刻、当前有效时段分开。
6. **在场不等于见证**：参与者、实际见证者、合法披露受众各自有证据。
7. **想做不等于已做**：愿望、承诺、计划、尝试、成功、失败分开。
8. **候选台词不等于已说**：只有新规则明确提交的 SpeechAct 才能生成已发生话语证据。
9. **正文单写入者**：v2 通过结构检查后原正文字符串不被补句、代换、去重或修写。
10. **发送后未知不重发**：本地至多一次派发记录不意味着供应商恰好一次执行或计费。
11. **捕获后可恢复**：结算、ack、发布可重放，恢复函数没有 provider 能力。
12. **单发布所有者**：一回执在一世代只有一个初始正文 writer；重复相同写入幂等，不同哈希冲突。
13. **删除不可复活**：旧回包不能重建正文、记忆或视觉；必要计量与正文删除分开。
14. **历史不可静默重写**：读取和刷新不再生成，不改变旧协议渲染结果。
15. **世界 revision 不等于内容版本**：同 revision 可稍后出现正文，缓存同时比较 publication 身份。
16. **未知不算正确**：缺证据不是零错误；测试覆盖不是普遍正确性证明。
17. **有界复杂度**：单次作者调用；召回和人物决策有容量与降级；显示限额不丢权威事件。

安全门能证明输入权限、事务和格式；不能形式证明任意自然语言没有错误。保留这条能力边界，不用一个“已验证”字段混淆结构检查与语义判断。

## 6. 统一数据合同与版本轴

以下为**拟新增/扩展类型**，落在 `packages/contracts/src/narrative-n3.ts` 与 `apps/api/src/narrative-engine/n3/types.ts`。可按现有验证库实现同等语义，不能省略来源与版本。内部私有字段不进入公共响应。

```ts
type AuthorityScopeV2 = Readonly<{
  saveId: string;
  branchId: string;
  deletionEpoch: number;
  ruleVersion: string;
  canonVersion: string;
  canonArtifactHash: string;
  visibilityPolicyVersion: string;
}>;
type EventSource = Readonly<{
  kind: 'event'; receiptDigest: string; eventId: string; afterRevision: number;
}>;
type SourceRef = EventSource
  | Readonly<{ kind: 'content'; entryId: string; artifactHash: string; fieldPath: string }>
  | Readonly<{ kind: 'rule'; ruleVersion: string; implementationHash: string; constantPath: string }>
  | Readonly<{ kind: 'snapshot'; snapshotHash: string; revision: number; fieldPath: string }>;
type FactBundle = Readonly<{
  id: string;
  subjectIds: readonly string[];
  predicate: string;             // closed registry, not arbitrary model text
  value: unknown;                // validated by predicate-specific schema
  qualifiers: readonly Qualifier[];
  frame: 'current' | 'historical' | 'observed' | 'belief' | 'said' | 'unknown';
  eventMinute: number | null;
  learnedMinute: number | null;
  validFrom: number | null;
  validUntil: number | null;
  source: readonly SourceRef[];
  dependsOn: readonly string[];  // only meaning-critical dependencies
}>;
type SpeechEvidence = Readonly<{
  speakerId: string; text: string;
  epistemicFrame: 'asserted' | 'reported' | 'guessed' | 'promised';
  delivery: 'critical_exact' | 'critical_summary' | 'ordinary';
}> & (
  | Readonly<{ kind: 'committed'; source: EventSource; utteredAtMinute: number; audienceIds: readonly string[] }>
  | Readonly<{ kind: 'eligible'; source: SourceRef; allowedAudienceIds: readonly string[] }>
);
type PublicationIdentityV2 = Readonly<{
  publicationId: string; contentHash: string;
  bodyProtocol: 'plain-text-v2' | 'plain-text-v1' | 'json-prose-v1';
}>;
type PresentationEnvelopeV2 = Readonly<{
  scope: AuthorityScopeV2; turnId: string; receiptDigest: string; worldRevision: number;
  taskId: string | null; presentationRevision: number; // null only when not_requested
  generationMode: 'provider' | 'deterministic' | 'fixture' | 'none';
  policyVersion: string;
}> & (
  | Readonly<{ status: 'published'; publication: PublicationIdentityV2 }>
  | Readonly<{ status: 'not_requested' | 'pending' | 'failed' | 'withheld' | 'revoked'; publication: null }>
);
```

`Qualifier` 不用无语义字符串列表：至少支持频率/数量上下限、条件、否定、适用对象、空间范围；每种 predicate 的 schema 明确必填限定词。例如 `work.compensation` 包含 `unit=trip`、`dailyTrips=1` 与生效规则，而不是从人物描述任意切出半句。不能把负资源 delta 编译成 `payment`；消耗、损坏、支付、赠与各有事件类型和参与者。

N3-H schemaV3 的 `binding.canonVersion` 实装为 `canonArtifactHash`；R06 将二者分开。新增 `fromN3BindingV1` 必须依据原 save schema 和冻结内容登记显式还原；缺少 semantic canonVersion 时标记 `LEGACY_IDENTITY_UNRESOLVED`，仅历史兼容读取，不伪造相等。禁止 `{...oldBinding}` 直接变成 V2。

`bodyProtocol`、authority scope schema、R06 ownership 的 `protocol_version`、memory schema、policyVersion 是不同版本轴。冻结任务存储各轴与完整 source manifest；旧请求不能被新 policy 重新解释。所有状态（包括not_requested/pending/failed/revoked）都有单调 presentationRevision；taskId为null仅允许not_requested且generationMode=none，其他状态须有真实taskId；只有 published 才要求 publicationId/contentHash；合法撤销的高版本 null 必须覆盖旧正文，迟到低版本 null 不得覆盖。SourceRef 的共同快照绑定在外层 scope/manifest，静态 K0 不伪造事件；候选台词不伪造发生时间和受众。对象比较使用版本化规范序列化哈希，拒绝 undefined、非有限数、重复身份和规范化冲突；不改变旧历史哈希算法。

## 7. 完整事实与时间投影

### 7.1 源码改动

保留 `settlement.ts:compileSettlement` 的规则/Canon 指纹、revision、资源链校验。新增 `compileFactBundles`（拟在同目录 `context.ts`），输入为已验证 settlement、同 revision save、公开内容包及合法见证；输出是闭合命题、当前行动焦点及诊断。`brief.ts:compileScene` 改为调度这些函数，删除硬编码的不完整岑九身份字符串。

先按当前行动和在场对象选择主题，再补全该主题必要限定。人物资料引用原 content entry 完整字段或策划维护的等义结构版本；每个转换有 sourceRef。不能从 LLM 摘要生成新的权威限定词，也不能因为整个角色档案很大就把职业收入裁成半句。

### 7.2 必须处理的反例

| 输入 | 正确投影 | 必须阻止 |
|---|---|---|
| 按趟计工钱、每天一趟 | 同一收入命题保留两个限定 | 只保留按趟，暗示一天少好几趟 |
| gameMinute=345/360 | 日内分钟、05:45/06:00、已定义的晨间阶段 | 让模型猜成暮色；由晨间擅造天气 |
| 过去观察到泥深 | `historical/observed`、观察者、时间、原事件 | 没有新快照却声称现在仍同样泥深 |
| NPC 当时在场 | presence，有/无相应感知 grant | 自动推出他亲眼检查细节 |
| NPC 自称看过 | 已说的命题、说话人和信念框架 | 将自述变为已验证经历 |
| 丹药 2→1 | `consumed` 的物品与数量 | 自动生成一笔付款或交易双方 |
| 自愿失败 / 规则强制后果 | 分别保留意图、尝试、结果与 volition | 替玩家改变意图，或抹掉真实代价 |

游戏时钟由规则常量映射；天色/季节/天气只来自已授权内容与环境状态。时段标签是游戏世界定义，不是现实天文推算。正文不需机械报分值；当前身体感受和行为结果可用有来源的可感表达材料。

### 7.3 不可拆的最小闭包

对一个 bundle 的 `dependsOn` 求有限闭包，依赖只能是理解该命题所必要的量词、条件和来源，不自动遍历全部祖先故事。闭包必须仍在当前授权集合中；若重要依赖超出当前 viewpoint 下玩家的读取授权，使用内容作者提供且经规则许可、玩家有权读取的效果描述；不是要求所有 NPC 都共同知道。没有这样的描述则不输出该命题，不能保留仅由秘密推得的结论。

一个完整 bundle 超过可用预算：先删除可选材料；再使用预先定义且同义的紧凑序列化；仍不能装入则在发送前终止该次文学任务并返回权威结果。不得字符截断，不得由另一次模型调用“帮忙压缩”，不得悄悄扩大成本上限。

## 8. 认知、披露和叙事视角

### 8.1 消除现有隐含推断

`brief.ts` 目前在单 NPC 交谈、holder knows 且同源 K1 存在时将内容提升为 shared。删除这条推断；真正的披露必须由规则事件给出受众和内容。Repository 已从真实授权 outbox 读取知识，不能反过来宣称它仅凭演员列表造知识。Episode 中的 `actorIds` 改语义名为 `scenePresentActorIds`；事件参与、授权见证、披露受众分别保存，兼容读旧记录时不得补造见证。

知识至少区分 `knows / believes / heard / unknown`；`not_in_context` 只是本轮未提供，绝不转换为 `does_not_know`。同值新观察可更新最后观察时间，不得编造世界变化；旧证据可以 superseded，但原历史记录保留。

### 8.2 首版明确的生成授权面

默认 `viewpointPolicy=player-limited-v1`，请求硬边界是**当前玩家获准阅读的材料**，不是所有可能发言角色的知识交集。每条材料携带 `narratorAllowed` 和角色使用框架（knows 可陈述、heard 可转述、belief/guess、not_provided），复用认知来源而不另造第二套知识库。玩家已知、NPC 尚不知的事实可以用于限定视角旁白、回忆和对当前处境的理解；公共/共同可知材料才让 NPC 自由运用。未列入角色材料不等于角色客观上不知道。

玩家也无权获知的 NPC 私知、隐藏目标和世界秘密不进入请求，连存在计数和排序信号也不带入。角色选择器可以依据自己的私知作合法行动，公开结果的原因未必公开。新 committed SpeechAct 的真实披露按同事务 afterRevision 纳入，但它首先证明 said(p)，不自动证明 p。

保证必须分层：确定性投影可检验未授权私密数据不入请求；同一个模型仍可能把玩家私知错写成 NPC 已知，分栏/角色 ID 不能证明语义归属绝对正确。这是作品事实复核与能力验收要检查的错误，不能靠知识交集把全部误解、隐瞒和戏剧反讽删掉。首版验收包括玩家私下还债后遇到不知情 NPC、听见某人自称见过但事实未证实；旁白和台词各守其来源。FANToM 提供信息不对称评测启发，不是当前模型隔离保证；见 [S06](PRO-SOURCES.md#s06)。

`host.ts` 不再把任意 free_text 的原文直接作为共同场景事实。保留原玩家意图解析与授权生命周期；作者视图收到按当前玩家授权和叙述/发言框架区分的意图/言语投影。内心话、秘密计划和粘贴资料不能仅凭出现在用户输入就成为 NPC 听见的话。玩家原文不新增进入权威事件、公共出站包或跨仓 cache；临时请求证据遵循既有私有数据保留规则。

第一版支持上述有界信息不对称，不宣称支持任意全知、多视角私知混合。未来授权的幕间或不可靠叙述，通过单独 viewpoint policy 指定读者与角色各自可知范围，并有专门能力验收；不能为展示文学广度牺牲秘密边界。玩家明确的书信/回忆等表达形式可在现有授权材料上实现，不必额外建立多代理叙述。

### 8.3 非干扰反例

固定规则已经提交的公共事件/披露结果和获准作者材料，仅改变其他隐藏 NPC/秘密记录。除纯后台审计 ID 外，后续公开创作视图、召回顺序、director cue 和预算必须相同。合法私知可以经规则导致不同公开行为，此时公共事件本就不同，不属于这个非干扰对照。这样能检出隐藏计数、隐藏角色影响排序等泄漏通道。它只能证明确定性投影不依赖该隐藏差异，不能证明自由正文不会凭模型预训练猜中秘密。

## 9. 人物生命：目标、承诺、关系与行动

### 9.1 恢复人物方法，控制字段规模

人物不是形容词卡片，也不是单个好感度。每个重要 NPC 的内容配置包含：公共职业/生活约束、稳定价值取舍、当前可见压力、有限可执行行动、说话时关注和回避的对象；必要时另有私愿、盲点和自我解释，私有部分不进入共同正文。恩、怨、债、诺可以并存，只为确实影响决策的维度建状态，不能机械复制“七核五账”全部字段。

职业与利益如何改变注意和行为是声音的主要来源；短句、敬语、口头禅是次要材料。不得所有人物共享“务实、克制、有秘密”的模板。作者内容不足时如实标缺口，不能用程序随机形容词假装人物深度。

### 9.2 有界目标与承诺

拟新增 `packages/domain/src/narrative-dynamics.ts` 纯函数，并在新开发规则 profile 中接入。它不是 LLM agent，不使用网络，不拥有独立数据库。目标与承诺至少有以下语义：

```ts
type Intention = {
  id: string; actorId: string; goalRef: string;
  state: 'active' | 'suspended' | 'fulfilled' | 'abandoned';
  adoptedAtEvent: string;
  maintainConditionRef: string;
  reconsiderOn: readonly string[];
  terminateConditionRef: string;
  lastReasonEvent: string;
};
type Commitment = {
  id: string; debtorId: string; beneficiaryIds: readonly string[];
  createdByEvent: string; requiredActionRef: string;
  dueMinute: number | null;
  state: 'open' | 'fulfilled' | 'waived' | 'broken';
  resolutionEvent: string | null;
};
```

目标可因新事实而放弃；承诺过期不自动履行，是否失约、豁免或尚可履行由规则定义。因逾期造成的关系后果也要明确规则事件，不能靠将 `open` 改成 `closed` 一笔带过。意图与承诺的生命周期借鉴 BDI，行动机会借鉴 Versu，但不引入其完整推理机；[S02–S04](PRO-SOURCES.md)。

### 9.3 自主性与有界调度

世界游戏时间推进会触发到期/相关角色重考虑，不能只在玩家与该 NPC 对话时才唤醒。玩家前往别处、等待、修炼等合法动作都可能推进世界时间。现实墙钟本身不自动推进游戏世界；离线进度或后台 tick 若未来需要，必须是单独定义的规则入口，不能偷偷后台模拟。

首版采用**回合边界语义**：在新的规则候选中，先结算玩家合法动作，再以结算后的同一世界快照，对有限活跃角色集合做一次事件触发的选择；结果和玩家回合一并验证、提交。不声称重建两个回合之间每一秒的连续历史。NPC 选择只能影响这个阶段可合法改变的状态，不能追溯改变已经结算的玩家结果；需要途中拦截/实时竞争的玩法明确不在首版能力声明中。

候选按到期时刻、等待轮次、稳定 actor/id 排序；每个 actor 每次边界至多一个实际动作。先验证全部所选动作的地点、资源、互斥和前置，再按确定顺序应用；前一个动作改变条件时，后一个重新检查，可以失败/放弃，不因最初 eligible 就保证成功。无可行行动允许不行动。

处理预算与展示预算分开。被选中且实际发生的所有事件必须进入回执和持久账；未处理候选留有游标/待处理状态，不能先标 done 再截掉事件。到期必须立即生效的权限、资源有效期和承诺规则不能放到可延后队列里；若超出候选 profile 已声明的硬容量，应在世界提交前明确拒绝该候选事务，不把过期状态继续当有效。

### 9.4 最小真实落地

保留现有 watch 开发规则作为一个已存在的时间后果来源，但不要把“按时鸣铃”升级宣称为完整人物生命。新增一组隔离内容：两个有冲突但可理解的关切、一个有限资源、一次可拒绝的请求、一个可履行/失约/豁免的承诺。全部使用新开发 ruleVersion 和内容指纹，不冒用 P1 旧批准哈希，不改生产 Canon。

这组情境要覆盖：玩家不去该地也能在下一次世界时间边界发生合法进展；玩家拒绝后 NPC 仍有自己的行动；同一资源争夺时只有合法一方成功；出现实际告知才更新对方认知；意图改变有 reasonEvent。真实内容需作者确认的部分保持候选，不用测试夹具假冒成熟世界。

轻微表现如迟疑、视线、停顿、同一姿势里的张力由作者模型自由组织，不为每个微动作写事务。会改变价格、资源、身份许可、未来义务、知识或持久关系的话语则必须有合法规则依据。自由对白仍可能越界，这是后续作品复核的剩余风险，不能由提示词宣称消失。

## 10. 四层记忆收敛为一套持久化与选择机制

### 10.1 各层真实含义

| 层 | 权威来源及用途 | 存储/更新 | 不能推出 |
|---|---|---|---|
| K0 世界与人物资料 | 冻结内容包、规则常量、已批准角色配置 | 按 artifactHash 读；只投影当前有关字段 | 整本世界设定都应进本轮 prompt |
| K1 事件与经历 | 已提交事件、实际观察、合法告知 | 原事件长期留存；recent 索引只是 cache | 最近没召回就没发生，观察时间就是事件时间 |
| K2 目标与承诺 | 规则创建/改变的目标、债、诺和关系后果 | 版本化状态及 resolutionEvent，始终可查询 | 长期未提及就失效，时间到了就履行 |
| K3 已发表表达 | 不可变 publication、读者已见内容、确认过的表达锚点 | 引用原正文和来源清单；可隔离未来召回 | 正文中的任意新说法就是世界事实 |

四层是不同语义，不是四套数据库/召回框架。复用现有私有存储、事件和授权 outbox；新建必要索引，避免把完整事件复制多份当独立权威。

### 10.2 召回顺序

拟新增 `memory-selection.ts:selectNarrativeEvidence`，输入当前 authority scope、事件、目标对象、已获准视图、预算及阅读 cursor。必须先在数据源 SQL 里限制 `throughRevision`、branch/epoch、所有者与可见范围，再分页取候选；不能先按最近 N 条取完才去掉未来记录。R06 的 revision 截断与历史见证语义可改良移植。[R06 证据入口见研究综合](PRO-RESEARCH-SYNTHESIS.md#r06)。

排序采用可解释分组，初版不用未经证实的综合文学权重：

1. 当前事件的必要前件、已承诺后果、实际参与者及意义限定。
2. 本轮会改变、限制或被触发的开放承诺/关系；即使很旧也可被精确索引找到。
3. 与当前目标对象有关的最新合法观察及其旧版本对照，说明什么改变、什么仅是过去所见。
4. 会改变当前情境意义的历史代价/未解决冲突；仅地点相同不能自动置顶。
5. 符合第 10.3 节条件的邻接表达片段或确认回声。

组内按实际因果关系、与目标/行动相交、未重复提供、时间及稳定 ID 排序。不得将“存在开放义务”转换为每场都插入全部义务；`persistent` 不等于 `always_in_prompt`。重复去除按事件/命题身份，不靠相同字符串把不同角色的两个事实合并。

旧 K1 256 / K3 64 的缓存截断不能决定承诺是否存在。K2 必须按开放状态与关联角色/行动直接检索，并能回查原事件；必要 provenance 不依赖将被删除的 recent 行。若用户删除整个存档，仍按删除合同清理这些记录，不能以“长线记忆”为由保留。

### 10.3 保住文学连续性，并承认其剩余风险

N3-H 的 hardened K3 基本只留授权引语回声，压低了正文污染，但也丢失了连续行文的材料。Omega 采用一个明确且受限的补充：**权威历史从事件重新编译；表达连续性最多召回一段邻接的、完整的已发表短段落。**

初始工程预算为完整段落不超过 160 个 Unicode 码点；这是可调整起点，不是论文证明的最佳长度。严禁 `slice(0,160)` 截断；没有完整合适段落就不提供。仅同一连续场景/重新接续叙事确有需要时启用，不每回合硬塞。深历史表达使用经项目内容作者/受托编辑确认的 continuity anchor：它可随冻结人物内容预置，或由实际发表作品的离线编辑选择后以 artifactHash+完整跨度+来源清单加入；运行模型不能给自己的输出自动盖确认章。无人确认时不自动生产深历史锚点，人物声音仍来自 K0 的职业、关切与表达材料。接口按预算接收完整片段列表，单段160是初始策略而非永久类型上限；跨场声音和物件意义变化列入长轨迹必验，连续性不足时在同接口调整预算，不新建摘要循环。

片段准入要求：publicationHash 可回读；同可读 root 历史和 epoch；未删除/撤销；原 source manifest 与当前 viewpoint policy 兼容；当前读者仍有访问权，全部 sourceRefs 重新通过当前授权；原事件存在且修订关系明确；没有命中已知错误隔离记录。演员或共享受众变化时默认不自动回灌自由段落，不能用旧演员知道来证明新演员知道。旧记录缺少这些清单时只能历史浏览，不能假设符合准入。

记录名必须是 `sourceChecked`，不得叫 `semanticVerified`。这些条件能证明出处、授权与写入隔离，不能证明自由段落每句话都真实，也不能保证模型不把旧描述当现时事实。K3 绝不能给 K1/K2/知识授权表发写入；已知错误片段按 artifactHash+范围隔离未来召回，保持已发表历史不变并附勘误。隔离/撤权还要按 manifest 使已引用该片段、尚未发送的任务失效，或在 start 前核对隔离版本后拒绝；不能静默改冻结 brief 后复用旧 hash。已 IN_FLIGHT 的工作不重派，按现有取消/计量规则收尾。若真实筛查出现错误自增强，关闭这一个表达召回功能，保留事件连续性与全部历史阅读能力，不自动加第二模型清洗。

`published / exposed / read` 分开记录：发布成功不证明读者看过，HTTP 拉取不等于读完。客户端显式阅读进度只影响叙事去重复，不改变世界/NPC知识。跨设备 cursor 合并单调且带 publication 身份；无 cursor 时宁可少做“你已经知道”判断。

### 10.4 必要反例

旧承诺超出 recent 窗口仍可检索；只读重放到关闭前 revision 能恢复旧 open 投影；同一事实后来纠正保留两个来源；未在场角色不能继承别人的经历；过去泥深不覆盖当前快照；原文新增假报价不能写入承诺；一段错误班次文字被隔离后不再进入任何 prompt；旧 epoch 的文学段落不能跨删除复活；合法旧物回声不被全篇去重删掉。

## 11. 情境编译与预算算法

### 11.1 SceneBrief 的新职责

保留 `SceneBrief` 作为单一冻结作者视图，重构为以下顺序：

1. **本次行动**：玩家已表达的合法意图、已结算变化、未完成或失败、实际代价。
2. **此刻现场**：游戏时间、地点/空间约束、合法在场者、当前可感状态。
3. **与行动有关的人物处境**：需要保全的职业限制、公开目标冲突、已发生交谈/承诺。
4. **必要过去**：改变当前含义的因果前件与相关承诺。
5. **可选材料**：邻接表达、一个 craft cue、确有当前意义的机会描述。

结构用于输送材料，不能要求模型按五栏顺序写五段。情绪、节奏和篇幅由当前作品需要决定。`director=off` 不删除现场、人物处境或当下冲突；它只关闭额外写法指令。

### 11.2 编译伪代码

```ts
function compileAuthorView(source: FrozenTurnSource, policy: OmegaPolicy): AuthorView {
  const visible = projectAuthorizedSource(source, policy.viewpoint);
  const focus = identifyCurrentFocus(visible.receipt, visible.intent);
  const facts = compileFactBundles(visible, focus);
  const required = meaningClosure(facts.required, facts.authorizedDependencies);
  assertNoMissingDependency(required);
  const candidates = selectNarrativeEvidence(visible, focus, policy.recall);
  const selected = fitWholeBundles(required, candidates, policy.inputBudget);
  const material = compileCharacterSituations(selected, visible.characters);
  const cue = chooseCraftCue({ focus, selected, material, policy });
  const view = { focus, selected, material, cue, sourceManifest: visible.manifest };
  // Include system prompt, visible provenance and provider envelope overhead.
  assertFinalWireBudget(serializeForWire(view, policy));
  return freezeAndHash(view);
}
```

`fitWholeBundles` 必须预留人物、cue、系统提示和 wire 开销；最终校验不通过时只可整体移除可选项后重新编译，必需内容仍超限则发送前失败。私有 manifest 可留后台，发给模型的来源摘要也计预算。此伪代码不授权对秘密数据先做全文召回再过滤。`visible` 已经经过数据库与类型层权限选择；任何未提供的秘密不能影响 cue、材料数量或 public diagnostics。

### 11.3 初始容量与成本

继承 N3-H 默认输出上限 2048 token 和输入估计上限 8192，作为首个兼容开发 profile 的工程上限；不把这两个数字描述为最佳文学长度。保留实际 token/字节/延迟记录。UTF-8 bytes+512 是当前保守估算方法，不是对任意厂商 tokenizer 的数学保证；wire profile 必须把实际序列化请求和厂商开销纳入冻结计量。

优先装完整 required bundles；当前人物意义限定如果是必要信息，不能像现有 optional characters 那样排在导演之后。可选部分依次尝试，超预算整体跳过。一个不相关的大 bundle 不阻塞后续更小且相关的 bundle。重复 sourceRef 不重复计入。

每轮本地诊断记录：候选数、被授权数、选择理由、跳过理由、依赖闭包、实际序列化字节、估计 token、selected source IDs。诊断留在受控调试面，不发送隐藏计数给模型，不出现在玩家正文。

容量准入必须有“必要信息装不下”的实测反例；不得默认删限定词换取可用输出。长期改进关注单位输入提供的有效情境，而不是增加 prompt 长度。

## 12. 自适应导演与条件故事机会

### 12.1 导演可以完全不介入

`brief.ts:directScene` 改为 `chooseCraftCue(): CraftCue | null`。默认无 cue。只在授权事件构成明确且可表达的困难时介入，例如空间危险需要落到可行位置、拒绝后人物仍有相互冲突的当下行动、所得之物确实改变处境、旧承诺在此刻被履行或违背。

初始最多一个短 cue，建议不超过 80 个 Unicode 码点，不能把八条要求塞进一句长字符串规避上限。cue 必须引用材料 ID 和触发理由，可被作者忽略。`completed` 不自动推出“生命力”，普通闲谈不自动变关系高潮，修炼也不总以疼痛/苦难为主题。

用户明确的形式要求、视角、事实条件不计作 cue；它们是任务约束。支持胜利、幽默、安静、琐碎、空场和有意重复。无触发时不随机抽审美标签，不按轮次轮换情绪，不统一强制悬念或不可逆变化。N2 的空间动作与信息悬念以具体材料进入，不能缩成“加动作、加悬念”两个通用命令。

cue 的日志用于诊断是否趋同；不以类别均匀分布作为质量目标。只有出现具体收益争议才做共同底座上的 director 消融，不能以统计频率代替作品阅读。

### 12.2 StoryOpportunity 的实际意义

沿用现有机会接口，但区分：已授权可见的机会、当前仍合法的执行条件、角色愿意采取的行动和玩家实际选择。拟扩展字段：稳定 opportunityId、sourceRefs、eligibility predicate、expiry、消费状态、cooldown、eligibleActorIds、commandRef、presentation permission。

机会不等于菜单，不等于已经发生。万象生可以呈现机会；执行仍回到唯一 P1/新规则 action 入口，在当前 revision 重新检查。一个机会过时后的拒绝应为正常规则结果，不自动生成替代奖励。正文可以含蓄暗示机会，也可以完全不写它；合法动作展示保持独立。

采用 Storylet 的前提与后果组织思想、Versu 的机会与选择分开，而不引入另一套剧情状态机。[S01、S04](PRO-SOURCES.md)。只有实际改变资源、关系、承诺或信息的事件才留下权威后果。非线性分支即使汇流，也可保留哪些人知情、欠谁、失去什么等区别；不要求每条分支另写完全不同主线。

### 12.3 涌现的可实施定义

多个有差异的人物目标、有限资源、合法认知和玩家干预，共用规则事件形成未逐句预写的后果组合。这是本项目要实现的“涌现”；不是模型任意新增事实，也不是全城无限模拟。一个行为结果给下一轮提供新约束，世界深度来自可再次遇到的后果。没有内容与规则支持的职业、复杂交易、通信机制不能在 prose 里假造为已经可玩。

## 13. plain-text-v2：正文单写入者与话语送达

### 13.1 唯一裁决

Omega 新写入默认 `plain-text-v2`：provider 返回一份正文；结构检查通过后，发布正文就是该 content 字符串。`trim()` 只可用于判断空白，不修改存储内容；不改换行、不做 Unicode 归一、不合并段落、不扩展 Q/F、不自动补尾句。现有 `plain-text-v1/json-prose-v1` 只供明确版本的兼容和历史重放，不能靠正文是否含括号猜协议。

同一条普通台词可由模型自然引用、转述或省略。旧 `talkLines` 收集的是 topic 模板和状态 hints；旧 Q 是允许表达的候选，不能全部追认为已发生 SpeechAct。新开发规则 profile 在 accepted-turn 的规则决定阶段明确选择已说的话，再将 speaker、文本、时刻、受众、内容版本与 frame 同事务冻结。只允许规则/授权内容中的 NPC 发言进入该持久 SpeechAct；不能顺手持久化玩家私聊原文。

### 13.2 关键话语的玩家可见责任

| 话语/信息 | 默认玩家可见责任 | 正文责任 |
|---|---|---|
| 暗号、必须准确的期限、操作所需标识 | 可访问性完整的关键对话/信息区域，默认可见且可回查 | 可表现交代过程，无须承担唯一送达责任 |
| 明确答复、拒绝、价格或任务条件变化 | 简洁的本次变化/对话要点，来源和人物清楚 | 可自然表达，不能改变其含义 |
| 普通已提交话语 | 规则记录可展开，避免在正文后重复追加 | 模型自由选择引用、转述或不写 |
| 作者自由对白 | 仅留在正文/表达档案，不自动产生规则发言记录 | 不越出事实、承诺、授权和人物行动边界 |
| 资源精确数量 | 已有游戏结果区域 | 可写所得、失去和代价，不机械报账 |

“后台有记录”不算玩家收到。关键内容的唯一强制送达者是产品信息区域，而不是模型。普通话语不强制在两个连续区域重复显示。合法对新听众再次转述、迟疑中的重复、远期回声不能被全篇去重删除。

**不会新增一个万能语义识别器判断散文是否已说过，再决定补句。** 这种机制会重新引入责任竞争与误判。正文和必要信息的不同用途通过清晰界面表达，之后用真实读者评价跨区域冗余是否影响体验。

### 13.3 系统指令与自由空间

删除当前“精确数值另见可信回执”等可能进入 prose 的工程句；不要求“列出下一步”。建议第一版系统任务保持简短：写已结算行动如何改变眼前处境；人物依据获准信息行动和发言；未选择的玩家心意与行动留白；传闻、猜测和旧事保留各自框架；直接写正文。实际文案须版本化并做快照比较。

不得让作者同时输出 trace、事实表、评分、工具调用或未审计的世界更新。JSON 兼容路径仍须安全解析、唯一字段和重复键拒绝；厂商 schema 声称不替代本地检查。模型身份、usage、截断、拒绝和原响应记录保持原有严格边界。

保留这些自由：长短句、幽默、宏大或细微意象、感官联想、注视/停顿/转动杯沿等不改变结算的局部动作、叙述次序、节奏变化、潜台词、有根据的误解、不可靠话语、留白与自然收束。界限是是否改变资源、权限、承诺、持久关系或知识授权，不是动作是否物质；这些表达自由不依赖 director cue 才可使用。禁止把这些自由翻译成“随意改变物品、时间、NPC权限或承诺”。`said(p)` 不等于 `p`；一个人物说谎可以合法，但这句话必须处于获准的发言范围，不自动改变听众的客观知识。

### 13.4 必须覆盖所有后处理入口

主路径改 `draft.ts:makeAuthorRequest/parseDraft/renderDraft/finalizeArtifact`；v2 的 `renderDraft` 只做已定义的结构检查和原文透传。N3-H host 原生路径、R06 `index.ts`、`services/server-turn.ts`、`services/narrative-outbox-worker.ts` 中的 `ensureP1NarrativeHints` 按协议分派：**v2 一律不能调用补句函数**。保留旧记录的冻结解释，不删除历史研究代码以致无法复现。`draft.makeAuthorRequest` 和 `brief.episodesFrom` 当前还按 `narrativePolicyVersion.startsWith('n3-h-')` 分支；须改成显式版本/能力 registry。新 Omega 名称不能意外落回旧 prompt 或 `Array.from(prose).slice(0,260)` 的 K3 路径。`provider-wire.makeWireRequest` 同时保留 v1/v2 的真实协议身份，不能 plain format 全部硬编码 v1。

结构异常（空文、非法 Unicode、截断、保留标记泄漏、身份拒绝等）按明确状态降级为游戏结果；不自动付费重写。`critical exact delivered` 是产品证据；`prose essential semantics` 仍可为 `judgment_required`，不能将已存 SpeechAct 或字符串哈希当全文正确证明。

## 14. 从原生状态机修复可靠交付

### 14.1 单一运行路径

保留 N3-H `NarrativeN3Repository` 和 `NarrativeN3Worker` 的派发主线，扩展为唯一 Omega writer。R06 的 deterministic outbox worker 不接外部 provider；它的超时重算与最多三次 attempt 语义只适用于纯确定性生成。新模式必须通过不可混淆的 `generationMode` 类型分派，并在创建任务时冻结。

```mermaid
stateDiagram-v2
  [*] --> QUEUED
  QUEUED --> RESERVED: 合法领取
  RESERVED --> QUEUED: 发送前租约过期
  RESERVED --> IN_FLIGHT: 持久发送边界
  IN_FLIGHT --> CAPTURED: 响应保全
  IN_FLIGHT --> UNKNOWN: 超时或失联
  CAPTURED --> SETTLED: 幂等计量
  SETTLED --> PUBLISHED: 唯一发布事务
  SETTLED --> FALLBACK: 正文无效或无发布资格
  UNKNOWN --> [*]
  FALLBACK --> [*]
  PUBLISHED --> [*]
```

图是逻辑状态，现有 RAW_RECEIVED+settlement_ref 可表示 CAPTURED/SETTLED，无需为了图增加冗余表。无效正文仍要保存计量，不得从 CAPTURED 直接跳过费用留证。取消/删除/旧世代可以终止任一展示路径；UNKNOWN 后的迟到结果只补合法计量，不自动恢复正文发布。

### 14.2 捕获后恢复成为通用能力

新增 `runtime.ts:recoverCapturedAttempt` 或同目录专用小模块，接口不接收 provider：

```ts
async function recoverCapturedAttempt(attemptId: string, deps: {
  captures: CapturedResponseStore;
  settlement: IdempotentUsageSettlement;
  publications: PublicationRepository;
}): Promise<RecoveryOutcome>;
```

步骤固定：读 durable attempt 与响应 → 核验 request/response/source hash → 原 attempt 幂等结算 → ack → 在仍有权限/世代/所有权时发布。结算重复请求必须完整 payload 相同，否则冲突；settlement_ref 不只是任意字符串，应能回查同 attempt 的结算凭证。启动时与普通 drain 都处理这类恢复；G0 runner 改为调用共用协调器，不能继续保有一份更完整但独立的恢复算法。

任务被删除后也可能存在未结算 attempt。计量恢复可处理独立 cost 表，但没有任何重建 job/正文的能力。原响应因隐私删除已不允许保留时，依据尚获准保存的 usage/账单证据对账；不足就保持 UNKNOWN，不编造零成本。

在 receive 后、结算成功 ack 前、ack 后发布前逐一注入进程中断。每种恢复后的 provider 调用次数不增加，账本记录和 publication 各只形成一次有效结果。网络调用期间不能持有数据库事务锁。

### 14.3 发送边界与租约

领取只是 reservation；持久 IN_FLIGHT 与 attempt/request hash 写入成功后才调用外部服务。服务端不保证幂等时，一旦跨过该边界就不允许自动重派，包括超时、断线、进程死亡和无法判断是否发送的异常。DNS/TLS 的错误名不足以证明没有发送；除非真正受控的发送前验证已明确失败，否则保守 UNKNOWN。

`start/renew` 和发送期间的正常收包发布资格按当前 attempt、世代、状态和有效 lease 校验；捕获后 lease 已清除，`finish/recoverCapturedAttempt` 只要求持久 attempt、source、settlement、owner 与 epoch 正确，绝不要求已经结束的派发 lease。迟到 usage 走独立计量路径，不因此恢复发布资格。租约判断和延期统一使用数据库真实墙钟，避免 `now()` 的事务开始时间在等待锁后仍显得有效。真实两连接测试必须让旧 start 等待超过 lease，确认不能发送。fencing 保证旧写入被拒绝，不能保证供应商不会收费；[S12–S14](PRO-SOURCES.md)。

reserveFee 成功但 start 被 fence 时，安全释放仅属于尚未发送的预算预留；发送后的未知费用继续保留风险敞口。预算状态和实际结算分开，不能把预留金额写成真实支出。

### 14.4 锁序、删除和安全重试

当前 `receive` 先锁 job 再 cost，`invalidate` 反向更新，存在源码可构造锁环。统一生命周期锁序：需要 account/save 时先 account→save，再按稳定键锁 job/publication，最后 attempt/cost。删除先锁该 save 相关 job，再修改成本标记及删除正文。跨命名空间删除也用稳定顺序。

数据库事务因可重试错误回滚，可以有界重试**纯数据库操作**，但外部 provider 调用永远不放进这个 retry 闭包。删除与迟到响应测试要验证既无死锁环，也无正文/记忆复活。退避/最大次数是本地事务策略，不是生成重试策略。

## 15. 原响应、计量和发布存证

### 15.1 原样的准确含义

当前 transport 保存 TextDecoder 解码字符串，不能宣称网络原字节保全。新捕获记录区分：实际接收字节数、接收前缀哈希、完整性、解码状态、HTTP/served model、usage、截断原因、脱敏状态。继续采用有界响应大小，初始沿用 4 MiB 传输限制及 32,000 字节正文限制，不无限收包。

正常完整 UTF-8 响应可持久化私有原字节及 SHA-256，再解析 content；严格解码失败不能默默替换字符并发文。部分/超限响应只声明已保存前缀，不声明完整原文。密钥反射等必须移除的敏感内容不得为了字节保全而保存；记录 redacted/incomplete 原因，不能把处理后文本称原始全响应。

`requestHash` 绑定实际正文请求和 profile，不包含要泄露到公开文档的凭据；provider 请求/响应只在获准私有证据面保存。公开指标使用不透明 ID 和汇总，不导出玩家输入、世界秘密或密钥。

### 15.2 费用事实

记录 requestedModel、servedModel、provider family、usage 原字段、换算规则版本、费率来源日期及货币。实际账单、按冻结费率核算、风险预留、UNKNOWN 分开显示。历史 G0 内部金额不作为当前价格表；本任务书不新增或猜测厂商现价。

服务身份不匹配或正文拒稿依旧先记录响应与 usage。迟到 usage 可追加对账；不改写旧 UNKNOWN 证据，只追加得到新证据的结算事件。对账只能消除已得到证据的未知，不能用负责人希望预算可控替代账单。

### 15.3 不可变正文和一次发布

吸收 R06 bytea/hash/长度与同快照读取的思想；publication 保存 UTF-8 字节、contentHash、协议、来源 mode、冻结视图 hash 和 receiptDigest。正常 v2 的 `rawContentHash == publishedBodyHash`，如果传输提取存在封装差异则分别记录外层 raw 与内层 content，不做虚假的“网络包等于正文”比较。

发布事务内完成：owner/fence 检查 → 校验计量或合法 fixture 零成本身份 → 插入唯一 publication → 写 K3 的 artifact 引用及 source manifest → 更新任务终态。重复相同哈希可返回已有结果，不同哈希必须报冲突；不要覆盖首稿。

读取不得调用生成器，不再写 K3。应使用单一快照或等价单条查询返回任务/正文/来源，避免 READ COMMITTED 下多条查询拼出旧状态与新正文。正文被隔离时改变展示状态版本，旧正文的内容哈希不变；是否允许历史阅读按授权与问题性质另判，不静默修正文案。

## 16. 持久化、迁移、回档与历史兼容

### 16.1 保留现存底座，先做增量演练

`narrative_n3_private` 仍作为首个隔离候选的任务与记忆实现，新增必要列/表和索引，不另建一个功能重复的 Omega job 系统。现有 `schema.sql` 仅是隔离安装，不冒充生产 migration。先把它的新增结构以可重复、幂等、版本化脚本在隔离库演练；正式迁移文件进入项目现行 pending 路径，编号在实际实施时按库存分配，不能抢占 R06 0027/0028。

新增内容主要是：authority scope V2、冻结 source manifest、正文 bytea/hash/length、presentationRevision、writer ownership/fence、捕获完整性字段、K3 来源与隔离信息、规则 dynamics 的版本化状态。旧 obligations 表可作为投影 cache，但真实承诺来源在规则状态/事件，不能两个独立写者维护两份真相。

源清单与计量记录以最小必要私有字段存储。为 scene/actors 查询建立合适索引，而不是全表检索后裁剪。开放承诺与直接因果 sourceRef 有专门查询，不靠 recent LIMIT。根据实际 `EXPLAIN` 与容量夹具验证，不以“索引已建”声称性能解决。

### 16.2 迁移步骤

1. 只读 inventory：按旧协议、schema、状态、规则身份、raw 完整性、已发布/未发布分组计数和哈希。不能扫描/输出未经授权的正文。
2. 新 reader 能读旧历史，旧结果仍用旧协议解释；旧缺失字段不推造。
3. 安装增量 schema，演练备份恢复和幂等重跑；不在服务启动时无条件跑生产 DDL。
4. 将**新候选回执**的 writer ownership 切为 Omega；旧任务仍由与其协议相容的受控恢复路径结束。切换前显式核对 in-flight/unknown，不因切换重发。
5. 启用新 source/profile 和离线 provider；完整验证后才进入后续获准的文学筛查。
6. 做只读 R06 适配，然后做两个消费仓的隔离联调。不得在还没统一 ownership 时同时启两个 publisher。

没有原 manifest 的旧正文只历史可读，默认不准入新 K3 context；没有完整语义 identity 的旧任务不能升级成新 writer 工作。需修复的历史信息采用追加更正，不回写原 G0、L3、L4d 的结论。

### 16.3 回档与分支

历史重建必须重放至目标 revision 的规则、认知和承诺投影，而不只是删除较新的当前值。首版仅 `branchId=root`；当前 DomainEvent、normalizeCommit 及 R06 读写路径均有限制，string 类型预留不算 fork 能力。目标 revision 的只读重放必须还原承诺/认知，但不提供可继续行动的非 root 分支或可玩回档入口。未来如增加这些入口，必须连同快照、事件、授权、幂等身份和 source ancestry 迁移一起验证，不能只放宽字段。现有删除与 captured/计量恢复路径必须核对 epoch，使旧在途正文不可发布；不把旧客户端归档的 trash restore 路由接成规则存档回档。必要费用仍可按原 attempt 对账。

一个来源被 superseded 不等于其历史没有发生；历史阅读可展示“当时所见”，当前视觉只能用当前合法状态。默认安全退出是关闭新任务路由，保留已提交游戏回执及旧历史只读；新 profile 存档不能硬塞给旧 P1 reducer，必要时只读或明确受控转换，不通过降级 schema 丢字段。

## 17. 三仓产品接口

### 17.1 主仓提供唯一公共快照

拟在现有 experience 契约上增加版本化 adapter，明确返回四部分：`authorityScope`、`committedSource`、`presentation`、`affordances/visual`。全部来自同一已授权快照。正文可为空，游戏结果不能随正文为空而丢失。

N3-H `VisualSceneIntent.integration=NOT_INTEGRATED` 是原事实；新适配通过真实测试前不得改成“已集成”。映界和万象生 R06 当前只支持特定 root/规则 tuple/场景的消费行为；先保留这些精确约束，再为新候选增加显式能力声明和对应 fixture，不能放宽所有 ruleVersion。

### 17.2 映界

从公开当前状态构造视觉意图，场景、人物、锚点与 actionResults 均有来源。已清除障碍的当前视觉不能因为迟到旧图再显示旧障碍；历史画面可以独立浏览并标历史。N3 的回调比较思路与 R06 的公共事实验证合并为一套 scope+revision+presentation fence。

回调 token 不是登录凭据。客户端还需 auth session generation、请求序号、媒体任务 ID；服务端重新校验当前授权、删除世代和完整绑定。scope 匹配只能说明对象身份，不单独授予访问权。

### 17.3 万象生

沿用 `prepareActivation` 固定原 route/payload/idempotencyKey/revision 的做法，未知回执保持 UNKNOWN，不重新构造一次“同样”请求。机会激活必须回到主仓规则入口；`requestNarrative:false` 是现有 R06 的明确行为，不能在未设计预算与所有权前改为自动双重生成。

`ferryWitnessMemory` 只可处理其精确规则版本产出的五字段见证；旧 N3-H 没有这类 payload 不能假装有。新规则 adapter 显式提供历史观察证据，区分 observed time、event time、superseded/current；旧纪念“当时见到”不能作为当前世界事实。

### 17.4 同 revision 的异步更新

客户端缓存键至少包含 save/branch/epoch、authority policy、worldRevision、publicationId/presentationRevision/contentHash。以同 turn、同 epoch 的 presentationRevision 比较 `null→正文→迟到null`：低版本旧响应不能抹掉正文；高版本合法 revoked/withheld 则必须清除展示，不能“永远保留非空”。游戏已进入新 revision 时，新到的旧正文只能进入其历史位置，不覆盖当前场景/机会。玩家换账号、删除存档、回档后，旧媒体和正文全部重新过授权 fence。

### 17.5 体验原则

玩家看到故事、当下结果、可做的事和画面。工程诊断、hash、attempt、token 预算、可信回执等术语不进入文学文本和普通玩家流程。需要判断状态时以自然语言给出确切事实，例如行动已经完成而故事稍后到达；不把未生成包装成作者故意留白。

## 18. 十维文学能力的具体改进路径

下表是机制假设与验收问题，不是预填评分。

| 维度 | 输入/规则/呈现的实际改变 | 需要作品回答的问题 | 退化反例 |
|---|---|---|---|
| 综合文学质量 | 当前行动、完整情境、人物独立利益和单一正文 | 作品作为整体是否更值得读，而不只是更正确 | 准确但像回执；九项均高却整体割裂 |
| 人物塑造 | 职业约束、可变目标、相互冲突的关系与实际拒绝 | 能否从注意与选择认出不同人物 | 所有人都克制、务实、说短句 |
| 语言艺术 | 无工程补句，有限声音连续性，局部自由微表现 | 语言是否具体、自然，修辞是否由处境生长 | 每轮同一比喻、整齐金句、故作古雅 |
| 叙事 | 已结算变化、明确因果、后果可再次遇见 | 当轮有重心，跨轮有进展与连续性 | 漂亮片段无后果；旧史压过新行动 |
| 情感 | 谁承担代价、谁想要什么、谁拒绝谁，允许沉默 | 情感是否来自行为与关系而非解释词 | 硬加伤感、旁白替所有人说明心意 |
| 节奏 | 可无导演、当前行动优先、必要记忆有界 | 安静、紧迫、余波是否有适合的篇幅 | 所有场景同长；结尾统一菜单或悬念 |
| 原创性 | 不同社会规约/资源冲突，非固定节拍，批次趋同审查 | 是否产生不同而有因果的场景选择 | 每次靠小物件、旧人、秘密揭示收尾 |
| 继续阅读意愿 | 未决后果与角色打算真实存在，不强迫 cliffhanger | 读者是否想追随人物和选择后果 | 只有“还有更大秘密”，没有具体牵挂 |
| 玩家自主性 | 玩家未选行动留白，机会与执行分开，拒绝有真实后果 | 是否能选择、退出、延后，且世界会回应 | 正文替玩家答应、爱上、信任或花钱 |
| 世界深度 | 时间、见证、制度、资源与承诺共同产生可追踪变化 | 世界是否超出眼前段落而保持可理解 | 只加百科背景；NPC离开玩家就停摆 |

overall 是独立读者判断，不能算其余九项的平均来替代。十维会相关，不能拿多个相近分数当多份独立证据。艺术多样性还要检查批次作品的冲突、结尾、比喻与角色声音是否趋同；单篇“原创分”不足以衡量这一风险。[S11](PRO-SOURCES.md#s11)

多目标选择先满足规则权限、玩家自主性、数据生命周期与可恢复交付等硬约束，再比较十维质量、输入/费用、延迟和维护成本。只有在同条件下各目标不差且至少一项更好，才能称该测量范围内的Pareto改进；点估计受不确定性影响，不能由历史最大值证明全局最优。若文学质量和成本有取舍，公开各轴和预算，不用一个随意加权总分掩盖情感或原创退化。模块数量不作为目标，减少重复权威和额外生成调用才有明确工程价值。

四类瓶颈分别处置：输入缺事实改投影；有事实却用错先审作品与模型能力；缺少有意义的世界关系补作者内容/规则；呈现毁稿改产品责任。不能所有失败都再加 prompt，不能用换模型掩盖错误输入，也不能用工程正确性替代审美。

## 19. 文件级施工图与接口所有权

除单列 R06/消费仓外，下表均以第 1 节 N3-H SHA 为旧实现。表中“新增”表示本轮设计，绝不是已存在函数。相邻短函数允许同文件内组织，不要求按表新增同样数量的文件。

| 修改位置 | 现有责任与准确入口 | 唯一改动及输出 | 依赖 / 验收 |
|---|---|---|---|
| `packages/contracts/src/narrative-n3.ts` | 跨模块 N3 合同 | 扩充显式 v2 discriminant、scope、publication 身份；旧 schema 保留 | D1；I01、P01 |
| `apps/api/src/narrative-engine/n3/types.ts` | 内部 settlement、brief、draft、memory 类型 | FactBundle、SpeechEvidence、冻结 manifest、能力隔离类型 | D1；C01–C04 |
| 同目录 `settlement.ts` | `compileSettlement`、`p1Facts`、`projectEvent` | 注册精确新 profile projector；新增事件逐类投影；旧规则仍旧路径 | D2/D4；I02、W04 |
| 同目录 `context.ts`（新增） | 无 | `compileFactBundles`、`meaningClosure`、`projectAuthorizedSource`、`compileAuthorView` | D2；C01–C05 |
| 同目录 `brief.ts` | `compileScene`、`directScene`、人物/台词材料 | 调用统一编译器；`chooseCraftCue` 可为空；不再由 knows 推 shared | D2；C03、C06及玩家/NPC信息差 |
| 同目录 `memory-selection.ts`（新增）及 `repository.ts` | 原记忆读取及出版事务 | 数据源 revision 限制、K2 专用索引、K3 合法片段准入 | D3；M01–M04 |
| 同目录 `draft.ts` | `makeAuthorRequest`、`parseDraft`、`renderDraft`、`finalizeArtifact` | v2 原文透传；协议显式分派；保留旧渲染器 | D2；P01–P03 |
| 同目录 `provider-wire.ts` | `makeWireRequest` | plain 格式必须继续区分 `plain-text-v1/v2`，不得仍硬编码 v1 | D2；P04 |
| 同目录 `transport.ts` | 有界读取、解析 HTTP 响应 | 字节捕获、严格解码、完整性与隐私处理；不改变一次派发纪律 | D5；R05 |
| 同目录 `runtime.ts` | `NarrativeN3Worker` | 共用 captured recovery；恢复能力不含 provider；明确 UNKNOWN | D5；R01–R04 |
| 同目录 `repository.ts`、`schema.sql` | job、cost、artifact、memory 事务 | 单锁序、墙钟 lease、immutable publication、计量与删除隔离 | D5；R02–R07 |
| 同目录 `host.ts:createN3TurnHost` | accepted-turn guard 内冻结 source、seed lane | 只消费完整已决定 batch；新 writer 只 seed 一次；不新增世界事件 | D4/D5；W03 |
| `packages/contracts/src/narrative-dynamics.ts`（新增） | 无 | 有界目标、承诺、人物动作/披露/游标事件 schema | D4；W01–W05 |
| `packages/domain/src/narrative-dynamics.ts`（新增） | 无 | `chooseNpcIntent`、`resolveNpcIntent`、`advanceDynamicsAtTurnEnd`、专属 reducer | D4；W01–W06 |
| `apps/api/src/services/omega-review-plugin.ts`（新增） | 参考 `p1-prologue-plugin.ts` 和 R06 `prologue-v13-review-plugin.ts` | 新 dev profile；显式复用 P1 工厂；单回合完整事件组合 | D4；W01、W04 |
| `packages/domain/src/prologue-v1-rules.ts` | `createPrologueV1RuleModule` / `createPrologueV1EventReducer` | 保留旧批准行为；新 profile 调工厂，不改旧 book 冒用身份 | D4；旧 P1 回归 |
| `services/turn-runtime.ts:prepareTurnRuntime`、`server-turn.ts` | 注入 `ServerTurnRules`、prepareTurn、prepareNpcMemoryTurn | 增加明确候选 profile 分派；完整 batch 先决定后提交 | D4；W03 |
| `services/npc-memory-turn-transaction.ts` | `normalizeCommit`、`commitAcceptedTurn` | 保持原子性；校验并持久化准备阶段生成的 grants/supersessions，不能放宽一致性校验 | D4/D5；W03、R07 |
| `services/approved-player-actions.ts`、`p1-nlu-runtime.ts`、`p1-narrative-hints.ts` | 旧 P1 严格 facts 消费 | 新 profile 调用前显式 P1 投影；v2 不执行正文补齐 | D4/D6；W04、P03 |
| `services/narrative-ownership-v2.ts`、`narrative-publication-repository.ts`（选择 R06 改动） | 所有权和不可变发布 | 改为同一 N3 writer 的 adapter，不复制另一发布链 | D5/D6；I03、R06 |
| 主仓 experience 契约/路由、web 正文与关键信息组件 | 现有产品读取与显示 | 默认可见必要答复，历史正文只读，同 revision 异步内容单调更新 | D6；X01–X04 |
| 映界 R06 `packages/runtime-r06/index.mjs` | 公开快照、视觉回调约束 | 新 scope 能力分派与当前/历史视觉 fence | D7；X03、X05 |
| 万象生 R06 `packages/runtime-r06/index.mjs` | `prepareActivation`、机会、见证 | 固定请求恢复、真实见证、只读权威快照 | D7；X04、X05 |
| `apps/api/scripts/narrative-engine/n3h-run.mjs`、`scripts/narrative-n3/hardened-control.mjs` | 隔离实验及专属恢复 | 调通用 recovery，保持旧冻结模式；新协议单独 profile | D5/D8；R01、V01 |

对主仓 experience/web 的具体文件，先用本轮固定 R06 的 [三仓源码入口](PRO-RESEARCH-SYNTHESIS.md#r06) 定位，选现有入口扩展，不能再造一套页面路由。实施产生的文件改动必须在状态账登记；新增文件若没有表中明确责任就先说明其必要性。

## 20. 人物规则与持久事务的精确接线

### 20.1 新 profile 包装，而不是解除旧规则校验

`PrologueV1FactsSchema` 是严格对象；随意加 `facts.omegaDynamics` 会使旧 reducer、动作建议、NLU 和 hints 解析失败。新 profile 采用一份有界 `OmegaFacts`，其中 `omegaDynamics` 是显式版本化命名空间。拟新增共享 `projectOmegaToP1State/Save`：仅在调用旧组件时去掉 dynamics 和不属于旧 P1 的服务器创建元数据；返回时显式合并被保留的新状态，禁止宽松 spread 覆盖或永久删除。

复用原 P1 工厂时传入候选的新 ruleVersion/content fingerprint。`settlement.ts:p1Facts` 锁定旧 P1 身份，不能靠伪装旧 hash 绕过；建立精确 registry：旧 P1→旧 projector，新 Omega dev→新 projector，未知 tuple→拒绝。新事件必须有明确事实/结果映射；`UNMAPPED` 时停止该次叙事，不能过滤掉未知事件继续发稿。

规则伪代码如下；新名称是实施接口，而非声称现有函数已提供此能力：

```ts
function decideOmega(intent, save, ctx) {
  assertOmegaIdentityAndBounds(save, ctx);
  const base = projectOmegaToP1Save(save);
  const player = p1RulesForOmega.decide(intent, base, ctx);
  if (player.status !== 'accepted') return player;
  const afterPlayer = replayWithOmegaReducer(save, player.events);
  const boundary = readGameMinute(afterPlayer.state); // validates facts.gameMinute
  const npc = advanceDynamicsAtTurnEnd({
    state: afterPlayer, boundary, triggerEvents: player.events,
    eventIds: remainingEventIds(ctx, player.events),
  });
  // Over-cap critical work throws before any world commit.
  const events = [...player.events, ...npc.events, ...npc.cursorEvents];
  assertCompleteEventBudget(events, ctx.eventIds);
  return acceptedDecision(events);
}
```

先做候选准备，再由既有 `evaluate/prepareTurn` 验证完整 batch 和 replay；NPC 不伪装成外部玩家 actor，公共 `rules.ts` 对 actor 的校验不放宽。选择器只拿该角色获准的 context；结算器可检查权威状态以决定合法/失败，但不能把不可知秘密用于“聪明地选择”行动。reducer 只重放已发生事件，不重新选目标，不读墙钟，不调用 provider。

### 20.2 一次回合、一个版本与完整事件容量

完整顺序是玩家事件→NPC 事件→调度游标，全部共用一次 before/after revision。NPC 实际发生时间是本次回合末 gameMinute；dueMinute 是尝试资格，不能伪装成历史发生时间。新建即刻任务从下一边界起 eligible，避免递归。拒绝、澄清、读请求、相同幂等键重试、文学恢复都不推进 NPC。

现有 context 只提供 **32 个 eventIds**。首版继续以 32 为全批上限，所有玩家、NPC、承诺转移、披露和 cursor 事件都计数。新内容 profile 必须声明每种动作的最坏事件数；首版最多 4 个活跃 NPC、每人至多 1 项行动、最多 8 个开放承诺作为候选容量起点，创建时检查最坏批次能否装入 32。数字是开发容量，不是世界规模上限承诺；不得把 memory journal 的 1000 条上限当 eventId 容量。

所有影响资源、权限、承诺履行和下一轮行动合法性的到期工作都属于 critical，必须完整处理；若最坏事件数不满足容量或实际突破预算，候选回合整体不提交，返回明确容量错误和诊断。软工作只能是完全不影响这些前置的表现材料整理；它可按稳定 cursor 延后。未完成集合保留原 due，不跳过 watermark，不标 done。正常内容准入应使过载不可达；发现过载后修规则/容量，而不是反复重试同一个死回合。

当前 RNG 回执为 `seed:null, draws:0`，因此首版用稳定 ID 决胜，不新增随机调用。若以后确需随机世界，先独立建立可重放 RNG 合同，不能继续输出零抽样的虚假回执。

### 20.3 实际主路径的事务顺序

N3-H `server-turn.ts` 先 `prepareTurn`，然后用**最终完整 batch** 调 `prepareNpcMemoryTurn`，最后 `commitAcceptedTurn`。`npc-memory-turn-transaction.ts:normalizeCommit` 检查 receipt.events、commit.events、save revision、journal.marker；不得放宽它来容纳后加事件。

单次数据库事务保持以下次序：account/save 锁及幂等回执查找 → save CAS 条件核对 → N3 guard 同连接冻结最终 source/seed outbox → receipt → events → authorized observations → supersessions → save CAS → memory journal → COMMIT。任何一步失败全部回滚，包括 NPC cursor 和叙事 seed。guard 在回执 INSERT 前但仍在同事务内；它不适合新增世界事件。

H 的 `ServerTurnRules` 目前只有 grantsForEvent，认知修订链尚未接齐。选择移植 R06 的显式可选 `supersessionsForEvent` hook：在 ServerTurnRules 声明 → 传入 `prepareNpcMemoryTurn`（domain/turn-journal 已有可选接口）→ 将 `next.authorizedSupersessions` 传给 `commitAcceptedTurn`（该输入合同已存在）。grants/supersessions由规则事件在准备阶段产生，事务层只校验/持久化，不在SQL里另做世界决定。加入同事务回滚和throughRevision下旧见证仍可历史读取、新head正确替代的反例。

同 key、同 payload 返回原回执；同 key、不同 payload 报幂等冲突。CAS 竞争失败不能留下任何 NPC 行为、grants、成本预留或任务。数据库提交后再由 worker 派发，网络等待期间绝不持有这个世界事务。

### 20.4 人物移动和认知副作用不能只做一半

首版最小人物用例可以不含迁移地点的动作。若纳入移动，必须同时替换新 profile 的实际 presence、`resolveTalk` 的目标判定、动作建议、现场演员投影和见证规则；旧 P1 `npc.locationId` 是静态判断，单写 dynamics.location 不足以实现离场。未接全时移出该动作集，并在能力表写“不支持”，不得在作品中宣传已经实现。

每一 SpeechAct 的实际受众由当步状态决定；话语可能授予“听见 p”，不自动授予“p 为真”。grants 来自事件执行时的合法见证，不取回合末全体可见演员做广播。玩家 raw utterance 保持既有隐私规则；新 SpeechAct 持久文本限明确的规则/内容 NPC 发言。

## 21. 单主代理顺序实施与提交边界

每个阶段只在前置接口稳定后继续。一个阶段可有若干小提交，但不要把整套改动留成跨额度的巨大未提交 diff。下表是后续实施顺序，不是本轮完成状态；当前 D0–D8 均为 `NOT_IMPLEMENTED`。

| 阶段 | 必须完成的具体工作 | 退出证据 | 建议提交主题 |
|---|---|---|---|
| D0 基线与断点 | 固定 N3-H；读治理/脚本；清点三仓；建立状态账；记录已有测试结果和不可运行项 | base SHA、干净/脏树记录、基线日志，无新调用 | `docs(omega): pin implementation baseline and recovery state` |
| D1 合同与能力 | v2 scope/protocol/manifest、closed predicate schema、三仓能力表；新类型保留旧 reader | 严格解析、旧夹具兼容、非法 tuple 拒绝 | `feat(omega): add versioned authority and publication contracts` |
| D2 情境与正文 | 完整事实、时间、授权、人物材料排序、optional cue、v2 原文、wire 协议映射、全部补句入口分派 | C/P 用例、旧 renderer 字节对照、新正文透传 | `feat(omega): compile complete context and preserve author prose` |
| D3 记忆与因果 | K2 专用来源、throughRevision SQL、K3 有界准入/隔离/阅读 cursor | M 用例、分页对抗、历史重建、无正文写权威 | `feat(omega): unify temporal evidence and bounded continuity` |
| D4 人物规则 | 新 dev profile、P1 adapter、目标/承诺/话语、完整事件 batch、最低可玩内容夹具 | W 用例、重放、容量、跨地推进、旧 P1 保持 | `feat(omega): settle bounded character intentions in turn rules` |
| D5 可靠交付 | 通用 captured recovery、字节/usage、锁序/墙钟、单 writer、迁移与删除 | 真实 PG 故障与恢复证据，零新 provider 重派 | `fix(omega): recover captured attempts and fence publication` |
| D6 主仓体验 | 同快照公开投影、必要答复默认可见、正文/历史更新、只读展示 | 浏览器走真实隔离宿主，非纯组件 mock | `feat(omega): deliver prose and essential dialogue coherently` |
| D7 三仓整合 | 先主仓合同，再映界，再万象生；选择性移植 R06，三仓分别一个主代理顺序处理 | 固定 tuple 的端到端消费/激活/回调证据 | `feat(omega): integrate read-only experience consumers` |
| D8 总体验收与交付 | 一次相关全局回归、隔离可玩入口、迁移回滚演练、公开能力清单和下一轮验证包 | 本文全部工程门的结果、未知项、三仓 SHAs | `docs(omega): record integrated engineering acceptance` |

D5 可以先修与 D2 无耦合的严重运行时问题，但必须记录依赖调整；不能由此启用第二支独立架构。遇到一个模块反馈要求修改前置合同，应由同一代理更新合同、消费者和阶段证据，不能留下两套同名语义。

**停止等待仅限实际阻塞的步骤。** 测试环境缺失不阻止纯函数和文档工作；等待新文学 API 预算不阻止工程集成。不能把常规代码选择变成逐步求批流程，也不能把已授权的独立分支提交拖到最后才询问。生产、main、PR 和新的收费生成继续遵守本文件边界。

## 22. 面向真实失败的工程验收矩阵

以下测试 ID 是实施追踪标识，不是宣称已有测试数量。组合现有测试与少量新增反例，覆盖一次即可；无具体风险不追加海量同构测试。

| ID | 风险与最小反例 | 通过条件 / 必需环境 |
|---|---|---|
| I01 | v1 binding.canonVersion 被误当语义版本 | 明确转换/拒绝；不同 branch/epoch/policy 不可混读；纯函数 |
| I02 | 新 ruleVersion 偷借旧 projector | 已知 tuple 逐类映射；未知 event withheld；旧 P1仍旧审批；真实规则模块 |
| I03 | 两个 worker 同写一个回执 | 唯一 owner；相同 hash 幂等，不同 hash 冲突；真实 PG 并发 |
| C01 | 工资次数、否定、条件被切断 | bundle 完整，缺必要依赖不派发；预算边界夹具 |
| C02 | 345/360 分钟被写成黄昏材料 | 编译出正确游戏时段且不造天气；时钟配置夹具 |
| C03 | 秘密仅通过计数/排序影响 prompt | 只变隐藏数据，公开 view 与选择完全相同；对偶世界 |
| C04 | old observed/said 被提升为 current/true | 来源、时态、说话人完整；历史纠正可追踪 |
| C05 | 人物完整材料被 director 挤掉 | 当前必要人物 bundle 高于所有可选项；必需超预算明确失败 |
| C06 | 所有场景 forced vitality /悲情/悬念 | cue 默认 null；无类别均衡硬目标；fixture 检查的是策略非文学分 |
| P01 | Q/F 双写、trim、换行变更 | v2 inner content 与最终 body 字节相同；有意重复保留 |
| P02 | 口令/拒绝只在后台有记录 | 必要信息默认可见、可回查；普通寒暄不裸追加 |
| P03 | main/R06 旁路又补 hints | 覆盖 host、server response、outbox、archive 包装；端到端 body hash相同 |
| P04 | wire 把 v2 标为 v1 | request/profile/returned draft 协议一致；所有支持的现有 provider 适配器离线测试 |
| M01 | open 承诺已出 recent256 | 专用索引可回查；关闭前 revision 只读重放恢复开放来源；真实 PG |
| M02 | future records 占满前 N 条 | SQL 先 throughRevision，再分页；合法历史不被挤出 |
| M03 | K3 假承诺、旧状态、新人物借记忆 | 写权限隔离、来源准入、隔离后不再召回；语义部分列到文学评审 |
| M04 | 分支/删除/撤销后的旧片段回灌 | root revision、epoch、hash、权限均校验；非root明确拒绝，无旧片段复活 |
| W01 | 同输入 NPC 决策不同 /重放再调度 | 完整 events、save、receipt 一致；replay 纯函数、rng0 |
| W02 | 到期自动成功 /共同资源双花 | 每步重新验证；仅合法一方成功；blocked/expired有依据 |
| W03 | receipt 写后故障留NPC/grant/outbox | 在每个关键写点注入错误，整个世界事务回滚；真实 PG |
| W04 | strict P1 解析失效导致空动作 | 新 profile NLU、建议、settlement、brief、writer全链成功；旧仍严格 |
| W05 | 4个行为只留3事件 /超过32 IDs | 持久完整；critical超量不提交；soft cursor不跳过 |
| W06 | 玩家不在当地，NPC 永远停摆 | 世界时间推进触发合法边界尝试；只读/拒绝/重试不推进 |
| R01 | captured 后 settlement 中断 | worker重启恢复，providerCalls不增，usage/ack/publication幂等；真实 PG+fake transport |
| R02 | 等锁超过租约仍 start 成功 | 两连接实际锁等待，按锁后当前数据库时间拒绝旧持有者 |
| R03 | receive 与 delete 反向死锁 | 两连接交错顺序，无锁环；必要数据库重试不包含 provider |
| R04 | 发送后断线被当未发而重试 | 保持 UNKNOWN，预算敞口仍在；迟到不自动发文 |
| R05 | UTF-8损坏/超限/反射密钥/servedmodel错 | 完整性与 usage 留证准确，拒稿不漏费，不保存违禁敏感原文 |
| R06 | receive→settle→publish 各点崩溃 | 原 artifact 不覆盖，所有权/世代正确；取消后仅允许计量恢复 |
| R07 | 删除与恢复交错 | job、正文、K3不复活；计量最小留存合规；真实 PG |
| X01 | 同revision null→body→迟到null | 已发布正文保持；publication版本单调；真实界面 |
| X02 | 新revision到来后旧正文晚到 | 放旧回合历史，不替换当前世界或机会 |
| X03 | 旧视觉/跨账号/换存档 callback | 身份与授权双重 fence；过期回调无可见副作用 |
| X04 | 激活UNKNOWN后重复造请求 | 保留原route/payload/key/revision；只有唯一规则效果 |
| X05 | R06未支持规则被“宽容接受” | 严格capability tuple；新增profile有专属fixture，缺失明确拒绝 |
| V01 | 研究runner优于通用worker | 二者调用同一恢复入口；运行器不私藏更强状态机 |
| V02 | 升级/回退导致历史文稿变化 | 旧fixture内容hash、协议结果不变；旧任务不重派，新存档不硬降schema |

### 22.1 命令与环境

使用仓库冻结的 Node 24 / pnpm 11.19.0 / lockfile。实施者先读实际 `package.json`；现有 `test:integration` 不是自动包含所有 N3 测试的证明。相关命令按真实 workspace 配置执行，例如根目录 `pnpm typecheck`、`pnpm exec vitest run` 后显式列出本次相关测试文件，以及已有 N3 `n3.integration.test.ts`、`closeout.integration.test.ts` 和新 Omega 集成文件。若 Vitest 配置分项目，使用仓库真实项目选项，不凭本文示例臆造脚本。

数据库采用独立临时 PostgreSQL 17（本轮所读 CI 的实际主版本），明确回环地址和测试库名；不能将生产或共享库 URL 放进默认命令。两个真实连接的锁等待测试不能以单线程 Map mock 代替。外部传输用可计数、可截断、可迟到的本地 fake，厂商真调用为零。浏览器验证需走登录/存档/行动/异步正文实际隔离路径；纯 DOM 快照不能证明事务成功。

记录 testedCommit、Node/PG 版本、command、start/end、exitCode、seed、fixtureHash、日志位置、pass/fail/skip理由。只在具体变更风险和仓库必需 gate 上运行测试，最后做一次相关整体回归；源码哈希未变的成功测试无需无限重跑。全局 lint/typecheck/build 的已有失败必须分开列出。

### 22.2 性能验收

先在同机器、同库数据量比较原 H 与候选：情境编译 CPU、查询次数、P50/P95、冻结请求 bytes、内存占用；不把网络生成耗时混进纯编译耗时。初始告警门采用同负载 P95 不超过基线 1.2 倍且额外 CPU 不超过 10 ms，作为开发定位标准，未校准机器时不得声称普适 SLA。若有必要的新功能导致超过门，提交具体查询/内容解释并优化，不在报告里删除慢案例。

活跃人物、开放承诺与大历史夹具检查复杂度：候选有界，索引查询限制在目标 revision/授权范围；未被选中的千万级正文不应全部读到内存。真实费用/延迟的产品取舍留给第23节，不能靠离线 fake 证明省钱。

## 23. 后续真实文学验证：有限筛查与正式采用分开

**本节全部是未来协议，当前新生成授权与预算均为零。** 工程通过后先交付可审查的实际候选、冻结配置及按当时可核费率计算的预算包。不得把本节的上限、旧 G0 票据或用户的高目标解释为已批准调用。

### 23.1 先明确比较对象，避免弱化对照

主比较是 Omega 与精确 N3-H 基线在同一已实现世界情境、相同玩家行动、同一底层模型与采样设置下的完整交付效果。H 保留其真实生成/渲染策略，不能故意删上下文使它变弱。两臂共享同一安全传输、计量与观测基础，明确列出为可运行性所作且不改变文学策略的共同修复；冻结原 H 也保留为历史可复核输入。

六个开发场景由实际能力审计后选定：至少包含安静日常、带明确拒绝的交谈、行动/资源后果、时间变化、旧观察重遇和人物信息差；同一机制可通过不同种子覆盖，不能把未接入的原生书信、多方交易、NPC自主移动等能力仅写进 prompt 便称真实玩法。场景与预期权威事件在生成前冻结，至少有一项不靠渡口闲谈或修炼展示。

新人物规则若产生旧 H 无法投影的事件，不得假装原 H 已经支持。对这类新能力先做端到端玩法验证；需要文学比较时，将 H 的文学策略移植到**同一新规则和公开 source**，名称明确为 `H-policy-on-common-host`，其估计对象是共享底座上的策略差。它不能与精确原 H 对照混为同一个统计组，也不能用不同事件结果给 Omega 额外优势。每个申请/确认包必须冻结唯一 `controlProfile`、代码/配置哈希与估计对象：精确H包只选其支持的事件，新规则包统一用H-policy-on-common-host。不得按场景、缺能力或运行失败临时切换后合算12对。下文公式中的H专指该包冻结的唯一对照。已有玩家move.arrived/blocked/bypassed及combat.resolved保真捕获不误标未实现，但本轮没有新增这些场景的真实文学评分。

N1/N2 不默认再开整套历史矩阵。只有出现具体决策不确定性时，增加一项同底座策略消融：如去掉 cue 是否改善趋同，保留完整人物材料是否改善情感，关闭 K3 是否降低事实自增强。N2 策略移植不命名为“复现历史 N2”；消融固定其余条件，只回答那个问题，不另起架构。

### 23.2 最小开发筛查

首份可申请方案上限为 **6 个独立场景种子 × 2 个冻结模型配置 × 2 臂 = 24 次首稿生成，即 12 对**。它只是预算提案。每格一次，失败不自动补抽，不并行打满全部格；先完成一对再推进下一对，按预注册顺序交错供应商与左右标签。已跨发送边界的 UNKNOWN 不重新生成。

至少两名相互独立、未参与候选 prompt 调整的合格中文读者，在同一冻结量表上盲评；身份和利益关系在私有记录中保留，公开只给去标识说明。先独立评分，再对关键差异解释；不能在讨论后重填成一致分数。生成模型自评及其他模型建议只作诊断，不能替代这两个读者。

分别保留原始 inner content、最终交付正文和产品必要信息区。主文学评分针对实际交付体验；原稿单独评/读用于定位渲染损益，不作为另一份独立作品。十维 1–5，overall 单独判断；每级有文本锚点，语言长度不直接加分。可把“准确但像事件摘要”与“有意义的语言/关系变化”区分开，而不是只问是否用了修辞。

开发汇总顺序：读者内同配对作差 → 按冻结规则平均读者 → 分模型逐场景报告 → 如展示混合结果，按预定模型权重汇总；绝不因一臂失败重分配权重。只有六个独立场景簇，读者/模型/回合数不能虚增 n。报告每维差值、胜平负、下降至少两级的案例、低分尾部、所有失败和费用；不出“十维已非劣”结论。

### 23.3 事实、认知和产品评分分轨

独立事实核查员拿到固定权威源与作品，逐条标：`CLEAR / NON_SEVERE / SEVERE / UNRESOLVED`，附具体命题、来源和归属。传闻、猜测、比喻、人物说谎与客观旁白分开；未决不是已证实严重，也不是已证实正确。先核对信息是否进入该臂请求，再区分遗漏、收到未用、收到误用和模型自造。

严重项包括：玩家未选的实质行动、隐私/认知泄漏、非法资源/权限/承诺、颠倒重要规则结果、删除后复活等。发现可复现的严重工程或语义问题立即停止新增派发，保全已产生结果；不能用平均分抵消。重要但未决的事实在补证前阻止该能力正式采用，不能通过全标 unresolved 得到“零错误”。

无交付不伪造读者零分或一分。独立报告所有尝试的交付率、UNKNOWN、成本、延迟和失败原因；可另给预注册产品联合排序（无有效交付劣于有效交付，同为有效才比较评分）。完整文学主张不能靠删掉失败样本达成；正式确认缺失不可恢复的任何一臂时见 23.6。

### 23.4 长轨迹与真实可玩能力

小样本筛查通过后，若需判断连续性，再申请独立长轨迹开发包：两个不同故事初态，各一条 8 回合配对轨迹，先用一个冻结模型；每臂所有步骤顺序执行，最多 32 次首稿生成。**这一数字是独立后续提案，不能自动累加到24次授权，也不能重启历史“32格”实验。** 首轮已有具体失败则先修，不做长轨迹凑证据。

轨迹由真实行动与共同世界事件驱动；比较表达策略时世界输入相同。包含新承诺/NPC事件的整包长轨迹明确选H-policy-on-common-host，不在轨迹中途换成精确旧H。必含当前行为重心、未履承诺跨越 recent 窗口的离线补充、换场再遇、知情者变化、拒绝与关系后果、可见新旧事实、平静收束。8 回合不证明长篇可靠；持久索引另用无需生成的大历史夹具验证，文学长线只能在实际读到的范围报告。

主要读者终点是整条作品及末端连续性；逐轮评分只用于定位漂移。两条轨迹就是两个簇，不是十六个独立故事。批次检查重复意象、同构结尾、强制悬念和角色同声；跨场表达不足时调整第10节的同一选择策略，而不默认增设摘要模型。

### 23.5 正式确认的唯一统计主方法

确认使用独立于调优的新场景，不看旧 holdout，不在开发样本上调整后又声称确认成功。目标明确为：**两个冻结模型配置各自十维非劣，随后各自 overall 有实质改善**。这是对固定配置、场景分布与合格读者面板的主张，不外推所有模型、题材和人群。

预注册完整场景簇的分层 studentized bootstrap-t 单侧下限；不得看结果后在 percentile、BCa、序数回归、置换法之间择优。以冻结 1–5 编码的均值差为运营目标，同时保留有序分布与尾部；均值不证明审美潜变量等距。[S15、S16、S18](PRO-SOURCES.md)

设每个场景/整条历史为 c，模型 m，维度 d，读者 r；场景层 h 权重 w_h 在确认前固定：

```text
D[c,m,d] = mean_r(score[Omega,c,m,r,d] - score[H,c,m,r,d])
thetaHat[m,d] = sum_h w_h * mean_{c in h}(D[c,m,d])
SE[m,d]^2 = sum_h w_h^2 * sampleVar_{c in h}(D[c,m,d]) / n_h
```

读者面板条件固定，不把同稿读者当独立场景。层内抽取 n_h 个完整簇，保留全部模型、两臂、十维、读者和轨迹；所有端点共用抽样索引。冻结随机数生成器、seed、代码哈希和分位数定义，初始计算配置 B=9,999：

```text
tStar[b,m,d] = (thetaStar[b,m,d] - thetaHat[m,d]) / SEStar[b,m,d]
L[m,d] = thetaHat[m,d] - quantile(tStar[,m,d], 1-alphaStar) * SE[m,d]
NI = all(L[m,d] > -delta[m,d] for both models and all ten dimensions)
GAIN = NI and all(L[m,Overall] > gamma[m] for both models)
```

`alphaStar<=.05` 在确认前通过独立模拟校准冻结。原样本 SE=0 时该端点 `INCONCLUSIVE_DEGENERATE`，下限设负无穷，不返回零宽“完美通过”；重抽样 SEStar=0 的 draw 保留并按预注册保守规则 tStar=正无穷，上分位数无穷则不确定，不删除 draw 或随意加 epsilon。非法分值、无说明丢记录、身份/哈希不匹配属于 DATA_INVALID；完整记录的不可恢复交付缺失按23.6记 INCONCLUSIVE_INCOMPLETE，两者不混淆。校验w_h非负且和为1、n_h至少2、0<alphaStar<=.05；两簇只是可算方差的最低条件，不是有效确认样本量。含无穷值的分位数用冻结的无插值顺序统计量，例如第ceil((1-alphaStar)*B)项，避免插值产生NaN。

十维/双模型都须通过属于交并结构，不机械把 alpha 除以20；但逐端点下限也不是同时95%区间。overall 的实质改善在 NI 后才作正式声明。情感/原创的额外正式改善若需要，预注册固定顺序：两模型情感均改善→两模型原创均改善；未到该层只能描述，不挑选成功维度。仅一个模型通过不能事后缩范围宣告正式成功。

margin 的产品依据必须写清。允许损失 delta=0.25、实质收益 gamma=0.25 仅作为量表校准讨论起点，不能由历史均分推出。确认前由负责人和读者锚点确定每维最大可接受损失及采用收益，冻结后不可放宽；如果不同维度应取更严格的0，记录其理由。delta=0时当前判定实际要求下限大于0，即严格正增益；真实持平处于原假设边界，不能期待80%通过功效，目标效应模拟必须一致。若无法给出有意义边界，就不进行“十维非劣”确认，继续按开发证据报告。

样本量不凭魔法常数决定。使用开发中观察的波动范围和更不利假设，在获准样本/成本上限内离线模拟：维度/模型相关、异质场景、有序评分上下限、罕见两级退化。特别逐一模拟“仅一个模型的一维在 -delta 边界，其他全部易过”和“仅一个模型 overall 在 gamma 边界”；不能只模拟全部端点同时在边界而低估误通过。序数生成器必须数值校准真实均值，不平移截断后仍声称原假设未变。

先用校准 seed 选择 n_h/alphaStar，再用独立 seed 验证：逐端点覆盖、整套规则误采用率的单侧 Monte Carlo 上界不超过 .05、预定值得采用的效果下联合功效达到 .80。模拟次数与计算预算预先有界；这些标准只在所检查情景上成立，并非分布无关定理。预算内没有设计通过，则正式确认尚不可行；不降低门槛、不自动追加付费样本。bootstrap 次数不是新增独立证据。

### 23.6 停止、失败和采用结论

确认前冻结场景框、真实模型指纹、读者/替补规则、量表、margin、样本数、随机化、计算代码和预算。同一作品缺读者评分可依预定规则补评，不可重写作品。任一臂真实交付不可恢复导致预定配对面板不完整，主文学确认记 `INCONCLUSIVE_INCOMPLETE`；成功子集只能描述，不能宣告通过，也不据此武断判 Omega 必劣。

达到固定样本数只分析一次；不边看结果边扩样本。严重缺陷、重要未决事实、模型身份变化、量表变化或数据完整性问题阻止采用。全部门通过时，结论限于实际配置和范围；未达门区分明确失败与区间太宽的不确定。5分全维目标和“永远最优”不作为可以由有限样本证明的结论。

### 23.7 预算包的计算字段

每项未来申请必须给出模型/费率来源和日期、输入/输出上限、最多派发数、未知尝试敞口、读者成本、供应商/本地失败处理与总上限。以每格冻结费率上界求和，未知仍占风险预算；实际支出依据 usage/账单另列。旧 G0 总计0.01588159375及其两模型费率只是历史内部记账，不是新的报价。没有新的明确授权时保持 provider disabled，全部开发照常用离线传输完成。

## 24. 红队裁决、剩余风险与回退

本轮研究子代理分别挑战历史/文学、运行时/三仓、外部研究/统计；主代理亲自统一裁决并修改本文，未拼接多套执行方案。

| 反证 | 本文最终处理 | 剩余风险 / 可执行退路 |
|---|---|---|
| 完整上下文变成全世界背景 | 当前行动选主题、必要语义闭包、最终 wire 预算 | 相关性排序仍可能不佳；看实际选择诊断后调整同一编译器 |
| 共享知识交集抹掉信息差 | 玩家授权为硬边界，角色用法分框架 | 正文仍可能误赋 NPC 知识；事实复核，不冒称类型保证 |
| K3 回灌假承诺并自增强 | 无权威写入、短完整片段、当前授权、隔离排队任务 | 自由文字不能全面形式验证；关闭表达召回，保留事件连续性 |
| 只有一段160导致声音失忆 | 可调策略，作者预置/离线确认锚点，长轨迹必验 | 无人提供内容时不能自动产生高质量声音 |
| NPC 只有目标字段，没有行为 | 新规则决定/重放、真实资源、承诺和同事务后果 | 首版回合末有限行动，不是连续社会模拟 |
| 显示 cap 丢掉世界行为 | 完整事件预算、critical全处理、超量不提交 | 大世界容量需另用证据扩展，不伪装无限规模 |
| 发言记录把模型创造追认为真 | committed/eligible/free prose 三种身份 | 有后果的自由对白仍可能误导玩家，需要真实作品检查 |
| 取消补句导致答案没送达 | 必要信息默认可见，正文原样独占 | 跨区域重复可能损害体验，读者验收产品整体 |
| captured recovery 又要求旧 lease | 恢复只核持久身份/账务，发送期间另验lease | 仍要真PG故障注入，不能以状态桩代替 |
| 新Omega前缀误入旧代码 | 显式版本能力 registry，旧模式保留 | 所有消费者/runner都需查到，不只改一个enum |
| 两仓都能写正文/版本混用 | N3-H唯一writer，R06只适配，呈现版本独立 | 迁移时in-flight/unknown必须盘点 |
| scope字符串假装分支能力 | 首版root+历史只读重建，非root明确拒绝 | 可玩fork/回档仍为未实现能力，不伪称保留完整分支功能 |
| 高均分掩盖退化或交付失败 | 双模型逐维NI、整体实质改善、严重项阻断 | 确认可能昂贵或不确定，不自动买更多样本 |

回退按问题域发生，不能清空整个世界：情境问题停新文学派发；K3问题关表达召回；协议问题保留可信结果并 withheld 正文；人物规则问题停新 profile 的新行动，保留旧回执与状态，只读检查；数据库/所有权问题停writer，先恢复账务。不得把新 profile save 直接降给旧P1，不能为回退删除历史记录或重发 UNKNOWN。

## 25. 跨额度中断的持久化工程断点

### 25.1 唯一状态账

后续建立 `docs/research/narrative-evolution/omega-implementation/`，只存一份执行状态和一份追加决策账，不复制本文为另一个可漂移权威：

- `IMPLEMENTATION-STATE.json`：当前阶段、三仓精确 HEAD、已验证提交、待完成动作、已知失败、可恢复状态。
- `DECISIONS.md`：为什么偏离/细化本文、证据、影响文件、回退方式；不静默重写先前裁决。
- `VALIDATION.md`：本节门逐项命令/结果/证据索引，明确 NOT_RUN/SKIPPED。

可用以下最小状态结构，实际值必须来自磁盘和Git，不从记忆填：

```json
{
  "schemaVersion": 1,
  "task": "JX-NARRATIVE-OMEGA",
  "implementationMaxAiSubagents": 0,
  "instructionCommit": "<final research commit>",
  "baseCommit": "76994714fedaaea683fc3ee64c0cb87ad6293983",
  "stage": "D0",
  "status": "IN_PROGRESS",
  "repos": [{"name":"Nine-cloud","branch":"<actual>","head":"<actual>","lastVerifiedHead":"<actual>"}],
  "uncommittedFiles": [],
  "lastCompletedAction": "<specific observed result>",
  "nextAction": "<single exact step>",
  "tests": [],
  "migrationState": {"target":"isolated test only","applied":[],"pending":[]},
  "providerDispatch": "DISABLED",
  "inFlightEvidenceRef": null,
  "knownLimits": [],
  "resumeChecks": ["git status", "heads and file hashes", "test evidence", "database schema", "no provider replay"]
}
```

状态账不包含密钥、数据库连接口令或私有正文。不得把 scratch 临时路径当唯一永久证据；公开安全的代码/日志清单随同独立工程分支保存，私有证据仅在现有获准位置留不透明引用。

### 25.2 在可停点主动写断点

每次接口变更完成、测试得出关键结果、迁移演练前后、准备切换仓库、长任务启动前和预算接近中断时更新。最好使一个阶段已有可恢复的小提交；有未提交工作则记录路径、状态和必要内容哈希，保持文件在工作树，不用 stash/reset 隐藏它。状态账更新与实际代码一起提交；以提交信息/父提交记录已验证代码，不试图让文件包含其自身未来commit hash。

普通测试进程可记录 PID/命令/日志，但恢复时先查它是否仍在运行，不盲目再起一个；不要恢复AI子代理。数据库 migration 中断先查真实 schema version 与事务结果，再决定幂等续跑；不能只看最后一行日志就执行 down 或再次安装。

### 25.3 恢复时必须执行的顺序

1. 重新读本文和状态账；确认 `IMPLEMENTATION_MAX_AI_SUBAGENTS=0`。
2. 读取三仓 status、HEAD、remote ref、未提交文件；比对状态账，不覆盖新变化。
3. 核对最近测试的 testedCommit 和关键输入/输出哈希；日志缺失或代码已改只撤销对应项的通过状态，不重复全部历史研究。
4. 确认迁移实际状态、writer owner、未结束任务及 captured/unknown 状态；禁止根据聊天摘要决定重派。
5. 从 `nextAction` 的最小尚未完成步骤继续；已完成且证据仍匹配的阶段不重做。
6. 若发现真实冲突，由同一主代理写明裁决并更新所有消费者；不分派其他模型解决。

中断不是一次新架构研发许可。允许修本任务书没有预见的实装障碍，但必须保持全局不变量，说明证据与影响，不能每次恢复换一套抽象。

## 26. 内容、产品与实际能力的交付

最终工程交付必须提供一个**隔离、可重复启动的真实可玩入口**，包含登录/本地测试身份、存档、合法行动、权威结果、异步正文、必要信息和至少一次三仓只读协作。付费未获准时用明确标注的 fixture provider 演示管线；不能把预制作品标为真实模型生成。可玩入口不是正式生产部署，不能新建收费预览数据库或未经授权公共服务。

首版内容最小集合由候选内容包承载：至少两个动机/承担代价不同的人物；一个可拒绝的请求；一个会履行、失约或豁免的真实承诺；一个资源冲突；一个信息差；一段无需冲突的日常。作者尚未确认的内容保持 dev fixture，不能冒充正式 Canon。人物姓名、秘密和未授权原文不随研究资料公开。

每项能力登记为四种之一：`IMPLEMENTED_AND_TESTED`、`IMPLEMENTED_NOT_VALIDATED`、`DESIGN_ONLY`、`OUT_OF_SCOPE`。当前本轮所有 Omega 产品能力均为 DESIGN_ONLY；研究探针是原系统证据。后续实际填写须分开工程与文学两列。

| 能力 | 首版任务的明确范围 | 超出范围的能力 |
|---|---|---|
| 世界/人物 | root、回合末有限动作与承诺；历史只读重放 | 非root fork、可继续游玩的回档、连续墙钟世界、多人共享世界 |
| 作者与认知 | 玩家授权的限定视角；角色框架与信息差 | 任意全知私密多视角的严格语义保证 |
| 长期记忆 | 有来源事件/承诺索引、有限表达接续 | 无限上下文、自动无错摘要、整部小说持续不漂移 |
| 运行 | 单派发、捕获后恢复、唯一发布、删除fence | 不提供幂等合同的厂商全球 exactly-once 执行/计费 |
| 三仓 | 精确候选tuple与真实已接通场景 | 所有插件/全部视觉场景自动兼容 |
| 文学 | 十维机制与明确验证协议 | 仅靠工程测试保证每维5分或全球最优 |

扩展能力不应被散文假造。对于这里明确暂不实现、但未来产品确需的能力，保留接口边界与真实限制；之后可以在稳定同一内核内扩展，不以升级代号代替可测行为。

## 27. 最终工程验收与交接要求

Astra 的结束报告必须先写实际结果，然后给证据：实际代码与三个独立分支/commit、唯一任务书版本、模块裁决完成项、实际可玩入口、工程测试与故障恢复、是否真实调用模型、真实费用/未知费用、文学评价是否已获准且完成、仍未验证的能力、回退方式和下一步最小决定。

下列任一情况存在，不得写“Omega已经全面完成”：新版本只是类型/文档；关键人物行为仅在文字；上下文遗漏仍未修；关键话语未送达；worker捕获后仍依靠特定运行器恢复；双writer；未知请求被重派；新profile避开审批身份；三仓只做了mock；用不同条件历史分数宣称十维最优；没有可恢复状态账。

可分别给出以下真实结论：

```text
DESIGN_READY_FOR_SINGLE_AGENT_IMPLEMENTATION
ENGINEERING_ACCEPTED_FOR_ISOLATED_CANDIDATE
LITERARY_DEVELOPMENT_SCREEN_COMPLETED
LITERARY_CONFIRMATION_INCONCLUSIVE
ADOPTED_WITHIN_VERIFIED_SCOPE
```

状态不是强制一条线全部抵达。工程可以验收而文学仍待授权；文学筛查也可能证明当前候选不值得采用，必须保留对照与失败，不用改名继续声称成功。授权的独立分支写入后必须回读远端 HEAD 及关键文件哈希；本轮和后续现有权限下不创建PR、不合并main、不部署。

最终应获得的是一套能在同一规则和同一交付链上持续写作、保留人物后果、支持实际玩法、并能诚实判断自身表现的内核。其价值由真实作品和产品体验体现；本文负责把实现与验证变成可执行、可恢复、可追查的具体工作。

---

### 阅读索引

- [统一入口与本轮实际状态](README.md)
- [历史、源码、实验和三仓研究综合](PRO-RESEARCH-SYNTHESIS.md)
- [28项模块与机制裁决](PRO-MODULE-DECISIONS.md)
- [外部原始来源与迁移成本](PRO-SOURCES.md)
- [原函数合成反例脚本](evidence/reproduce-source-findings.mjs) / [结果](evidence/source-findings.json)
- [公开评分复算脚本](evidence/verify-public-statistics.mjs) / [结果](evidence/public-statistics.json)

本文件及附件保留原历史文档不变；所需更正以研究综合的明确勘误给出。主代理已亲自完成本任务书，研究子代理不参与后续工程实施。
