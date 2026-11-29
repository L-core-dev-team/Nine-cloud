# STATUS（2026-11-29）

## 已完成

- X4：8 波段大气、Hillaire Ψ_ms、臭氧、Blender MULTIPLE_SCATTERING 对照 7 个太阳高度；4 波段拟合（420/480/580/660，ΔE 0.53）；日落条带（固定曝光 + 暗地面）。
- X3：Blender v2 场景、4 个 G-buffer、Python 重打光、四变体、ΔE/SSIM/阴影区统计；确认 AO 有害。
- 水体：Gerstner（J>0）、FFT（13 ms）、回水（+0.87 m）、焦散（5.9×）。
- 地形：fBm+ridged、雨滴侵蚀（1.25 s）、D8/Strahler、植被适生度。
- 灵气：Poisson 直接解/CG、流线、临界点（5 源、1 驻点、0 鞍点）。
- 天劫：DBM（D=1.64、团簇）、视觉锯齿闪电、冲击波/畸变。
- 镜头：CoC、超焦距、EV、阻尼。
- HPC：NumPy/Numba/Rust/WASM；Taichi CPU/CUDA 失败。
- 知识库 7 章、Astra 索引、静态实验台。

## 未完成/待加强

- X3 阴影区 GI：未做 irradiance volume/SSGI；35° 阴影 ΔE 14.8。
- 暮光：未补气溶胶前向散射/高阶多次散射；日落 18:15 后过暗。
- 灵气拓扑：0 鞍点；需改源布局/线源；CG 3 次迭代不具代表性。
- D8：直线伪影；未做 MFD/优先洪泛的平滑河网。
- WASM：校验和与 NumPy 不一致；libm/三角函数差异，未逐位对齐。
- 实验台：静态画廊，未接 metrics.json 交互。

## 已知坑

见 `docs/ASTRA_HANDOFF.md` 第 5 节。
