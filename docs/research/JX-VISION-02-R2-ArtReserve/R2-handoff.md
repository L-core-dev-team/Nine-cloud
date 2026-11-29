# R2 接任入口：天光·芦花渡资产套件

给正式 R2 主模型的最短接任说明。目标不是照搬本储备，而是让 R2 不重新找资产、不重新踩许可坑，快速进入场景与镜头验证。

## 1. 最短路径

1. 先读 [`asset-index.csv`](./asset-index.csv)，按“渡口 / 河岸 / 芦苇 / 天光 / 器物 / 声音”六组各选 1–3 件。
2. 看 [`contact-sheets/`](./contact-sheets/) 的 PBR、HDRI、模型、音频、字体五张联系表。
3. 在 Blender 中设置环境变量 `JX_ART_RESERVE` 指向本地储备根，再加载 `07_Blender/jx_asset_lib.py`；不要手工复制贴图路径。
4. 打开 `07_Blender/JX_R2_GN_Library.blend`，使用 `JX_ReedScatter`、`JX_RockScatter`、`JX_GroundCover` 做第一版植被与石块分布。
5. 打开 `08_Samples/JX_R2_ReedFerry_Greybox.blend` 作构图与尺度参照；不要把它当最终场景。
6. 每个进入运行包的资产，按 `09-资产生产体系` 的 manifest 字段登记：`assetId/kind/producer/source/model/prompt/gates/aigc/sha256`。本索引提供 `sourceUrl`、`license` 与本地 `primarySha256`。

## 2. 首轮推荐组合

| 镜头任务 | 资产 ID | 用途 |
|---|---|---|
| 渡口栈桥 | `ph-model-modular_wooden_pier` | 栈桥、木桩、系船柱；按真实尺度约 2.5 m 一段，不要拉伸成无限长 |
| 望气台 | `ph-model-dead_tree_trunk_02` + `ph-tex-bark_willow` + `ph-tex-old_planks_02` | 四根朽木柱与板台，比直接找“古建”更可控 |
| 河岸巨石 | `ph-model-boulder_01`、`ph-model-rock_07`、`ph-tex-rock_face` | 近景石与河床 |
| 芦苇/湿地 | `ph-model-grass_medium_02`、`ph-model-fern_02`、`ph-model-moss_01`、`ph-tex-reed_roof_04` | 芦苇丛、湿生植物、干芦苇质感 |
| 天光 | `ph-hdri-kloofendal_misty_morning`、`ph-hdri-near_the_river_02`、`ph-hdri-shudu_lake` | 阴晨、河岸逆光、水面天光 |
| 云海/阴天 | `ph-hdri-cloud_layers`、`ph-hdri-overcast_soil` | 远景云层与压光 |
| 器物近景 | `ph-model-brass_pot_01`、`ph-model-ceramic_pot`、`ph-model-brass_diya_lantern` | 渡亭/船内少量真实器物 |
| 声音底床 | `oga-wind`、`oga-sea-and-river-wave-sounds`、`oga-birds-and-wind-ambient-birds-wind-and-synth` | 风、水、鸟三层底 |
| 事件层 | `oga-crow-caw`、`oga-rain-loopable`、`oga-rain-and-thunders`、`oga-thunder` | 鸦鸣、雨、远雷；雷需署名 |
| 动作层 | `oga-footsteps-leather-cloth-armor`、`oga-water-splash-and-sand-footsteps`、`oga-door-open-door-close-set`、`oga-35-wooden-crackshitsdestructions` | 脚步、涉水、门、木裂 |

## 3. Blender 接入约定

- **单位**：`jx.import_model()` 的 `target_height` 把模型归一到目标高度，底部落到 Z=0。栈桥原宽仅 0.4 m 级，场景中要按结构需要另做支撑与加宽，不要直接当成 2 m 宽木栈桥。
- **材质**：`jx.make_pbr_material()` 自动接 BaseColor / NormalGL / Roughness / Displacement。ambientCG 的 `NormalDX` 不自动使用；需要时手动改 Normal Map 的 Color Space。
- **世界**：`jx.setup_world()` 读取 2K HDR，默认 Strength 0.8；阴天场景建议 0.6–0.9，不要叠加过多面光。
- **GN**：Blender 5.2 通过 `mod.properties.inputs.Socket_2.value` 设置 `JX_ReedScatter` 的 Density；`Socket_1` 是原型集合，`Socket_3/4` 是缩放范围。直接改 `mod["Socket_2"]` 会报错。
- **渲染**：验证样本全部 CPU Cycles，未占用 GPU；R2 若用 GPU，需与其它窗口协调。

## 4. 验收口径

- **形制**：渡口、望气台、河岸关系由几何与尺度保证，不靠贴图假装结构。
- **质感**：石材、木材、青铜、纸、布、水六类必须有真实扫描材质；本库已覆盖，允许 R2 另选。
- **天光**：至少一张阴晨/河岸逆光 HDRI 参与布光，不允许只靠纯色世界。
- **声音**：至少三层（底床/事件/动作），环境声不能从头到尾同一 loop。
- **许可**：每个进入运行包的资产必须有 `license`、`sourceUrl`、`primarySha256` 与来源快照；CC-BY 必须在致谢中列名。
- **边界**：作者私人 58 张参考图不进仓库、不训练、不当素材；本库 `06_References` 只是公版研究图。

## 5. 明确不做

- 不把本储备当作五域色或最终镜头方案。
- 不直接使用低模渡船做特写，只作比例参考。
- 不使用 Wikimedia 的 CC BY-SA 桥梁照片；如需，单独评估署名与 ShareAlike。
- 不将 BlenderKit Royalty Free 资产转售或作为独立模型再分发。
- 不在 R2 正式启动前改动 PR #127/#128/#129 或产品代码。

## 6. 入口

- 索引：[`asset-index.csv`](./asset-index.csv)
- 许可：[`license-ledger.csv`](./license-ledger.csv)
- 加载：`07_Blender/jx_asset_lib.py`
- GN：`07_Blender/JX_R2_GN_Library.blend`
- 样本：`08_Samples/` 下的材质球、灰盒、30 秒环境声
- 复现：[`scripts/`](./scripts/)
