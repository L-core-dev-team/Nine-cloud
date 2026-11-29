# JX-NARRATIVE L4c：文学导演、人物灵魂与原创叙事

状态：L4c 候选。叠在 #137（`narrative/jx-narrative-l4`，head `e4e8c398`）之上；**文学研发层候选，不是 Canon、不是产品能力、未接入生产、未合并 main**。本轮无真实付费 API 调用，无旧留出题复用。

## 一页结论

- L4c 的第一件事是写戏，不是加规则：先交五篇完整原创（《残灯录》《断水》《天劫在城外三十里》《鞋样子》《焚稿》），再从成品反推方法。
- 文学导演＝叙事机会识别＋场景意图构造＋决定不写；人物灵魂＝七核生成＋五账关系＋幕间 agenda＋声音演化；不可靠叙述分四层（人物版本／记忆偏差／制度叙述／世界真实），世界真实永不进人物之口。
- 最小原型落地两件最缺的机制：**动态线索召回**（open 线不堆爆 prompt、hidden 永不召回、信号不丢失）与**幕间人生步进**（确定性、可回档），89 项测试全过、tsc 干净、夹具零漂移。
- 校验协作给出五个合法样本（S1–S5）；误伤修校验，不修文学。
- 自评不构成采用；L4d 用新题面、新冻结配置、独立盲评。本轮作者不得出题、不得任盲评。

## 阅读顺序

1. **先读作品**（[works/](works/)）：独立篇从任一进入；连续叙事读[《残灯录》](works/01-残灯录.md)，多视角读[《断水》](works/02-断水.md)，宏大读[《天劫在城外三十里》](works/03-天劫在城外三十里.md)，时间读[《鞋样子》](works/04-鞋样子.md)，荒诞读[《焚稿》](works/05-焚稿.md)。
2. 再读[逐篇编辑自审与精修档案](works/EDITORIAL-REVIEW.md)，对照初稿提交 `adcf7d93` 查实际修改。
3. [L4C-LITERARY-METHODS.md](L4C-LITERARY-METHODS.md)：从成品反推的新技术卡与编辑工序。
4. [L4C-DIRECTOR.md](L4C-DIRECTOR.md)：文学导演设计（场型、节奏、视角、非线性、机会识别、转换链示例）。
5. [L4C-CHARACTERS.md](L4C-CHARACTERS.md)：人物灵魂、五账关系、幕间人生、声音演化。
6. [L4C-RESEARCH-NOTES.md](L4C-RESEARCH-NOTES.md)：研究谱系与外部核验来源。
7. [L4C-ENGINE-MAPPING.md](L4C-ENGINE-MAPPING.md)：接口映射、合法样本 S1–S5、工程任务 T1–T8、原型说明。
8. [L4C-REPORT.md](L4C-REPORT.md)：自评、缺陷、DeepSeek 接续入口、L4d 边界、恢复入口。

## 最快核验

```powershell
corepack pnpm --filter @jiuxiao/contracts build
corepack pnpm --filter @jiuxiao/content build
corepack pnpm --filter @jiuxiao/domain build
corepack pnpm --filter @jiuxiao/api exec vitest run src/narrative-engine
corepack pnpm --filter @jiuxiao/api run narrative:fixture
corepack pnpm --filter @jiuxiao/api exec tsc -p tsconfig.json --noEmit
```

## 边界

- 只属 JX-NARRATIVE；不触碰 JX-VISION-02、R1–R5、#127/#128/#130/#131/#132/#136 主线。
- 不改 #129 冻结实验与 `narrative/jx-literary-v2`、不改 #135 原创储备、不改 Canon／生产默认／线上数据库；不合并 main、不部署。
- 作品中具名人物、丹方案件、城池均为原创研究虚构，新增世界事实只作候选，不得写入正式 Canon。
- 私有题面、本机绝对路径、原始草稿不上传；初稿以 git 历史保留。

## 恢复入口

分支 `narrative/jx-narrative-l4c`；提交链 `adcf7d93`（初稿）→ `8ff37ebb`（设计）→ `a48d13cd`（精修）→ `296abdf0`（原型）→ 最新（收口）。详见 [L4C-REPORT.md](L4C-REPORT.md) §七。

——JX-NARRATIVE L4c 入口完。
