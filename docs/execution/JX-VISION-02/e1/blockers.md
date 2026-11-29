# E1.2 · 阻塞项与未执行项

三类口径：

- **A 类**：需要作者本人操作（账号授权 / 采购决策 / 删除原有文件）。
- **B 类**：环境已具备、本轮未排入，接任者可直接执行（不算阻塞）。
- **C 类**：平台或工具本身的技术限制，附绕法。

---

## A 类 · 需作者本人

| # | 事项 | 现状 | 需要作者做什么 |
|---|---|---|---|
| A1 | FLUX.2 / Qwen HF 访问授权 | **已解除**：四个目标仓均 `private=false / gated=false / Apache-2.0`；本机无 HF token，匿名下载已完成 FLUX | 无需操作 |
| A2 | Qwen-Image 2512 / Edit 2511 权重 | 2512 三件套已匿名下载并校验，1024² 实跑 PASS；Edit 2511 FP8Mixed 已下载、SHA 校验并完成 1024² 指令编辑（20 步 121.99 s / 40 步 212.10 s） | 无需操作 |
| A3 | 旧共享根下两份截断 Wan 权重 | **已定向清理（2026-11-28）**：先确认 `<VERIFIED_WAN_ROOT>` 完整副本 SHA-256 与官方 LFS oid 对齐（`be531024…924dc5` / `c3355d30…1204f68`），且 active `comfyui-extra-model-paths.yaml` 指向 `<VERIFIED_WAN_ROOT>`；随后删除 `<OLD_SHARED_ROOT>` 下两份截断 `.safetensors` 与 `.dl-meta`，保留告警说明 | 无；完整副本与 active 路径未动，可恢复 |
| A4 | RenderDoc 抓帧 | 用户已明确 **不作为强制通过项**；仍无 `.rdc` | 接受 BLOCKED/DEFERRED，不再为抓帧关闭安全软件 |
| A5 | 大型商业工具（Unreal / Unity / Houdini / DaVinci） | 未安装，不在 E1.2 范围 | 按需点名，不预装、不产生费用 |
| A6 | Inkscape / Material Maker / TripoSR | Inkscape 1.4.4 x64 已装并真实导出 SVG→PNG；Material Maker 1.8 已解压、引擎 4.7.2 可启动；TripoSR 已真实出 GLB（96,524 面） | 无需操作；TripoSR 网格侧倒，正式资产需手工摆正 |

---

## B 类 · 环境已具备、未执行

| # | 事项 | 为什么没跑 | 怎么跑 |
|---|---|---|---|
| B1 | LoRA / 微调 | 无明确训练目标与数据集边界 | 等 R1 明确风格资产需求后，512–768 起步；不在 E1.2 凭空训练 |
| B2 | Playwright 视觉基线库 | 工具双向验证过，但基线应来自真实产品页面 | R1 前端首版后建立；不要用测试页冒充产品基线 |
| B3 | COLMAP / Brush / SuperSplat / MeshLab | 图生 3D 未进入 R1/R2 主线；本轮优先 TripoSR 已实跑 | 本轮只做选择性验证；其余保持登记 |
| B4 | Qwen-Image 2512 扩展测试 / Edit 2511 | 2512 的 1024² 已 PASS；Edit 已下载、校验并完成 1024² 材质替换编辑；1328² 与中文文字仍未测 | 2512 先做 1328² 与中文文字各一张；Edit 的 1328²、中文文字编辑另立验证；失败则标 BLOCKED |
| B5 | FLUX 四步 vs 八步、8 张吞吐、中文文字 | 不阻塞 E1.2；四步与连续 3 张已跑 | 交给 R1 做质量/吞吐对照 |

---

## C 类 · 技术限制与绕法

| # | 限制 | 现象 | 绕法 |
|---|---|---|---|
| C1 | RenderDoc 注入式抓帧 | `renderdoccmd capture` 启动目标后进程内无 `renderdoc.dll`；手动 `WinDLL` 为第二实例，`GetNumCaptures=0`，F12 无效 | 已按用户口径不作为强制通过项；不伪造 `.rdc` |
| C2 | Lighthouse 无法审计 WebGL/WebGPU | headless 返回 `NO_FCP`，SwiftShader 同样 | 三维页走 Playwright 截图 + pixelmatch 视觉回归 |
| C3 | `ktx create` 参数与 codec | 输出参数在前报错；`etc1s` 非法 | 顺序 `<input> <output>`；codec 用 `basis-lz` / `uastc` |
| C4 | RenderDoc zip 解压 | `Expand-Archive` / `tar` 均失败 | Python `zipfile.extractall` |
| C5 | Blender 便携 ZIP 校验 | `7zr` 只支持 `.7z`，测不了 zip | Python `zipfile` + 官方 SHA-256 |
| C6 | npm 镜像滞后 | 私有镜像报 ETARGET | 显式 `--registry https://registry.npmjs.org` |
| C7 | 直连 huggingface.co 慢/被拒 | 0.04–0.13 MB/s；偶发 `WinError 10060/10061` | **改用 ModelScope 官方镜像 + 单流 + `Range: bytes=`**；不把私人 token 交给镜像 |
| C8 | `huggingface_hub` API 差异 | `hf_hub_download(max_workers=...)` 不存在 | 用 `snapshot_download` 或直接 `requests` 断点下载 |
| C9 | 大文件多连接下载坏块 | 整文件 SHA 与上游不符 | 单连接顺序下载，整文件 SHA-256 校验 |
| C10 | PowerShell 超时杀子进程 | winget / aria2 被连带终止 | 长任务 `Start-Process -WindowStyle Hidden -Redirect...` 脱离 |
| C11 | WSL 后台进程随 shell 退出 | `nohup ... &` 被杀 | 前台限时跑，或从 Windows `Start-Process wsl` 保持 |
| C12 | `LoadImage` 的 MASK 取自 alpha | 灰度遮罩无 alpha → 全黑，重绘看似无效 | 先接 `ImageToMask`（channel=red）再喂 `VAEEncodeForInpaint` |
| C13 | 局部重绘内容质量 | 合成边界完美（遮罩外 diff=0），但高 denoise 会产生光晕/畸变 | 内缩羽化 + denoise 0.75–0.85 + 紧贴轮廓遮罩；正式资产人工修版 |
| C14 | FLUX.2 4-step 编辑的构图漂移 | “加石塔”会重绘山体；不是 masked inpaint | 用“换季节/换材质”类提示保结构；需要像素级遮罩时仍用 SDXL inpaint |
| C15 | Inkscape 官方 `x64` 链接文件名与 ARM64 同名混淆 | 先下到的 97 MB 包 PE 机器为 `0xAA64`（ARM64），无法在本机运行 | 从 release 页 `64-bit/compressed-7z/dl/` 取带 `_mHK170m` 的真实文件名；校验 PE 机器 `0x8664` 后再解压 |

---

## 环境层面的“看似可用、实际不可用”

- PATH 首位可能被注入运行时（Node 22 / Python 3.13 CPU 版 torch），与项目要求的 Node 24 / CUDA 冲突 → 一律用 `environment.ps1` 或绝对路径。
- `winget list` 显示“已安装”不等于命令行可调用；以实际可执行文件与 `--version` 输出为准。
- ComfyUI 自带 DepthAnything **V3** 节点族，不是 E1 使用的 V2 Small；V2 深度图由外部脚本生成。
- 版本审计里 npm 项目内依赖（axe-core / lighthouse / pixelmatch）显示为空，是“未装全局”，不代表项目内不存在。
