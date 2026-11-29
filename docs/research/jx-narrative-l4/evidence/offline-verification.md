# L4 离线验证记录（L4b.1）

日期：2026-11-29
环境：Windows / Node 22.23.2 / pnpm 11.19.0（仓库要求 Node ≥24，仅 engine 警告）
范围：`apps/api/src/narrative-engine/`、`apps/api/scripts/narrative-engine/run-fixture.ts`

## 1. 结论

- 7 个测试文件、80 个叙事引擎测试全部通过；
- 全 `@jiuxiao/api` 测试：57 files passed / 18 skipped；509 tests passed / 99 skipped；
- 13 个反例场景按预期 accepted/rejected/repaired；
- 12 场长局全部 accepted，记忆保持最近 3 场原文 + 387 字更早压缩；
- 80 场长局在 `maxEntries=65` 下仍保留第 1 场的 open foreshadow；回档分支同样保留；
- API typecheck 退出 0；
- 0 次真实供应商调用，0 元新增费用，未读取私有留出题/正文/映射/Key。

## 2. 命令与结果

```powershell
corepack pnpm --filter @jiuxiao/api exec vitest run src/narrative-engine
```

```text
 ✓ src/narrative-engine/validate.test.ts (19 tests)
 ✓ src/narrative-engine/engine.test.ts (10 tests)
 ✓ src/narrative-engine/adapter.test.ts (12 tests)
 ✓ src/narrative-engine/semantic.test.ts (12 tests)
 ✓ src/narrative-engine/memory.test.ts (8 tests)
 ✓ src/narrative-engine/project.test.ts (15 tests)
 ✓ src/narrative-engine/visibility.test.ts (4 tests)

 Test Files  7 passed (7)
      Tests  80 passed (80)
```

全 API 回归：

```powershell
corepack pnpm --filter @jiuxiao/api exec vitest run
```

```text
 Test Files  57 passed | 18 skipped (75)
      Tests  509 passed | 99 skipped (608)
```

```powershell
corepack pnpm --filter @jiuxiao/api run narrative:fixture
```

输出摘要：

```json
{
  "scenarios": 13,
  "longRun12": {
    "scenes": 12,
    "statuses": { "accepted": 12 },
    "memorySize": 12,
    "recentScenes": 3,
    "digestChars": 387,
    "maxPromptChars": 1940,
    "minPromptChars": 1285,
    "promptHasOldDebt": true,
    "oldForeshadowRetained": true
  },
  "longRun80": {
    "scenes": 80,
    "statuses": { "accepted": 80 },
    "memorySize": 65,
    "recentScenes": 3,
    "digestChars": 900,
    "maxPromptChars": 2511,
    "minPromptChars": 1285,
    "promptHasOldDebt": true,
    "oldForeshadowRetained": true
  },
  "branch": {
    "fromRevision": 40,
    "replayed": 40,
    "memorySize": 65,
    "oldForeshadowRetained": true,
    "recentScenes": 3
  }
}
```

场景结果见 `fixture-run.json`：

```text
valid                          accepted
absent-unrepaired              rejected  ABSENT_NAME, ABSENT_ACTION, SPEAKER_NOT_PRESENT
absent-repaired                repaired
knowledge-leak                 rejected  KNOWLEDGE_VIOLATION
refrain-inversion              rejected  ACTION_INVERSION
resource-mismatch              rejected  RESOURCE_MISMATCH
person-drift-soft              accepted  VIEWPOINT_DRIFT (soft)
payment-inversion-trace-correct rejected ACTION_DIRECTION
absent-action-trace-declared   rejected  ABSENT_ACTION, SPEAKER_NOT_PRESENT, ACTION_EVIDENCE_MISSING
forbidden-fact-narration       rejected  FORBIDDEN_FACT
refrain-player-promise         rejected  ACTION_INVERSION
fabricated-relation-forbidden  rejected  FORBIDDEN_FACT
unknown-presence-soft          accepted  UNVERIFIED_PRESENCE (soft)
```

```powershell
corepack pnpm --filter @jiuxiao/api exec tsc -p tsconfig.json --noEmit
```

退出码 0，无输出。

依赖构建（此前已完成）：

```powershell
corepack pnpm --filter @jiuxiao/contracts build
corepack pnpm --filter @jiuxiao/content build
corepack pnpm --filter @jiuxiao/domain build
```

三者均成功。

## 3. 覆盖矩阵

| 要求 | 证据 | 状态 |
|---|---|---|
| 端到端隔离生成路径 | `narrative:fixture`，fixture provider，13 场景 | 已交付（替身，不是真实模型） |
| 权威在场投影 | `project.test.ts` 12 项；完整空名单/不可用/部分正向名单 | 已交付 |
| 记忆隔离 | `memory.test.ts` 五维 scope、snapshot、回档、乱序 revision | 已交付（内存实现） |
| 正文/trace 不一致 | 支付反转、缺席行动、秘密泄露、玩家承诺、伪造关系夹具 | 已交付（确定性 + 可选语义协议） |
| 知情信息最小化 | `visibility.test.ts` hidden/private/mustNotState | 已交付（生成前投影） |
| 校验误伤 | 系统词 soft/strict、人称 soft/strict、回忆语境、unknown soft | 已交付（启发式） |
| 叙事事务 | `stagedMemory`、commit duplicate/conflict、Abort、调用预算 | 已交付 |
| 长期记忆 | 12 场、80 场、回档分支；open signal 全量投影 | 已交付（夹具） |
| 旧行为兼容 | `enabled=false` 时基线收到输入 JSON 与原始一致；缺 scope 回退 | 已交付（序列化级） |
| 默认关闭 | 无生产接线；adapter `enabled:false` 直接走 baseline | 已交付 |
| 不碰 R1/R2 | 未修改 `SceneSpec`、`provider-narrative.ts`、R1 工作树 | 已核验 |
| 不碰 #129 冻结证据 | 独立工作树、独立分支、独立目录 | 已核验 |
| 不调用付费 API | 运行器只用进程内 provider；无网络请求 | 已核验 |
| 私有材料不进仓库 | 夹具为全新合成“渡口镇”，不含旧题面/正文/映射 | 已核验 |

## 4. 本轮没有证明的事情

- 没有证明真实模型能稳定写出好文学；夹具正文是合成样本，不是文学评分对象。
- 没有证明校验器在旧 294 段正文上的召回/误报；本轮没有做旧正文回放。
- 没有证明语义 auditor 的真实能力；`semantic.ts` 是接口 + 离线 comparator。
- 没有证明行动语义方向在复杂句式下正确；方向检测已收窄到证据句，但仍是词表。
- 没有证明 R1 集成可运行；没有 per-NPC 知情字段、没有真实 `SceneSpec` 扩展、没有数据库/存档。
- 没有跑完整 `verify`、e2e、浏览器、数据库集成；本轮做聚焦单测、全 API 单测、fixture 与 typecheck。

## 5. 复现注意

- 先构建 `contracts` / `content` / `domain`，否则 `@jiuxiao/*` 解析会失败；这是依赖构建顺序问题，不是 L4 代码错误。
- 本机 `pnpm typecheck` 根脚本找不到 `pnpm`，使用 `corepack pnpm` 分步执行。
- 运行器输出路径固定在仓库内 `docs/research/jx-narrative-l4/evidence/fixture-run.json`，不含本机绝对路径；控制台会打印绝对路径，仅本地可见，不写入证据文件。
- `fixture-run.json` 中的 `snapshot` 字段仅用于本地回档实验，运行器写出时会从摘要中移除；提交的证据不含正文快照。

——L4b.1 离线证据完。
