# 四模型加固研究索引

这些材料原来只在本机 `jx-n3-final-hardening` 的四个目录。本轮归档设计、缺陷分析和原型。不重做研究，不把临时 journal 和合成捕获 JSON 放进来。文中的本机绝对路径已换成 `<local-path>`。

它们是 N3-H 的输入，不是第二套已合并的运行时。最终落点以 [N3-N3H-SOURCE-MAPPING.md](N3-N3H-SOURCE-MAPPING.md) 的 H01–H08 为准。

## Kimi：文学系统

- [README](archive/kimi/README.md)
- [N3 文学审查](archive/kimi/N3-LITERATURE-REVIEW.md)
- [实现清单](archive/kimi/CODEX-IMPLEMENTATION.md)
- [结构原型](archive/kimi/prototype/literary-architecture.mjs) 与 [原型测试](archive/kimi/prototype/run-tests.mjs)

审查针对资源播报、台词前缀、被动人物、旧正文污染记忆和替玩家推进。N3-H 的 H06/H07 指向 `brief.ts`、`draft.ts` 和 `watch-rule.ts`。未归档 `evidence/current-synthetic.json` 和编译副本，因为现行源码已在 `76994714`，合成捕获另有隔离风险。

## Qwen：执行与成本

- [README](archive/qwen/README.md) 与 [参考](archive/qwen/REFERENCES.md)
- [01 缺陷](archive/qwen/01-缺陷与证据.md) 至 [10 实现清单](archive/qwen/10-Codex实现清单.md)
- [类型草案](archive/qwen/05-类型与接口.ts)
- [隔离事故记录](archive/qwen/ISOLATION-INCIDENT.md)
- `archive/qwen/verify/` 下的复现脚本

H03/H04 使用了未知费用只追加、以及按配对而不是先集中派发的方向。`verify/tmp` 没有上传。隔离事故记录说明捕获字段曾经混入正文。本轮提取统计时只保留短字段和数字，不复制私有 JSON。

## GLM：运行可靠性

- [README](archive/glm/README.md)
- [根因与修复方案](archive/glm/N3-真实故障根因诊断与修复方案.md)
- [实现清单](archive/glm/Codex-实现清单.md)
- [复现说明](archive/glm/repro/README.md) 与 [repro.mjs](archive/glm/repro/repro.mjs)

H01/H02 采纳了传输生命周期和 `finishOne` 恢复语义。方案自己写明原 G1 的 OpenAI 断点证据不足，回环复现不能升格成已经证明的线上根因。这个限制保持原样。

## DeepSeek：生成协议

- [审查报告](archive/deepseek/审查报告.md)
- [实现清单](archive/deepseek/codex-implementation-checklist.md)
- [建议契约](archive/deepseek/proposed-contract.ts)
- [解析链复现](archive/deepseek/synthetic-repro/parse-chain-repro.mjs)

H05 把直接正文协议放进 `provider-wire.ts` 和 `draft.ts`。建议契约是研究草案。N3-H 的实际类型以 `n3/types.ts` 和 `packages/contracts/src/narrative-n3.ts` 为准，草案里多出来的名字不能当成已经上树。

## 阅读顺序

先读四份 README 和 N3-H `hardened.md` 的对照表，再在需要时进入长文。不要从四份清单各实现一遍。N3-H 已经是合并后的代码事实。
