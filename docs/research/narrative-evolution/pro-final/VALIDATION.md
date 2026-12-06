# 本轮实际验证与剩余边界

日期：2026-12-06。以下均为研究交付验证，**不是Omega产品测试通过报告**。

## 实际执行

| 检查 | 实际结果 | 范围 |
|---|---|---|
| 原函数合成反例脚本 | Node v24.22.3，退出码0；交付前重跑，输出与保存JSON逐字一致 | 历史memory三问题、offstage截断、payment误推；H引语/预算/worker恢复三个案例 |
| 公开G0复算脚本 | 退出码0；重跑输出逐字一致，8行/10维均值与四对差核对 | 仅公开冻结评分表，不是重新评价私有原稿 |
| 冻结G0完整性 | SHA-256为`f93f42bda6f0f4e870b98045a876ed06b4f8350098284cd816d5ca67dd173d04` | 本轮保留历史文档不变 |
| 研究祖先与三仓基线 | 20个固定commit对象可定位；c8a2e7e为84e9ade祖先；H/R06 merge-base为684aced | 是来源绑定，不是产品通过证据 |
| 核心定位与原始源码哈希 | 93个固定源文件的字节长度/SHA-256核对 | 阅读深度另见历史清单与研究综合 |
| 独立红队 | 三个研究辅助方向审读；主代理亲自采纳修订 | 不是外部人类盲评或正式安全认证 |
| 本目录结构、链接、章节、完整性 | 由`evidence/verify-delivery.py`检查；其终端结果随实际交付记录 | 不运行文学生成/数据库/产品套件 |
| 研究分支CI定义 | 母本只有pull_request与main push触发；本分支直接push不触发所见Actions | 未检查不可见外部webhook；不创建PR |

TypeScript探针使用Node的`stripTypeScriptTypes`，运行产生实验特性警告，退出码仍为0。原draft所依赖的label/knowledge/hash助手以受限stub替换，输入无knowledge/resources；worker使用原类与按真实查询条件建模的repository桩。源码指纹和这些限制都写在[结果](evidence/source-findings.json)中，不能称真实PostgreSQL或供应商故障复演。

## 可复跑命令

以下路径相对本研究分支，Git参数替换为实际clone；不会修改产品文件或Git索引。部分clone缺blob时Git可能联网取对象。

```bash
node docs/research/narrative-evolution/pro-final/evidence/reproduce-source-findings.mjs /path/to/Nine-cloud
node docs/research/narrative-evolution/pro-final/evidence/verify-public-statistics.mjs /path/to/Nine-cloud
python docs/research/narrative-evolution/pro-final/evidence/verify-delivery.py /path/to/Nine-cloud /path/to/Nine-cloud-Yingjie /path/to/Nine-cloud-Genesis-of-Destiny
```

## 未执行与不能由本轮证明的事项

- 没有实施Omega产品修改，因此没有运行“新Omega”编译、浏览器全链或数据库迁移验收。
- 没有真实PostgreSQL双连接lease/死锁复现；相应两项仍为源码风险推断，后续测试已具体指定。
- 没有新增付费生成、评审API或文学大实验；旧G0未重跑，未来预算只是提案。
- 没有重新读取/公开私有原稿或封存题库，没有独立人类重评。
- 没有确认十维全面提升、零事实风险、生产成熟、完整三仓Omega整合或可玩分支回档。
- 没有创建PR、合并main或部署。工程基线、研究母本和新研究交付分支用途明确分开。

## 最终交付完整性

`evidence/deliverable-sha256.json`覆盖本目录所有交付文件（不含清单自身）。它证明收到的文件与本轮交付一致，不证明设计已实施。具体远端commit及回读结果由最终交付回复给出；Git本身保存本目录的完整内容身份，避免文件内自引用未来commit哈希。
