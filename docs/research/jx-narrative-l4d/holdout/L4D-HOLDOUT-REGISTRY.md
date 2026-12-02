# L4d 独立原创留出题 · 公开登记（脱敏）

- 包：`holdout-20261130-v1`（2026-11-30）
- 对照候选：PR #141 `narrative/jx-narrative-l4c-integration`，head `164b64800a6d97fbec44dd0bfc8dc0f1b4c500c2`；代码冻结点 `43e361927e7d33f4f07999b71ed4cd7235835b89`
- 本登记只含文件名、SHA-256、计数与独立性声明；**不含**题面正文、答案、核验表内容、臂映射或个人资料。
- 私有材料存放于 Git 仓库之外的本地目录，由独立出题者保管；运行者按 `02-运行器适配说明.md` 在本机挂载。

## 计数

| 项 | 数量 |
|---|---|
| 单场正式题（8 类场型 × 3） | 24 |
| 单场备用题 | 3 |
| 连续轨迹 / 场景 | 8 / 50 |
| 语义审查验证 dev / final | 12 / 12 |
| 结构校验 error / warning | 0 / 10（warning 均为“无 hidden does_not_know”软提示） |

## 集合哈希

| 集合 | SHA-256 |
|---|---|
| taskSetHash（单场题面） | `392eb7f5220dfd41f2ad71c0eb5a2fae80a18f79b335f8636eb89e95bf8ed59a` |
| trajectorySetHash（轨迹题面） | `76fe5437f947aa3781ef9087b647e2dcc2eaf36189c3e8b3f816482708e198a9` |
| factSheetHash（核验表） | `3c029c7019bd5bdb17c9e26ae257e876ae84f8535cea3adb4dffd71d0e974be3` |
| semanticDevHash | `09c14b27e3e411480af2ec9abe647e5562b5ca7c31ab8676506b97413ee98246` |
| semanticFinalHash（封存） | `5e7e045696eb4cc66f54a819f26d31a4c05f39c0ad58f0748732690d5ed93441` |
| packageHash（全包） | `c54aa464192e22d77e9194ba07bef40f9988969158b0abda57c44d6aa825cd0f` |

## 文件哈希

### 单场题面包（私有）

| 文件 | SHA-256 |
|---|---|
| `03-题面/单场/S-A-日常人间.json` | `ba45a14ef24ebc19d2f264dc76e5c7b95e513a00451cc460aa6898dc21b465ca` |
| `03-题面/单场/S-B-人物社交与关系.json` | `333fd67dd6e398d8ca5ebbce880469908836a83b1eb1119b200b58f3a9217f6b` |
| `03-题面/单场/S-C-探索与调查.json` | `f043269d7ecc284843a7daa442c6360422764e0694cc82e03e316fba3caeef36` |
| `03-题面/单场/S-D-危机与失败.json` | `9b7ce31b0fe13406e8d54e24f193faef6d5b19fe8f1f753e7c6371291b308f86` |
| `03-题面/单场/S-E-胜利与成长.json` | `fc905cffb52ac255a2ff36f5f7f9275d6936a36bdb52466b245cf4ee12aeee52` |
| `03-题面/单场/S-F-静场与留白.json` | `d82089a5e08ac2a7ae7041f1f5983431e8f432bd652252b8be667d17d1471680` |
| `03-题面/单场/S-G-回忆书信与非线性.json` | `75bfefa10d9a6626a93fad686b86f54a74c5012bc7d66c749cd911ff0659fb1c` |
| `03-题面/单场/S-H-宏大修仙奇观.json` | `392bba3c948b6c38183851411096a78880d51386c0ffae0249532ed969f409e2` |
| `03-题面/单场/S-I-备用.json` | `48ad7d331438848bafce2a47b22428ed7f883abaec4e0129f877e3d3eb5e6024` |

### 连续轨迹研究包（私有）

| 文件 | SHA-256 |
|---|---|
| `03-题面/轨迹/T01-第二枚筑基丹.json` | `186dca67f38752f69aed6a0dbcd82259776003d3a97f431e5ce3c96da7e1e511` |
| `03-题面/轨迹/T02-阿榆东去.json` | `2772601b4d5a7dba9bdb71aab5135efeec6a7d6b411400f409fed9d3ab448835` |
| `03-题面/轨迹/T03-篁市三年.json` | `8dbf7a3c981a6b98720138ad71d58c6b155523cd7ce4d3cf4723c6d8b73cbc7b` |
| `03-题面/轨迹/T04-苍梧门的帖子.json` | `cd0aed96a2b64aa1250d7d2c880aa0b61d660c7e69289154da65dae2a4faa629` |
| `03-题面/轨迹/T05-宋半两的借据.json` | `7ec0e6c34557ce90b95a1bc1726dfd62ea6af0de2099e7f941a36342619e7fab` |
| `03-题面/轨迹/T06-半块玉简.json` | `ca54136e567bb3d47f68d8b1ce2048997629ebae411b919164e9a377871026f4` |
| `03-题面/轨迹/T07-中秋之约.json` | `111f877327323ba89871d6948d2ac4e8fbe80e9b8d8844cf3b6876843e97c00c` |
| `03-题面/轨迹/T08-掌门之后.json` | `bf13a4b8d6acbb316ca59894fdf24ef78b3586fbf335545bb5323416c1559891` |

### 事实核验表（私有）

| 文件 | SHA-256 |
|---|---|
| `04-事实核验表/单场事实核验表.json` | `6c5c6a8161cc0e1ecef0cf922c804135e1160e6e41169eed4dce72fd4ec005e2` |
| `04-事实核验表/轨迹事实核验表.json` | `ae1bca600202b2ccefdfd04c6fce317ff77210484cd3891a73907e3602885735` |

### 独立语义审查验证材料（私有；V-final 封存）

| 文件 | SHA-256 |
|---|---|
| `05-语义审查验证集/build-semantics.mjs` | `79548c03b1c64c920e1f810bdd53c7b04ca312817e6fb8774e7e4d65f5ef6671` |
| `05-语义审查验证集/README.md` | `243c14c6de4f454944891624462a22faa5ee92e7062cb1917e6b91137b6149ed` |
| `05-语义审查验证集/V-dev.json` | `03990e1d7cfaaab725e884af533d3809005fc3a0bdcf4fba3439074698867291` |
| `05-语义审查验证集/V-final.json` | `c21764edd5aedf46016df48d4febe7b2c56445c97b6f6bd2677647ca07fca438` |

### 零成本结构校验器与引擎契约快照（校验器可公开）

| 文件 | SHA-256 |
|---|---|
| `06-结构校验/engine-snapshot/parse.ts` | `e0dff96e13dea651286e3c801a9693b0b83725128326c78b4ece86b1255d6f8c` |
| `06-结构校验/engine-snapshot/project.ts` | `daef622dc8e6bf69d6d6277037412069db2f2304e62f660654a4d85f75c1f5dc` |
| `06-结构校验/engine-snapshot/semantic.ts` | `8c97fcd126a0c0bfa9bf658346803ec7d0baf8275e43b64b8cbb2eaabd326f73` |
| `06-结构校验/engine-snapshot/types.ts` | `592977cefc7cdf1e76ac02b272bd076e6f0cb18d2179c79b158abef9413934bb` |
| `06-结构校验/engine-snapshot/validate.ts` | `4073fd652df33378a774aa9e5ace20f60d744fbd318a74797fcf2c708b18491c` |
| `06-结构校验/engine-snapshot/visibility.ts` | `f95837ba71b473ad1e2c96cae537e787efe37664fa4447b813d315ee28d5fd63` |
| `06-结构校验/validate-structure.mjs` | `b4763ca7487031e637fff5fc95715d6d05df5f8c6911d5d72835bc7c537c4601` |
| `06-结构校验/结构校验报告.json` | `3f6ad75793e90f906bd095bf5f9feec9b529d3fa63bbdbcafc5f50d058911415` |

### 独立性声明（正文可公开）

| 文件 | SHA-256 |
|---|---|
| `01-独立性声明.md` | `d1da61be470d7f07c3b7999f31d85be9fac015f1b629fa9a35654ef7c2c606db` |

### 运行器适配说明（可公开摘录，不含题面）

| 文件 | SHA-256 |
|---|---|
| `02-运行器适配说明.md` | `8ced0000f55d1fcf3b2baf2ab87832cbe6fca2911da35131129004ffdb82227f` |

## 独立性声明（摘要，全文见 `01-独立性声明.md`）

- 出题者未阅读候选文学指导、校准作品、模型输出、臂映射、开发者自评与 L3 旧留出题；
- 全部题目为独立原创，不复用 #129 旧题；
- 未发起付费实验，不参与本轮文学盲评，不参与候选提示词/导演机制/文学系统/审查器调优；
- 题面在代码冻结后一次性固定，不根据模型输出修改；任何修订新开包版本并保留旧哈希。
