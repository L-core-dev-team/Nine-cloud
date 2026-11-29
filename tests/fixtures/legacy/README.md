# 旧档测试样本

此目录只放人工编造的数据，供 S2 迁移与恢复测试。`native-v1-empty.json` 是现版 `JIUXIAO_SAVE` v1 导出包的最小有效结构；`legacy-chat.json` 覆盖旧 JSON 对话及 `status`、`intel`、`memory` 原文。姓名和剧情均为测试文本，不来自玩家存档或待审世界资料。

迁移测试须检查：原始字节可下载；导入后的消息与附加原文逐字保留；失败时旧 `localStorage` 键不变；重复导入有明确处理；无密钥进入导出包。`legacy-chat.json` 不含完整结构化物品、NPC 和时间，迁移不能凭空补全。真实私档不得提交到仓库。若需针对真实档排查，仅在本机记录路径、SHA-256 和授权状态，不复制内容到测试日志或 PR。

未来新增样本时，在此说明来源、格式、预期结果和脱敏方法；原始私人内容不能通过简单改名后充当夹具。


R1 恢复三份人工样本。`native-v1-local-save.json` 覆盖带排队行动与旧档归档的 v1。`legacy-library.json` 覆盖历史 localStorage 库与不安全 ID 的净化。`legacy-page.html` 验证文本提取保留可读原文及实体字符，脚本与样式不进入结果。现有与新增样本的规范化往返都在 `apps/web/src/legacy-golden.test.ts` 中执行。
