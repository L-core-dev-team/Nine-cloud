# 九霄 R2 技术预研 · 实验目录

`labs/jx-vision-02/` 是 JX-VISION-02 的 R2 预研独立工作区，不修改生产代码、共享契约或 PR #127/#128/#129。

## 目录

- `jxlab/`：共享数学/色彩/相机/图像库；`test_color.py` 用 Sharma 10 组数据验证 CIEDE2000。
- `experiments/01-sky`：X4 光谱大气、多次散射、Blender 天空对照、4 波段拟合、日落条带。
- `experiments/02-gbuffer`：X3 Blender→G-buffer→Python 重打光→Cycles 对照。
- `experiments/03-water`：Gerstner/FFT、河道回水、水面焦散。
- `experiments/04-terrain`：fBm/ridged、雨滴侵蚀、D8 汇流/Strahler、植被适生度。
- `experiments/05-qifield`：Poisson 灵气场、流线、临界点拓扑、直接解 vs CG。
- `experiments/06-lightning`：DBM 统计、锯齿闪电、冲击波/空间畸变。
- `experiments/07-hpc`：NumPy/Numba/Taichi/Rust/WASM 的 Poisson-Jacobi 基准。
- `experiments/08-camera`：CoC/超焦距/EV/阻尼。
- `docs/knowledge/`：7 章知识库 + 参考文献。
- `docs/ASTRA_HANDOFF.md`：接任索引、状态、坑、下一步。
- `web/index.html`：离线实验台（静态画廊）。

## 环境

- Python：`D:\Jiuxiao-Lab\Environments\analysis\Scripts\python.exe`（numpy 2.5.5 / scipy 1.18.1 / Pillow / numba 0.68 / taichi 1.7.4）。
- Blender：`D:\Jiuxiao-Lab\Tools\Graphics\Blender\blender-5.3.0-windows-x64\blender.exe`（Cycles CPU）。
- 无 matplotlib；图表用 PIL 手绘。

## 运行

```powershell
cd experiments\01-sky; & $PY run.py
cd ..\03-water; & $PY run.py
cd ..\04-terrain; & $PY run.py
cd ..\05-qifield; & $PY run.py
cd ..\06-lightning; & $PY run.py
cd ..\07-hpc; & $PY run.py
cd ..\08-camera; & $PY run.py
```

`02-gbuffer` 需要已有 `out/v2_*` 的 EXR/npy；重渲见 `blender_x3.py` 与 `convert_exr.py` 注释。

## 关键结果

| 实验 | 结果 | 状态 |
|---|---|---|
| X4 白天 | ΔE00 中位 1.55–4.02（5–60°），p95 3.95–8.32 | ✅ |
| X4 暮光 | −3°/0° 中位 17.3/12.8；2° 7.6 | ⚠️ 已知局限 |
| X3 | 中位 0.5–1.1；p95 6–18；阴影区 3.5–49；AO 有害 | ✅ |
| 水体 | Gerstner J_min 0.488；FFT 13 ms；回水 +0.87 m；焦散 5.9× | ✅ |
| 地形 | 侵蚀 1.25 s；D8 0.25 s；河网密度 10.8；适生 55% | ✅ |
| 灵气 | 直接解 46 ms；CG 3.9 ms/3 iter；5 源 | ✅/⚠️ 拓扑待改 |
| 天劫 | DBM D=1.64 但团簇；视觉折线可用 | ✅/⚠️ |
| HPC | Rust 0.17 / Numba 0.30 / WASM 1.52 / NumPy 8.73 ns | ✅/⚠️ Taichi 失败 |

## 声明

所有“物理正确”表述均需回到 `docs/knowledge/00-method.md` 的三层标注；暮光、DBM、冲击波、空间畸变等均为近似或虚构层，不得冒充真实科学结论。
