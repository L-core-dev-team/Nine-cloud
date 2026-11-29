# L4 离线验证记录

日期：2026-11-29
环境：Windows / Node 22.23.2 / pnpm 11.19.0（仓库要求 Node ≥24，仅 engine 警告）
范围：`apps/api/src/narrative-engine/`、`apps/api/scripts/narrative-engine/run-fixture.ts`

## 1. 结论

- 4 个测试文件、26 个测试全部通过；
- 7 个反例场景按预期 accepted/rejected/repaired；
- 12 场长局全部 accepted，记忆保持最近 3 场原文 + 387 字更早压缩；
- API typecheck 退出 0；
- 0 次真实供应商调用，0 元新增费用，未读取私有留出题/正文/映射/Key。

## 2. 命令与结果

```powershell
corepack pnpm --filter @jiuxiao/api exec vitest run src/narrative-engine
```

```text
 ✓ src/narrative-engine/project.test.ts (7 tests)
 ✓ src/narrative-engine/validate.test.ts (9 tests)
 ✓ src/narrative-engine/engine.test.ts (5 tests)
 ✓ src/narrative-engine/adapter.test.ts (4 tests)

 Test Files  4 passed (4)
      Tests  25 passed (25)
```

```powershell
corepack pnpm --filter @jiuxiao/api narrative:fixture
```

输出：

```json
{
  "scenarios": 7,
  "longRun": {
    "scenes": 12,
    "memorySize": 12,
    "recentScenes": 3,
    "digestChars": 387,
    "maxPromptChars": 1799,
    "minPromptChars": 1225
  }
}
```

场景结果见 `fixture-run.json`：

```text
valid               accepted
absent-unrepaired   rejected  ABSENT_NAME, SPEAKER_NOT_PRESENT
absent-repaired     repaired
knowledge-leak      rejected  KNOWLEDGE_VIOLATION
refrain-inversion   rejected  ACTION_INVERSION
resource-mismatch   rejected  RESOURCE_MISMATCH
person-drift-soft   accepted  VIEWPOINT_DRIFT (soft)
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
| 端到端隔离生成路径 | `narrative:fixture`，fixture provider，7 场景 | 已交付（替身，不是真实模型） |
| 确定性回归 | 同一输入两次投影相等；运行器无随机、无时间戳 | 已交付 |
| 反例验证 | 7 场景 + 校验单测 | 已交付 |
| 长局记忆 | 12 场，recent 3，digest 387 字，prompt 不膨胀 | 已交付（夹具） |
| 旧行为兼容 | `enabled=false` 时基线收到输入 JSON 与原始一致；缺 context 回退 | 已交付（序列化级） |
| 默认关闭 | 无生产接线；adapter `enabled:false` 直接走 baseline | 已交付 |
| 不碰 R1/R2 | 未修改 `SceneSpec`、`provider-narrative.ts`、R1 工作树 | 已核验 |
| 不碰 #129 冻结证据 | 独立工作树、独立分支、独立目录 | 已核验 |
| 不调用付费 API | 运行器只用进程内 provider；无网络请求 | 已核验 |
| 私有材料不进仓库 | 夹具为全新合成“渡口镇”，不含旧题面/正文/映射 | 已核验 |

## 4. 本轮没有证明的事情

- 没有证明真实模型能稳定写出好文学；夹具正文是合成样本，不是文学评分对象。
- 没有证明校验器在真实 294 段正文上的召回/误报；这需要离线回放旧正文，本轮未做。
- 没有证明行动语义方向正确；`evidence` 只做正文子串包含。
- 没有证明 R1 集成可运行；没有 per-NPC 知情字段、没有真实 `SceneSpec` 扩展、没有数据库/存档。
- 没有跑完整 `verify`、e2e、浏览器、数据库集成；本轮只做聚焦单测、fixture 与 typecheck。

## 5. 复现注意

- 先构建 `contracts` / `content` / `domain`，否则 `@jiuxiao/*` 解析会失败；这是依赖构建顺序问题，不是 L4 代码错误。
- 本机 `pnpm typecheck` 根脚本找不到 `pnpm`，使用 `corepack pnpm` 分步执行。
- 运行器输出路径固定在仓库内 `docs/research/jx-narrative-l4/evidence/fixture-run.json`，不含本机绝对路径；控制台会打印绝对路径，仅本地可见，不写入证据文件。

——L4 离线证据完。
