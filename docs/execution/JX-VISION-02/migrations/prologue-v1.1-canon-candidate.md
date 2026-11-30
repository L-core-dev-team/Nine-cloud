# 序章 v1.1 隔离候选

R1-1.1 继承现行序章规则引擎、时间、NPC 见证与记忆模式。新存档使用独立规则与 Canon 三元组。已发存档的创建幂等键和规则身份保留，读取候选存档时核对其新 Canon 工件实际字节摘要。

## 已实装的裁定

- 缺陷 1 的五个线索名来自作者 D7 裁定。v1.1 内容包提供一个统一标签表，旧内容及旧规则指纹保留。
- 缺陷 5 按 D6 读取避水符权威效果标记。灰羽鸦的结算继续由冻结规则引擎完成，礁石小径视为准备位仅适用于当前保存了避水符效果的 v1.1 存档。体力、心力、撤退、夜间伤势和可达性由原引擎判定。
- 缺陷 6 的四条文本修订为独立公开结构候选，正文与分栏同时清理。Canon 1.0 工件及历史签署保持原样。候选检查确认 34 条、拒绝编辑标记与未知的原版漂移。产物标记 receiptsComplete=false，正式发布须完成相应版的作者审核。无需恢复双作者签收。
- 新候选以服务端隔离运行时装载。生产启动继续独立应用既有规则批准制度。历史角色与规则数据无需回填。

## 复现

设置 `NODE_ENV=test` 与 `JIUXIAO_PROLOGUE_V11_REVIEW=true` 可在隔离宿主创建新规则档。拥有该档的会话可通过浏览器从行旅读取实际绑定 Canon，旧档进入正式世界书。在项目根目录运行这些命令。本机检查四条候选路径、Canon 两项及旧规则回放。最后以 PR 同一提交的全套验证为准。

~~~sh
node scripts/build-canon-runtime.mjs --check
node scripts/p1-frozen-rules.mjs --check
pnpm exec vitest run apps/api/src/services/prologue-v11-review-plugin.test.ts packages/content/src/canon-runtime-v11.test.mjs packages/domain/src/prologue-v1-frozen-replay.test.ts
~~~
