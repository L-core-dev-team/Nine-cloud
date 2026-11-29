# P1 语义固定值重新固定记录

依据 [ADR 0010](../../adr/0010-P1规则冻结与版本化.md)。`prologue-v1` 的规则文件冻结不变；共享契约或回合管线改动后，`apps/api/src/services/p1-review-rule-approval.ts` 中的 `semanticSha256` 会随之变化。每次重新固定都由 `node scripts/p1-frozen-rules.mjs --repin "原因"` 写入本表。前提：冻结文件与锁一致，金样回放与 P1 e2e 在同一次 CI 中通过。

这是 Claude 依 2026-11-26 作者授权所做的工程记录，不是作者签名。

| 日期 | 提交 | 原值 | 新值 | 冻结文件摘要 | 原因 |
|---|---|---|---|---|---|
| 2026-11-29 | `cf90735bf2bc` | `sha256:8b938f92e0427ef03b44a7fe6cb90f8fb208e9ca7140a316dae187dfdd422006` | `sha256:9c31dcee4943852932c90cdaea3d96ed69a5b35e781bf12396efee092f2383ca` | `sha256:6bc7b69dfb0b4375e67add179c4a6d718b331066bd49bea7ef5f324b1117eab1` | Normalize validated evidence IDs in receipt identity while preserving historical fingerprints and frozen rules |
| 2026-11-29 | `f2fb5b32cdc5` | `sha256:9c31dcee4943852932c90cdaea3d96ed69a5b35e781bf12396efee092f2383ca` | `sha256:6c4bb2a5a4c9e0ec033d8fc19de7fc6f425612da93bf51df3a9c02728d117052` | `sha256:6bc7b69dfb0b4375e67add179c4a6d718b331066bd49bea7ef5f324b1117eab1` | Route settlement by save rule version; keep the frozen prologue on its historical engine |
| 2026-11-29 | `a49e4ff32824` | `sha256:6c4bb2a5a4c9e0ec033d8fc19de7fc6f425612da93bf51df3a9c02728d117052` | `sha256:f305b8cf1d5dad46ce7197f9f5fea85b50cc2c9193a8eb2301dc6f18d55c352e` | `sha256:6bc7b69dfb0b4375e67add179c4a6d718b331066bd49bea7ef5f324b1117eab1` | Open the isolated T1 transaction and publication path from the normal Node host; the 14 frozen P1 sources and golden journeys are unchanged |
