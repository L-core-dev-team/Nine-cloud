# GLM-reliability 交付索引

本目录是 N3 最终硬化专项中“真实工程故障根因诊断”的独立交付。只读审查，未修改正式工程，未调用付费生成 API，未读取密钥或文学首稿正文。

## 文件

- `N3-真实故障根因诊断与修复方案.md`：主报告。包含真实证据、根因、现有架构有效部分、保留/修改/删除清单、目标架构、代码修改建议、验证方案、影响、未解决风险和文学验证建议。
- `Codex-实现清单.md`：可直接交给 Codex 的按序实现清单与验收条件。
- `repro/repro.mjs`：仓库外最小合成复现脚本。无密钥、无付费 API、无仓库写入。
- `repro/repro-results.json`：复现结果。关键签名：TLS 握手停滞 10.700–10.716 秒，`UND_ERR_CONNECT_TIMEOUT`；正式失败格 10.692 秒。
- `repro-results.json`：主报告运行时生成的同源结果副本。

## 最关键的三条结论

1. OpenAI 失败格是传输层失败，错误被 `dispatch.mjs` 吞掉；没有 `X-Client-Request-Id`、`x-request-id`、HTTP 状态、usage，无法对账。10.692 秒与 Node 22/undici 的 10 秒 connect timeout 高度吻合。
2. DeepSeek 拒稿是 `json_object` 不保证 schema：模型在 `prose` 外多返回了 `结算` 键；不是截断、不是适配器丢内容、不是 usage 问题。修复方向是按路由区分严格度，宽松模式只提取 `prose` 并丢弃额外键。
3. `inspectInterrupted` 把 `done` 当成功，正式失败格和协议拒稿格都被标成 `FINALIZED`。这是恢复语义的严重缺陷，必须改为按 `done.result` 和 `response.kind` 分类。

## 复现命令

```powershell
node <local-path>
```

脚本只使用本地 TCP/HTTP/TLS 监听器和合成数据，不访问 OpenAI/DeepSeek，不读取任何密钥。
