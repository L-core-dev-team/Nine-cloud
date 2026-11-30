# JX-VISION-02 · E1 / E1.1 / E1.2 本地环境建设（脱敏交付说明）

> [E2 独立验收](e2-acceptance.md)记录现行启动入口、Full Strict 及新负例。以下 E1–E1.2 数字保留为前序交付记录。

本目录记录 E1（2026-11-27 ～ 28）、E1.1 收口（2026-11-28）与 E1.2 最终资源补齐（2026-11-28）在本机完成的环境建设、审查修复与复现方法。
**不包含任何产品代码改动**：不改游戏源码、世界观、数据库结构、前端设计、锁文件与 CI 门禁；未合并任何 PR、未部署、未做生产库迁移；R1 分支与 PR #127 未被触碰。

> 公开仓库只保留相对路径、版本号、校验值、许可与复现命令。
> 本机绝对安装路径、账号状态、原始素材与大型权重均留在本地，不进入 Git。

---

## 1. 结论摘要

| 维度 | E1 结果 | E1.1 收口 | E1.2 最终补齐 |
|---|---|---|---|
| 开发工具链 | Node 24 / pnpm 11.19 / Python 3.13 / Rust 1.98 / GCC 16.2 / CMake 4.4 版本+最小运行双验 | 全量版本复核，给出升级/保持决策（`version-audit.md`） | 维持；不再新增基础工具 |
| 数据库与本地服务 | PostgreSQL 17 容器建库建表；Supabase CLI 3.4、Wrangler 4.169 本地能力验证 | Wrangler Worker `GET /health` 200（本地 `dev --local`） | Full Strict 实际查询通过 |
| GPU 计算 | RTX 5090 Laptop 24,463 MiB / compute 12.0；torch 2.12.1+cu130 前向通过 | WSL2 + torch 2.15.0+cu132 实测 **67.8 TFLOPS** | FLUX.2 冷启动峰值增量 **12.0 GiB** |
| SDXL 受控生图 | T2I / I2I / Depth / Canny / Inpaint / 4× 超分六条真实出图 | 双 ControlNet 串联出图；局部重绘严格度量（合成 PASS / 内容 REVIEW） | 保留为“像素级结构约束”链路 |
| 现代图像生成 | — | — | **FLUX.2 Klein 4B 真实 T2I / 参考图编辑 / 连续 3 seed**；**Qwen-Image 2512 1024² 实跑 151.55 s、峰值 23,558 MiB**；**Qwen-Image-Edit 2511 1024² 20 步 121.99 s / 40 步 212.10 s、峰值 23,572 MiB** |
| 视频 | Wan 权重哈希对齐 | Wan T2V 实跑 3.063 s / 67.7 s（704×480、49 帧） | 保留 |
| 三维链路 | Blender 5.2 LTS → GLB → glTF 校验 → three.js + KTX2 | Blender **5.3.0 + 5.2.5 LTS 双版本** OptiX/GN/GLB/浏览器全验 | **TripoSR 石灯 → GLB 96,524 面，浏览器 WebGL2 通过** |
| 自检 | 版本检查为主 | Quick/Full + Strict + 真实退出码；负例 N1–N5 + P1 全 PASS | **Full Strict 20/20 PASS / exit 0；N1–N9 + P1 全 PASS** |
| 运行器 | 基础六工作流 | 16/16 回归、失败 receipt、空图拒收、路径穿越阻断、VRAM 双口径 | 17/17；每次唯一 `run_id`；收集失败也落失败收据 |
| 新工具 | — | Krita 5.3.4.1、Audacity 4.0.2、Numba 0.68.1、Taichi 1.7.4 | **Inkscape 1.4.4 x64、Material Maker 1.8、MobileSAM** |

限制项（明确标注，不冒充）：RenderDoc 实抓帧 **BLOCKED/DEFERRED**（用户明确不强制）；Qwen-Image 2512 的 1328²/中文文字 **NOT RUN**（1024² 已 PASS）；Qwen-Image-Edit 2511 **PASS（1024² 指令编辑）**；TripoSR **PASS 但网格侧倒，需手工摆正**；Material Maker **PARTIAL（可启动、未出 `.ptex`）**；IP-Adapter **未下载**（FLUX.2 ReferenceLatent 已替代）。详见 `e12-report.md` 与 `blockers.md`。

---

## 2. 复现路径（三步）

```powershell
# 1) 载入环境（会话级，不写系统配置）
. <LAB_ROOT>\Management\environment.ps1

# 2) 健康检查（Quick 默认；Full 追加真实计算/渲染/生图/数据库）
jx-verify
jx-verify -Mode Full
jx-verify -Mode Full -Strict -Comfy046   # 使用已启动的 8189 服务，必需项 BLOCKED 时退出码 2

# 3) 需要 API 生图时启动 ComfyUI
Start-JxComfyUI                    # 旧 0.30.1 / 8188（SDXL 六工作流）
Start-JxComfyUI046                 # E1.2 独立 0.46.0 / 8189（FLUX.2）
```

`start-comfyui-046.ps1` 默认使用 `<LAB_ROOT>` 与旧 venv，起在 8189；不会关闭或覆盖 8188。服务就绪后 `/system_stats` 返回 `comfyui_version=0.46.0`。

`environment.ps1` 的模板在 `scripts/environment.ps1`：`<LAB_ROOT>` 可任意放置（建议剩余空间 ≥60 GiB），`JX_COMFY_ROOT` 指向既有 ComfyUI，不搬家、不复制模型。

运行器示例：

```powershell
python scripts\comfy-workflow-runner.py t2i --prompt "ink wash mountain" --width 1024 --height 1024
python scripts\comfy-workflow-runner.py dual --depth in.png --image base.png --depth-strength 0.55 --strength 0.7
python scripts\comfy-workflow-runner.py --dry-run inpaint --image a.png --mask m.png --prompt "stone tower"
```

---

## 3. 目录职责（与产品工作树分离）

```
<LAB_ROOT>\
├─ Tools\        独立安装的可执行工具（便携优先，不污染系统 PATH）
├─ Models\       统一模型根（经 ComfyUI extra_model_paths.yaml 共享）
├─ Environments\ 隔离 Python 依赖（AI 美术 / 科学计算 / 三维重建 / 浏览器抓帧）
├─ Assets\       素材登记（本体可留在既有 CC0 缓存，不重复拷贝）
├─ Cache\        HuggingFace / Torch / 渲染临时 / 下载包
├─ Workspaces\   实验工程（图形 / AI-Art / 物理 / 音频 / 工具链）
├─ Outputs\      测试产物（真实生成图、视频、GLB、截图）
└─ Management\   清单、脚本、日志、报告、许可、接任说明
```

正式代码工作树保持原状，不做迁移；已装好的 ComfyUI / Blender / Python 不搬家，只登记真实路径并通过 `extra_model_paths.yaml` 复用模型。

---

## 4. 本目录文件索引

| 文件 | 内容 |
|---|---|
| `toolchain.md` | 工具版本、许可、验证状态与验证方式 |
| `gpu-and-graphics.md` | GPU 与图形管线实测数据、显存规划、已知限制 |
| `models.md` | 模型来源、字节、SHA-256、许可与 FLUX 选型结论 |
| `flux-selection.md` | FLUX 全系列与 Qwen/SDXL 对比、许可边界、下载后实测清单 |
| `version-audit.md` | 全软件版本复核与升级/保持决策 |
| `blender-5.3.md` | Blender 5.3.0 与 5.2.5 双版本验证、5.3 新功能对九霄的价值 |
| `e11-report.md` | E1.1 逐项证据、局部重绘三组对比、RenderDoc BLOCKED 结论 |
| `e12-report.md` | E1.2 最终资源补齐：HF 访问、FLUX 实测、Qwen 状态、审查修复、Full Strict |
| `blockers.md` | 需作者本人处理项 / 尚未执行项 / 技术限制与绕法 |
| `playbook.md` | 常用命令、故障排查、禁止事项 |
| `scripts/verify-environment.ps1` | Quick/Full + Strict + 退出码的健康检查（参数化根目录） |
| `scripts/comfy-workflow-runner.py` | 七种受控工作流（含 dual）的 API 运行器（路径全走环境变量） |
| `scripts/flux2-run.py` | FLUX.2 Klein T2I / 参考图编辑运行器（唯一 run_id、失败收据、VRAM 采样） |
| `scripts/qwen-run.py` / `scripts/qwen-edit-run.py` | Qwen-Image 2512 T2I / Edit 2511 指令编辑运行器 |
| `scripts/test-comfy-runner.py` | 17 项离线回归 |
| `scripts/test-verify-negative.ps1` | N1–N9 + P1 负例 |
| `scripts/environment.ps1` | 环境入口模板（变量、PATH、启动/停止/自检） |
| `scripts/start-comfyui-046.ps1` | 独立 ComfyUI 0.46 / 8189 启动器（不覆盖旧 0.30.1） |
| `scripts/hf_download_verified.py` | HF 断点下载 + 固定 revision + 字节/SHA 校验 + 匿名 |
| `scripts/ms_download_verified.py` | ModelScope 断点下载 + 固定 revision + 上游 Sha256/Size 校验 + 匿名 |
| `scripts/verify-safetensors.py` | 由已配置的 GPU Python 使用 safetensors 原生索引校验和长度断言（Full 自检依赖） |
| `scripts/sam-segment.py` | MobileSAM 点提示分割 CLI（mask + overlay + receipt） |
| `scripts/wan-t2v.py` / `scripts/inpaint-metrics.py` | 视频最小工作流 / 重绘严格度量 |
| `scripts/audit-versions.ps1` / `scripts/wsl-cuda-bench.py` / `scripts/test-science-stack.py` | 版本审计 / WSL CUDA / 科学栈验收 |
| `scripts/verify-blender.py` / `scripts/batch-render.py` / `scripts/jx-glb-check.cjs` | Blender 双版本验证 / 批量渲染 / 浏览器 GLB 检查 |

---

## 5. 给接任者的硬约束

1. **不要重复安装**：先看 `toolchain.md` 的验证状态，`verified` 的不要再装。
2. **不要相信 PATH**：本机存在注入的运行时（Node 22 / Python 3.13 CPU 版 torch）会遮蔽真实环境；一律用 `environment.ps1` 或绝对路径。
3. **模型先校验再用**：字节 + SHA-256 与上游 LFS oid 一致才算可用；截断权重只标注、不删除（作者已原则同意清理，待完整副本二次核验）。
4. **公开模型匿名下载**：FLUX.2 / Qwen 系列已核实 `gated=false / Apache-2.0`，不需要 HF 授权；不得把私人 HF token 交给第三方镜像。只有确实 `gated` 的组件才走作者授权。
5. **大版本升级先隔离**：Node 26 / pnpm 12 / ComfyUI 0.46 均需独立目录回归，禁止原地覆盖当前可用环境。E1.2 已建立独立 `ComfyUI-0.46.0` / 8189，旧 `0.30.1` / 8188 保持原状。
