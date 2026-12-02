# R03 URL 续接与历史措辞最小修复：独立只读附录

审查者 `/root/genesis_research`，未参与生产实现。本次没有修改主仓或映界文件，没有启动host、PG或浏览器，也没有再跑五组独立组件测试。采用只读源码比较与读取既有执行记录；这些行为不得记作本人独立浏览器实跑。

## 结论

**未发现阻塞性问题。URL续接补丁保留既有scope/迟到响应边界；历史措辞明确指向被选快照；root的同原字节浏览器脚本已记录红→绿。**

已逐字比较修复前后 `export function mountCompanion` 之前的代码，包含完整 `createViewSession` 状态机，字节完全相同。此次补丁未改发起序号、revision比较、generation失效、retired scope、history冲突或迟到正文合并。独立五组的源码也仍为此前bf38fd76…版本。鉴于变更只在消费者呈现和URL写入，且已有专门新DOM反例及真实浏览器续接红绿，没有为增加数字而重复这五组。

## URL更新边界

`replaceState` 只位于 `session.accept(ticket, response)` 返回true之后，目标ID取已接受的 `session.current.saveId`。不取未经核验的输入框值；也不在connect点击或请求发起时提前写URL。旧存档/旧generation/retired scope的响应被accept拒绝后没有URL副作用。接受与写URL之间没有新的await，不能在这两步间被另一请求异步替换当前会话。地址为固定同源 `/?saveId=` 加已校验存档ID，没有任意URL或跨源跳转入口。

invalid/denied连接清空视图时保留上次成功URL，符合此次“只持久化成功选择”的边界；它不意味着失败目标获得显示权限。相关新增DOM测试覆盖：等待授权期间不变、第二档成功后变、旧档迟到不能改回、重建页面读取第二档、非法输入/401不改地址。

## 历史文本边界

清障说明由 `past` 与当前所选 `entry.capture.view` 决定。历史两种分支均写“快照时点的公开记录…”，当前两种分支保留当前用语。当前修订进展时已选历史仍使用原capture，因此没有借措辞修复重算历史状态。缺失capture的历史场景依旧隐藏，仅显示档案正文。这是呈现文字的时间标注，不是新的事实生产机制。

## 浏览器脚本只读检查

`browser-journey.mjs` 的创建及六次行动均经真实主UI和实际HTTP POST；接受回执、连续revision、确定性正文与公开视图逐项校验。脚本没有UPDATE数据库、构造世界状态或替换/view JSON。

迟到响应控制使用Playwright `route.fetch()`取得真正R1响应，读取body摘要，等待后以 `route.fulfill({response})` 释放原响应；收到后再次检查response body SHA256一致。它是真实HTTP响应体的传输延迟，不能描述成另一个PG并发写入试验。真实URL反例先读取地址，再真正reload并观察实际加载存档，因此不是只检查浏览器字符串。

异常处理保留phase、固定错误代码、错误消息hash、截图与既有check，不把失败测试改为skip；共享HttpOnly会话只记录存在性，不保存Cookie对象/值。报告中request key仅进入不可逆receipt摘要，不作为明文证据字段。

该旅程验证的是同一真实认证上下文下两个存档的切换。它没有执行跨账户登录/登出、会话过期、同修订异步模型正文等新场景；这些不能从“scope改变”一词自动继承。窗口重载后的旧正文无场景状态是明确验收内容，非完整持久场景历史。

## owned runner 与二进制证据范围

`owned-journey.mjs` 在单一自有进程树中启动主仓隔离宿主、伴随页及浏览器，避免不同exec的loopback隔离；只给主仓传owned PG二进制路径，不接任意数据库URL，环境白名单不透传模型/生产凭据。结束时仅终止自己的children并读取主宿主清理结果。

它在开始和成功结束时分别枚举并hash主仓API/Web/工作区包的dist普通文件，要求集合摘要相同；另重验上游源码tree/digest。这证明该受控旅程期间所记录产物未改变，不能证明任意dist都由所述source可复现生成，更不能将source pin称为全运行二进制防篡改。walker只记录普通文件/目录，不把外部依赖或符号链接目标当作全量受审依赖；本轮实际模块解析/构建和受控运行是配套证据。拥有本地改写权者可改loader的信任边界仍然成立。

## root实际红绿记录核对（不是本人执行）

本人读取 `r03-companion-browser-owned-red` 与 `r03-companion-browser-owned-green` 的browser/owned JSON：

- 红：7项PASS、URL续接1项FAIL，六次真实UI行动。第二档已显示后，URL仍为第一档；实际reload回第一档R5。最后的无pageerror检查因前项失败未执行。
- 绿：相同浏览器脚本字节，9项PASS、六次真实UI行动；URL和实际reload均保持第二档R1；无未捕获pageerror。
- 红绿主仓执行HEAD均 `b6ca59b9e0003203615e504c76c6b8cfd4eb5ac5`，tree均 `b02395d4c4136814121cbe17f38a99df57afd04c`，source digest均 `sha256:f0bc0822a95fe327f11d148b8b38136ff3b7db83a2c761eb6ca0caac210d1519`。manifest reference commit可以不同，但受检tree一致；不把等树误说成同commit。
- 红绿主仓built集合摘要均 `44fa8ec6dae381db3791f85a1d7e7200ebfa1844cbf22b2c43b6dd8ea63e7098`，两个owned结果都记录清理完成；红browser退出1，绿退出0。
- 另读取实现者DOM组件日志：其新三组先2FAIL/1PASS，修复后与既有测试合跑31PASS。此31包含此前独立五组，不是新增31，也不是本人执行的31。

## 精确字节

| 对象 | SHA256 |
| --- | --- |
| 修复前client | `d92f0f1cf21799d342ec7025a225739ea4df57a967aef4c085de33f252496e00` |
| 修复后client | `102ad0e896fbf1794acc558fd8562fc3fe8f1bd1be1516c2db156b24b5aa2e79` |
| 最小差异 | `8e15ee81f9175a05dd22c0b050e10a65467f36cd79916f39d7f1503861c98389` |
| browser-journey.mjs | `0bc2a0f8b163394ffd0521f67936c0afddad2ba45da0e1a03ee86a38f7ec96ed` |
| owned-journey.mjs | `0fcf846cec3829885036c6ff1925d14b8836f9e3bac3b95f49b16696f846601b` |
| DOM测试 | `f1c7c92225146a4e6ee973a064f81e90431de85ec3d126b3119dbc947e8b0b21` |
| 独立五组源码 | `bf38fd7687f6e96a305e9aac41d9ba0f9564ffe2c4784eba2e96909bb5ada93c` |
| browser红JSON | `b722cfa611ab487a72d06d6ac80f1811e5cb72e3f01be651dabf57182dbf39a2` |
| browser绿JSON | `52550ed5181e45ee90171b5e8cece6e3b91817fbb62ecc4233534756f3d3961e` |

本附录只补充本次最小修复和root真实旅程的日志核对。此前本人独立PG五组、伴随组件红绿和T1只读复核继续保留各自执行对象与角色，不因后续浏览器通过而重新改写其层级。
