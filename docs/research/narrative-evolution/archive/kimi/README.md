# Kimi 文学架构专项交付

本目录只包含九霄 N3 文学架构的独立审查、修复设计、合成验证与 Codex 实施清单。

## 阅读顺序

1. [`N3-LITERATURE-REVIEW.md`](./N3-LITERATURE-REVIEW.md)：真实缺陷、根因、保留边界、架构与类型、影响、风险及新文学验证方案。
2. [`CODEX-IMPLEMENTATION.md`](./CODEX-IMPLEMENTATION.md)：按 A/B/C/D 阶段排列的可执行实现清单。
3. `evidence/current-synthetic.json`：当前实现面对全新合成场景时生成的真实作者请求与七项基线观察。
4. `evidence/validation-results.json`：19 项独立原型测试结果；文学质量标记为 `not-tested`。
5. `prototype/literary-architecture.mjs` 与 `prototype/run-tests.mjs`：无依赖、无模型调用的设计原型和测试。

## 复现

```powershell
node <local-path>
node <local-path>
```

基线脚本在仓库外临时转译当前 N3 源码，不写回工程；不需要 npm install，不调用任何生成 API。

## 隔离声明

未读取或分析正式 G1 文学首稿、盲评包、留出题、私有样本映射和真实拒稿正文；未读取、打印或转移 API 密钥及负责人私钥；未修改九霄工程、R3 UI、映界或 Genesis of Destiny。

所有测试均为合成结构与状态机验证。修复能否提升真实文学质量，必须按主报告建议用全新独立材料另行验证。
