# PROJECT TRANSCENDENCE · R03 独立审查综合附录

审查者：`/root/genesis_research`。角色为未参与生产实现的独立反例设计与复核者。本附录由本人起草于仓库外，汇总已保存的证据，不改变既有阶段状态，不授予生产部署或作者批准。

## 一、结论与证据层级

**亲自执行的两套反例分别确认：R03 中间候选消除了实际 v1.2/旧档跨写入者配额超额与真实账户删除死锁；映界伴随视窗初始候选的两项读取顺序缺陷已修复。T1 部分是源码复核及读取实现者实际日志，不能计作本人的独立执行。**

| 证据集合 | 本人的实际行为 | 初始对象 | 候选结果 | 准确范围 |
| --- | --- | --- | --- | --- |
| 主仓 PG 五组 | 亲自编写并运行同一 probe，连接宿主自建 PG17.12 | 固定 R02：3 FAIL / 2 PASS | 构建后中间候选：5 PASS | 真实规则、真实服务与真实 DB；人为控制调度屏障 |
| 主仓首次候选启动 | 亲自启动并记录 | API dist 缺失 | SETUP_FAILURE，0 组执行 | 环境准备失败，不算产品反例 |
| 映界原始五组 | 亲自编写并运行 actual adapter/client/loopback HTTP | 初始客户端：2 FAIL / 3 PASS | 完全相同测试源码：5 PASS | 合成公开契约响应；不含实际 PG 或真实浏览器 |
| 映界最终五组 | 同五组增加两个修复约束后亲自运行 | 原始红例保留 | 5 PASS | 增加失败序号不倒退、全部在途 generation 失效控制 |
| T1 准入边界 | 只读检查代码及实现者日志 | 旧 host approval 不应适用于 R03 | 日志显示协议12/12；普通 HTTP 正控制；3类 host拒绝 | 不是本人的 T1 实跑；历史 browser 正例 NOT_RUN_ON_R03 |
| 工程身份门禁 | 只读检查当前 source/loader/checker/build manifest 设计及已有跨审材料 | 历史身份与工程候选不同 | 未发现本轮改为生产准入；存在明确的 source/dist 信任边界 | 不声称完整运行二进制防篡改 |

每套 probe 的红测、绿测、重复运行和新增联合断言均不重复计数组数。实现者的 R01 三项、R02 既有三十项、R03 主仓五组与映界五组属于不同且有交叉的证据集合，不能直接相加为无重叠覆盖数字；Q/D 的已知根因也不包装为三个新根因。

## 二、亲自执行的主仓真实 PG 五组

### Q1/Q2：v1.2 实际观察与旧档写入竞争

真实 `AuthoritativeGameService.create` 建档，真实规则执行渡船 scan，真实 `ServerTurnService` 与 `CloudSaveService(archiveOnly=true, scopedIds=true)` 竞争。没有用合成增长规则替代 v1.2，也没有手改权威世界状态。usage 屏障在真实 SQL 返回后暂停客户端，不伪造查询结果；通过 `pg_blocking_pids` 检查真实等待。

原账户字节 1678、实际 scan 增长126、合法旧档6211，限额7952。R02 的两种交错都双提交至 **8015 > 7952**。候选旧档先行时，观察写入等待 owner advisory lock 后因 `CLOUD_QUOTA_EXCEEDED` 失败，最终7889；观察先行时，旧档因 `CAPACITY_EXCEEDED` 失败，最终1804。两种交错中另一 owner 的实际 scan 都在第一屏障释放前完成，未把 owner 锁误当成全局串行锁。

失败 turn 的 revision、快照、receipt、event、journal、授权观察均无部分写入；成功 turn 恰为一次提交。

### D：完整账户删除与合法旧档替换

使用实际 `AccountLifecycle.begin → verify → complete(delete)`，只将 OTP 邮件发送替换为内存回调；HMAC、会话绑定、校验和删除事务均执行生产实现。账户里同时存在一次真实 v1.2 scan 的历史。

R02 在旧档行与账户行之间形成实际锁环，PG返回 **40P01**，此次删除成为受害者。候选采用 owner计量锁→账户行→存档行后，两方完成，账户和存档被删除。没有通过公开路径禁止的“云接口覆盖权威游戏档”来构造伪玩家路径。

### A：真实 NPC 记忆 SQL 之后取消、重试、幂等与拒绝

先执行真实 scan，再执行真实 NPC 闲谈。在实际 journal INSERT 返回后、COMMIT前取消。另一个 DB 会话只见前次提交；取消整笔回滚，owner 锁释放；同 key 重试成功且只新增一条授权观察。重复原文返回同回执；同 key 改原文触发冲突；旧 revision 触发冲突。当前 revision 的远端观察被真实规则拒绝，按现有契约有意保存一个拒绝回执，游戏事实和记忆不部分改变。这组在基线和候选都通过，是保护性对照。

### S：真实迟到确定性正文不回退后来观察

实际 `StoryArchive.retain` 暂停 R1 的确定性 fallback，后续真实移动、清障、scan 达到 R4并保存新正文。放行后旧正文写入 R1；正文修订为[1,4]，当前 `ferry_clear`、journal与游戏revision4不回退。最终四个回执、五个规则事件、两条正文。基线和候选均通过。这是实际服务/DB的迟到写入证据，不是 T1、模型调用或浏览器证据。

### 对象与限制

未修基线：R02 本地 `25d0090cd0e55b37b0aec395017162e14d96f70a`，与远端 `7e4d7ae1d2a7bd2eb65b597910e344fee1ee23cd` 具有同一 tree `7889e7fa11575fdb138ac8e480830b5daa3804cf`。

本人候选实跑发生于身份/loader最终调整之前，HEAD仍指向R02基座，配额补丁尚未提交。九对生产source/dist字节在该次运行前后一致，但这个5 PASS不能冒充最终固定提交的结果。root随后在固定提交重建复跑的结论应单独注明执行者与对象。

本配额只计量 `game_saves.snapshot / memory_policy / character_profile`；story、journal、事件与outbox不是该配额的覆盖对象。不能据此声称全数据库增长均受限。当前入口拒绝T1+v1.2，因此未虚构该组合的运行。

## 三、亲自执行的映界伴随视窗五组

I1 使A先发但后读到R5、B后发先返回R4，原客户端按请求发起序号拒绝真正较新的R5。I2 在同R4下让A迟到读取已保存正文、B先返回null，原客户端同样丢弃增补。响应都经过实际主仓 `director.readView` 与实际 `createReader`，但其来源是显式合成契约夹具；不得把这些对象称作真实游戏旅程。

I3验证认证失败、退休scope及切存档后旧响应不能复活；最终增加失败被观察前已在途的更晚ticket也必须失效。I4验证明确历史选择保留、未捕获历史只有正文而不填场景、原正文冲突不改写。I5用实际loopback HTTP server验证固定只读URL、Host/Origin、重复认证值、捕获cookie隔离及内外scope错配；未用真实会话或真实用户数据。

修复只读确认：同scope先按权威revision前进；旧ticket同revision仅补正文、不覆盖较新场景；`applied=Math.max(...)` 保留失败序号水位；失败递增generation；跨scope仍需新鲜ticket并拒绝退休scope。两项红例经完全相同原始测试源码复跑为5 PASS，再增加两项约束，仍是同五组5 PASS。

证据已归档于映界 `packages/playable-loop/companion-r03/evidence/independent/`，含日志、输入哈希、前后client差异和复现夹具。证据目录无node_modules、符号链接或会话cookie值。含合成cookie常量的重复test副本未归档；原始test由正式最终test+反向patch逐字重构，已在临时目录验证目标哈希，没有新增功能测试计数。

## 四、T1 独立只读复核边界

复核文件为 `tests/e2e/t1-admission.mjs`、`scripts/build/t1-authority-ci.mjs`、CI及实际 `index.ts`/preview loader。新 `T1_ADMISSION_R03_BOUNDARY=true` 显式、模式互斥并拒绝production测试上下文。普通工程review的正控制确实经过HTTP guest、建档、接受回合及保留正文；之后在专用DB安装pending SQL，分别验证普通review+T1、v1.2+T1、合法历史格式approval+R03实现的真实host拒绝。

本人读取实现者PG17.12日志确认协议文件12/12 PASS、三个预期诊断、两实例清理与五表行数before/after均1/1/1/0/0。最终字段是 `rejectedHostRowCounts`，不声称数据库内容逐字相同。历史T1浏览器正例明确 `NOT_RUN_ON_R03`；旧A/B/C分支保留，CI当前以不同名称运行边界检查，没有把拒绝当作浏览器正例。

此部分**仅源码与他人日志复核**。没有将这些执行归为本人的独立PG实跑。完整记录已复制到主仓 `docs/research/transcendence/round-03/r03-independent-t1-review.md`。

## 五、工程身份门禁的剩余风险与本轮闭合方式

当前工程身份literal source pin为 `sha256:9ddec0bb5d0afc255997c701e204e76b3420f83461edaed1e813ca92c0d669c3`，aggregate pin为 `sha256:cb25373b488824cc46f37ff16dbf94182eefa48a030cacee69042e2dbfe9aede`。source组合保留历史35项AST manifest/normalizer并补47个原字节绑定；历史作者批准和冻结规则未被新工程scope冒名替代。此信息来自本人只读源码/已有跨审记录，并非本人重复执行了root的mutation harness。

**source pin不是完整运行二进制防篡改证明。** 现有loader将本地TS/JSON源码摘要与运行时P1导出的数据aggregate匹配，但实际持久化dist模块、全部编译包和全部依赖没有逐字作为这个loader的准入条件。例如保留正确源码而混入旧 `npc-memory-turn-transaction.js`，其函数实现不属于P1数据aggregate，不能仅靠source pin排除这种混装。这是源码与运行产物之间的构建来源边界；此处为静态分析，没有伪称已运行篡改实验。

`transcendence-r03-identity-check.mjs` 会检查实际workspace包解析路径在当前checkout内，记录相关dist摘要；这些是验收检查，不能扩大为每次运行的完整包真实性证明。`write-review-bundle.mjs` 对clean提交的输出生成逐文件哈希并核对build provenance；它不等同于独立可复现构建证明。拥有本地源码/二进制改写权的人同样可以改loader及pin，不应把这套工程身份机制宣传为针对本地恶意改写者的安全隔离。

本轮合理闭合点是：**同一固定提交的fresh build、实际解析路径、明确的dist哈希、受控自有进程/PG/browser验证，再把实际运行对象归档。** root已接受这一边界；不追加通用构建认证框架，不改变生产准入，也不将本附录当作发布许可。源码身份与部署/作者批准保持不同责任范围。

## 六、未运行、不可扩大或不应继承的层级

- 本人未执行主仓/映界联合真实浏览器；root的后续PG+UI+伴随页材料须独立标注。
- 本人未执行T1协议/host/browser；只读取实现者日志。T1+v1.2入口拒绝，未运行该组合。
- 未运行生产部署、真实邮件、外部模型、图片生成、真人体验或真实计费。
- 未做ambiguous COMMIT传输故障试验；没有把原子取消对照当作此项覆盖。
- 没有实现或验证再堵塞、晚知早事、新分支等未有可达入口的玩法。
- 映界捕获历史只在本窗口中保留；没有完整历史场景重建、刷新后持久回放或全分页历史的验收声明。
- R01修复在本人PG候选里已实际前移执行，但最终跨仓交付是否冻结、验证和发布，以root的固定提交/CI/浏览器证据为准，不从过往轮次自动继承。

## 七、具体文件SHA256与证据定位

### 主仓PG证据

探针 `tests/integration/r03-independent-quota.mjs`：`9d591ead32734e37bf7bf0b8ede07a7f2aacf637868e8266e08544da902346a2`。实际基线、候选及首次准备失败的原始文件：

| 文件（主仓 round-03/evidence/） | SHA256 |
| --- | --- |
| `r03-independent-baseline-red.json` | `23e439f40e494bef9f22f2d0ec2e56086b4b4f67ff4f77314c38f1fe4e5656db` |
| `r03-independent-baseline-red.log` | `95691717aebf3b2cf5378d38080ad0caa07cd1214717a6d1f1f2fef59910acb9` |
| `r03-independent-candidate-green.json` | `2a18d3bb2522ceaf3786c38812c3e04f4b11f56dbf9ba06f90ff1f6fa38313a6` |
| `r03-independent-candidate-green.log` | `3ac7aab9804eb6bf0a9b1be83d3bbc3a6143ccb387c304359343e61bae67b312` |
| `r03-independent-candidate-setup-failure.log` | `57c24ba71ebf5b80da1b9db486880c258524cc7e0d75ebccc9bc176566be5afa` |

候选PG实跑记录的九对source/dist逐文件摘要如下；这些精确标识中间候选，不替代最终build的产物清单。

| services 文件 | source SHA256 | dist SHA256 |
| --- | --- | --- |
| `account-save-lock` | `6fde51856941c7033d87da682aada2918cff582d8fed36aec6f63a1950692ef9` | `74d89e0623645f6545826166a3047da7199e430fe881b5c5db0e5e4a8ff90a85` |
| `postgres-cloud-save-repository` | `11e54ed36c4b29566e420b85c9c13164e127f981b64165c5f146239dd5d1044c` | `e6a3db374fafa85d467eb50658291d14cedc257f3e756a6a29ff698500572c83` |
| `postgres-server-turn` | `bf3f3f7b08a733a5bec2d45667f48a02cf03327cadc1f3d2f0f494794a9b6d6e` | `ebf8e2dd45e5bf07dede1944c5e722ddac491ee63de0de5a57cc0ad96519dbc8` |
| `npc-memory-turn-transaction` | `ac7176324291f6acde35f801117b9401b8a3e237d677080d69f0298b564f38df` | `8513bbdd82d04a775d910b1288a37d6086647922efcd3c821e0502cd01ba7783` |
| `server-turn` | `29a2de0396ffced3cffdb851a23395226522170f147731ff8944aa5d2662fffe` | `e9d541d4397377976b1ebc9b83b144f58de77fe9e46430a94a6a471aab4d7cf4` |
| `prologue-v12-review-plugin` | `4783265fe8a7d5bf2f8d8d32d363eb911a6676701cfb5e3db7551d73348a56fe` | `fc9363fc3144d6b77c422073f31577624e64365506c774820c0b54a9e39176ba` |
| `prologue-v12-observation` | `124b33c0acb4e7b26a7334ad54e6c89d9d12ef352b9efa5965654a3b12042751` | `549d3794f088f4c1ef797f40faf51b036b3ef9e513382f9a387f6bab26f25886` |
| `account-lifecycle` | `436de3d23a91c9e6a1fa5178240bdcbec5cd48d695a1b9caebf86f169384fce0` | `06c5835c6ab72696bb13bbe849dd7a8efde82813cc422ba64cfe80cece23ea2e` |
| `story-archive` | `ecda44661d6016d6f450304322c44c108b790ab6dfcc0442bc1ab8355b7a6d73` | `fbe989160d4ef8455fa09ddfff7c184e76d8a4f51652c876446655e7bbfccf43` |

### 映界证据

| 对象 | SHA256 |
| --- | --- |
| 原始独立test | `c827b8704a2cc4ef73f4190aac172a98f256d57e6adaca52dab77aa1772197a7` |
| 最终独立test | `bf38fd7687f6e96a305e9aac41d9ba0f9564ffe2c4784eba2e96909bb5ada93c` |
| 修复前client | `6e66a930c351c6e714b38a3980d425549bf589da281183840ebe7ee0cacd3652` |
| 修复后client | `d92f0f1cf21799d342ec7025a225739ea4df57a967aef4c085de33f252496e00` |
| adapter | `6a8a84899b63d301ff1fe4095b3ec0475e54f700dacf31e819761583719d565c` |
| host | `6ffe786c9ce1573566814fc6327acc0553485a39900db7b9889841582e367ea1` |
| 主仓actual readView源码 | `e7c1d3a6d8b9e18a1d22166746a579446ec3287139b8d0fb505d052c58a3cd25` |
| `evidence/independent/r03-companion-independent-red.log` | `2c0dd20cde4c6f123ed1e0eaf8baf5500fba2b181be9f2aff79e83a52d6f90c3` |
| `evidence/independent/r03-companion-independent-green-original.log` | `9de3a817f7fefe2d8d4bba67c44e21b0ad8ec4a363e978be428923ccad129b16` |
| `evidence/independent/r03-companion-independent-green.log` | `f58a29100afc79475518f99b4b2e4f2bd2cab8d6bd5e8c9da1e5692ffc962f6c` |
| `evidence/independent/manifest.json` | `ba370bc81f0d34942822305c797399aa038ceef55faa5d9381e82164f0107ca5` |

每个伴随日志旁JSON给出当次全部输入摘要及前后稳定性。初次运行manifest为PENDING；factory注入并未运行官方host pin路径，不能以此宣称官方伴随入口已开放。

### T1日志只读核对与复核记录

| 文件 | SHA256 | 本人行为 |
| --- | --- | --- |
| `r03-t1-components.log` | `5dc1e8b7bc0f94b87900587039f28e5d2b08e94d4012aaf0d5fe24ad61d9dfbf` | 读取实现者日志/JSON，未重跑 |
| `r03-t1-boundary.log` | `1848c199bfec96dae878d77f69d4d9710d13409941c907863d3ca97e84b5e5f5` | 读取实现者日志/JSON，未重跑 |
| `r03-t1-boundary-evidence/r03-admission-boundary.json` | `c99607cee3d85fb962c6c435fdab269f6be3b3b93fd6a42ffce7e40efab558da` | 读取实现者日志/JSON，未重跑 |
| 主仓 `round-03/r03-independent-t1-review.md` | `6135126226780081c09e8516e5b7894cea7da7b0382af6b56e89bf4a8f066d96` | 本人撰写的只读复核记录 |

## 八、凭据扫描误报核查

主仓secret gate对独立PG probe两条AccountLifecycle构造调用的generic-api-key报警已只读核查：检测器把变量名`secret`之后的第4参数policyVersion字符串视为key。该参数实际是公开测试policy标识；第3参数来自同组固定公开合成HMAC材料，仅用于专用PG内测试OTP。临时session token由随机生成，只入库其hash且未写入日志。本审查没有修改probe，以保留红绿同字节。root负责仅对精确文件、指定规则与两条完整调用行的AND范围处理误报，并保留初次失败；这不能扩大为整文件或全规则放行。

本附录不提交代码、不改production实现、不把源码复核改写为未执行的测试通过。最终提交归档与联合浏览器完成后，root可在其正式报告中添加最终对象和执行结果，但应保留以上各组实际执行者与证据边界。
