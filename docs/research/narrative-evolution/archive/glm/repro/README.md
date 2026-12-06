# 仓库外最小复现

运行：

```powershell
node <local-path>
```

脚本只使用本地 TCP/HTTP/TLS 监听器和合成数据；不访问 OpenAI/DeepSeek，不读取任何密钥，不写入正式工程。

## 预期签名

- `tls_stall_90s_abort`：`UND_ERR_CONNECT_TIMEOUT`，约 10.7 秒；对应正式 OpenAI 失败格 10.692 秒。
- `request_sent_socket_reset`：`UND_ERR_SOCKET`/`other side closed`，毫秒级；对应“请求已发出但响应丢失”。
- `http_500`：返回 HTTP 500，证明有状态时不会表现为“无响应”。
- `protocol_extra_key`：`SCHEMA_INVALID`，对应 DeepSeek 额外 `结算` 键。
- `inspect_not_run`：`RESPONSE_RECOVERABLE`，证明恢复检查器会把本地 `NOT_RUN` 捕获误判为可恢复。
- `ledger_unknown_settlement`：`spentCny` 与 `unknownCny` 同时增加，证明未知费用被计入承诺总额。

结果写入 `repro-results.json`；临时目录 `_scratch` 在运行结束后清理。
