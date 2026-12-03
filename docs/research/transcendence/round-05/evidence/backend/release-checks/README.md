# R05 固定增量与现有产物 release checks

**原规则下主仓 secret gate 为 FAIL，11 个命中均已逐条确认是合成公开回执的 `idempotencyKey` UUIDv4；该人工分类没有把机器 FAIL 改写为 PASS。** 两个 provider 增量扫描为 PASS。guards、依赖许可证策略和现有 web 产物扫描均实际通过。

本轮检查读取现有构建与固定提交，未安装工具、启动 Docker、部署或改变扫描规则。Git 扫描不覆盖本目录提交以及后续文档；最终远端提交树由父代理另行执行增量扫描。

## 实际结果

| 检查 | 结果 | 范围 |
|---|---|---|
| `pnpm test:guards` | PASS | 22 项，0 FAIL / 0 SKIP |
| `pnpm license:check` | PASS | 124 package entries；沿用 7 个已有逐项审查记录；许可证策略未修改 |
| `pnpm scan:artifacts` | PASS | 592 文件、40,725,776 bytes，0 findings；出现 2 个既有 allowlist 值 |
| 主仓 gitleaks | **FAIL / 11 findings** | 下表固定 3 个提交增量；保留原规则结果 |
| 万象生 gitleaks | PASS / 0 findings | 下表固定 2 个提交增量 |
| 映界 gitleaks | PASS / 0 findings | 下表固定 2 个提交增量 |

| 仓库 | base | head |
|---|---|---|
| Nine-cloud | `69b541b66ec24f2b4b36f251f24586e0cab10e47` | `dff8d3213b6e84c29554e650b4ee480e58194d46` |
| Genesis | `375e1b1e6ac4f71a3ee966f4060702bd29c69e6e` | `8a3a9160e53a548a97e101109bbedb439c2834e0` |
| Yingjie | `83cdeb196ea500dff5463c00b5ff45f3d6309789` | `20b9c56286e016322bfdad38c4ea42233495d7f9` |

三组均实际检查 base 是 head 的祖先，直接扫描 `base..head`。已安装二进制为 gitleaks **8.30.1**，与主仓 CI 固定版本一致，二进制 SHA 记录在结果中。主仓配置从选定 head 原样读取；其既有例外只匹配特定 R02/R03 文件与整行语句，不覆盖本轮命中。provider 没有配置或 ignore 文件，使用该固定二进制的默认规则。没有添加 test/evidence 路径过滤、baseline ignore、rule 覆盖或忽略值。

## 11 个具体命中的审查

| 文件（相对于主仓） | 数量 |
|---|---:|
| `apps/web/src/test-fixtures/experience-r05/fixture-r1-unobserved-experience.json` | 2 |
| `apps/web/src/test-fixtures/experience-r05/fixture-r2-blocked-experience.json` | 3 |
| `apps/web/src/test-fixtures/experience-r05/fixture-r4-cleared-experience.json` | 5 |
| `docs/research/transcendence/round-05/evidence/backend/legacy-visual-second/turn.json` | 1 |

对每个 finding，从其实际报告的 commit 读取文件，验证命中整行是 `idempotencyKey` 字段，值符合 UUIDv4 格式，并解析 JSON 定位公开回执中的字段路径。`main-findings-review.json` 保留规则 ID、提交、文件、行号、字段路径和文件哈希，不保存匹配值或源代码片段。

这些 key 用于合成回合的幂等关联；同一公开回执会出现在 `game.latestReceipt` 和 `story.items` 中，重复字段导致多个 finding。现有回执恢复路由先验证 authenticated owner，再按 save/key 查询；该 key 不负责解析或认证账户。审查仅支持这 11 个具体公开关联标识的假阳性分类，不是没有其它秘密的证明，也不改变未修改扫描规则的 FAIL 结论。

所有 gitleaks 调用均使用 `--redact=100`、无 verbose 输出。归档 JSON 只保留脱敏元数据，不归档 native report 的 Match/Secret/作者信息。`run-gitleaks-range.py` 是本次实际执行的协调脚本；没有读取或输出宿主凭据环境变量。

## 构建身份与边界

现有 `apps/web/dist/build-manifest.json` 记录的是主仓起点 `69b541b...`、`sourceTree=dirty`、`dirtyPathCount=103`。检查没有擅自重写该构建身份。`source-before.json` 记录实际 592 个产物的路径、大小和 SHA；`artifact-after.json` 确认文件集合与字节在扫描期间未变化。因此该结果证明这些具体构建产物通过现有扫描，不声称它是 commit dff8d321 的 clean release 构建。

secret 扫描使用 Git 文本增量与默认 archive 处理，不声称读取了二进制图片的像素语义或压缩归档的全部语义。Docker/Caddy/API-container gate、release-target 重建、部署、全 Git 历史与未来文档扫描均 NOT_RUN；本次没有将这三个实际可运行本地 gate 标记为 NOT_RUN 来跳过。

## 复现

主仓从已安装、已构建的候选根目录运行：

```sh
pnpm test:guards
pnpm license:check
pnpm scan:artifacts
```

固定增量的脱敏复现使用本目录脚本，参数顺序为 name、仓库绝对路径、base、head、已存在的空输出目录、gitleaks 二进制绝对路径、配置路径或 `-`。主仓配置使用本目录固定的 `main-gitleaks.toml`；两个 provider 用 `-`。例如：

```sh
python run-gitleaks-range.py main /absolute/path/to/Nine-cloud 69b541b66ec24f2b4b36f251f24586e0cab10e47 dff8d3213b6e84c29554e650b4ee480e58194d46 /absolute/new-output /absolute/path/to/gitleaks /absolute/path/to/main-gitleaks.toml
```

该命令在原规则下应保留 11 个 findings 与非零退出；不要仅为了让报告显示绿色而改变范围或规则。日志原始输出如发生尾部空白规范化，原始完整字节保存在相邻 `.raw.gz`；完整文件哈希见 manifest。
