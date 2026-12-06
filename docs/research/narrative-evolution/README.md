# 九霄叙事研发谱系与 Omega / GPT-6 Pro 独立审查入口

状态：研究文档交接分支，非 Omega 实现、非生产采用。负责人要求 GPT-6 Pro 深度审查全部历史及三仓，独立撰写最终实施任务书，随后交 GPT-6.2 Astra 执行。这里的 ChatGPT 任务书为参考稿，不是最终裁决。

2026-12-06 起，N3、N3-H 与 L4e 的原始提交已在主仓独立分支可查。先读 [准入裁决](PRO-READINESS.md) 和 [同步报告](LOCAL-ASSET-SYNC-REPORT.md)。编制本目录初稿时，这三枚提交在 GitHub 上返回 422；该历史状态保留在证据索引原表，当前以远端实查 SHA 为准。

## 入口

- [GPT-6 Pro 最终任务书创作委托](PRO-INDEPENDENT-REVIEW.md)（优先阅读）
- [是否可以开始全历史研究](PRO-READINESS.md)
- [历代架构入口](STAGE-ARCHITECTURE-INDEX.md)
- [可点击的源码与提交索引](HISTORICAL-CODE-INDEX.md)
- [历代架构、实验、优势与缺陷](CROSS-GENERATION-ANALYSIS.md)
- [历史模块继承矩阵](MODULE-INHERITANCE-MATRIX.md)
- [ChatGPT 的 Omega 21 章参考任务书](OMEGA-CHATGPT-REFERENCE.md)
- [真实源码与材料可用性索引](EVIDENCE-INDEX.md)
- [N3 / N3-H 源码映射](N3-N3H-SOURCE-MAPPING.md)
- [L4e.1 先导统计](L4E1-PILOT-SUMMARY.md)
- [N3-H G0-DEV 研究入口](N3H-G0-DEV-SUMMARY.md)
- [四模型加固索引](FOUR-MODEL-HARDENING-INDEX.md)
- [三仓接口](CROSS-REPOSITORY-INTERFACES.md)

## 三仓入口

- [Nine-cloud](https://github.com/L-core-dev-team/Nine-cloud)：主游戏及权威规则、文学系统。本轮同步的文学源码在此。
- [Nine-cloud-Yingjie](https://github.com/L-core-dev-team/Nine-cloud-Yingjie)：映界研发。本轮未改其业务代码。
- [Nine-cloud-Genesis-of-Destiny](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny)：命运玩法 R&D。本轮未改其业务代码。

三个仓库均已通过 GitHub 元数据核验为公开仓库。Pro 须取得各自实际最新 ref。主仓 `main` 仍是 `684aced90726dc9366cb0f156629a992c5e756a4`，不能把它当作 N3-H。N3-H 的阅读入口是 [`narrative/jx-narrative-n3-hardened`](https://github.com/L-core-dev-team/Nine-cloud/tree/narrative/jx-narrative-n3-hardened) @ `76994714fedaaea683fc3ee64c0cb87ad6293983`。

已有 L3 至 L4d 历史分支无需复制整仓。L4e.1 与 G0-DEV 公开的是源码、协议、揭盲统计和冻结裁决。完整正文、封存 explore、签名、私有 JSON 与数据库不在本分支。禁止上传私钥、API key、未授权私有正文、封存题库、未揭盲映射、个人资料及本机绝对路径。不得把缺失资料补造为历史事实。

本次不实施 Omega，不启动 API 实验，不合并 main、不创建 PR、不部署。Pro 的最终任务书与真正的架构融合候选必须另行版本化。
