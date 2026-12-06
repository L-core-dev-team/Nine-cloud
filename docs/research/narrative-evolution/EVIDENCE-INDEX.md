# 证据及源码入口（2026-12-06）

## 远端已核验的精确提交
| 阶段 | ref / SHA | 入口 |
|---|---|---|
| L3 / 文学 V2 | narrative/jx-literary-v2 @ b0694be7b86cc83622f6b0f0a189d3f03b50ecea | [PR 129](https://github.com/L-core-dev-team/Nine-cloud/pull/129) |
| L4a/b.1 | narrative/jx-narrative-l4 @ e4e8c398d06d06ca45f2b7d05732308260a08af1 | [源码与文档](https://github.com/L-core-dev-team/Nine-cloud/tree/e4e8c398d06d06ca45f2b7d05732308260a08af1/docs/research/jx-narrative-l4) |
| L4c | narrative/jx-narrative-l4c @ 7e44e3f782609a356a1ebb53759a1131be21d17a | [文档及作品](https://github.com/L-core-dev-team/Nine-cloud/tree/7e44e3f782609a356a1ebb53759a1131be21d17a/docs/research/jx-narrative-l4c) |
| L4c integration | narrative/jx-narrative-l4c-integration @ 164b64800a6d97fbec44dd0bfc8dc0f1b4c500c2 | [提交](https://github.com/L-core-dev-team/Nine-cloud/commit/164b64800a6d97fbec44dd0bfc8dc0f1b4c500c2) |
| L4d/R2 | narrative/jx-narrative-l4d @ e2fa168ccdd39bae79c7e6b23200bdef18b24e29 | [PR 142](https://github.com/L-core-dev-team/Nine-cloud/pull/142) |
| R3 | 4b5c5e3cf477232e1e981f7e1e8899945caefcc7 | [提交](https://github.com/L-core-dev-team/Nine-cloud/commit/4b5c5e3cf477232e1e981f7e1e8899945caefcc7)；作者艺术验收拒绝，非 Omega 基线 |

## 已直接重开阅读的远端文档
- [L3D-EXTENDED-SYNTHESIS](https://github.com/L-core-dev-team/Nine-cloud/blob/b0694be7b86cc83622f6b0f0a189d3f03b50ecea/docs/research/jx-narrative-literary-v2/L3D-EXTENDED-SYNTHESIS.md)，blob d51038bd48849354052069956218a707e5e6121a。
- [L3D-L4-HANDOFF](https://github.com/L-core-dev-team/Nine-cloud/blob/b0694be7b86cc83622f6b0f0a189d3f03b50ecea/docs/research/jx-narrative-literary-v2/L3D-L4-HANDOFF.md)，blob eb607cdb1870aa51a01ed7d1630d53ffc219ec4b。
- [L4b.1 README](https://github.com/L-core-dev-team/Nine-cloud/blob/e4e8c398d06d06ca45f2b7d05732308260a08af1/docs/research/jx-narrative-l4/README.md)，blob d07097798b53b72cd17d85f750be0126f5dced37。
- [L4c README](https://github.com/L-core-dev-team/Nine-cloud/blob/7e44e3f782609a356a1ebb53759a1131be21d17a/docs/research/jx-narrative-l4c/README.md)，blob 2e393ec04baa7e9ae3ee4fc13429e45f7918fb35。
- [L4D7-R2-ROOT-CAUSE](https://github.com/L-core-dev-team/Nine-cloud/blob/e2fa168ccdd39bae79c7e6b23200bdef18b24e29/docs/research/jx-narrative-l4d/L4D7-R2-ROOT-CAUSE.md)，blob 950fa8a1dbc65ea5feb204d6275157ff1dab9a02。

## Pro 必须继续精读的真实入口
L3 分支下的 apps/api/src/narrative-literary/{guide,adapter,continuity}.ts、provider-narrative.ts、scripts/experiments/jx-literary-v2；研究目录中的 literary-manual-v2、runtime-guidance、technical-contract、L3D-UNBLIND-ADJUDICATION、L3D-FACT-REVIEW。以上路径来源于 L3d 交接公开索引，并非本轮逐文件源码审计。
L4 研究目录：L4A-ARCHITECTURE.md、L4B-IMPLEMENTATION.md、L4B1-VERIFICATION.md、L4C-HANDOFF.md；源码 apps/api/src/narrative-engine/；夹具 apps/api/scripts/narrative-engine/run-fixture.ts。
L4c 研究目录：L4C-LITERARY-METHODS.md、L4C-DIRECTOR.md、L4C-CHARACTERS.md、L4C-RESEARCH-NOTES.md、L4C-ENGINE-MAPPING.md、L4C-REPORT.md、works/。L4d 研究目录：L4D-AUDITOR-VALIDATION.md、L4D6-REVISION-RECORD.md、L4D7-R1-AUDITOR-CONTRACT.md、L4D7-R2-TECHNICAL-ROUTES.md、L4D7-R2-EXIT-PLAN.md、L4D7-R2-REVISION-RECORD.md。只读取获准开放材料，不读取 holdout。

## 缺失/需要本机同步的材料
| 材料 | 状态 |
|---|---|
| L4e.1 / N0 N1 N2 真实18格、源码、统计与评阅 | 负责人已提供摘要；原始材料需本机按 pilot 白名单提取，绝不读取 explore |
| N3 6ca42ab46f62ef9acac20fef79aebf63bd0b256e | GitHub 查询 422，不能声称远端可读 |
| N3-H 76994714fedaaea683fc3ee64c0cb87ad6293983 | GitHub 查询 422，不能声称远端可读 |
| 四模型加固专项 Kimi/Qwen/GLM/DeepSeek | 本机交付，报告与原型需脱敏后归档 |
| G0-DEV 最终比较报告 N3H-G0-DEV-FINAL-COMPARATIVE-VERDICT.md | 负责人已转交结论，原件及分析 JSON 需本机脱敏同步 |
| G0 外审 ZIP | SHA-256 b218d4861c7cbe0f0c074dda4ed208405217b8dad6c830e6198737b7c0f2435d，原件留保管者 |
| 本机 N3/N3-H 所有代码及历史差异 | 仅从精确 SHA 建立独立远端研究分支，先进行全可达历史泄密及副作用检查；不能直接推送未知敏感历史 |

Pro 如不能取得必要原件，不得用摘要替代源码核验；可以先给条件性研究结论、待核验清单和最终任务书中的接任步骤。不要要求上传整个私人实验目录。


## 2026-12-06 同步更正

上一节“缺失/需要本机同步的材料”是 `c8a2e7e` 编制时的状态。当时对下列 SHA 的 GitHub commit 查询返回 422，那个记录仍然有效。2026-12-06 推送之后，同一 SHA 已能在远端读到。不要把编制时的 422 继续当成当前阻塞。

| 材料 | 2026-12-06 实查 |
|---|---|
| L4e / N0 / N1 / N2 源码 | [`narrative/jx-narrative-l4e`](https://github.com/L-core-dev-team/Nine-cloud/tree/narrative/jx-narrative-l4e) @ `920d6d1d50d563fa4327cc8192690432841259b6` |
| N3 | [`narrative/jx-narrative-n3`](https://github.com/L-core-dev-team/Nine-cloud/tree/narrative/jx-narrative-n3) @ `6ca42ab46f62ef9acac20fef79aebf63bd0b256e` |
| N3-H 工程提交 | `3563a9d28d19c8ec45baf85839bdbe9cf9262ea8`，是 N3-H 头的父提交 |
| N3-H 最终头 | [`narrative/jx-narrative-n3-hardened`](https://github.com/L-core-dev-team/Nine-cloud/tree/narrative/jx-narrative-n3-hardened) @ `76994714fedaaea683fc3ee64c0cb87ad6293983` |
| 四模型设计与原型 | [FOUR-MODEL-HARDENING-INDEX.md](FOUR-MODEL-HARDENING-INDEX.md) |
| G0-DEV 冻结裁决 | [N3H-G0-DEV-SUMMARY.md](N3H-G0-DEV-SUMMARY.md)，原文 SHA-256 `f93f42bda6f0f4e870b98045a876ed06b4f8350098284cd816d5ca67dd173d04` |
| G0 外审 ZIP | 仍只在保管处。SHA-256 `b218d4861c7cbe0f0c074dda4ed208405217b8dad6c830e6198737b7c0f2435d` |
| L4e.1 揭盲统计 | [L4E1-PILOT-SUMMARY.md](L4E1-PILOT-SUMMARY.md)。完整正文和私有包未上传 |
| 操作与扫描记录 | [LOCAL-ASSET-SYNC-REPORT.md](LOCAL-ASSET-SYNC-REPORT.md) |

L3 至 L4d 的原表没有变化。跨代分析里的 L4e.1 与 G0 数字已用本地白名单复算，见两份摘要，没有发现需要改写旧结论的冲突。
