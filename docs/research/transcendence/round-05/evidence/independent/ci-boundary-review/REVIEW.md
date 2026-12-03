# R05 CI 身份边界修复：独立复核

**结果：4 组独立检查通过；实际执行了普通访客/行动/正文正控及 3 次真实 API 拒绝。** 本代理未修改产品、批准或 CI 实现。主机仍使用工程候选 `transcendence-r05-unified-runtime`，源码身份为 `sha256:96f66e4872492f205b164d2a28b4c17a0a9ad629fd8419eb26dcc025b2f165c1`。

原远端失败发生于 `beforeInstall`：R03 模式拿 R05 主机与 R03 身份逐字段比较，在创建访客前退出。它不能作为后续拒绝检查通过的证据，也不能由前一个 13 项协议组件测试的成功替代。新模式显式选择 R05 身份；显式 R03 模式仍选择 R03 身份，没有自动接受任一版本。

## 实际方法和结果

使用后端提供的 owned PostgreSQL 夹具，并只在该夹具调用真实 CLI 时追加一个独立 `--import` 观察器。观察器原样透传真实 `child_process.spawn` 的参数和返回值，只记录 API 子进程的非敏感配置、实际退出码及错误代码；不伪造主机、回执、数据库或诊断。

| 独立检查组 | 实际结果 |
| --- | --- |
| 显式 R05 模式与真实主机 | PostgreSQL 17.12 上创建访客、创建存档、执行合法行动并读取保留正文；随后 3 次拒绝通过 |
| 显式 R03 模式对当前 R05 主机 | 真实启动 R05 主机后，在 `beforeInstall` 严格身份校验处失败，未产生 R03/R05 的通过文件；该预期拒绝作为负控通过 |
| 真实 CLI 开关与环境检查 | R03+R05、browser+R05、browser+R03 三种冲突均拒绝；两个边界的 production 标志均拒绝；新开关误拼 `TRUE` 明确失败，不静默跑协议组件 |
| 真实 helper 参数检查 | 未知模式以及 R03/R05 两种跨源码树参数均在创建资源前拒绝 |

第一组的旁观记录显示 **4 次实际 API 启动**：普通工程主机完成正控；后三个进程均实际退出 1，诊断依次为 `NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED`、同一诊断、`PREVIEW_RULE_SEMANTIC_MISMATCH`。第三次拒绝实际带 `preview-1`，因此没有把历史 host approval 当成本轮授权。

拒绝前后五类记录数量均为：1 个存档、1 个回执、1 个事件、0 个 ownership、0 个 generation。两次拥有的 PostgreSQL 临时集群实际删除。第二组原夹具的 `FAIL / exit 1` 原样保留，独立审查仅将其**正确拒绝错配身份**判为负控通过，没有改写原失败文件。

`review.json` 保存四组断言、命令、前后源码哈希和限制；两个子目录保存实际夹具结果、日志与 `host-observation.json`。R05 子目录另外保存正常执行至全部拒绝完成后才生成的边界文件。

原始 PostgreSQL/断言日志含尾部空白，首批归档的 `git diff --check` 如实报告了这些格式问题。最终每份 `run.raw.json` 保存日志原始字节的 base64、字节数及 SHA-256，已逐字节解码核对；`run.log` 是只去掉行末空白并加说明的可读副本。实际执行结果、错误与时间均未改动，也没有通过删除原日志来掩盖失败。

## 固定身份与复现

实际执行时 HEAD 为 `49e6d42ebb46f99ca69b2d339f096b59ec47a299`，使用未提交但已停止修改的修复字节，前后哈希一致。后续 `commit-binding.json` 已逐文件核实：两个修复脚本、CI workflow 与 owned 夹具的实际字节，全部等于实现提交 `117e200ec81fc8fa2519a9dfca890a10d630491d`（tree `58a5b6939cc4d88d564fc6d1da6d587653756c4a`）。这是执行后按相同字节绑定提交，没有冒称在后续提交上再次运行。

在已安装锁定依赖并构建 API 的主仓 checkout 中运行下列命令；四个参数路径均应替换成自己的绝对路径，输出目录必须尚不存在。wrapper 会从同目录加载观察器，并从 checkout 读取已有 owned 夹具，再生成本次旁观版本。

```sh
NODE_ENV=test node /absolute/evidence/ci-boundary-review.mjs \
  /absolute/main-checkout \
  /absolute/new-output-directory \
  /absolute/postgresql-17/bin
```

首次编排脚本存在一个语法错误，Node 在启动任何夹具前退出 1；`ci-boundary-setup-failed.json` 与修复前脚本保留该事实，执行案例为 0，不计通过。修正这一独立脚本缺失的括号后，才产生本次 4 组结果。

## 限制

本次没有运行历史 preview 的正向浏览器流程，状态仍为 `NOT_RUN_ON_R05`；也没有重新验证旧 R03 主机上的正向兼容。无开关时的 13 项协议组件路径保持原语义，但本次没有重复运行或计入边界通过。没有生产操作、收费模型调用或新增批准。这四组检查与原 17 项跨仓 PG/HTTP 独立验收分别记录。
