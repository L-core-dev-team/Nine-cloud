# 本机资产同步报告

日期：2026-12-06。执行范围是主仓文学研发资产。没有改 N3-H 文学机制，没有调用文学生成 API，没有合并 `main`，没有创建 PR，没有部署。

## 保护状态

同步前记录的相关工作树在推送后仍指向原提交，工作区没有新增未提交改动：

| 工作树 | 分支 | HEAD | 推送前脏文件 |
|---|---|---|---|
| `D:/九霄 WEB` | `codex/gameplay-dual-memory-loop-20261011` | `0ae18cc0606bc3da754b41013ad70acb0cad385a` | 原有未提交改动保留，本轮未纳入 |
| N3 | `narrative/jx-narrative-n3` | `6ca42ab46f62ef9acac20fef79aebf63bd0b256e` | 0 |
| N3-H | `narrative/jx-narrative-n3-hardened` | `76994714fedaaea683fc3ee64c0cb87ad6293983` | 0 |
| L4e | `narrative/jx-narrative-l4e` | `920d6d1d50d563fa4327cc8192690432841259b6` | 0 |

已在远端且与本机一致、因此没有重推的分支：`narrative/jx-literary-v2`、`narrative/jx-narrative-l4`、`narrative/jx-narrative-l4c`、`narrative/jx-narrative-l4c-gemini`、`narrative/jx-narrative-l4c-integration`、`narrative/jx-narrative-l4d`、`narrative/jx-original-reserve`。

磁盘：C 盘约 11 GB 可用，D 盘约 271 GB 可用。没有在 C 盘新建工作树，没有清理用户文件。

## 实际推送的原始历史

相对当时全部 `origin/*`，N3-H 只多 8 个提交。N3 与 L4e 是它的祖先，所以三个分支名指向同一条新历史上的三个点。原始提交原样推送，没有重写，没有脱敏重建提交。

| 顺序 | SHA | 说明 |
|---|---|---|
| 1 | `25717ffa9055e566ebe49f5d2ae0ae28427b187b` | L4e 离线候选与准入检查 |
| 2 | `2959e8cd91e20fbcd82ae0752a94ec13b3046df3` | L4e.1 先导准入 |
| 3 | `920d6d1d50d563fa4327cc8192690432841259b6` | L4e 分支头。公开信任根钉扎 |
| 4 | `b25171200ea985c77f2a4b1ff8574efe5f6134b5` | N3 内核 |
| 5 | `6ca42ab46f62ef9acac20fef79aebf63bd0b256e` | N3 分支头 |
| 6 | `1b5763b34c58ce8d9229e06c765dc68cc772fed7` | N3-H 宿主、编译与有界派发 |
| 7 | `3563a9d28d19c8ec45baf85839bdbe9cf9262ea8` | 工程提交。端口与 Docker 映射分离 |
| 8 | `76994714fedaaea683fc3ee64c0cb87ad6293983` | N3-H 分支头。G0 内部换汇绑定独立签名要求 |

父提交 `e2fa168ccdd39bae79c7e6b23200bdef18b24e29` 在推送前已在 GitHub。相对该父提交，树差异是 59 个新增文件和 6 个修改文件，约 6511 行。中间版本共检查 100 个新增或修改 blob，没有在后续提交里删除过文件。

远端分支：

- https://github.com/L-core-dev-team/Nine-cloud/tree/narrative/jx-narrative-l4e
- https://github.com/L-core-dev-team/Nine-cloud/tree/narrative/jx-narrative-n3
- https://github.com/L-core-dev-team/Nine-cloud/tree/narrative/jx-narrative-n3-hardened

## 安全扫描

扫描对象是这 8 个提交引入的全部 blob，包括中间版本。规则覆盖私钥块、云厂商访问密钥、GitHub token、供应商 key、JWT、Bearer、赋值型口令字段和数据库 URL。结果只保留类别、路径、长度和 SHA-256 指纹。

- 未发现私钥块、GitHub token、供应商 API key、JWT 或生产数据库主机。
- 5 处数据库 URL 都指向 `127.0.0.1` 上的本地测试库，归类为本地示例。公开运行说明里包含这条回环测试连接串。它不是生产凭据。本报告不重复连接串。
- 信任材料是 `ownerPinSha256` 和准入模板里的公钥钉扎字段，不是私钥。
- 两份 L4e JSON 是实验元数据、源码哈希和计数。没有正文。
- `explore` / `封存` / `holdout` 命中来自实验阶段名称和隔离规则，不是封存题库正文。
- 没有绝对本机路径，没有 LFS 对象，没有压缩包。

因此原始历史按原提交公开。不存在“安全归档 SHA”冒充原始 SHA 的情况。原始 SHA 与远端 SHA 相同。

## 自动化副作用

`76994714` 上的 `.github/workflows/ci.yml` 只在 `push` 到 `main` 和 `pull_request` 时运行。Pages 发布源是 `main`。本轮没有创建 PR，没有推 `main`。推送后重新列出 Actions，最新运行仍是此前已存在的 `transcendence/r06-consequence-integrity` pull request，没有出现这三个新分支的运行。

## 另行归档、没有放进原始历史的材料

四模型研究和 G0-DEV 冻结材料原来不在 Git 历史里。适合公开的设计文档、原型和冻结裁决进入本目录 `archive/`，共 32 个文件。纳入前替换了 39 处 Windows 绝对路径或用户目录。裁决正文按原字节复制，并用 SHA-256 对照。

没有上传：

- G0 审阅 ZIP。本机文件 SHA-256 为 `b218d4861c7cbe0f0c074dda4ed208405217b8dad6c830e6198737b7c0f2435d`，与既有保管记录一致。文件留在保管处。
- 实验数据库目录、签名、批准单、私有映射、journal、合成捕获 JSON。
- L4e.1 先导目录中的私有包、盐和未公开正文。
- L4e.2 explore 与确认性题库。本轮没有读取。
- Kimi 证据目录里的合成捕获和编译副本。现行源码以 N3-H 提交为准。

## 与 ChatGPT 初稿的关系

`c8a2e7e43701b7c1195d7ac7e9fffdd6b11c4ad3` 里的六份研究文档都保留。跨代分析和模块矩阵的结论没有改写。证据索引原表保留，文末追加本次实查。L4e.1 与 G0-DEV 的已标记统计与本地白名单复算一致，见两份摘要，不另立更正结论。
