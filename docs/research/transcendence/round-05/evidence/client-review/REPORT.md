# R05 · 两个真实提供器与主客户端对抗复审

状态：**本地候选已实现、组件核验通过；远端候选身份、整机浏览器与最终发布状态由本轮主报告另列。** 本文件不宣称生产上线。

## 两仓交付与固定源码

| 仓库 | 起点 | 本地候选 commit | tree | ESM 入口 SHA-256 |
|---|---|---|---|---|
| Genesis of Destiny | `375e1b1e6ac4f71a3ee966f4060702bd29c69e6e` | `4c8fcca3963221abe5639258f77edb0275548976` | `dd8e2ad65c6543e995f1bf903959057f81246eb4` | `42b686532917aad6a96a22ed654984cf2e237cdde044ab09f883d021cd6fc3a9` |
| Yingjie | `83cdeb196ea500dff5463c00b5ff45f3d6309789` | `dbae97f6aa9a4d88ced18a110216f8311b86985f` | `5f1bdead839b2d167bfe0ef3815848d5f797172f` | `921c5d44f4fe51bd3ec5d1a6b741b7028d99361865aa29fec72fda9c9b29b204` |

两仓都只新增 `packages/runtime-r05/`：零第三方依赖 ESM、类型声明、测试、私有 package 声明和使用说明。运行入口均为 `packages/runtime-r05/index.mjs`。没有改旧规则、R04 pins、素材、许可证或生产。

Genesis 的 `projectExperience` 从同一公共经验快照派生机会和可追溯经历。`prepareActivation` 保留既有类型化 move/acquire_item/quest 请求；其它建议走原自由文字入口。`matchReceipt` 核对原保存、规则、分支、修订和请求键，不重新筛机会、不提升旧修订、不代替服务器指纹与授权。经历正文是最多 80 个 Unicode code points 的预览；全文由公共 story 持有。整体投影不超过 24,000 UTF-8 字节，最多读取当前页最新 12 份经历进入窗口，省略项有计数。

Yingjie 的 `projectVisual` 仅放行已有 v1.2/Canon artifact、望气台 detail。公开任务完成、obstacleCleared、SceneSpec.clearance 必须一致；堵塞画面需要当前已知事实、可见物和锚点。清障后旧石面鸟层退休，caption 明说鸟群新位置尚未呈现。该投影不从文字推断世界、不生成图片、不授予新规则图片资格。

## 验证层级

| 实际运行 | 结果 | 可支持的结论 |
|---|---|---|
| Genesis Node 组件测试 | 16/16 PASS | 公开契约、类型化请求、原回执恢复、历史来源、同修订补文、有限输入预算与不变性 |
| Yingjie Node 组件测试 | 8/8 PASS | 已审局部画面准入、身份和时间、未知/历史/当前区别、清障/鸟层、无关额外字段不进入输出 |
| 主客户端 Vitest | 17/17 PASS | 真实捕获公共包的解析、身份与修订、同修订文字、epoch 失效、来源、类型化载荷、视觉身份及生命周期键、已确认新回执的修订下限 |
| Genesis 旧 R01 探针 | PASS_RESEARCH_PROBE_ONLY | 原单次机会 ID 有限枚举结论未改变；没有推广为全系统非干涉 |
| Genesis 设计检查器 | PASS | 11 必需文件、24 Markdown、42 本地链接；检查器自身不运行 runtime |
| Web TypeScript 检查 | PASS | 当前前端与新增测试通过 `tsc --noEmit`；不替代运行行为证据 |

组件日志分别为 [Genesis](genesis-component-final.log)、[Yingjie](yingjie-component-final.log)、[主客户端](frontend-component-final.log)。模块源码 SHA 与证据文件摘要在 [verification.json](verification.json)。

前端测试使用 [四份真实公共 HTTP 捕获及来源说明](../../../../../../apps/web/src/test-fixtures/experience-r05/README.md)。它们由未参与提供器实现的 `/root/r05_independent` 代理在真实 PostgreSQL 17.12、真实 Hono 路由、真实规则与两个真实提供器上取得。身份解析器是明确声明的合成 owner fixture；不把这些实验称为浏览器 Cookie 登录验证。本子代理编写了两个提供器、没有实现主客户端；因此这里只能称为实现者之外的主客户端复审，不能冒充不同模型或外部第三方审核。原始三仓纵向和大正文 HTTP 红绿实验由主报告引用独立代理记录。

## 可复现的反例与修复

固定的早期客户端源码保存在 `source/`，不是现行实现。便携脚本使用 Node 内置 TypeScript 擦除，载入真实 contracts，然后重放原公共包和显式 wire 变异；没有替换解析器或模拟数据库。

| 对照 | 固定旧源码实测 | 修后实测 | 说明 |
|---|---|---|---|
| 格式兼容起点 | 11 条中 7 符合期望、4 不符 | 正常公共包现已全部可读 | 旧版错误拒绝 R1/R2/R4：nullable 预览与四字段源太阳/两字段渲染太阳不兼容；还放过类型化载荷改写。早期格式拒绝会遮住后续语义缺口，不能视为那些缺口已被安全处理。 |
| 公共绑定反例 | 5 PASS / 6 FAIL | 11/11 PASS | 保持真 turnId/revision 时仍可伪造 preview/source-save/source-event；另有 typed quantity 替换、没有当前见证的堵塞画面、缺少已审鸟层。 |
| 视觉范围与生命周期 | 3 PASS / 5 FAIL | 8/8 PASS | 全部身份一致改成未审 rule/Canon/artifact 仍不应继承图片；旧 raw token 不能固定另一帧，同帧 token 字符变化不应制造重复 GPU 工作。 |

对应记录为 [原格式起点](client-original-format-red.json)、[绑定反例](client-boundary-red.json)、[绑定修复](client-boundary-green.json)、[视觉反例](client-visual-scope-red.json)、[视觉修复](client-visual-scope-green.json)。这些细分断言与 17 项前端组件测试重叠，**不能相加为额外独立验收数量**。解析器绿证据固定于其结果 JSON 的源码摘要；之后增加回执修订下限的最终 17 项核验摘要另见 verification，不能冒充同一字节版本。

主实现现在核对公共 action.intent、原正文预览与回执来源、当前视觉见证及三元已审身份。图片生命周期键由客户端从已核对的身份、revision、frame、plate、layers 生成，不把提供器的 raw token 误当签名或可信缓存键。

## 复现命令

在两个对应仓库各自根目录运行：

```sh
node --test packages/runtime-r05/test/*.test.mjs
sha256sum packages/runtime-r05/index.mjs
```

在 Nine-cloud 根目录，安装固定依赖并构建 contracts 后：

```sh
pnpm --filter @jiuxiao/contracts build
pnpm --filter @jiuxiao/web exec vitest run src/experience-client.test.ts
pnpm --filter @jiuxiao/web typecheck
R05_CLIENT_EVIDENCE=docs/research/transcendence/round-05/evidence/client-review
node "$R05_CLIENT_EVIDENCE/client-boundaries-probe.mjs" apps/web/src/experience-client.ts /tmp/r05-client-boundary-green.json
node "$R05_CLIENT_EVIDENCE/client-visual-scope-probe.mjs" apps/web/src/experience-client.ts /tmp/r05-client-visual-green.json
node "$R05_CLIENT_EVIDENCE/client-boundaries-probe.mjs" "$R05_CLIENT_EVIDENCE/source/experience-client-before-defense.ts" /tmp/r05-client-boundary-red.json
node "$R05_CLIENT_EVIDENCE/client-visual-scope-probe.mjs" "$R05_CLIENT_EVIDENCE/source/experience-client-before-visual-scope.ts" /tmp/r05-client-visual-red.json
```

后两条重现候选缺陷，预期以退出码 1 结束；前两条候选探针以 0 结束。`R05_MAIN_CHECKOUT` 可显式指定主仓，未指定时使用工作目录。输出写到新路径可保留已有归档。Node 的 TypeScript 擦除仍带 experimental 提示，未据此声称跨所有 Node 版本兼容。

## CloudGame 只读复审与剩余界限

已查看账号先绑定再取 experience、`x-jiuxiao-account`、全请求 epoch、发布后再次核对 epoch、原 pending.action/key/revision 恢复、同修订空正文不覆盖已发布文字。旧机会被新世界淘汰后不会由机会刷新重新授权；重新点击仍由服务器 CAS 决定。

另向主实现报告了一个时序缺口：收到 accepted 新修订正文之后、下一份 experience 仍慢网时，旧修订画面需要立即退休。主实现已加入立即清除 projected 与 `confirmRevision` 的非下降修订下限。新增组件反例验证：只收到 R0 完整体验、随后确认 R2 回执时，迟到 R1 体验和更早恢复回执都不能降低准入边界；R2 完整体验可准入，认证 epoch 失效仍退休旧 ticket。此条最初来自源码顺序分析，不能用本目录组件测试冒充 DOM/浏览器时序验证；慢网拦截的浏览器结果由主报告单列。

本目录没有真人玩法/文学优越性、完整现场、鸟群空间连续性、通用信息流安全、真实费用、生产部署或模型调用结论。正式候选仍需总集成者记录最终 source identity 与独立运行门禁。
