# JX-VISION-02 R2 艺术资产储备（公开研究索引）

本目录是 R2「天光·芦花渡」正式启动前的**预研资产储备公开索引**。它记录已经逐项核验许可的资产、推荐组合、复用方式与已完成的轻量验证样本，不构成 R2 的最终美术方案，不锁定五域色、镜头或构图。

## 范围

- 建立时间：2026-11-29（Asia/Shanghai）。
- 本地储备：93 件，约 0.95 GiB；资产文件只保存在工作机储备根（由 `JX_ART_RESERVE` 指向），不上传仓库。
- 公开包只含：索引 CSV、许可台账 CSV、分类联系表（CC0/OFL 部分）、研究说明、接任入口、可复现脚本。
- 不修改产品代码，不修改 PR #127/#128/#129；不干扰正在进行的 R1 独立终审。

## 数量与许可

| 类型 | 数量 | 主要来源 | 许可 |
|---|---:|---|---|
| PBR 扫描材质 | 26 | Poly Haven / ambientCG | CC0-1.0 |
| HDRI | 12 | Poly Haven | CC0-1.0 |
| 三维模型 | 18 | Poly Haven / OpenGameArt | CC0-1.0 |
| 环境与动作声 | 18 | OpenGameArt | 16 × CC0-1.0；2 × CC-BY-3.0 |
| 中文字体 | 5 | Google Fonts / LXGW | SIL OFL 1.1 |
| 公版视觉参考 | 14 | Wikimedia Commons | Public domain / CC0 |

总计：CC0 与 Public Domain 86 件，CC-BY 3.0 2 件（`oga-thunder`、`oga-wind-and-tree`，需署名），OFL 5 件。

> 许可口径：逐个资产页核验，不以资源站点的默认政策代替具体授权。每个本地资产生成 `_asset.json`，记录 `license`、`license_url`、`license_snapshot`、`attribution_required`、`commercial_use`、`derivatives`、`primarySha256`；逐条快照保存在本地 `99_Licenses/snapshots/`。公开包不含快照文件，只保留索引与来源 URL。

## 索引

- [`asset-index.csv`](./asset-index.csv)：93 条资产，含类型、来源、许可、署名要求、分辨率、质量与推荐用途。
- [`license-ledger.csv`](./license-ledger.csv)：逐条许可、商用/衍生/ShareAlike、署名文本。
- [`manifest-summary.json`](./manifest-summary.json)：数量、体积与许可分布。
- [`contact-sheets/`](./contact-sheets/)：PBR、HDRI、模型、音频、字体的分类联系表。公版参考联系表仅在本地保留，避免把研究用扫描图当作可再分发素材。

![PBR 材质联系表](./contact-sheets/01_PBR_Textures.jpg)

![HDRI 联系表](./contact-sheets/02_HDRI.jpg)

## 研究结论

### 可直接商用、无需署名

- **Poly Haven**：官方 License 页明示全站 CC0，可商用、修改、再分发、无需署名；逐资产页 JSON-LD 亦标 `CC0`。
- **ambientCG**：官方文档明示全部资产 CC0 1.0，原始文件可放进游戏；逐资产页核对 CC0 标识。
- **OpenGameArt CC0 作品**：按作品页许可图标判定，不按站点默认；本包只下载了明确标 CC0 的 16 条音频与 1 件低模渡船。
- **Wikimedia Commons PD/CC0**：只纳入 `LicenseShortName` 为 Public domain 或 CC0 的文件；CC BY-SA 的桥梁照片未进入核心储备。

### 需要署名或条款不同

- **OpenGameArt CC-BY 3.0**：`oga-thunder`、`oga-wind-and-tree` 需在致谢中列作者与来源；已标记 `attribution_required=true`。
- **字体 OFL 1.1**：可商用与嵌入；改名再分发需遵守保留字体名条款，保留 OFL 原文。
- **BlenderKit**：官方许可页说明下载资产可商用，但分 CC0 与 Royalty Free；Royalty Free 不允许转售 3D 模型本身（即使修改）。免费资产需账号/插件，未下载，只列为后续候选。
- **Freesound**：CC0 / CC-BY / CC-BY-NC 并存，原文件需账号/API token；本机无 token，未下载。
- **Kenney / Quaternius**：CC0，但下载经 JS 签名或 itch.io 门禁，未取得直链，只列为候选。
- **Met Open Access**：政策为 CC0，但本次 `collectionapi` 搜索端点返回 410，单对象端点可用；未纳入下载。

### 明确排除

- 作者私人 58 张参考图：不进仓库、不训练、不当素材。
- CC BY-SA 参考照片：不进入核心储备与公开包；如需使用，单独评估署名与 ShareAlike。
- 模型权重、大型源文件、下载缓存：不上传 GitHub。
- BlenderKit 高面数中式建筑（Chinese Pavilion / Scan Ancient Pavilion 等）：体积 129–263 MiB、面数 89 万–350 万，且受账号门禁；当前只作文档候选，不进入本地包。

## 推荐组合（芦花渡首轮）

- **渡口/望气台**：`modular_wooden_pier`、`dead_tree_trunk_02`、`old_planks_02`、`bark_willow`、`boulder_01`、`rock_07`。
- **芦苇/湿地**：`reed_roof_04`、`grass_medium_02`、`fern_02`、`moss_01`、`aerial_grass_rock`、`forrest_ground_01`、`dry_river_pebbles`。
- **天光**：`kloofendal_misty_morning`、`near_the_river_02`、`shudu_lake`、`misty_pines`、`cloud_layers`、`overcast_soil`。
- **器物**：`brass_pot_01`、`ceramic_pot`、`antique_ceramic_vase_01`、`brass_diya_lantern`、`chinese_screen_panels`。
- **声音**：`wind` + `sea-and-river-wave-sounds` + `birds-and-wind-ambient...` 作底；`crow-caw`、`rain-loopable`、`rain-and-thunders` 作事件；`footsteps-leather-cloth-armor`、`water-splash-and-sand-footsteps`、`door-open-door-close-set` 作动作。
- **字体**：正文 `Noto Serif SC`；NPC/手写感 `LXGW WenKai`；标题少量 `Ma Shan Zheng`/`ZCOOL XiaoWei`。

## 复现

本地脚本位于储备根 `90_Tools/`：

- `build_reserve.py`：原始下载、逐资产 `_asset.json`、SHA-256、许可快照。
- `aggregate_manifest.py`：从 `_asset.json` 重建权威索引与台账。
- `make_contact_sheets.py`：生成六张分类联系表。
- `build_material_study.py` / `build_reed_ferry_scene.py` / `make_audio_demo.py`：三件验证样本。
- `07_Blender/jx_asset_lib.py`：Blender 内资产加载、PBR 材质、HDRI 世界。
- `07_Blender/JX_R2_GN_Library.blend`：`JX_ReedScatter`、`JX_RockScatter`、`JX_GroundCover`。

公开仓库的 [`scripts/rebuild_index.py`](./scripts/rebuild_index.py) 与 [`scripts/validate_records.py`](./scripts/validate_records.py) 是去除本机路径后的最小复现入口；运行前设置 `JX_ART_RESERVE` 指向本地储备根。

## 验证样本

- `08_Samples/JX_R2_MaterialStudy.png`：岩石、老木、青铜、纸、织物、竹、水七类材质球，CPU Cycles，1280×720。
- `08_Samples/JX_R2_ReedFerry_Greybox.png`：芦花渡灰盒，含栈桥、望气台、河岸、芦苇散点、HDRI 天光。
- `08_Samples/JX_R2_ReedFerry_Ambience30s.wav`：30 秒环境声 demo，风/水/鸟底床 + 鸦鸣/雨/远雷事件层。

样本只验证资产加载、尺度、材质与声音层次，不是场景定稿，也不进入产品代码。

## 接任

见 [`R2-handoff.md`](./R2-handoff.md)：最短路径、推荐资产组合、Blender 接入约定、验收口径与明确不做事项。

## 已知限制

- PBR 以 2K / 1K 为主，足够灰盒、中景与视口验证，不替代最终特写扫描。
- 模型为 glTF 1K / 低模，拓扑与 UV 不适合直接终稿；渡船只作比例参考。
- HDRI 为 2K，部分全景有接缝，用于天光方向与色温，不用于远景大图。
- 参考图为 1920px 级缩略，只作研究，不进入游戏贴图或公开玩家包。
- 本储备不锁定最终美术选择；R2 主模型可自由替换，但进入运行包的资产需重新登记 manifest 与许可。


