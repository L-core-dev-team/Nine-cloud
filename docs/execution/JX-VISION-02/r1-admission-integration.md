# R1｜T1 正常入口整合与隔离运行

本候选从 `b20b19a775d5e8e3bc83a2fe17f5e8bac400cd83` 整合 [#138](https://github.com/L-core-dev-team/Nine-cloud/pull/138) 的三项提交。合并保留天光的场景依赖导入和 T1 的原键恢复响应。原批准记录及运行证据以各自版本为准。

| 路径 | 可用配置与验收 |
| --- | --- |
| T1/P1 隔离准入 | 执行工作流内的 `node scripts/build/t1-authority-ci.mjs` 及 `T1_ADMISSION_BROWSER=true` 变体。仅使用回环的新测试实例。前置使用冻结规则，检查新建任务发布、保留历史、原键恢复和同档继续。 |
| 天光/v1.1 试玩 | `pnpm test:tianguang <证据目录>`。验收模式使用新数据库和角色，打开天光 v1.1 与正文归档。启动前检查回环端口 15175 和 18745，可在独立本机 PostgreSQL 实例复用相同宿主参数和 `tests/e2e/tianguang-journey.mjs`。 |

T1 需要非生产、回环、测试库、`preview-1`、独立 worker 以及绑定实测构建的 `owner-v2` 批准。原理与授权见 [ADR 0010](../../adr/0010-P1规则冻结与版本化.md) 和 [作者执行授权](https://github.com/L-core-dev-team/Nine-cloud/pull/124#issuecomment-7196351027)。`0027/0028` 保留在 pending，隔离脚本按现有流程显式安装。天光试玩启用 v1.1 和同步正文归档，两套配置须分别验证。

交接验收以 [R1 Draft PR #127](https://github.com/L-core-dev-team/Nine-cloud/pull/127) 当前精确提交的运行记录为准。动态 CodeQL 使用何种 Git 引用应随本次检查记录。本文记录候选接线与可复现入口。
