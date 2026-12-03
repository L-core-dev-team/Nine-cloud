# R05 候选身份与交付边界

状态：`NON_PRODUCTION_ENGINEERING_CANDIDATE`。授权来源：`project-transcendence-round-05-user-authorization`。作者历史批准、生产与 host-preview 批准不继承。本页不批准合入或部署。

## 固定产品代码检查点

| 对象 | 本地实际测试提交 | 远端同树提交 | Git tree |
| --- | --- | --- | --- |
| 主仓产品代码 | `dff8d3213b6e84c29554e650b4ee480e58194d46` | `c15efb5d453b16099bb77adfdf7f2d126bbeff42` | `db3068eb577a5d13dc088c94ab938725f1169857` |
| Genesis 最终模块与 CI | `8a3a9160e53a548a97e101109bbedb439c2834e0` | `45d717be5d5be035d68f8518fd4f57bcc87aad3d` | `60a34e4abb4ef8d2fcf9604a7e18f4aa0a5e7b92` |
| Yingjie 最终模块与 CI | `20b9c56286e016322bfdad38c4ea42233495d7f9` | `e22798b91d603a22badb00be9ea0d47c3e932d33` | `10a52355efd42c68aa50da8a485a091c5a84fe40` |

远端通过 Git 数据对象创建，提交元数据不同，所以 commit SHA 不同；逐树校验相等。不能声称本地曾执行远端 commit SHA。主仓随后提交独立证据、报告、交接、扫描配置及显式 R05 T1 验收入口适配，其 HEAD/tree 将不同于代码检查点；产品源码由下列身份约束。最终交付后以 PR155 实际 head、同树记录和 CI 查询补充该区别，不制造自包含文件引用自身提交摘要的循环。

## 实际源码摘要

- 主仓 scope：`transcendence-r05-unified-runtime`。
- 主仓源码：`sha256:96f66e4872492f205b164d2a28b4c17a0a9ad629fd8419eb26dcc025b2f165c1`。
- 主仓语义：`sha256:db80f7e3aac487ff8bfae601689d4023f91f22a60894a6a92611799db26792c9`。
- Genesis `packages/runtime-r05/index.mjs`：`42b686532917aad6a96a22ed654984cf2e237cdde044ab09f883d021cd6fc3a9`。
- Yingjie 同路径：`921c5d44f4fe51bd3ec5d1a6b741b7028d99361865aa29fec72fda9c9b29b204`。

主仓 identity checker 实测 10 项通过：63 个 raw 源文件、35 个既有 AST 项与 14 个冻结文件。历史 bundle/plugin pin 对当前源码不相等是预期事实；没有修改旧归一化算法冒充历史签名。独立固定套件另检查 540 个 API/core 源码、编译产物及依赖声明前后不变；两项证据范围不同。

公共体验和视觉仍使用已存在的候选世界身份：rule `prologue-v1.2-transcendence-r02-candidate`；Canon `prologue-canon-v1.1-candidate`；artifact `sha256:04ace8867f5c52e70529a6c0f9a6eaaf647e8ab33dbcc095bd7c83e1f0b88395`。没有新增世界语义版本或改写旧 receipt。

## 分支与审查关系

- 主仓 `transcendence/r05-unified-runtime` → base `transcendence/r04-visual-evidence@69b541b66ec24f2b4b36f251f24586e0cab10e47`，Draft PR155。
- Genesis `transcendence/r05-public-opportunities` → base `transcendence/r01-observation-equivalence@375e1b1e6ac4f71a3ee966f4060702bd29c69e6e`，Draft PR3。
- Yingjie `transcendence/r05-unified-consumer` → base `transcendence/r04-authoritative-visual@83cdeb196ea500dff5463c00b5ff45f3d6309789`，Draft PR6。

三个 PR 均不以 main 为本轮差异基线。不要合并整段未审研发史，不覆盖其它分支。R03/R04 旧运行 pin、证据及入口保留；旧主运行 `79dedeeac185d84abdf39c21a492ed048fbd87fd` 只作明确的基线对象。

## 验收入口的版本区别

CI47035702181 在远端 `1de7660f9a8aa27ababd9feecbc095cefd06e4dd` 真实失败：旧 R03 T1 boundary 前置身份检查与正确的 R05 宿主不符。后续新增 `r05-boundary` 和严格的新 flag，仅改变测试/CI 入口；产品 scope/source/semantic pin 不变。R03 模式仍要求 R03 常量，历史正向 browser 不被放行。复现这项修复应使用 PR155 后续修复提交，固定产品检查点 c15 中尚无新模式。

## 运行与批准范围

实际新 UI 需要 `VITE_R05_EXPERIENCE=true`；主 API 需要两个明确的已审 provider roots。生产环境配置 R05 provider 会拒绝。默认旧消费路径没有被悄悄换成候选。T1 测试仅在 owned disposable fixture 安装 pending schema，没有执行生产迁移。

本地完整 build 时尚未提交代码，manifest 明确记录旧 base 与 dirty 状态；本轮不将该产物叫作 clean release。远端 CI 可在其确切 head 提供独立干净检出与构建证据；状态必须实际查询，不借用其它 head。正式站构建 SHA 仍 `UNKNOWN`，没有部署。
