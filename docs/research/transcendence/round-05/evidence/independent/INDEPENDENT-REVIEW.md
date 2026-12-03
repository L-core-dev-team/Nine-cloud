# R05 独立对抗审查记录（固定候选验收）

审查者：真实子代理 `/root/r05_independent`。本代理未修改三个仓库的产品实现；编写、冻结并实际执行了此目录中的对抗探针。root、backend、Genesis 代理负责实现。下面是对运行证据的解释，不是生产验收或作者签名。


## 最终结论与确切边界

在固定主工程 `dff8d3213b6e84c29554e650b4ee480e58194d46` 上，本代理实际独立执行六组 **17/17 PASS**。Node v24.22.3 / PostgreSQL 17.12，owned harness 退出 0；开始与结束主 HEAD 相同、产品工作树 clean。覆盖 API/core 源码、编译产物和依赖声明的 **540 文件清单**前后摘要均为 `9e291f28ca17eb4be43d791e5d6ff53cc5fd5540957e963817f37e7ed69503b1`。此清单的确切目录见冻结 wrapper，不冒称浏览器资源或所有 node_modules 已逐文件审计。

最终 provider 仓库 HEAD：Genesis `8a3a9160e53a548a97e101109bbedb439c2834e0` / tree `60a34e4abb4ef8d2fcf9604a7e18f4aa0a5e7b92`，Yingjie `20b9c56286e016322bfdad38c4ea42233495d7f9` / tree `10a52355efd42c68aa50da8a485a091c5a84fe40`；实际 entry 字节仍分别为下文的 42b... / 921...。文档 HEAD 的变更没有被当作产品能力变化。

在所测数据库快照、恢复、跨仓提案/回执、有限公开投影、visual plan 与代码加载边界内，没有剩余阻断反例。结论支持审阅这个**非生产候选**。浏览器、真实 cookie、像素、人类体验、外部模型、部署及全世界非干涉证明不属于本代理的 17 项结论；其他执行者的验证应独立引用。

## 已实际发现并验证修复的缺陷

1. **普通读取混合数据库快照。** 固定旧 runtime `79dedeeac185d84abdf39c21a492ed048fbd87fd` / tree `b02395d4c4136814121cbe17f38a99df57afd04c`，读到存档 R0 后暂停真实 SQL 返回，另一实际规则回合成功提交 R1，再继续读取。旧服务抛出 `GAME_CHANGED_DURING_READ`。候选读取同一连接上的短 RR 只读事务后，允许 writer 继续成功，reader 得到一致的 R0。没有要求 reader 必须读到响应完成时的最新状态。
2. **恢复回执与包装修订不一致。** 同样固定旧 runtime，先读取 R0，原请求在随后真实数据库查询前提交 R1。旧 HTTP 路由返回 `200 confirmed`、包装 revision=0、receipt resultingRevision=1。修复后同一冻结 v2 排程返回一致的 `unknown/R0`，提交后的新读返回 `confirmed/R1`。未用“把 revision 调大”的方式掩盖两个快照。
3. **新 Experience 契约误拒绝已有线索段落。** 合法移动、观察获取 `clue_rockslide` 后，真实 `content.text` 是数组，初稿契约只允许字符串。实际 `readExperience` 抛 ZodError，证据在 `budget-red.json`。实现方保留旧段落数组，后续同一探针实际穿过该路径。
4. **跨仓正文复制使有效历史整体不可读。** 两条各 98,000 字符、294,000 UTF-8 字节的显式大小测试正文，通过真实 `StoryArchive.retain` 留存。旧 Genesis provider 把全文再复制进 memories，core 597,953 字节变成整合后 1,188,819 字节，真实 HTTP 503。第一版修复同脚本返回 200、601,624 字节；最终固定 typed provider 再跑为 **601,668 字节 / HTTP 200**，正文逐字保留。大段文字是合成边界 fixture，不能解释为实际模型生成、文学质量或真人体验。

## 固定脚本与结果

| 脚本 | 固定 SHA-256 | 已执行结果 |
|---|---|---|
| `atomic-read-adversaries-v2.mjs` | `249cd9bcd88a174a527cd0200f84a285c1452fbff4ecfd18f61992104790ee4d` | 旧 runtime 2 FAIL →候选 2 PASS |
| `experience-budget-adversary.mjs` | `1e6f32b6c1654123d5c2f8a599911a6f8ccc77fd964ae2a5d9f8ab1248916cb6` | 初次 schema FAIL；随后旧 provider 尺寸 FAIL；新 provider 1 PASS |
| `cross-runtime-adversaries-v2.mjs` | `fed4d23d98d850e173a22e37bbca178c3223ceef624492316e522d1b51de0d4e` | 6 PASS |
| `host-public-boundary-adversaries.mjs` | `5ff4a5a79fde3b27ccbf4676095413b021ea369b9e2d4930991ea972cbe68875` | 2 PASS，含 29 对限定差分 |
| `three-repo-visual-adversary.mjs` | `9d7cdfee466d7f93eb08a68e03c0647fb2686da64f09e3b24f434aab0a210d96` | 1 个完整纵向场景 PASS，含 6 个 wire 拒绝反例 |
| `provider-loader-adversaries.mjs` | `4c4d3d39322ed994a551d57435304f1dca01f0300f82b1db548bfb1078649094` | 编译的 pins 更新后实际 5 PASS；此前 setup 失败不计 PASS |

第一版 `atomic-read-adversaries.mjs` 及原始红证据仍保留。它在旧 readReceipt callback 排程，不适用于取消该 callback 的正确原子实现。v2 改在共同真实 SQL 边界排程，独立重跑旧红后冻结，同一 v2 文件才用于候选绿；没有把不同脚本称为同字节红绿。

## 实际跨仓闭环

`cross-runtime-v2.json` 记录真实 PG、真实规则/事务、真实 Hono HTTP 和实际 Genesis module：

- R0 选定机会后，另一请求推进至 R1。旧机会提交收到 409 REVISION_CONFLICT；没有自动提高 expectedRevision，也没有增加回执。
- 回到 R2 后重放原 R0 请求，恢复原 R1 回执且 duplicate=true；同 key 改 text 返回 409 IDEMPOTENCY_CONFLICT，数据库保持 R2/2 receipts。
- 同一 R1 的确定性正文稍后留存，当前 history 可见，receipt 与 memory ID 不变。正文由实际版本化 fallback 渲染，没有模型调用。
- 9 个错 save、规则、修订、场景地点、回执键、事件和重复 action ID 的 wire fixture 被拒绝；未授权额外字段的两个值不改变 provider 输出。
- 匿名、expected-owner 不一致、另一 owner、错 save、已关闭 fixture 账号无法读出体验和回执。HTTP owner resolver 是明确 fixture；这不等于实际登录 cookie 验证。
- 实际 typed acquire R1 → move R2 → typed return R3，拾取机会已消失后，保存的原 typed 请求仍恢复 R1；同 key 改 quantity 返回冲突，物品仍为 1，数据库仍 R3/3 receipts。

`three-repo-visual.json` 进一步实际执行：创建 R0（地点不支持）→望气台 R1（没有当前观察证据，拒绝画面）→scan R2（堵塞画面及公开线索描述的鸟层）→合法绕路清障 R3→返回望气台 R4（清障画面，无旧鸟层，说明鸟位置尚未呈现）。两 provider 都使用同一公共 revision。其 6 个 wire 反例包括未知 clearance、历史线索冒充当前证据、伪造清障、清障后旧 blocked fact、混修订、未审规则。

四份 `fixture-r*-experience.json` 是该真实 HTTP 运行的原公共响应体，无 cookie，供前端测试使用。浏览器画面/像素、图像解码及实际 cookie 登录不由本代理冒认。

## 隐藏事实边界与限制

`host-public-boundary.json` 从三个实际合法起点，加一个明确声明的同地点已知 crow 反事实起点，改变 creationRequestHash、fatigueCount、staminaDayIndex、effectFlags、ferryState、obstacleState、locationGraph 及远处 NPC presence，共 29 对。每对先验证 `playerSave + worldView` 相等，再验证主仓候选建议相等。

这些是 schema-valid 的定向反事实投影测试，**不是 29 对完整合法游戏历史，也不是通用非干涉证明**。特别是当前真实清障规则会在同次提交公开 quest 完成，不能把“只改 private obstacle 不改公共 quest”的反事实叫作已经发生的生产秘密泄漏。

collectedSources 正对照能够改变拾取建议，本探针另实际执行 acquire，证实公开 `item.acquired` 回执包含 sourceId。该字段记录玩家自己的已揭露行为；不能只因为它没出现在当前 worldView 就把变化判为未知秘密泄漏。完整历史等价、未来自主世界演化、时间侧信道和通用机会筛池安全仍未证明。

初查曾怀疑两个来源产生同 ID combat 建议；真实合法路径没有成功构造到该重复状态，现候选 Map 规范化在反事实中保持等价。未将猜测写成合法可达缺陷。

## 加载与 UI 边界

静态已读真实 `experience-providers.ts`：校验字节哈希后 data: import 这些确切字节，路径 realpath 限定在配置根内，双 provider 共用深冻结公共 core；明确是受信任、固定代码，不是任意第三方 JS 沙箱。`provider-loader.json` 已实际 5 PASS：成功装配两个实际仓库模块；部分/相对路径/生产配置拒绝；篡改代码在任何副作用执行前拒绝；字节相同但 symlink 出根拒绝；真正读取模块文件后、返回实际字节前替换磁盘文件，仍执行已核验字节，磁盘新代码副作用未执行，新一次 load 则拒绝不匹配。排程 hook 只在独立临时文件做真实 I/O，并显式确认触发，不替换产品代码或返回假字节。

交给 root 的浏览器竞争性排程：R1 已显示后迟到 R0 不可倒退；同修订已发布正文不可被迟到 null 覆盖；当前 scope 收到 401 后，先前迟到 200 不可重新显示私有内容；账号/档案切换后旧正文与 visual 不可写入新 scope 缓存。root 的浏览器证据不能算本代理独立复跑。

## 复现方式与身份

所有 PG probe 使用项目现有 `scripts/dev/transcendence-r02.mjs --probe`，在同一进程树创建、迁移并清理自己的 PostgreSQL 17.12 临时实例；没有连接生产或用户数据。通用命令：

```sh
NODE_ENV=test JIUXIAO_TEST_PG_BIN=/absolute/path/to/postgres/bin \
node scripts/dev/transcendence-r02.mjs --probe /absolute/evidence-directory \
  /absolute/probe.mjs /absolute/built-main-repo /absolute/result.json [provider module paths]
```

具体 source/dist hashes、HEAD、tree、执行时点、限制及 sourceStable 在各 JSON 中。阶段执行期间主 HEAD 仍是 R4 文档起点，工作树有 R05 改动，因此不能用旧 HEAD 单独标识这些阶段候选。最终已在完全 clean 的固定提交 `dff8d3213b6e84c29554e650b4ee480e58194d46` / tree `db3068eb577a5d13dc088c94ab938725f1169857`，用相同六组冻结脚本实际重跑 **17/17 PASS**。此报告不继承历史作者签名、不批准合入或部署。

loader 首次 setup 抛错前未跑 case；探针原 finally 把空集 every 写成 PASS 的统计缺陷被识别。`provider-loader-setup-raw.json` 保留原输出，`provider-loader-setup-interpretation.json` 明确更正为 SETUP_FAILED。后续探针已要求全部 5 case 且无 setupError，不计入任何实际 PASS。


已实测 provider 代码提交：Genesis `4c8fcca3963221abe5639258f77edb0275548976`，entry SHA `42b686532917aad6a96a22ed654984cf2e237cdde044ab09f883d021cd6fc3a9`；Yingjie `dbae97f6aa9a4d88ced18a110216f8311b86985f`，entry SHA `921c5d44f4fe51bd3ec5d1a6b741b7028d99361865aa29fec72fda9c9b29b204`。两者的实际双provider运行与loader通过；预算第一次绿使用此前 entry e851...；最终 `final-dff8d321/budget.json` 已对 typed entry 42b... 实际复跑为 601,668 字节，不以旧绿替代。


## 前端独立反例的交接（分清执行者）

独立审查提出：将合法 blocked 原响应中的全部规则身份同时改成一个未审规则，保留旧 picture eligible=true，单纯“各处身份一致”不足以说明图片已审。该反例由 Genesis 代理在实际前端 reader 上继续冻结、执行并交 root 修复；其工作记录为 `r05-genesis-review/client-visual-scope-{red,green}.json`。其报告称 3 PASS/5 FAIL → 8 PASS，并补了旧 token 与新 frame 的生命周期绑定。**这些前端执行数不计入本代理的 17 个独立 case，也不冒充本代理浏览器复跑。** 本代理的贡献是原始竞争性反例设计与源码审查，执行与修复身份保持分开。

最终验收身份以 `final-dff8d321/suite-manifest.json` 和 runtime-files 前后清单为准；阶段报告保留原始身份与时间。
