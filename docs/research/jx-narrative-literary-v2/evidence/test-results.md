# 实际测试证据

基线 SHA：`684aced90726dc9366cb0f156629a992c5e756a4`。

首轮代码候选 SHA：`b44f1a006bf5e0f463a0a534c194f55d9986863b`。其后仅有探针/运行器修正、测试加强和文档收口；最终候选 HEAD 以 Draft PR 为准。

环境：Windows，Node `v24.16.0`，pnpm `11.19.0`。早期探针也在 Node `v22.23.2` 下运行过，因仓库要求 Node >=24，最终构建以 Node 24 结果为准。

## 探针 RED → GREEN

1. 新适配器行为桩首次运行：12 项中 9 项因候选指导、场景分类和非法开关未实现而失败，3 项默认兼容通过；这是行为 RED，不是依赖或编译错误。
2. 实现后适配器与原供应商回归：18/18 通过。
3. 当前 `loadNarrativeSlots` 接入探针先得到 1 项有效 RED（请求中没有 `literary_guidance`），最小修改装配后转 GREEN。
4. 十二场测试初次出现预期数组写错（实际最近六条为 5–10）；只修正测试算术，没有改实现来迁就错误预期。最终 3/3 通过。

## 聚焦回归

命令：

```powershell
pnpm --dir <worktree> --filter @jiuxiao/api exec vitest run src/narrative-literary src/services/provider-narrative.test.ts
```

结果：文学专项 16 项，原供应商 5 项，共 21 项通过。

覆盖：默认逐字节兼容、显式开关、非 story 隔离、非法配置、实际 prompt 上限、供应商错误、当前加载器可达、六类场景、十二场损失与反向轨迹、地点隔离、固定历史上限和来源保留。

## API 全量

命令：

```powershell
pnpm --dir <worktree> --filter @jiuxiao/api test
```

结果：

- 测试数据库守护：7/7 通过。
- Vitest：52 files passed，18 files skipped。
- Tests：445 passed，99 skipped，0 failed。
- 跳过项均为需要 PostgreSQL、Supabase、邮件或其他外部集成条件的测试；本专项未伪造这些集成结论。

另执行群聊/历史/记忆/后处理/文学聚焦组合，实际发现并运行 9 个文件、64 项测试，全部通过。

## 类型与构建

- `pnpm --dir <worktree> --filter @jiuxiao/api typecheck`：通过。
- 首次根构建因 corepack 子脚本环境中没有 `pnpm` 可执行入口而失败；没有修改仓库代码规避。
- 使用临时 pnpm shim 和 Node 24 后，`pnpm --dir <worktree> build`：通过。
- 构建中 Canon runtime 1.0 核验：34 confirmed entries，receiptsComplete=true，私有来源元数据排除。
- API TypeScript build 与 Web Vite build 均通过。

## 离线报告与退化探针

```powershell
node scripts/experiments/jx-literary-v2/offline-report.mjs
node scripts/experiments/jx-literary-v2/degradation-probes.mjs
node scripts/experiments/jx-literary-v2/live-runner.mjs
```

- `offline-report`：生成 72 条 `LIVE_NOT_RUN` 账本、盲态映射和 token 报告。
- `degradation-probes`：输出 `OFFLINE_REPRODUCED_NO_MODEL_CALL`，复现指导真空、最近窗口损失和孤儿台词。
- `live-runner` 无 `--live`：只输出 `LIVE_NOT_RUN: 72 frozen generations`，退出 0，没有外部请求。
- `token-report.json`：默认 off 请求体相等=true，输出契约相等=true。

## 真实实验与盲读

- 外部模型 API：未调用。
- 生产服务与凭据：未访问。
- 72 次生成：实验设计，不是已执行次数。
- 真实生成速度、供应商计费 token、费用、长局模型稳定性：未知。
- 独立模型/人工盲读：未运行。
- 作者模型初评：见 `author-review.md`，不参与采用门槛。
