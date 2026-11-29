# 九霄 JX-NARRATIVE V2

状态：LIVE_COMPLETE_UNREVIEWED / 待独立盲评。独立文学专项，默认关闭，不是生产默认配置，不是 Canon。L3b 真实 A/B 已完成：正式 72/72 次、扩展 222 次，合计 294 次 / ¥0.4893，全部 `deepseek-flash`；正文私有，仓库只存计数、费用与哈希。结果与局限见 [L3B-LIVE-REPORT](L3B-LIVE-REPORT.md)；采用与否等 L3c 独立盲评，本轮不宣称。原 `frozen-holdout.json` 与旧账本已降级为非采信演练材料。

## 先读什么

- **直接读文学正文**：[《潮信不来》精修版](reading-draft-v2.md)（原版 [reading-draft.md](reading-draft.md) 保留）；新增 [《海市》](original-calibration-v2.md)。
- **看 L2/L3a 结论**：[L2-L3A-REPORT](L2-L3A-REPORT.md)；Kimi 阶段结论见 [CONCLUSION](CONCLUSION.md)。
- **看独立审稿**：[首轮记录](l2-independent-review.md)、[与作者自评对照](l2-comparison.md)。
- **读完整文学体系**：[九霄文学艺术规范 V2](literary-manual-v2.md)。
- **恢复工程现场**：[WORKLINE](WORKLINE.md) 与 [技术契约](technical-contract.md)。

## 文档地图

| 文件 | 用途 |
|---|---|
| `research-synthesis.md` | 外部文学、影视、互动叙事研究及实际转译 |
| `generation-audit.md` | 玩家行动到正文的真实入口、权限与三类复现退化 |
| `literary-manual-v2.md` | 给作者与编辑的完整文学手册 |
| `runtime-guidance.md` | 给执笔模型的精简指导与场景选择 |
| `original-calibration.md` | 师徒、天劫等原创范例、用途分类和反例 |
| `original-calibration-v2.md` | L2 新增《海市》与"形容词冒充奇观"反例 |
| `reading-draft.md` | Kimi 原版八场阅读稿（未改） |
| `reading-draft-v2.md` | L2 精修版八场阅读稿，附十四项修订清单 |
| `author-review.md` | 作者模型初评及非独立性限制 |
| `l2-independent-review.md` | GLM 独立首轮审稿（读自评前固定） |
| `l2-comparison.md` | 独立审稿与作者自评的对照 |
| `technical-contract.md` | 开关、输入输出、成本、回滚、L3a 运行器契约、#119/#122/#127 关系 |
| `evaluation-v2.md` | 离线 oracle、轨迹与盲读协议、预设采用线 |
| `evidence/` | 实际测试、退化探针、token、冻结账本 |

## 代码入口

- `apps/api/src/narrative-literary/guide.ts`：V2 核心和场景指导。
- `apps/api/src/narrative-literary/adapter.ts`：默认关闭的现有供应商适配器。
- `apps/api/src/narrative-literary/continuity.ts`：未接入存储的长局投影候选。
- `apps/api/src/services/provider-narrative.ts`：现有加载器的最小接入。
- `scripts/experiments/jx-literary-v2/`：冻结题面、离线报告、退化探针、真实实验运行器及其负例自测（`live-runner.selftest.mjs`，不触网）。

## 开关

```text
NARRATIVE_LITERARY_PROFILE=jx-v2   # 显式实验
NARRATIVE_LITERARY_PROFILE=off     # 原行为
未设置                              # 原行为
```

只有 story 角色受候选影响。回滚是取消变量或设为 off，无数据库迁移。

## 接任后的最短路径

1. 重新核验 `origin/main`、#127 和本分支，不以本文件的旧 SHA 代替最新状态。
2. 先跑 `evidence/test-results.md` 中的聚焦命令，确认当前 RoleInput 与 R1 装配没有改变。
3. 读 `generation-audit.md`，区分文学指导、历史输入和后处理问题，不用加提示词解决所有缺陷。
4. 若接 R1：先实现授权旧代价查询，再决定其是否作为独立实验组；同时处理 D3 的归属后处理。
5. 若做真实实验：先取得模型、版本、预算、费用和官方授权，另备未公开题线；不得把本目录公开范例当盲测答案。
6. 达预设采用线也只进入下一轮真实试玩，不自动合并或改生产默认。

根目录 AGENTS 保持原样。本目录是文学专项自己的权威入口。
