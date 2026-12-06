# Pro 外部来源与迁移裁决

访问日期均为 **2026-12-06**；采用 MLA 样式。原论文、作者文章、官方技术文档和开源项目是本表依据。每项“用于九霄”是本轮设计推论，不表示原作者做过九霄实验。版本、阅读范围和局限明确列出；没有把搜索结果数量当研究完成度。

## S01

Short, Emily. “Storylets: You Want Them.” *Emily Short’s Interactive Storytelling*, 29 Nov. 2019. [作者正文](https://emshort.blog/2019/11/29/storylets-you-want-them/).

已读作者正文。故事单元以前提、内容和后果组织，可组合出非单一路线。属于成熟设计经验，不是 LLM 审美对照。用于轻量机会的前置、消费和后果；不安装第二个世界状态机，不要求正文每轮输出菜单。成本是内容编写和小型条件检查。

## S02

Rao, Anand S., and Michael P. Georgeff. “BDI Agents: From Theory to Practice.” *Proceedings of ICMAS-95*, 1995, pp. 312–319. [原论文](https://cdn.aaai.org/ICMAS/1995/ICMAS95-042.pdf).

已读承诺、解释器与资源限制。信念、愿望、意图分别承担信息、动机和当前承诺；维持/终止条件有助于避免每步摇摆或盲目坚持。用于有来源的 intention/commitment 生命周期与事件触发重考虑。拒绝无界定理证明和每个 NPC 常驻模型；人物内容仍需作者提供。成本是有限状态、规则和测试。

## S03

Riedl, Mark O., and R. Michael Young. “Narrative Planning: Balancing Plot and Character.” *Journal of Artificial Intelligence Research*, vol. 39, 2010. DOI: [10.1613/jair.2989](https://doi.org/10.1613/jair.2989). [作者原稿](https://faculty.cc.gatech.edu/~riedl/pubs/jair.pdf); [arXiv 记录](https://arxiv.org/abs/1401.3841).

期刊发表年是 2010，arXiv 登记是 2014，不混用。阅读 IPOCL 的人物意图解释、因果结构和复杂度。其符号规划/理解实验不能证明中文文学优越。只吸收行动—意图—阻碍—代价的可追溯关系；不搬全局搜索器，不为导演预定结局剥夺角色选择。成本为局部关系引用与校验。

## S04

Evans, Richard, and Emily Short. “Versu—A Simulationist Storytelling System.” *IEEE Transactions on Computational Intelligence and AI in Games*, vol. 6, no. 2, 2014, pp. 113–130. DOI: [10.1109/TCIAIG.2013.2287297](https://doi.org/10.1109/TCIAIG.2013.2287297). [论文](https://cs.uky.edu/~sgware/reading/papers/evans2014versu.pdf).

卷期 2014，首次在线发表为 2013-10-25。阅读 social practices 与自主行动。社会情境提供机会，人物自己选择；不是剧情控制器决定所有人的行为。用于区分机会、意愿和执行，支持拒绝、退出、沉默。借机制而不移植整个 DSL；内容与规则工作量高于普通 prompt 标签，不能省略。

## S05

Park, Joon Sung, et al. “Generative Agents: Interactive Simulacra of Human Behavior.” *UIST ’23*, 2023. DOI: [10.1145/3586183.3606763](https://doi.org/10.1145/3586183.3606763). [固定 v2 论文](https://arxiv.org/html/2304.03442v2).

阅读记忆、反思、计划和局限。25 人沙盒展示社会传播与协调，消融支持部分机制的行为作用，同时存在幻觉、空间规则失败、成本和长时稳健性限制。用于“经历影响后续目标”的因果设计。拒绝照搬持续付费社会模拟和自然语言世界账本；无新增在线调用，主观推断不能升级为权威。

## S06

Kim, Hyunwoo, et al. “FANToM: A Benchmark for Stress-testing Machine Theory of Mind in Interactions.” *Proceedings of EMNLP*, 2023, pp. 14397–14413. DOI: [10.18653/v1/2023.emnlp-main.890](https://doi.org/10.18653/v1/2023.emnlp-main.890). [ACL 原文入口](https://aclanthology.org/2023.emnlp-main.890/).

阅读问题构造、角色进出与不对称信息。模型能回答某种表述不代表稳定掌握人物知道什么。用于在场/离场/后来听闻/谎言对照及玩家知识与 NPC 使用资格分离。2023 基准不代表所有现今模型表现，也不证明标签可保证语义隔离。成本为有限反例与独立作品核查。

## S07

Liu, Nelson F., et al. “Lost in the Middle: How Language Models Use Long Contexts.” *Transactions of the Association for Computational Linguistics*, vol. 12, 2024, pp. 157–173. DOI: [10.1162/tacl_a_00638](https://doi.org/10.1162/tacl_a_00638). [正式论文](https://aclanthology.org/2024.tacl-1.9/).

阅读摘要、任务设计与位置效应。所测检索/问答中，重要信息位置影响表现。用于当前行动优先及事实位置对照；不声称某种排列永远最优，也不据此删掉决定含义的限定语。成本是编译器排序和诊断，不是继续加长 prompt。

## S08

Wu, Di, et al. “LongMemEval: Benchmarking Chat Assistants on Long-Term Interactive Memory.” *ICLR*, 2025. [会议正式入口](https://proceedings.iclr.cc/paper_files/paper/2025/hash/d813d324dbf0598bbdc9c8e79740ed01-Abstract-Conference.html).

阅读会议摘要与官方项目说明。评价信息提取、跨会话、时间、更新和弃答，分解索引/检索/阅读。用于分开衡量找到合法证据与依据证据创作，特别是旧状态、开放承诺和错误前提。对话记忆分数不是文学分；沿用关系索引，暂不需要 embedding 或新数据库。

## S09

Chhikara, Prateek, et al. “Mem0: Building Production-Ready AI Agents with Scalable Long-Term Memory.” *arXiv*, 28 Apr. 2025, arXiv:2504.19413v1. [固定版本](https://arxiv.org/html/2504.19413v1).

阅读提取、更新与附录算法。模型决定 ADD/UPDATE/DELETE/NOOP，在作者的问答设置报告收益。选择与冗余管理可借鉴；让模型 DELETE 世界历史不可迁移，因为新陈述可能是误解、谎言或状态改变。其评测非九霄文学验证。采用有限证据检索，拒绝额外记忆平台和在线写权威调用。

## S10

Wu, Di, et al. “LongMemEval-V2: Evaluating Long-Term Agent Memory Toward Experienced Colleagues.” *arXiv*, 12 May 2026, arXiv:2605.12493v1. [固定版本](https://arxiv.org/html/2605.12493v1).

阅读任务、评测与延迟讨论。把记忆作为紧凑证据收集，再交给固定读者模型，测试状态、流程、陷阱与错误前提。用于证据预算与错前提拒绝；不移植高延迟 coding-agent 检索。预收集浏览器轨迹不等于在线游戏成功，更不是长篇审美；不同版本排行榜不得混算。工程成本为索引和证据清单。

## S11

Doshi, Anil R., and Oliver P. Hauser. “Generative AI Enhances Individual Creativity but Reduces the Collective Diversity of Novel Content.” *Science Advances*, vol. 10, no. 28, 12 July 2024, eadn5290. DOI: [10.1126/sciadv.adn5290](https://doi.org/10.1126/sciadv.adn5290). [作者预印本](https://arxiv.org/abs/2312.00506).

研究子代理阅读出版社材料，主代理核对作者预印本摘要与范围。在人类使用 AI 创意的短故事实验中，个体评价改善伴随作品间相似性上升。用于批次冲突、比喻、结尾和声音趋同检查。不能直接预测全自动 Omega 的效果；不采用机械修辞轮换。成本是有界人工批次评阅。

## S12

Featonby, Malcolm. “Making Retries Safe with Idempotent APIs.” *Amazon Builders’ Library*, 2021. [官方文章](https://aws.amazon.com/builders-library/making-retries-safe-with-idempotent-APIs/).

阅读 caller token、相同 token 不同意图及迟到请求。安全重试依赖服务端明确的幂等合同与效果原子记录。用于同 key 同 payload、语义冲突拒绝和请求证据；不能因本地有 attemptId 就声称供应商恰好一次。成本为已存账本/哈希与边界测试，不增加外部重试。

## S13

Amazon Web Services. “Transactional Outbox Pattern.” *AWS Prescriptive Guidance*, n.d. [官方说明](https://docs.aws.amazon.com/prescriptive-guidance/latest/cloud-design-patterns/transactional-outbox.html).

阅读双写问题、顺序、重复消息及幂等消费者。用于世界提交与叙事 seed 同事务、出站重复可识别。Outbox 不能单独保证外部生成执行/收费 exactly-once。复用 PostgreSQL 和 worker，无需新消息集群；成本为事务和恢复测试。

## S14

Kleppmann, Martin. “How to Do Distributed Locking.” *Martin Kleppmann’s Blog*, 8 Feb. 2016. [作者原文](https://martin.kleppmann.com/2016/02/08/how-to-do-distributed-locking.html).

阅读暂停、租约过期与 fencing。锁有效时拿到许可不代表稍后写入仍安全，资源端必须拒绝陈旧持有者。用于 epoch/owner/attempt fence；不把数据库 fence 扩张为可撤销供应商费用。这里只借失效模型，不迁移 Redis 锁方案。成本为既有版本检查和真实并发反例。

## S15

Lakens, Daniël. “Equivalence Tests: A Practical Primer for t Tests, Correlations, and Meta-Analyses.” *Social Psychological and Personality Science*, vol. 8, no. 4, 2017, pp. 355–362. DOI: [10.1177/1948550617697177](https://doi.org/10.1177/1948550617697177).

核对作者/期刊元数据与检索可见摘要；主代理直接获取出版社全文失败，未据此声称复核全文推导。不显著差异不是等效/非劣，实质边界必须先定义。用于 margin 与区间的预注册纪律；不把 TOST 原样套到十维有序、相关场景数据。具体计算方案由本任务书另行定义并模拟校准。

## S16

U.S. Food and Drug Administration. *Multiple Endpoints in Clinical Trials: Guidance for Industry*. Oct. 2022. [原始指导 PDF](https://www.fda.gov/media/162416/download).

只借一般统计中的共同主要终点结构：全部终点通过的交并主张与“任意一个改善”不是同一种多重性问题。用于十维全非劣和后续改善分层；不把十个普通区间说成联合95%，不将临床行业流程移植进文学产品。成本为清楚的判断逻辑，无新增管理审批层。

## S17

Zheng, Lianmin, et al. “Judging LLM-as-a-Judge with MT-Bench and Chatbot Arena.” *NeurIPS Datasets and Benchmarks*, 2023. [原论文入口](https://papers.nips.cc/paper_files/paper/2023/hash/91f18a1287b398d378ef22505bf41832-Abstract-Datasets_and_Benchmarks.html).

阅读评审一致性及位置、篇幅、自我偏好等偏差。用于随机左右位置、盲化和独立读者，不让生成模型自评成为正式采用证据。聊天基准结果不等于中文文学量表效度。辅助模型评语若以后获准使用，单列来源、版本与成本；本轮不新调用评审模型。

## S18

Cameron, A. Colin, and Douglas L. Miller. “A Practitioner’s Guide to Cluster-Robust Inference.” *Journal of Human Resources*, vol. 50, no. 2, 2015, pp. 317–372. [作者论文](https://cameron.econ.ucdavis.edu/research/Cameron_Miller_JHR_2015_February.pdf).

阅读聚类相关、小簇数与 bootstrap 推断部分。用于把场景/整条轨迹当独立单位，不把读者、回合或重抽样次数充当额外 n。论文不保证本项目有序评分在任意样本量下有效；最终统计方案需按计划设计校准覆盖与误通过率。成本是离线统计脚本，无文学生成费用。

## S19

Huang, Yue, et al. “NARRA-Gym for Evaluating Interactive Narrative Agents.” *arXiv*, 8 May 2026, arXiv:2605.08503v1. [固定论文](https://arxiv.org/html/2605.08503v1); [书目记录](https://arxiv.org/abs/2605.08503).

阅读长期互动设置、人物/导演分工与 pacing。属于当时预印本/研究环境，不能按成熟产品认证。借长期玩家轨迹和信息/角色表现的分离评价；不采用多代理在线堆栈，也不采用为了节拍在事后任意补世界事件。成本是轨迹夹具和未来受控作品评阅。

## S20

inkle. “Running Your Ink.” *ink Documentation*, n.d. [官方开源文档](https://github.com/inkle/ink/blob/master/Documentation/RunningYourInk.md).

已读运行 API、内容推进、选择、保存/恢复与错误处理。成熟工具把输出、选择和状态操作显式分开，支持宿主控制。用于主仓规则入口与只读表现面的职责；不加载第二个叙事状态机，也不复制任何受保护故事。成本仅为适配思路；未安装 ink，未宣称把其存档兼容成九霄分支。

## S21

PostgreSQL Global Development Group. “Date/Time Functions and Operators” and “Explicit Locking.” *PostgreSQL 17 Documentation*, n.d. [时间函数](https://www.postgresql.org/docs/17/functions-datetime.html); [锁与死锁](https://www.postgresql.org/docs/17/explicit-locking.html).

匹配本轮所读 CI 的 PostgreSQL 17 主版本。`now()` 是事务开始时间，`clock_timestamp()` 随实际时间变化；一致锁序用于避免锁环。用于 N3-H start 等锁过期和 receive/delete 反向锁序的修复设计。官方语义不能代替本项目两连接实测；相关风险本轮仍标源码推断。

## 研究转化后的统一选择

正式主链采用普通类型、有限规则、现有 PostgreSQL、同事务 outbox、一次作者调用和可恢复发布。BDI/Versu/Storylet 提供人物与机会的组织方式；长期记忆研究指导证据选择；分布式系统文献约束已知工程风险；实验文献约束结论强度。未新增向量/图数据库、通用 Agent 框架、在线多代理导演或通用付费 Auditor。

这些选择是针对九霄真实源码与预算的综合裁决。外部来源各自在自己的环境成立；迁移效果须由[最终任务书](OMEGA-PRO-FINAL-IMPLEMENTATION.md)的工程与文学验收证明。
