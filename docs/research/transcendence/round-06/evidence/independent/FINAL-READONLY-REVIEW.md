# R06 最终只读独立审阅

审阅者：`/root/r06_adversary`，未参与产品实现。本记录只比较已有源码、身份、捕获文件与证据说明，没有重新执行 suite 或扩大实验。

## 结论与固定点

独立执行验收点为 `484fc551afb518f21834d0d8d1af7516b2ac2114`。本次检查请求指定 `7872ed9f765a304e685f21162f18d3795d192643`；审阅期间主代理仅归档独立证据，HEAD 前进至 `8e74a5fd0d54bc633e3d0c0cbe553e2a7355768e`，两点间 67 个变更路径均在 round-06 证据目录。本代理也对后者完成只读复核。

**产品运行源码与严格 R06 identity 未变化，既有独立验收的被测实现仍适用。** 两次重算 source digest，验收点与当前点均为：

```text
sourceSha256:   sha256:176ca9853a38ce5e76a8fa8edab26fc4e75389f62d0cd24f0b64fee68956f5d1
semanticSha256: sha256:6c58db46730662684f7688fcc028ccdb457fb5fc354f4a6874b91a4cba83e6a0
identity.ts SHA-256: d462f6c12f24b03f8a428300af44642a3da1c21720c3e85f61d53b8ed9bec3d8
```

`computeTranscendenceR06SourceDigest` 的 **344 个源码/配置输入逐项相同**，没有新增、删除或哈希变化。排除自引用的 identity 文件另行比较，完整字节相同；当前实际 source digest 匹配其中声明的 pin。这里独立重算了 source digest，比较了 semantic pin 的字节，没有把本次只读工作称作重新执行语义准入。344 个源码输入与浏览器证据的 457 个编译后运行输入是不同计数。

从 484fc55 到 7872ed9 的其余变更是测试、执行器、夹具及证据；并非宣称整棵 Git tree 相同。当前未提交内容属于研究记录/证据，没有观察到产品源码修改。

## 新四份真实 HTTP 夹具与 web 测试

逐一读取 `tests/fixtures/transcendence-r06/`，独立计算 SHA 与字节数，并与 `test-results/r06-browser-second/` 原始捕获逐字比较。四份全部相同且匹配 `provenance.json`：

| 文件 | 字节 | SHA-256 |
| --- | ---: | --- |
| experience-r01-aground.json | 19447 | `2f2453b9fdaea86f7a51c2f93118426ecad2e884890e8b955848f296e185d3c6` |
| experience-r04-blocked.json | 34314 | `8549933bde7d3e243480242f89c8b2302aa614e35dc5fe78f9a22f16b4738be6` |
| experience-r07-clear.json | 50487 | `4206a475907564fa55c43d4345697538e87a760b85b6c4e1a67a15d1b7c0c14f` |
| experience-r10-clear-talk.json | 63254 | `134fdc6f2d04d145c91cdb49ece4a917d3d0e5636b56234ff2858c2d7af69f87` |

只读审阅 `apps/web/src/experience-r06.test.ts`：它导入真实公共捕获，之后在内存副本上构造反向正文、空正文、身份混搭和伪造见证等输入；`source:'model'` 处明确注明没有模型调用。代码没有执行真实网络或数据库并发，说明也没有将这些变形测试称作自然网络竞态。

非阻塞的文字精度建议：顶部 “deliberately invalid wire inputs” 也包含预期可接受的正文正控，可改为 “deliberate adversarial wire inputs, not observed backend responses”。这不是产品代码缺陷，不影响本次范围结论。

## 亲自执行与只读材料的分界

此前本代理亲自执行：基线两个反例；固定 484fc55 的真实 PG 历史预算 3/3、真实持久见证/淘汰/CAS 6/6、2,050 次规则动作与全部事件 JSON 重放；另有 5+2 个真实捕获派生的 provider/client 变形，以及 4 项真实 Chromium/CloudGame 加声明 HTTP 夹具的正文顺序检查。全部原件与限制在已冻结的三个 manifest 中。

本代理没有亲自执行实现代理的三仓认证浏览器旅程、T1 publication 全部组件测试或主代理最终 full gate。对这些材料仅作只读范围/描述核对。同修订旧 null 的怀疑在本代理真实 UI 加受控 HTTP 夹具中未复现，现有 retain/mergeHistory 有效；这不是 PG 自然网络乱序证据，也不需要新增产品修复。

## 最终报告必须保留的限制

- **单 NPC 当前叙事检索上限仍为 10,000 条。** 源码仍在超过上限时抛出 `NARRATIVE_MEMORY_LIMIT_EXCEEDED`。修复的是未来记录不消耗旧回执预算，不是无限当前记忆。
- **H3B2S 历史 false admission 的 expected 0 / actual 1，FAIL 保留。** round-06/baseline.json 与专项 README 均保留，不能用本轮其他准入 PASS 覆盖；本代理没有将它重新执行为 PASS。
- **T1 正向 host/browser 准入仍为 `NOT_RUN_ON_R06`。** 现有 T1 组件测试及明确拒绝路径不等于正向 host 获准，更不等于生产部署；历史作者/host 批准没有自动继承。
- **2,050 次规则准备及完整重放不等于 2,050 个 PG 回合。** 本代理真实 PG 的持久见证旅程到 R349；10,000 条未来行是明确标注的存储夹具，不是 10,000 次实际玩家行为。
- 第一遍浏览器的 R11 卡片窗口超时仍是保留的失败；第二遍删除多余中转后通过，没有扩大原 10KB 窗口。卡片省略不等于完整 story 丢失。
- 没有因此取得外部模型、真人文学评价、通用非干涉证明、未实现世界分支或生产发布结论。本记录不预先批准之后尚未写成的报告文字。

本代理未改主工作树或产品源码。后续秘密扫描校准是另一个明确授权的任务，不属于本次只读审阅，也不能冒充完整最终提交范围的发布扫描。
