# E2 独立工具环境验收

原始交付树是 PR #128 的 `7b32abe9`。本机运行该版 Full Strict 得到 20/20、退出码 0，但服务日志显示固定种子 1 的重复任务为 0.00 秒，运行器取得已有图像。现行验收改用每次不同的种子，要求返回带同一 seed 的新收据及实际可解码、非纯色的 512×512 PNG。改良后真实采样 8 步，服务记录 1.40 秒，运行器 1.85 秒。Full Strict 将生图列入必需项，按所选服务配置保留输出根，探针输出按运行分目录。

## 实测结果

| 项目 | 核验 |
| --- | --- |
| 开发基础 | Node 24.16.0、pnpm 11.19.0、Git 2.56.0、Docker Client/Server 29.9.3、隔离 PostgreSQL 17 查询合成 `e1_probe` 得到 1 条。验收前 D 盘空闲约 118.8 GiB。 |
| GPU | RTX 5090 Laptop，24,463 MiB，驱动 617.42。CUDA 512² FP32 矩阵乘法对 CPU FP64 参考最大绝对误差 4.58×10⁻⁵，通过逐元 atol 0.0002 和 rtol 0.00002。WSL2 PyTorch 2.15.0+cu132 实跑 8192² FP16 乘法约 71.7 TFLOP/s，WSL 专用 venv 另报未装 NumPy，本测试无需。 |
| 图形与媒体验收 | Blender 5.3.0 OptiX/Cycles 32 spp 出图 640×360 并导出 18,172 三角面 GLB。ImageMagick 比较 PNG/JPEG 的归一化误差，FFmpeg 完成 WAV→AAC/MP4 后解码，KTX2 创建并校验通过。 |
| 模型路径与完整性 | 按 0.46.0 实际模型路径解析顺序读取七份权重并复算 SHA-256，SDXL Base、Depth、Canny、FLUX 主模型和 Wan 三件均与已知摘要相符。Depth 与 Wan 的生效来源位于外部模型根。对本地 10 个文件及外部四份执行 safetensors 原生索引与长度验证，14/14。未额外复算 Qwen 大模型全文件摘要。 |
| 负例 | N1–N9、N10 和 P1 通过。N10 的工具打印正常版本后退出 1，健康检查仍失败。真实 exit 1／2 分别覆盖已有 FAIL、必需项缺失/跳过/未知及空跑。另用总长度正确但 tensor shape 错误的文件与空目录验证完整性脚本均退出 1。 |
| 总结果 | 改良版 Full Strict 20/20、退出 0，16 个必需项皆执行。运行器冻结的离线回归脚本在 Full 中通过。 |

## 启动与交接

在装有该环境的机器上 dot-source 本地 `Management/environment.ps1`，确认 0.46.0 服务可达后运行下列命令。正式 R1 集成应另建隔离数据库。本机既有 E1 容器发布在所有主机接口，本次数据库验收仅在容器内读取合成探针。新测试容器使用回环绑定或不发布端口。

```powershell
Start-JxComfyUI046
jx-verify -Mode Full -Strict -Comfy046 -ReportPath <本轮专用的报告路径>
```

环境脚本及日志中的本机路径、固定模型/资源、私有作者图像保留在本机。可发布模板与本机启动文件按参数化根目录、配置和实际命令对照。Full Strict 验收实际工程与代表性创作能力。Material Maker 材质成图、RenderDoc、IP-Adapter、Qwen 高分辨率及中文文字，以及正式三维资产拓扑与 UV 仍在相应阶段验收。E2 无 R1 阻塞，进入 R1 门禁恢复。
