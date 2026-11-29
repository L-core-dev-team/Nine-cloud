# Astra 接任索引（JX-VISION-02 R2 预研）

## 1. 先读什么

1. `docs/knowledge/README.md`（总览与一句话结论）
2. `docs/knowledge/00-method.md`（L1/L2/L3 边界，避免把近似写成物理）
3. 本目录 `docs/STATUS.md`（产物状态、未完成项、已知坑）
4. 各实验 `out/report.md` 与 `out/metrics.json`（数字以文件为准，不以聊天记录为准）

## 2. 目录与产物

```
labs/jx-vision-02/
  jxlab/                 # 共享库：color/atmosphere/camera/image/test_color
  experiments/
    01-sky/              # X4 天空：run.py, blender_sky.py, out/
    02-gbuffer/          # X3 重新打光：blender_x3.py, convert_exr.py, run.py, out/
    03-water/            # Gerstner/FFT/回水/焦散
    04-terrain/          # fBm/侵蚀/D8/植被
    05-qifield/          # Poisson/流线/临界点
    06-lightning/        # DBM/锯齿闪电/畸变
    07-hpc/              # NumPy/Numba/Taichi/Rust/WASM 基准
    08-camera/           # CoC/超焦距/阻尼/EV
  docs/knowledge/        # 知识库 7 章 + REFERENCES
  docs/STATUS.md         # 状态与坑
  web/index.html         # 离线实验台（相对路径，直接浏览器打开）
```

## 3. 运行方法

Python 解释器（本机已验证）：

```
D:\Jiuxiao-Lab\Environments\analysis\Scripts\python.exe
```

各实验：

```
cd labs\jx-vision-02\experiments\01-sky && python run.py
cd ..\02-gbuffer && python run.py          # 需先有 out/v2_* 的 EXR/npy；Blender 重渲见 blender_x3.py
cd ..\03-water && python run.py
cd ..\04-terrain && python run.py
cd ..\05-qifield && python run.py
cd ..\06-lightning && python run.py
cd ..\07-hpc && python run.py             # 自动编译 Rust/WASM 并跑 Node
cd ..\08-camera && python run.py
```

Blender（仅参考渲染，Cycles CPU，小分辨率）：

```
"D:\Jiuxiao-Lab\Tools\Graphics\Blender\blender-5.3.0-windows-x64\blender.exe" -b --python experiments\01-sky\blender_sky.py -- --elev 5 --out out\blender_M_e5.exr
```

## 4. 当前状态（2026-11-29）

| 项 | 状态 | 备注 |
|---|---|---|
| X4 天空白天 | ✅ | ΔE00 中位 1.55–4.02（5–60°） |
| X4 暮光/日落 | ⚠️ | ΔE 7–17；日落条带 18:15 后过暗 |
| X3 G-buffer | ✅ | 中位 0.5–1.1；阴影区 3.5–49；AO 有害 |
| 水体 | ✅ | Gerstner/FFT/回水/焦散均有图与数 |
| 地形 | ✅ | 侵蚀 1.25 s；D8 0.25 s；D8 直线伪影 |
| 灵气 | ✅/⚠️ | 场与流线可读；拓扑鞍点 0，需改源布局 |
| 天劫 | ✅/⚠️ | DBM 团簇不可用；视觉折线可用 |
| 镜头 | ✅ | CoC/超焦距/阻尼/EV |
| HPC | ✅/⚠️ | Taichi 本机失败；WASM 校验和未对齐 |
| 知识库/实验台 | ✅ | 7 章 + HTML |
| Draft PR | ⏳ | 见分支/PR |

## 5. 已知坑（不要再踩）

- Blender 5.3：`scene.node_tree` 不存在；compositor API 易错，已放弃，改用 emission override 逐 buffer。
- `ob.data.materials[0]` 单独赋值不触发；必须设 `view_layer.material_override`。
- 同进程 `bpy.data.images.load(EXR)` 会拿到 Render Result 别名；必须另起进程转 npy。
- 相对 `render.filepath` 会落到 `C:\out`；必须绝对路径。
- `luminance()` 不能直接作用于光谱数组；曾把 400 nm 当红权重，曝光放大 98 倍。
- `ray_sphere_far` 必须要求 t>0，否则向上视线误判命中地面。
- NumPy 2.5 移除 `ndarray.ptp`；用 `np.ptp`。
- Taichi 1.7.4 在本机 CPU 校验和不符、CUDA illegal memory access；不要直接依赖。
- D8 产生直线段；填洼会抬高真实洼地。
- DBM 在本网格趋向致密团簇；视觉不要直接用。

## 6. 下一步（按优先级）

1. **X3 阴影区 GI**：加低频 irradiance volume 或 SSGI，重跑 8°/35°/80° 的阴影区 ΔE；目标把 35° 的 14.8 降到 ≤8。
2. **暮光**：补气溶胶前向散射/高阶多次散射，或明确用美术 LUT；不要继续调臭氧强度冒充。
3. **灵气拓扑**：改源布局/加线源，目标 3–5 个鞍点；验证 CG 在 512² 的迭代数。
4. **WASM 校验**：用固定初值/无三角函数版本对齐 NumPy，再决定是否进浏览器。
5. **实验台**：把 `web/index.html` 接上 metrics.json，做成可切换的实验台；目前是静态画廊。

## 7. 约束

- 不修改 PR #127/#128/#129、生产代码、共享契约、数据库、正式部署。
- 不把私有原图/本机绝对路径/逐图草稿打进公开玩家包。
- 不重跑 `scripts/prepare-worldbook-final.mjs` / `scripts/write-worldbook-author-handoff.mjs`。
- 不提前冻结 R2–R5 艺术技术路线；本索引是建议。
