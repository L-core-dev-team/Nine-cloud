# E1.2 · 最终资源补齐与环境交付

E1.2 是 E1 环境建设的最后一个阶段。目标不是继续堆工具，而是把“能真实跑”的现代图像链、图生 3D、辅助艺术工具与审查修复收口，然后冻结环境建设。

**边界**：未改产品代码、锁文件、CI；未动 PR #127；未合并、未部署、未进入 R1。

---

## 1. 结论摘要

| 项 | 结果 |
|---|---|
| HF 访问判断 | 四个目标仓均 `private=false / gated=false / Apache-2.0`；**无需作者申请、无需 HF Token** |
| FLUX.2 Klein 4B | **PASS**：FP8 + qwen_3_4b + flux2-vae 全部匿名下载、固定 revision、上游 SHA 校验；ComfyUI 0.46 真实 T2I / 参考图编辑 / 连续生成 |
| 显存 | 冷启动 T2I 1024²/4 步：32.27 s；整卡峰值 20,669 / 24,463 MiB；任务增量峰值 **12,030 MiB** |
| Qwen-Image 2512 | **PASS（1024²）**：三件套固定 revision + SHA；151.55 s，峰值 23,558 / 24,463 MiB |
| Qwen-Image-Edit 2511 | **PASS（1024²）**：20.53 GB FP8Mixed 下载 + SHA 校验；20 步 121.99 s、40 步 212.10 s；峰值 23,572 / 24,463 MiB；构图保持、石灯→青铜材质 |
| ComfyUI | 独立 0.46.0 / 8189；原 0.30.1 / 8188 未覆盖 |
| 图生 3D | **PASS**：TripoSR 石灯 → GLB 96,524 面；浏览器 WebGL2 加载通过；网格默认侧倒，需手工摆正 |
| 辅助艺术 | Inkscape 1.4.4 x64 已装并真实 SVG→PNG；Material Maker 1.8 已解压、可启动；MobileSAM 已实跑点提示分割 |
| 审查修复 | 固定 revision / strict SHA / 匿名 / 唯一 run_id / 失败收据 / Strict 拒绝 SKIP-UNKNOWN-BLOCKED-遗漏-空跑 / verify-safetensors 全部落地 |
| Full Strict | **20/20 PASS，exit 0**（新终端独立进程 + 真实 8189 服务 + PostgreSQL 容器）；`comfyui-generate` 15.91 s / 1591 KB；`model-integrity` **10 个 safetensors**；`disk-free-gib=118.8`；torch CUDA err 6.87e-05 |
| RenderDoc | 按用户口径不作为强制通过项；保持 BLOCKED/DEFERRED |

---

## 2. Hugging Face 访问条件（官方 API 实测）

| 仓库 | private | gated | license | 结论 |
|---|---|---|---|---|
| `black-forest-labs/FLUX.2-klein-4B` | false | false | Apache-2.0（`cardData.license`；API `license` 字段为 null） | 匿名可下 |
| `black-forest-labs/FLUX.2-klein-base-4B` | false | false | Apache-2.0 | 匿名可下；本轮未下权重 |
| `Qwen/Qwen-Image-2512` | false | false | Apache-2.0 | 匿名可下 |
| `Qwen/Qwen-Image-Edit-2511` | false | false | Apache-2.0 | 匿名可下；已下载、校验并实跑 |

FLUX.2-klein-4B 模型卡：4B、Apache-2.0、T2I + 多参考图编辑、约 13 GB 显存、4 步、ComfyUI/Diffusers 支持。

> 此前“必须有 HF 授权回执”的结论已被 API 实测推翻。本机无 HF token；下载脚本显式 `token=False`、清空 `HF_TOKEN` / `HUGGING_FACE_HUB_TOKEN` / `HUGGINGFACEHUB_API_TOKEN`，不把私人令牌交给任何镜像。

---

## 3. 下载与校验

### 3.1 FLUX.2 Klein 4B 三件套（已完成）

| 文件 | 字节 | SHA-256 | 上游 / revision |
|---|---|---|---|
| `flux-2-klein-4b-fp8.safetensors` | 4,070,624,520 | `97ed34fe0567e436200f2faee3939b88f2b5d99f8af2a4dc16532c4245c0ccb6` | `black-forest-labs/FLUX.2-klein-4b-fp8` @ `dfb6232c900d4be6c4b4c3e4bb5222836a102a50` |
| `qwen_3_4b.safetensors` | 8,044,982,048 | `6c671498573ac2f7a5501502ccce8d2b08ea6ca2f661c458e708f36b36edfc5a` | `Comfy-Org/flux2-klein-4B` @ `305618a79d0d7b2b167266c8a4082ee99e948ca2` |
| `flux2-vae.safetensors` | 336,213,556 | `d64f3a68e1cc4f9f4e29b6e0da38a0204fe9a49f2d4053f0ec1fa1ca02f9c4b5` | `Comfy-Org/flux2-dev` @ `117580ebc46524e5265f37f9a96e6fbd2c421ad1` |

- 全部使用 ModelScope 官方镜像匿名单流下载；`Range: bytes=` 强制 206，避免大文件整段 GET 卡住。
- 每条成功/失败均写唯一 `run_id` receipt；失败收据保留，不覆盖。
- FP8 首次 1040 s；TE 688.7 s；VAE 67.2 s（同一网络时段量级）。

### 3.2 Qwen-Image 2512（三件套已完成）

| 文件 | 字节 | 状态 |
|---|---|---|
| `qwen_image_2512_fp8_e4m3fn.safetensors` | 20,430,679,144 | **已完成**（SHA 与上游一致，receipt 1865.5 s） |
| `qwen_2.5_vl_7b_fp8_scaled.safetensors` | 9,384,670,680 | **已完成**（断点续传后 receipt 551.5 s，SHA 一致） |
| `qwen_image_vae.safetensors` | 253,806,246 | **已完成**（receipt 75.6 s，SHA 一致） |

Qwen-Image-Edit 2511（FP8Mixed，20,533,762,817 B）：匿名下载完成，revision `023994c5dd8810b75bf1fe4a517ce50845d0b4c1`，SHA-256 `c9fdc158e46d3b61ef75f21ae866ca2fe808bf4a53643120d1c1e87c19280a4e` 与上游一致；receipt 309.3 s。`verify-safetensors.py` 确认 4,451 tensors、声明长度与文件字节数完全一致。最终 Full Strict 实测 D 盘 **118.8 GiB** 可用，高于 60 GiB 红线。

### 3.3 Qwen-Image 2512 / Edit 2511 实跑

| 测试 | 结果 |
|---|---|
| 2512 T2I 1024×1024 / 50 步 / cfg 4 / euler-simple | **151.55 s**；整卡峰值 **23,558 / 24,463 MiB**；任务增量 **15,575 MiB**；未 OOM |
| 2512 输出 | 1,626,958 B PNG；水墨雪岭、山顶塔、纸纹完整；见 `Outputs/Images/qwen2512-e12/t2i/` |
| Edit 2511 1024×1024 / 20 步 / cfg 3 / euler-simple | **121.99 s**（含冷加载）；峰值 **23,430 / 24,463 MiB**；输出 969,821 B PNG |
| Edit 2511 1024×1024 / 40 步 / cfg 3 / euler-simple | **212.10 s**（模型已缓存）；峰值 **23,572 / 24,463 MiB**；输出 964,085 B PNG |
| Edit 输入/指令 | 石灯原图 `jx_qwen_edit_input.png`；指令“把石灯改成风化青铜材质，保留构图、背景和光线” |
| Edit 目视 | 轮廓、中央窗口、基座与背景稳定；石面纹理转为青铜/铜绿色；40 步比 20 步更干净，可作为默认 |
| 1328×1328 / 中文文字 | **NOT RUN**（不冒充；1328 可能贴限） |

结论：Qwen-Image 2512 与 Edit 2511 均可在 24 GB 上跑 1024²，但峰值已到 96% 显存；正式批量前必须独占 GPU、关闭其他模型，不与其他大模型并发。Edit 2511 的输出见 `Outputs/Images/qwen2511-edit-e12/`，receipt 为唯一 `run_id` 文件。

### 3.4 传输问题与权限问题分开

- HF 直连 0.04–0.13 MB/s；`hf-mirror` 更慢；不是账号/授权问题。
- ModelScope 同一文件 Range 请求可达 12 MB/s。
- 多文件并发会让其中一个长连接长期 0 字节；**单流**才稳定。
- 因此“下载慢”不再当作 gated 证据；匿名 + 固定 revision + 上游 SHA 才是完整性证据。

### 3.5 截断 Wan 权重的定向清理

`safetensors` 头校验确认旧共享根两份文件不完整：`wan2.1_t2v_1.3B` 缺 1,610,119,445 B，`umt5_xxl_fp8` 缺 5,513,310,095 B。清理前先确认：

1. `<VERIFIED_WAN_ROOT>` 有完整副本，SHA-256 分别为 `be531024…924dc5`、`c3355d30…1204f68`，与 Comfy-Org 官方 LFS oid 对齐；
2. 当前 ComfyUI 的 `comfyui-extra-model-paths.yaml` 只暴露 `<LAB_ROOT>/Models` 与 `<VERIFIED_WAN_ROOT>`，旧 `<OLD_SHARED_ROOT>` 不在 active 路径；
3. 完整副本未移动，随时可恢复。

据此删除旧共享根中的两份截断 `.safetensors` 与 `.dl-meta`，保留告警说明；`<VERIFIED_WAN_ROOT>` 完整副本未动。

---

## 4. 独立 ComfyUI 0.46 与 FLUX 实跑

### 4.1 版本与隔离

| 项 | 原环境 | E1.2 新环境 |
|---|---|---|
| 版本 | 0.30.1 | **0.46.0** |
| 端口 | 8188 | **8189** |
| 前端 | 1.47.12 | 1.59.6 |
| Python / torch | 3.13.12 / 2.12.1+cu130 | 复用同一 venv（未改旧环境） |
| 模型路径 | 原 `models` | `extra_model_paths.yaml` 挂载 `<LAB_ROOT>/Models` 等 |
| 输出/输入 | 原目录 | `<LAB_ROOT>/Outputs/ComfyUI-0.46`、`Workspaces/AI-Art/inputs` |

新版本通过 `PYTHONPATH=<...>/vendor` 优先加载新版前端包，未覆盖旧 venv；旧 0.30.1 / 8188 仍在运行。

### 4.2 官方工作流节点对应

官方 `image_flux2_klein_text_to_image.json` 的 T2I 子图与本地实际图完全对应：

- `UNETLoader(flux-2-klein-4b-fp8.safetensors, default)`
- `CLIPLoader(qwen_3_4b.safetensors, flux2)`
- `VAELoader(flux2-vae.safetensors)`
- `CLIPTextEncode` + `ConditioningZeroOut`
- `EmptyFlux2LatentImage` + `Flux2Scheduler(steps=4)`
- `KSamplerSelect(euler)` + `RandomNoise` + `CFGGuider(cfg=1.0)` + `SamplerCustomAdvanced`
- `VAEDecode` + `SaveImage`

编辑子图对应：

- `LoadImage` → `ImageScaleToTotalPixels(nearest-exact, 1.0 MP)` → `GetImageSize`
- `VAEEncode` → `ReferenceLatent`（positive / negative 各一）
- `EmptyFlux2LatentImage(width/height 跟随参考图)` + `Flux2Scheduler`
- `CFGGuider(cfg=1.0)` + `SamplerCustomAdvanced` → `VAEDecode` → `SaveImage`

### 4.3 实测

| 测试 | 结果 |
|---|---|
| 冷启动 T2I | 1024×1024、4 步、**32.27 s**；整卡峰值 20,669 / 24,463 MiB；增量 **12,030 MiB** |
| 缓存后连续 3 seed | **3.80 / 2.87 / 2.32 s**；增量 640–695 MiB |
| 参考图编辑（加石塔） | 11.71 s；塔出现，但山体被重绘，**构图漂移**，不宣称保结构 |
| 参考图编辑（换冬季） | 5.32 s；塔、崖、松、构图保持，只加雪与冷雾；**PASS** |
| 连续生成 | 3 张 1024²，无 OOM、无收据覆盖 |

产物在 `<LAB_ROOT>/Outputs/Images/flux2-e12/`；receipt 含 `run_id`、`prompt_id`、`device_baseline_mib`、`device_peak_mib`、`task_delta_peak_mib`、文件字节与尺寸。

> 4-step distilled 编辑不是 masked inpaint；需要“像素级保结构”时仍用 SDXL inpaint/双 CN。FLUX.2 的优势是参考图语义编辑与速度。

---

## 5. 三维与辅助艺术

| 工具 | 版本/来源 | 状态 | 证据 |
|---|---|---|---|
| TripoSR | `stabilityai/TripoSR`，MIT，`model.ckpt` 1,677,246,742 B | **PASS**：石灯 → GLB，1,931,600 B，96,524 三角面；浏览器 WebGL2 加载通过 | `Outputs/3D/triposr-e12/0/mesh.glb`；`Outputs/Renders/web-test/glb-triposr-e12.png` |
| Inkscape | 1.4.4 (dcaf3e7, 2026-05-05) x64 便携 | **PASS**：`inkscape --version` + SVG→PNG 真实导出 | `Tools/Graphics/Inkscape/1.4.4/inkscape/bin/inkscape.exe`；`Workspaces/Graphics/inkscape-test/jx-ink.png` |
| Material Maker | 1.8 Windows zip，Godot 4.7.2 引擎 | 已解压、可启动；未做程序化材质出图 | `Tools/Graphics/MaterialMaker/1.8` |
| IP-Adapter / 参考一致性 | FLUX.2 `ReferenceLatent` 已真实跑通 | **替代方案 PASS**；IP-Adapter 权重未下载 | `flux2-e12/edit-winter` |
| Segment Anything | MobileSAM `vit_t`，40,728,226 B | **PASS**：点提示分割石灯，score 0.975、mask 211,154 px、1.84 s（含加载） | `Workspaces/Vision/sam-cli/*_overlay.png`；`Scripts/sam-segment.py` |
| COLMAP / Brush / SuperSplat | 已有安装/历史验证 | 选择性验证，不重复大安装 | 见 `toolchain.md` |
| RenderDoc | 1.47 | **BLOCKED/DEFERRED**，用户明确不强制 | 不伪造 `.rdc`；不关闭安全软件 |

Inkscape 坑：官方 `x64` 下载页的真实文件名带 `_mHK170m`，直接猜 `...-x64.7z` 可能拿到 ARM64 包（PE 机器 `0xAA64`）。正确包 PE 机器应为 `0x8664`；解压后 `inkscape --version` 必须返回 1.4.4。

TripoSR 坑：

1. 系统 venv 的 `transformers` 5.14 与官方 checkpoint 的旧 ViT 键名（`encoder.layer`）不兼容；已在隔离 target 安装 `transformers==4.35.0 / tokenizers==0.14.1 / huggingface-hub==0.19.4`，不改全局 venv。
2. `run.py` 不会自动创建 `<output-dir>/<index>/`；必须先建 `0/`，否则导出 `FileNotFoundError`。
3. 首次无 `--no-remove-bg` 会走 `rembg`；本机 shim 可绕开，灰底输入直接用 `--no-remove-bg`。

---

## 6. 审查问题修复（对应 GPT-6.2）

| # | 问题 | 修复 | 验证 |
|---|---|---|---|
| 1 | HF 下载不支持固定 revision / strict 无 SHA | `hf_download_verified.py`：`--revision` 40 位；strict 必须 64 位 SHA 且与 HF LFS oid 一致；无 SHA 不通过 | 脚本自检 + 失败收据测试 |
| 2 | 未提供预期哈希却标“完整性通过” | 成功收据 `ok` 同时要求 `size_match && hash_match && args.sha256` | `hf_download_verified.py` 逻辑 |
| 3 | 公开模型下载可能带私人 token | 导入 `huggingface_hub` 前清空三个 token 环境变量；`token=False` | 代码审查 + 匿名下载实测 |
| 4 | README 双 CN 示例参数不存在 | 改为 `--image` + `--strength`，并同步 `playbook.md` / `e11-report.md` | 全文 grep 无 `--canny-edge` / `--canny-strength` |
| 5 | collect / 输出校验失败不写失败收据 | `run_prompt` 把 `collect()` 纳入 try；异常也写唯一 receipt | `test-comfy-runner.py` 17/17，含 collect 失败测试 |
| 6 | 收据/输出可能覆盖 | 每次运行 `run_id`；receipt `{label}.{run_id}.receipt.json`；输出前缀带 `run_id` | 连续 3 seed 无覆盖 |
| 7 | Strict 不拒绝 SKIP/UNKNOWN/BLOCKED/遗漏/空跑 | `requiredExpected` + `requiredMissing` + `strictViolations`；空跑/遗漏/坏状态都 exit 2 | N1–N9 + P1 全 PASS |
| 8 | 缺少 Full 自检依赖 `verify-safetensors.py` | 新增脚本：空目录/头部损坏/截断/声明长度不符 exit 1；最后一行 PASS/FAIL | Full Strict `model-integrity` PASS 6 个文件 |
| 9 | 只跑 Quick，未跑真实 Full Strict | 独立 pwsh 进程 + 真实 8189 服务；20 项全 PASS / exit 0 | `Reports/verify-e12-full-strict.json`（本地） |
| 10 | 本机脚本与 GitHub 脱敏版不对应 | 复制后逐文件 diff；仅路径占位差异；PR 版本无本机绝对路径 | 见 §7 |

### 6.1 Strict 负例

N1 版本错误 → FAIL/exit 1；N2 可疑模型 → FAIL；N3 无 GPU Python → BLOCKED；N4 Full 缺 magick → BLOCKED/nonzero；N5 仅 BLOCKED → exit 2；**N6 必需项 SKIP → exit 2；N7 UNKNOWN → exit 2；N8 `-Only` 漏必需项 → exit 2；N9 空跑 → exit 2**；P1 真实资源中心 Quick → 全 PASS/exit 0。

---

## 7. 本机与 PR 脱敏版对应

| 文件 | 本机 | PR | 差异 |
|---|---|---|---|
| `verify-environment.ps1` | `Management/Scripts/` | `docs/.../e1/scripts/` | 仅头部 `-LabRoot` 示例 `<LAB_ROOT>` 占位；Blender 探针检查逻辑相同 |
| `test-verify-negative.ps1` | 同上 | 同上 | 本机 P1 用真实路径；PR 用环境变量/`Get-Command` 还原；N6–N9 相同 |
| `comfy-workflow-runner.py` | 同上 | 同上 | 无路径差异；run_id/失败收据相同 |
| `hf_download_verified.py` | 同上 | 同上 | 仅 docstring 目标路径占位 |
| `ms_download_verified.py` | 同上 | 同上 | 仅 docstring 目标路径占位 |
| `verify-safetensors.py` | 同上 | 同上 | 无差异 |

**原则**：公开仓库不写本机绝对路径、账号状态、原始素材、权重路径；本机脚本保留实际 `<LAB_ROOT>` 默认值，PR 版用 `<LAB_ROOT>`/环境变量。

---

## 8. 未完成 / 未验证 / 延期

| 项 | 状态 | 说明 |
|---|---|---|
| Qwen-Image 2512 实跑 | **PASS（1024²）** | 三件套已校验；151.55 s、峰值 23,558 MiB；1328²/中文文字未测 |
| Qwen-Image-Edit 2511 | **PASS（1024²）** | 20.53 GB 权重 SHA 校验；20 步 121.99 s、40 步 212.10 s；峰值 23,572 MiB；构图保持、石灯→青铜材质；输出与 receipt 见 `Outputs/Images/qwen2511-edit-e12/` |
| TripoSR 实跑 | **PASS** | 权重 1.67 GB 已校验；模型 2.80 s、网格 2.36 s；GLB 96,524 面；浏览器 WebGL2 通过。注意：默认相机角度下呈侧倒，正式资产需手工摆正 |
| SAM / IP-Adapter | **SAM PASS / IP-Adapter NOT RUN** | MobileSAM 点提示分割已实跑；FLUX.2 ReferenceLatent 已作为参考一致性替代；IP-Adapter 权重未下载 |
| Material Maker 程序化材质 | **PARTIAL** | 已安装/可启动；未做 `.ptex` 出图 |
| FLUX 四步 vs 八步 / 8 张吞吐 / 中文文字 | **NOT RUN** | 交 R1；不阻塞 E1.2 |
| RenderDoc | **BLOCKED/DEFERRED** | 用户明确不强制；不关闭安全软件 |
| 截断 Wan 清理 | **DONE** | 完整副本 SHA 与官方 LFS oid 对齐、active path 指向 `<VERIFIED_WAN_ROOT>`；已删除旧共享根两份截断 `.safetensors` 与 `.dl-meta` |

---

## 9. 复现入口

```powershell
# 载入环境（自动设置 JX_COMFY_URL_046 / JX_COMFY_RAW_OUT_046）
. <LAB_ROOT>\Management\environment.ps1

# 启动独立 ComfyUI 0.46 / 8189（不覆盖旧 0.30.1 / 8188）
Start-JxComfyUI046

# FLUX T2I
& $env:JX_COMFY_PY '<LAB_ROOT>\Management\Scripts\flux2-run.py' t2i `
  --prompt "Chinese ink wash..." --out '<LAB_ROOT>\Outputs\Images\flux2\t2i'

# Qwen-Image-Edit 2511（输入图先在 ComfyUI input 目录）
& $env:JX_COMFY_PY '<LAB_ROOT>\Management\Scripts\qwen-edit-run.py' `
  --image "jx_qwen_edit_input.png" --prompt "把石灯改成风化青铜材质，保留构图、背景和光线" `
  --steps 40 --cfg 3 --out '<LAB_ROOT>\Outputs\Images\qwen2511-edit-e12'

# Full Strict（新终端；真实 8189 服务）
$env:JX_COMFY_URL='http://127.0.0.1:8189'
$env:JX_COMFY_RAW_OUT='<LAB_ROOT>\Outputs\ComfyUI-0.46'
$env:JX_BLENDER='<LAB_ROOT>\Tools\Graphics\Blender\blender-5.3.0-windows-x64\blender.exe'
$env:JX_BLENDER_PROBE='<LAB_ROOT>\Workspaces\Graphics\blender-scene\scene_test.py'
$env:JX_SAMPLE_GLB='<LAB_ROOT>\Workspaces\Graphics\web-test\jx_ridge_test.glb'
$env:JX_PG_CONTAINER='jx-e1-pg'
pwsh -File '<LAB_ROOT>\Management\Scripts\verify-environment.ps1' `
  -LabRoot '<LAB_ROOT>' -Mode Full -Strict
```

---

## 10. 冻结结论

E1.2 完成后，**E1 环境建设阶段正式冻结**：

- 不再新增模型/软件，除非 R1 提出明确缺口。
- 后续只做“已有工具的质量与产能验证”，不把工具数量当交付。
- 九霄正式开发优先；环境问题按 `BLOCKERS.md` 记录，不在本轮继续扩张。
