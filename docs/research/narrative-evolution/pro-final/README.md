# JX-NARRATIVE-OMEGA · Pro 最终研究与实施交付

**唯一正式实施任务书：[OMEGA-PRO-FINAL-IMPLEMENTATION.md](OMEGA-PRO-FINAL-IMPLEMENTATION.md)。**

本轮于2026-12-06完成历史源码审查、外部原始研究、公开实验复算、合成机制反例与最终架构设计。主代理亲自编写28个主节（编号0–27）的任务书；三个研究子代理只辅助研究和红队。**Omega产品代码未实施，新文学效果未验证，未作正式采用或生产部署。**

后续执行者为单一主代理 Astra，强制 `IMPLEMENTATION_MAX_AI_SUBAGENTS = 0`。不得启动或恢复AI子代理；允许正常测试/构建进程。任务书包含真实代码入口、合同、伪代码、事务顺序、迁移、D0–D8顺序提交、工程反例、未来文学验证及跨额度持久断点。

## 先读什么

| 文件 | 内容与作用 |
|---|---|
| [OMEGA-PRO-FINAL-IMPLEMENTATION.md](OMEGA-PRO-FINAL-IMPLEMENTATION.md) | 唯一技术裁决和工程执行权威；设计状态，不是能力完成报告 |
| [PRO-RESEARCH-SYNTHESIS.md](PRO-RESEARCH-SYNTHESIS.md) | L0到N3-H、四模型与三仓的真实谱系、数据、勘误、覆盖限制 |
| [PRO-MODULE-DECISIONS.md](PRO-MODULE-DECISIONS.md) | 28项机制的来源、实装、继承、缺陷、冲突、替代、裁决、成本与验收 |
| [PRO-SOURCES.md](PRO-SOURCES.md) | 21项外部原始来源、MLA书目、实际阅读范围、真实结论与迁移限制 |
| [VALIDATION.md](VALIDATION.md) | 本轮实际执行的研究检查、输出与未执行事项 |
| [evidence/research-baselines.json](evidence/research-baselines.json) | 三仓20个固定源提交、研究祖先、PR状态和交付权限 |
| [evidence/history-read-manifest.json](evidence/history-read-manifest.json) | 历史研究52个文件的实际阅读深度，不将tree-only算阅读 |
| [evidence/core-source-manifest.json](evidence/core-source-manifest.json) | 93个核心定位/报告的固定提交和原始字节SHA-256 |
| [evidence/source-findings.json](evidence/source-findings.json) | 本轮历史原函数与N3-H控制流的合成反例结果 |
| [evidence/public-statistics.json](evidence/public-statistics.json) | G0公开八行评分复算；没有私有原稿重评 |
| [evidence/deliverable-sha256.json](evidence/deliverable-sha256.json) | 本目录交付文件的完整性清单（不含自身） |

为减少重复，没有另复制一份PRO-ARCHITECTURE或PRO-IMPLEMENTATION-STRATEGY；其内容完整纳入唯一任务书。原ChatGPT参考稿、Grok同步资料、四模型原型、冻结实验及历史研究文件均保留不变。

## 最终选择

沿用N3-H唯一规则/派发/交付底座，整合完整事实束、当前行动优先的人物情境、目标/承诺的规则后果、四层有来源记忆、默认不介入的导演、一次自由正文与唯一发布。三仓通过同一公共快照消费；映界与万象生没有第二份世界权威。

正文采用新plain-text-v2，只发布模型原始content，不再Q/F补句；关键答复/口令另有默认可见的产品责任。捕获后的结算与发布恢复进入通用worker，恢复器没有provider调用能力。新人物行为进入新dev rule profile的完整回合事务，不能在叙述或host guard里补造世界事件。

首版明确root、回合末有限NPC动作和玩家限定视角。可玩分支/回档、任意全知多视角、连续墙钟社会、无限长期文学稳定均不冒称已具备。文学目标是十维改善，实际采用仍需要独立新作品和预注册比较。

## 精确起点

| 用途 | 提交 |
|---|---|
| **后续实施基线 N3-H** | **`76994714fedaaea683fc3ee64c0cb87ad6293983`** |
| 本研究交付的父基线 | `84e9ade85748113081987a1c2fe2ac962eb15421` |
| 主仓R06选择移植源 | `a90425b8307d24268b758faaa0afde974026ad2e` |
| 映界R06源 | `573b36eff475e481f5ca0651cde6023ae1c6bb47` |
| 万象生R06源 | `2d61ba8b90693f45e4def8da0992bd78de5dd56e` |

研究交付分支：`docs/jx-narrative-omega-pro-final-20261206`，在主仓独立创建，只新增本目录。查看此目录的Git提交即取得精确交付版本；最终聊天交付提供实际回读的远端SHA及固定链接。实施分支必须从N3-H基线建立，不从这个文档分支误起工程。

## 可复跑的研究检查

在含相应历史Git对象的Nine-cloud checkout中，用Node24：

```bash
node docs/research/narrative-evolution/pro-final/evidence/reproduce-source-findings.mjs /path/to/Nine-cloud
node docs/research/narrative-evolution/pro-final/evidence/verify-public-statistics.mjs /path/to/Nine-cloud
```

两个脚本不改产品、仓库索引或数据库，不调用模型；部分克隆缺历史blob时Git可能取回对象。合成worker使用原类与repository桩，不是PostgreSQL端到端证明；租约与锁序风险保留为待真PG复现。运行结果不等于Omega已修复这些问题。

## 当前证据与授权边界

本轮新收费生成为零，未重启G0/G1/G1-H/G2，未接触留出题库，未上传密钥/私有作品。只提交独立研究分支，不创建PR、不合并main、不部署。已核查母本CI只在pull_request和main push触发；直接推本独立分支不触发该仓库定义的Actions，未声称检查了不可见外部webhook。

历史N1/N2和G0 H不是同条件排名；G0只有两场景两模型及一次转交ChatGPT评语，不是独立人类面板。新机制的文学效果、生产运行、两连接故障测试和三仓Omega集成均由后续任务书具体安排，不能用本轮文档或探针代替。
