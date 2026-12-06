# 九霄叙事研发谱系与 Omega / GPT-6 Pro 独立审查入口

状态：研究文档交接分支，非 Omega 实现、非生产采用。本分支从远端 main 684aced90726dc9366cb0f156629a992c5e756a4 建立，只提交研究资料。负责人要求 GPT-6 Pro 深度审查全部历史及三仓，独立撰写最终实施任务书，随后交 GPT-6.2 Astra 执行。这里的 ChatGPT 任务书为参考稿，不是最终裁决。

## 入口
- [GPT-6 Pro 最终任务书创作委托](PRO-INDEPENDENT-REVIEW.md)（优先阅读）
- [历代架构、实验、优势与缺陷](CROSS-GENERATION-ANALYSIS.md)
- [历史模块继承矩阵](MODULE-INHERITANCE-MATRIX.md)
- [ChatGPT 的 Omega 21 章参考任务书](OMEGA-CHATGPT-REFERENCE.md)
- [真实源码与材料可用性索引](EVIDENCE-INDEX.md)

## 三仓入口
- [Nine-cloud](https://github.com/L-core-dev-team/Nine-cloud)：主游戏及权威规则、文学系统。
- [Nine-cloud-Yingjie](https://github.com/L-core-dev-team/Nine-cloud-Yingjie)：映界研发。
- [Nine-cloud-Genesis-of-Destiny](https://github.com/L-core-dev-team/Nine-cloud-Genesis-of-Destiny)：命运玩法 R&D。

三个仓库均已通过 GitHub 元数据核验为公开仓库。Pro 须取得各自实际最新 ref，而不是把本分支的 main 基线当作 N3-H。已有历史分支无需复制整个源码。最新 N3（6ca42ab4）和 N3-H（76994714）在本次 GitHub commit 查询中返回 422，尚未取得远端源码。须由本机负责人/Codex 安全同步后才能完成全量代码级审查。L4e.1 的原件与 G0-DEV 的完整冻结证据亦未从本机取得；本目录相关统计按负责人转交报告标记。禁止上传私钥、API key、未授权私有正文、封存题库、未揭盲映射、个人资料及本机绝对路径。不得把缺失资料补造为历史事实。

本次不实施 Omega，不启动 API 实验，不合并 main、不创建 PR、不部署。Pro 的最终任务书与真正的架构融合候选必须另行版本化。