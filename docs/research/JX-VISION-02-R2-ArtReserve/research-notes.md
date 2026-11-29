# 许可核验与研究笔记

## 方法

1. 打开每个候选资产的独立作品页，而不是只读资源站首页或许可总览。
2. 读取页面上的许可标识、作者、附件、分辨率/面数。
3. 下载前把作品页 HTML 存为本地快照；索引记录 `license_snapshot` 相对路径。
4. 站级政策页单独抓取到 `99_Licenses/policies/`，用于说明“站点默认”与“单资产授权”的区别。
5. 对 Wikimedia Commons 使用 `imageinfo` 的 `extmetadata`，只接受 `LicenseShortName` 含 Public domain 或 CC0 的文件；CC BY-SA 一律不进入核心储备。
6. 对 OpenGameArt 解析作品页的许可图标：`cc0.png` → CC0-1.0；`cc-by.png` → CC-BY-3.0；`cc-by-sa` → CC-BY-SA。
7. 对字体读取 Google Fonts / LXGW 仓库的 OFL 原文，保留在字体目录。

## 站点级结论

### Poly Haven

- 官方许可页：<https://polyhaven.com/license>
- 结论：全站资产 CC0；可商用、修改、再分发、无需署名。
- 单资产页 JSON-LD 含 `license=CC0` 与 credit；逐资产快照已保存。
- 采用：16 套 2K PBR、12 幅 2K HDRI、17 件 glTF 1K 模型。

### ambientCG

- 官方许可文档：<https://docs.ambientcg.com/license/>
- 结论：全部资产 CC0 1.0；可复制、修改、分发、商用；原始文件可放进游戏。
- 采用：10 套 1K-JPG PBR（岩石/木/青铜/纸/布/灰泥/瓦/竹/皮革/砖）。
- 备注：API 以类别关键词检索后再按 `assetId` 精确筛选；直接用 `assetId` 作 `q` 多数查不到。

### OpenGameArt

- 站点：<https://opengameart.org/>
- 结论：许可按作品页逐项判定，CC0 / CC-BY / CC-BY-SA 混杂。
- 采用：18 条音频（16 CC0、2 CC-BY 3.0）+ 1 件 CC0 低模渡船。
- 需署名：`oga-thunder`、`oga-wind-and-tree`（CC-BY 3.0）。
- 备注：站点 TLS 偶发失败；用 Python `urllib` 强制 TLS1.2 可稳定访问。

### Freesound

- 许可说明：<https://freesound.org/help/faq/#licenses>
- 结论：CC0 / CC-BY / CC-BY-NC 并存；商用与署名因作品而异；原文件下载需账号/API token。
- 本次：未下载，仅作文档候选；不把“Freesound”整体当成 CC0。

### Wikimedia Commons

- 许可总览：<https://commons.wikimedia.org/wiki/Commons:Licensing>
- 结论：逐文件页读取 `LicenseShortName`；只纳入 Public domain 或 CC0。
- 采用：14 件公版参考（绘画、古地图、营造法式、青铜器、玉器、织物/窗棂纹样）。
- 排除：Bazi Bridge 照片为 CC BY-SA 3.0，未进入核心储备。

### BlenderKit

- 许可页：<https://www.blenderkit.com/license/>
- 结论：“Everything you download is available for commercial use”，但分 CC0 与 Royalty Free；Royalty Free 不允许转售 3D 模型本身（即使修改）。
- 免费资产需账号/插件门禁；高面数中式建筑（Chinese Pavilion、Scan Ancient Pavilion 等）体积 129–263 MiB、面数 89 万–350 万。当前只作文档候选，不下载。

### Kenney / Quaternius / Met

- Kenney、Quaternius 标 CC0，但下载经 JS 签名或 itch.io 门禁，未取得直链；只列候选。
- Met Open Access 政策为 CC0；本次 `collectionapi` 搜索端点返回 410 Gone，单对象端点可用；未纳入下载。

### 字体

- Noto Serif SC、Ma Shan Zheng、ZCOOL XiaoWei：Google Fonts，SIL OFL 1.1。
- LXGW WenKai Regular/Light：GitHub `lxgw/LxgwWenKai` release v1.530，SIL OFL 1.1。
- 备注：OFL 允许商用与嵌入；改名再分发需遵守保留字体名条款。

## 已核验但未采用的候选

| 候选 | 来源 | 许可/门槛 | 不采用原因 |
|---|---|---|---|
| Chinese Pavilion | BlenderKit | 免费资产，需账号；页面标 Free poly | 129.5 MiB、89.6 万面；账号门禁；先不下载 |
| Scan Ancient Pavilion | BlenderKit | 免费资产，需账号 | 263.3 MiB、350 万面；体积与面数不适合预研 |
| Chinese Temple / Old Chinese Roof House | BlenderKit | 免费资产，需账号 | 同上；留作后续古建专项 |
| Freesound 环境声 | Freesound | CC0/CC-BY/CC-BY-NC 混杂 | 无 API token；许可需逐条确认 |
| Kenney / Quaternius 模型包 | 官网/itch.io | CC0 | 下载门禁；未取得直链 |
| Bazi Bridge 照片 | Wikimedia | CC BY-SA 3.0 | ShareAlike 与署名成本；不进核心包 |
| Met 藏品 | Met Open Access | CC0 | 搜索端点 410；未批量纳入 |

## 风险与复核

- 许可快照是下载当日的页面状态；正式 R2 入库前应重抓一次并比对 `license` 字段。
- 资源站可能调整许可或下架资产；本索引保留 `source_url` 与 `primarySha256`，便于复核同一文件。
- CC-BY 两条音频在进入运行包时必须把作者、作品名、来源 URL、许可 URL 写入致谢；不要只写“来自 OpenGameArt”。
- OFL 字体嵌入游戏客户端时保留 OFL 文本；不要用 Reserved Font Name 改名后再声称同一字体。
- 公版参考图只作研究，不直接作为贴图；若需二创，应重新建立独立的可追溯素材链。
