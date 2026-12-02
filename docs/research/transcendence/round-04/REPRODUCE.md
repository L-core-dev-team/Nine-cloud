# R04 复现与本地试玩入口

实际运行主仓固定在 `79dedeeac185d84abdf39c21a492ed048fbd87fd`，tree `b02395d4c4136814121cbe17f38a99df57afd04c`。映界执行代码固定在远端 `00ac87298502a94bc376739b57d86bd3df311e72`，tree `626ecafa6f349e8ffe30e3a1aee8b17c80176c12`。两仓后来新增报告的 head 不能替换上游 runtime pin。

映界交付分支内的 [完整 README](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/blob/transcendence/r04-authoritative-visual/packages/playable-loop/companion-r04/README.md) 包含以下实际入口的完整环境变量、路径和命令：

1. 精确 detached worktree；主仓 `pnpm install --frozen-lockfile` 与 `pnpm build`。
2. `companion-r04/build.mjs`：复用 pinned 上游 renderer，在上游树外的全新目录生成 3 个模块。
3. `companion-r04/owned-journey.mjs`：在同一自有子进程树启动隔离 PG、主 API/Vite、映界宿主和 Chromium。
4. 同一入口追加 `--serve`：供本地人工试玩；Ctrl-C 关闭并清理自己的临时数据库。
5. 保留 R03、R04 实现者与 R04 独立测试的 67 项组合命令。

本轮实际 Node 24.22.3、pnpm 11.25.0（仓库原 pin 11.19.0 未变）、PostgreSQL 17.12、Playwright 1.63.0、Chromium 158.0.8127.0、Vite 8.3.3。PG 与 Chromium 是仓库外可执行工具；本轮未改产品依赖或锁文件。不同 exec 的 loopback 曾隔离，使用联合入口，不以 HTTP 200 代替宿主所有权。

试玩在九霄原界面创建权威存档，映界填相同的 `game-` ID；共享同一浏览器认证上下文，不手工复制 Cookie。实际路径：去望气台 → 观察渡槽落石 → 去芦花渡（原规则合法绕路清障）→ 去望气台 → 再观察。回看捕获的 R2，应是明确标记的历史堵塞；当前 R5 为清后地形，注明鸟群位置未呈现。刷新后的未捕获历史只保留原文。

本轮没有提供生产服务，也没有修改主仓原天光页面的视觉准入。访问旧主页面不能当作本轮新映界入口的验证。所有数据均为 owned 合成数据，关闭入口即可回退，没有数据库迁移。

可审证据在映界 [evidence](https://github.com/L-core-dev-team/Nine-cloud-Yingjie/tree/transcendence/r04-authoritative-visual/packages/playable-loop/companion-r04/evidence)：最终 green、三次失败、拒绝响应窄探针、serve 启停、构建、组件、独立红绿、实际图片审查，以及逐文件 index。文件名中旧 `final` 不代表成功；以原始 status 和执行 SHA 为准。
