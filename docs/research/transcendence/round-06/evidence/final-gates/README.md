# R06 最终门禁原始结果归档

**本目录只归档 root 已执行的结果，没有重新运行测试、重新构建或修改产品。** [verification.json](verification.json) 区分原日志直接记录、执行者交接信息和未记录事项；[manifest.json](manifest.json) 保存原始字节与 gzip 文件的 SHA、字节数及无损解压核对。

## 最终 workspace 门禁

| 门禁 | 实际结果 | 原始证据 |
|---|---|---|
| 配置中的 workspace typecheck | PASS | [final-typecheck.log.gz](workspace/final-typecheck.log.gz) |
| 配置中的 workspace build | PASS，保留 Vite 大 chunk 警告 | [final-build.log.gz](workspace/final-build.log.gz) |
| 七个包的 Vitest 汇总 | **1,155 PASS / 0 FAIL / 126 SKIP** | [final-unit.log.gz](workspace/final-unit.log.gz) |

Vitest 的分包结果为 contracts 19、world 37、content 27、scene 5、domain 142、web 359、API 566 PASS；126 SKIP 均出现在 API 汇总。日志另外记录 28/28 core regressions、54/54 旧检查和 12 项 Node 数据库 guard；它们没有重复加进 1,155 的 Vitest 合计。命令本身排除 `scene-studio` 和 `scene-gate`，不宣称排除项已检测。

最终执行点为 `6e54e289c234dfb9697c9680c5c8a1f54d0b8808`。三份原始 build manifest 明确记录这个提交，且均为 **`sourceTree:"dirty"`、`dirtyPathCount:45`**，不能写成全树干净。root 当时注明这些是未跟踪的 baseline/independent 证据；构建清单本身不包含逐条路径，归档不事后补造那份名单。typecheck/unit stdout 未内嵌 HEAD，其同提交执行绑定来自 root 执行记录；这些纯日志没有单独持久化外层 exit code，也不补填数值。

原始 [web](workspace/web-build-manifest.json)、[API](workspace/api-build-manifest.json)、[schema](workspace/schema-build-manifest.json) 构建清单保持原样。Vite 的 production build 字样表示构建模式，不表示部署；其中默认 Canon 元数据也不能替代 R06 实际运行 tuple。产品 source 身份仍为 `sha256:176ca9853a38ce5e76a8fa8edab26fc4e75389f62d0cd24f0b64fee68956f5d1`。

## 真实 PostgreSQL：失败与修正都保留

| 执行 | 结果 | 可直接观察的身份 |
|---|---|---|
| [first](postgres-first/host-result.json) | **66 PASS / 2 FAIL**，17 文件 | 原 host result 未保存 Git HEAD，不推测补填 |
| [fixed](postgres-fixed/host-result.json) | **68 PASS / 0 FAIL**，17 文件 | `2d2426416598a327ad72aa811adbc0ff0a8cfeab`；Node 24.22.3、PostgreSQL 17.12 |

首遍两个失败均在本轮新验收准备过程中，不能记作旧产品 baseline 反例：

1. 用 `JSON.stringify` 比较 JSONB 往返前后的键顺序。日志实际显示值相同而键序不同。修正提交 `2d2426416598a327ad72aa811adbc0ff0a8cfeab` 同时采用 canonical 值比较和数据库 `result::text` 前后逐字比较，没有放弃旧回执不可变要求。
2. 期望新措辞「后来已有更新的见证」，实际编译输出仍为「后来获知情况已经改变」。root 当时定位为只重建 API 而留下旧 domain/dist，之后全 workspace fresh build。首遍未保存完整 dist manifest，所以这里明确把旧 dist 原因归于原执行者定位，不伪造首次编译输入哈希。

fixed 的运行输入摘要前后都为 `4b2b321403ec698fdbfc928f59a79acc21e2ae9fca6aa70da32c288c870be948`。两次原始 integration、PostgreSQL、initdb、迁移、guard 和外层 runner 日志全部保留；ANSI、原错误及合成账号记录没有改写。

**126 项 unit SKIP 仍为 SKIP。** 独立执行的 68 项官方 PG 集合不能据此被说成覆盖了所有跳过项；publication 专项和其他独立实验也不能重复相加来替换这个事实。

## 首次 unit 失败与 identity fresh

[首次 unit 原日志](workspace/first-unit.log.gz) 为 **1,150 PASS / 1 FAIL / 126 SKIP**。失败在旧 author bundle 的诊断测试：其历史重建只扣除 R05 新增 contracts 导出，还没有扣除 R06 新增的 domain memory-evidence 导出。后续测试只识别并扣除这两处精确增量，再与原 author bundle 比对；没有更新旧作者批准摘要或放宽产品加载器。修正信息与完整失败测试名见 verification；首遍 unit stdout 没有精确 HEAD，未补写。

[identity fresh 原结果](identity-fresh/identity-result.json.gz) 为 **18 项 PASS**，包含 344 个 raw-bound 文件、17 个实际编译产物摘要、真实加载器及受控篡改拒绝检查。它确认新工程身份不继承历史作者批准，并保留冻结规则、旧身份和归一化实现原字节。结果用源码/产物摘要绑定，而非持久化 Git HEAD；该检查也早于最后一轮 workspace unit/build，不能混称为同一条命令。

读取压缩原件：`gzip -dc <路径>`。本目录没有把 root 的执行算作归档代理新增的独立审查，也不提供生产、外部模型、新图或真人体验结论。
