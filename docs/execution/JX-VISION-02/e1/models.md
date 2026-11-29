# E1.2 · 模型台账（来源 / 字节 / 校验 / 许可 / 选型）

原则：

1. 只用 **safetensors** 等可核验的安全序列化格式（Real-ESRGAN 上游只发 `.pth`，用字节数 + 可加载性 + 实跑作判据）。
2. 每个文件落盘后核对 **字节数 + SHA-256**，并与上游 LFS `oid` 逐项比对；不一致即不可用。
3. 许可以 **Hugging Face API / 模型卡实测** 为准，不沿用旧台账的转抄值；许可不清不进管线。
4. 同一权重只保留一份经校验副本；旧的不完整副本不删除，加 `README-DO-NOT-USE.txt` 标注。

本地路径由 `<LAB_ROOT>\Management\Manifests\models-manifest.json` 记录，不进仓库。

---

## 0. E1.2 访问条件核验（2026-11-28）

四个目标仓均由 HF 官方 API 直接读取，结果为 `private=false`、`gated=false`、许可 `Apache-2.0`；无需作者申请访问权限，也不需要 HF Token。

| 仓库 | private | gated | license | 结论 |
|---|---|---|---|---|
| `black-forest-labs/FLUX.2-klein-4B` | false | false | Apache-2.0（`cardData.license`；API `license` 字段为 null） | 可匿名下载 |
| `black-forest-labs/FLUX.2-klein-base-4B` | false | false | Apache-2.0 | 可匿名下载；本轮未下权重 |
| `Qwen/Qwen-Image-2512` | false | false | Apache-2.0 | 可匿名下载 |
| `Qwen/Qwen-Image-Edit-2511` | false | false | Apache-2.0 | 可匿名下载；已下载、校验并 1024² 实跑 |

FLUX.2-klein-4B 模型卡写明 4B、Apache-2.0、T2I + 多参考图编辑、约 13 GB 显存、4 步、ComfyUI/Diffusers 支持。原先“必须有 HF 授权回执才能下载”的判断已被上述 API 结果推翻。

### 0.1 E1.2 新增已就绪权重

| 模型 | 文件 | 字节 | SHA-256 | 上游仓库 / revision | 许可 | 状态 |
|---|---|---|---|---|---|---|
| FLUX.2 Klein 4B（FP8） | `flux-2-klein-4b-fp8.safetensors` | 4,070,624,520 | `97ed34fe0567e436200f2faee3939b88f2b5d99f8af2a4dc16532c4245c0ccb6` | `black-forest-labs/FLUX.2-klein-4b-fp8` @ `dfb6232c900d4be6c4b4c3e4bb5222836a102a50` | Apache-2.0 | verified（匿名 + 固定 revision + 上游 SHA；真实 T2I） |
| FLUX.2 文本编码器 | `qwen_3_4b.safetensors` | 8,044,982,048 | `6c671498573ac2f7a5501502ccce8d2b08ea6ca2f661c458e708f36b36edfc5a` | `Comfy-Org/flux2-klein-4B` @ `305618a79d0d7b2b167266c8a4082ee99e948ca2` | Apache-2.0 | verified（匿名 + 固定 revision + 上游 SHA） |
| FLUX.2 VAE | `flux2-vae.safetensors` | 336,213,556 | `d64f3a68e1cc4f9f4e29b6e0da38a0204fe9a49f2d4053f0ec1fa1ca02f9c4b5` | `Comfy-Org/flux2-dev` @ `117580ebc46524e5265f37f9a96e6fbd2c421ad1` | Apache-2.0 | verified（匿名 + 固定 revision + 上游 SHA） |

FLUX 实测（ComfyUI 0.46.0 / 8189，RTX 5090 Laptop 24,463 MiB）：

- 冷启动 T2I：1024×1024、4 步、`CFGGuider(1.0)`，**32.27 s**；整卡峰值 20,669 MiB，基线 8,639 MiB，任务增量峰值 **12,030 MiB**。
- 模型缓存命中后连续 3 个 seed：**3.80 / 2.87 / 2.32 s**；峰值增量 640–695 MiB。
- 参考图编辑：`ImageScaleToTotalPixels(1MP)` → `VAEEncode` → `ReferenceLatent`，1,024×1,024、4 步，**5.32 s**；保留原构图、只加雪，见 `Outputs/Images/flux2-e12/edit-winter/`。
- 首次参考图编辑（往原图加石塔）耗时 11.71 s，构图漂移明显；这是 4-step distilled 编辑的已知行为，不作为“保结构”证据。

Qwen-Image 2512 实测（ComfyUI 0.46.0 / 8189，RTX 5090 Laptop 24,463 MiB）：

- 官方子图节点：`UNETLoader` → `ModelSamplingAuraFlow(shift=3.1)` → `KSampler(50 steps, cfg=4, euler-simple)`；`CLIPLoader(type=qwen_image)` + `EmptySD3LatentImage(1024²)`。
- 1024×1024、50 步：**151.55 s**；整卡峰值 **23,558 / 24,463 MiB**；任务增量 **15,575 MiB**；未 OOM。
- 输出为水墨雪岭、山顶塔、纸纹；`Outputs/Images/qwen2512-e12/t2i/`。

Qwen-Image-Edit 2511 实测（同一 8189 / 24,463 MiB）：

- 权重 20,533,762,817 B，SHA `c9fdc158e46d3b61ef75f21ae866ca2fe808bf4a53643120d1c1e87c19280a4e`，revision `023994c5dd8810b75bf1fe4a517ce50845d0b4c1`；`verify-safetensors` 4,451 tensors，完整。
- 输入石灯 1024²；20 步 121.99 s（含冷加载）、峰值 23,430 MiB；40 步 212.10 s（模型已缓存）、峰值 23,572 MiB；输出 1024² PNG，构图/窗口/基座保持，石面变青铜/铜绿。
- 结论：Edit 2511 可在 24 GB 上跑 1024²；默认 40 步，20 步可作快速草稿；正式批量仍需独占 GPU。

- 1328²、中文文字尚未实跑；24 GB 上 1024² 已占 96% 显存，不能与 FLUX 同时常驻。

### 0.2 Qwen-Image 2512 / Edit 2511（全部 verified）

| 模型 | 文件 | 字节 | 上游 | 状态 |
|---|---|---|---|---|
| Qwen-Image 2512（FP8） | `qwen_image_2512_fp8_e4m3fn.safetensors` | 20,430,679,144 | `Comfy-Org/Qwen-Image_ComfyUI` @ `1aa820614e18946df5eafe61d4ede2a34b18f37a` | **verified**（匿名 + 固定 revision + 上游 SHA；1024² 实跑） |
| Qwen-Image 文本编码器 | `qwen_2.5_vl_7b_fp8_scaled.safetensors` | 9,384,670,680 | 同上 @ `ce621e1585ef9720cfcf641c741f350394aad681` | **verified**（断点续传后 SHA 一致） |
| Qwen-Image VAE | `qwen_image_vae.safetensors` | 253,806,246 | 同上 @ `350816cfd6687d47c7a39eff16c1f339ae531687` | **verified** |
| Qwen-Image-Edit 2511（FP8Mixed） | `qwen_image_edit_2511_fp8mixed.safetensors` | 20,533,762,817 | `Comfy-Org/Qwen-Image-Edit_ComfyUI` @ `023994c5dd8810b75bf1fe4a517ce50845d0b4c1` | **verified**（匿名 + 固定 revision + 上游 SHA；1024² 指令编辑 PASS） |

---

## 1. 已就绪（全部经哈希或实跑验证）

| 模型 | 文件 | 字节 | SHA-256 | 上游仓库 | 许可 | 状态 |
|---|---|---|---|---|---|---|
| SDXL Base 1.0 | `sd_xl_base_1.0.safetensors` | 6,938,078,334 | `31e35c80…f7e5b` | `stabilityai/stable-diffusion-xl-base-1.0` | **openrail++** | verified（哈希 = 上游 LFS oid） |
| SDXL Depth ControlNet | `diffusion_pytorch_model.fp16.safetensors` | 2,502,139,134 | 前序阶段已核 | `diffusers/controlnet-depth-sdxl-1.0` | **openrail++** | verified（CUDA 前向 + 双 CN 实跑） |
| SDXL Canny ControlNet | `sdxl_canny_controlnet_fp16.safetensors` | 2,502,139,136 | `b2e7d392…8d6c25` | `diffusers/controlnet-canny-sdxl-1.0` | **openrail++** | verified（844 张量，哈希一致） |
| Depth Anything V2 Small | `model.safetensors` | 99,173,660 | `3152477c…a16b70` | `depth-anything/Depth-Anything-V2-Small-hf` | Apache-2.0 | verified |
| Wan 2.1 T2V 1.3B | `wan2.1_t2v_1.3B_fp16.safetensors` | 2,838,303,560 | `be531024…924dc5` | `Comfy-Org/Wan-2.1` | Apache-2.0 | verified（**已实跑** 704×480/49 帧/20 步，67.7 s） |
| Wan 2.1 UMT5-XXL（fp8） | `umt5_xxl_fp8_e4m3fn_scaled.safetensors` | 6,735,906,897 | `c3355d30…204f68` | 同上 | Apache-2.0 | verified |
| Wan 2.1 VAE | `wan_2.1_vae.safetensors` | **253,815,318** | `2fc39d31…48976b` | 同上 | Apache-2.0 | verified（上游 `X-Linked-Size`=253,815,318、`X-Linked-ETag` 与本地 SHA 完全一致） |
| Real-ESRGAN x4plus | `RealESRGAN_x4plus.pth` | 67,040,989 | 上游未发 sha256 | `xinntao/Real-ESRGAN` v0.1.0 | BSD-3-Clause | verified（字节数 + `params_ema` 加载 + 4× 实跑） |
| SDXL 独立 VAE | `sdxl_vae.safetensors` | 334,641,456 | 未记录 | `stabilityai/sdxl-vae` | **MIT** | 存在但未单独接线（base 自带 VAE 可用） |

### 本轮更正

- Depth / Canny / Base 三者此前写作 Apache-2.0，**HF API 实测均为 `openrail++`**；Refiner（未下载）同为 `openrail++`。
- Wan VAE 旧台账 253,806,574 实为 **alpha VAE**（`wan_alpha_2.1_vae_alpha_channel`）的大小；本文件为 **253,815,318**。
- SDXL Base 旧台账 6,938,040,144 为排版错位，实为 **6,938,078,334**。
- Wan 上游仓库已改名 `Comfy-Org/Wan-2.1`（原 `Wan_2.1_ComfyUI_repackaged` 重定向）。

## 2. 候选：FLUX 全系列与同类图像模型（2026-11-28 现状）

> 只列 **官方已正式发布、可取得权重** 的型号；API-only 型号标注为不可本地部署。许可证按模型卡实测，商用前仍需逐条复核。

| 型号 | 参数/权重 | 许可 | 24 GB 可行性 | 定位与判断 |
|---|---|---|---|---|
| **FLUX.2 [klein] 4B** | 4B，Apache-2.0，非 gated | **Apache-2.0** | ✅ 实测冷启动峰值增量 12.0 GiB，4 步 32.27 s / 缓存后 2.3–3.8 s | **已落地主力**：唯一可商用的 FLUX.2 开放权重；适合批量概念图与参考图编辑 |
| FLUX.2 [klein] 9B | 9B | 非商用 | ✅ | 质量更高但许可不允许正式资产，**排除** |
| FLUX.2 [dev] | 32B | 非商用（FLUX.2 Non-Commercial） | ⚠️ FP8 约 32 GB，需 offload | 艺术质量强，但不能用于九霄商业发布，**仅研究** |
| FLUX.2 [max]/[pro]/[flex] | 专有 API | BFL 商业条款 | —（云端） | 不本地部署；按量计费，不新增费用前提下不接入 |
| FLUX.1 [schnell] | 12B，Apache-2.0 | Apache-2.0（`gated=auto`） | ✅ | 已被 FLUX.2 取代；12B 比 klein 4B 慢，**不再新建工作流** |
| FLUX.1 [dev] | 12B | 非商用 | ✅ | 同上，排除 |
| **Qwen-Image 2512** | 20B，FP8 ≈20.4 GB | **Apache-2.0**，非 gated | ✅ 1024² 151.55 s，峰值 23,558 / 24,463 MiB | **中文文字与复杂构图最强**；已落地但 24 GB 上贴限，需独占 GPU |
| **Qwen-Image-Edit 2511** | 20B | **Apache-2.0** | ✅ 1024² 20 步 121.99 s / 40 步 212.10 s，峰值 23,572 MiB | 指令式图像编辑（换字、改材质、保结构），与 klein 互补；已落地，24 GB 上需独占 GPU |
| Qwen-Image 2.1 | 20B | 非商用 Research License | ✅ | 质量略高但许可受限，**排除正式资产** |
| SDXL + 双 ControlNet | 3.5B | openrail++ | ✅ 已跑 | 现有可控性基线，继续保留 |
| Wan 2.1 T2V 1.3B | 1.3B | Apache-2.0 | ✅ 已跑 | 现有视频基线 |

**选型结论（面向九霄 + RTX 5090 Laptop 24 GB）**

1. **FLUX.2 [klein] 4B**：许可与速度最优，作为“高频概念图/构图探索”主力；4 步出图适合一次生成 20–40 张候选。**E1.2 已真实跑通 T2I、参考图编辑与连续生成。**
2. **Qwen-Image 2512 / Edit 2511**：中文文字与指令编辑不可替代；FP8 权重约 20.4 GB，在 24 GB 上可跑 1024²，但峰值 23.6 GB，需独占 GPU；1328² 未测。Edit 2511 已下载、校验并完成 1024² 指令编辑。
3. **SDXL 双 ControlNet**：保留为“结构必须精确”的线稿/深度约束链路；klein 的参考图控制不替代 depth/canny 的像素级约束。
4. **不选**：FLUX.2 dev / klein 9B / Qwen 2.1（非商用）；FLUX.1 schnell（过时）；FLUX.3 系列许可按年收入分层，正式商用前需法务确认，暂不投入。

详细比较、下载体积与实测计划见 `flux-selection.md`。

## 3. 完整性告警（已存在但不可用的副本）

旧共享模型根下有两份 **截断** 权重，加载会失败或产生错误结果：

| 文件 | 实际字节 | 头部声明字节 | 缺失 |
|---|---|---|---|
| `wan2.1_t2v_1.3B_fp16.safetensors` | 1,228,184,115 | 2,838,303,560 | 1,610,119,445 |
| `umt5_xxl_fp8_e4m3fn_scaled.safetensors` | 1,222,596,802 | 6,735,906,897 | 5,513,310,095 |

处理方式：**未删除、未移动**，原目录有 `README-DO-NOT-USE.txt` 指向完整副本；是否清理由作者决定（作者已原则同意，待完整副本二次核验后执行）。

---

## 4. 素材（非模型）

| 类别 | 数量 | 来源 | 许可 | 说明 |
|---|---|---|---|---|
| 4K pure sky HDRI | 15 | polyhaven.com | CC0 1.0 | dawn→night，共 250 MB |
| PBR 材质套（4K PNG 全通道） | 30 套 / 150 文件 | polyhaven.com | CC0 1.0 | 岩石、泥土、砖石、木构、茅草屋顶、水岸卵石等，963 MB |

素材本体保留在既有 CC0 缓存，未复制进资源中心，只登记引用，避免双份磁盘。

---

## 5. 许可注意事项

- 基础模型许可**传导**到生成资产。openrail++ 允许商用但附使用限制（不得违法、伤害、误导性深度伪造等）；对外发布九霄资产前保留条款说明。
- CC0 素材无署名义务，仍建议致谢保留来源链接。
- gated 模型（FLUX.1 schnell 等）的许可由作者本人接受，E1 不代为接受、不代为登录。
- 商用判断以 **模型卡 LICENSE 原文** 为准；本表只作工程筛除，不构成法律意见。
