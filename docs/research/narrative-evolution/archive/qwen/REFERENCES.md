# 外部研究来源索引（精确 URL，与工具返回一致）

| 来源 | URL | 支撑的结论 |
|---|---|---|
| DeepSeek 官方 · JSON Mode | https://api-docs.deepseek.com/guides/json_mode | json_object 仅保证合法 JSON、不保证特定 schema；prompt 需含「json」与示例；偶发空 content（D7） |
| DeepSeek 官方 · 错误码 | https://api-docs.deepseek.com/quick_start/error_codes | 400/401/402/422/429/500/503 语义；错误分类依据（04§4） |
| OpenAI 官方 · Usage/Costs API Reference（Admin key 示例） | http://www.shturl.cc/e7089af97755d6438d098d39fda81402 | 组织级 usage/costs 端点示例使用 `OPENAI_ADMIN_KEY`；解释探针 403（D3/R3） |
| OpenAI 官方 · Usage/Costs 端点定义 | http://www.shturl.cc/49d513a1ca92c6e7621a552fb7e2eeb5 | /v1/organization/costs 与 usage 查询参数结构（对账路径 P1 设计） |
| OpenAI 官方工程 · Beyond rate limits（信用系统） | http://www.shturl.cc/14186ce1229037200003cac1ebbe9756 | 稳定幂等键 + 原子余额 + 批量对账 + 审计轨迹 + 可证明正确性（RC2 修复范式） |
| OpenAI 官方 · Production best practices | https://platform.openai.com/docs/guides/production-best-practices | 项目级预算/用量监控实践；核心推理 API 无幂等键机制 |
| Continuum · OpenAI server errors 指南（二手） | https://continuumcode.ai/guides/openai-server-errors/ | 核心 API 无 Idempotency-Key、SDK 默认重试 2 次、background:true + 响应 ID 轮询恢复（R2：background 语义待官方复核） |
| AWS Builders' Library · Timeouts, retries, backoff with jitter | https://aws.amazon.com/builders-library/timeouts-retries-and-backoff-with-jitter/?utm_source=chatgpt.com | 错误分类（可重试 vs 不可重试）、重试放大、抖动退避（04§3/§4 设计依据） |

注：shturl.cc 为搜索工具返回的原始链接（OpenAI 官方文档的跳转封装），按引用规则原样保留。background mode 的官方页面在本机抓取失败（网络/安全策略），相关机制在 08 风险 R2 中标记为待复核，未作为已验证事实使用。