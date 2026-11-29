# E2 与 R1 独立终审记录

起审提交 `6a1b430612152392540afd6957efd10de71b5555`，实质修复截至 `7edcab3399880c86d2da3baa4f578b63867fff0a`。含本文档的最终 SHA 与对应检查由 [PR #127](https://github.com/L-core-dev-team/Nine-cloud/pull/127) 的本轮终审回执绑定。完整路线与此前候选证据见[执行台账 §7](README.md)。生产准入 BLOCKED，仍需备份恢复、宿主批准、保留与删除政策及真实配置验收。

| 范围 | 确认问题、修复和复核 |
|---|---|
| E2 | MEDIUM。旧 Blender 检查接受仅打印成功回执的进程。新检查核对本次独立目录中的 PNG、GLB 签名、大小和 GPU 回执。Full Strict 抽查记录 20/20；修订后的 Blender 5.3 Cycles 在 RTX 5090 Laptop 完成 640×360、32 samples，PNG 290002 字节，GLB 981824 字节。N1–N11 与真实 P1 全过。模型与许可范围见 [E2 清单](e1/e2-acceptance.md)。高分辨率生成、正式资产 UV 和实时性能归 R2。 |
| R1-A、X14 | HIGH。新 ref 多提交推送只检查末提交时可漏报前序秘密或契约变化。用合成 Git 历史验证修复。MEDIUM。发布物误拦正式 scene 包，归档又遗漏 world、scene 运行依赖，已修正扫描边界和构建产物清单。14 项冻结 SHA-256 为 `6bc7b69dfb0b4375e67add179c4a6d718b331066bd49bea7ef5f324b1117eab1`，六条金样保留。正式图形工具首次进入发布物时增加来源、许可与产物检查。 |
| R1-B | HIGH。合法字段内的陌生物品、观察结果、效果或 ID 可能通过旧投影。改为按规则簿和对象对应关系投影，资产栏复用同一校验，visibleTurn 自行生成公开回执。覆盖建档、行动、读取、历史、模型上下文、归档和导出路径。环境光和天空等非秘密表现可独立创作。 |
| R1-C | HIGH。数据库发布事务短暂失败会提前终止同一代叙述。识别可重试错误，保留原有次数和所有权限制，隔离 PostgreSQL 12/12，含回滚重试、过期 lease、删除、跨身份、宿主围栏。T1 使用确定性文本。真实模型文采与生产启用仍待验证。 |
| R1-D | MEDIUM。稀疏嵌套数据可与通过验证的本地缓存共享对象，现隔离返回值和规则输入。Chromium 100 回合 167 次 reducer，原全审算法 5150 次；周期 64、重载及导出触发全审，保持头和行数的旧行篡改在两次全审间仍可能暂未发现。HIGH。原 0030 回滚在事务外确认后删除最大 id，可误删后续登记。现在锁定日志、校验版本及摘要，实测新日志行拒绝、撤销、重新迁移。双规则版本、D6、D7、四处 Canon 候选更正及缺陷 2 的 HTTP 处理沿用 §7 的双宿主证据。 |
| R1-E | MEDIUM。SceneSpec 遗漏本站位的子地点及可绑定对象列表。现在子地点须属于当前地点，公开对象来自当前可见投影。太阳/月相随游戏时钟，四类相机安全区提供资产接入契约；未知地点降级文字，事实锚点受玩家已知事实和可见对象共同约束。 |
| R1-F/G | 保留真实浏览器的导航、滚动、云档恢复与对比度断言。旧 Linux 超时原因仍未证实。生产 0030、T1、正式 Canon、邮件、Turnstile 和陌生玩家实测继续单独验收。 |

本轮直接复核命令包括 `pnpm typecheck`、`pnpm test`、`pnpm exec vitest run apps/api/src/routes/player-world-view.test.ts apps/web/src/authoritative-turn-store.test.ts packages/scene/src/index.test.ts`（14/14）、`node scripts/build/t1-authority-ci.mjs`（12/12）和 `node tests/integration/migration-upgrade.mjs`。普通 API 单测 461 通过，106 跳过，数据库组合使用专用库运行。环境复现用现有 Lab 进程配置调用 `verify-environment.ps1 -Mode Full -Strict`、修订后的 `-Mode Full -Only blender` 与 `test-verify-negative.ps1`，均传入 LabRoot。部署产物、Linux E2E、逻辑还原、许可及安全检查按最终 SHA 的 Actions 步骤查阅。

## R2 接续

独立文学专项 #129 继承 #122。它可读取按角色、当回合、存档和账户授权的事实、记忆与证物；输出文本、引用与评测候选。回合裁决、事实更新、重试键、归档归属与删除围栏继续由工程入口负责。文学表达与美学由专项决定，接入真实模型时再验正文质量与证物对应。

下阶段使用新 Business · Astra Xhigh。按[正式实施路线](../../design/JX-VISION-02/final/11-实施路线与验收.md)执行：

1. X1(b) 用本地 Blender/Cycles OptiX、可溯源 CC0 资产、深度条件和 GPU ControlNet 做局部增强，对照原几何与遮挡。
2. X2 由实际存档取得 SceneSpec，以 390×844、834×1194、1600×900 校验四类机位、对象绑定、安全区与至少 44 px 的交互目标。
3. X3 在六个时刻以 Cycles 作光照参考，比较 G-buffer 实时重打光，记录低档 WebGL2、WebGPU 与文字降级实测。
4. 扩展至序章三地、空间连续性、言落与摘句为证、规则导演、游读谈斗、环境声音、无障碍和完整可玩竖切片。坐标、镜头资产及真实性能由这些实验证实。
