# 05 摄影、实时渲染与 HPC

## 1. 薄透镜景深

\[
\mathrm{CoC}=\frac{A f\,(s_2-s_1)}{s_2\,(s_1-f)},\quad A=f/N.
\]

超焦距：

\[
H=\frac{f^2}{Nc}+f.
\]

实验（全画幅 c=0.03 mm）：85 mm f/1.4 对焦 3 m、背景 10 m，CoC=1.239 mm；35 mm f/2.8 的 H=14.62 m；85 mm f/1.4 的 H=172.11 m。

- 适用：几何光学，忽略像差/衍射/暗角。
- 艺术：过肩 35–50 mm f/2.8–4；特写 85 mm；广角 24 mm 用于山河。

## 2. 曝光与色彩

\[
\mathrm{EV}_{100}=\log_2\frac{N^2}{t}.
\]

- 固定快门/ISO 表，避免自动曝光跳动；HDR 用 ±2EV 三曝光。
- ACES 压高光、AgX 更 filmic；九霄建议 ACES 为主，AgX 做“回忆/梦境”分支。
- 色彩管理：线性 RGB 渲染 → ACES → sRGB；所有 LUT 在线性空间，显示变换只做一次。

## 3. 阻尼跟随

二阶系统：

\[
\ddot x+2\zeta\omega\dot x+\omega^2x=\omega^2 x_{target}.
\]

ζ=0.35 有过冲，ζ=0.7 约 1 次小过冲，ζ=1.0 临界阻尼无过冲但更慢。相机跟随建议 ζ≈0.7、ω≈4–6 Hz；过场 ζ=1.0。

## 4. G-buffer 重新打光（X3）

Blender v2 场景：97×97 地形、石/木桩/墙/屋，384×216，太阳方位 250°，高度 8–80°；G-buffer 用 emission override 输出 albedo/normal/depth/object index；Python 重建世界坐标、太阳可见性（高度场 ray march + 球/柱/AABB）、天空可见性（6 方向半球 AO）。

| 太阳高度 | 全图 ΔE 中位 | p95 | 阴影区 ΔE 中位 | SSIM |
|---|---|---|---|---|
| 8° | 1.14 | 9.29 | 3.53 | 0.977 |
| 20° | 1.01 | 6.44 | 3.61 | 0.982 |
| 35° | 1.00 | 6.55 | 14.81 | 0.985 |
| 50° | 0.69 | 9.42 | 32.88 | 0.981 |
| 65° | 0.58 | 12.58 | 46.67 | 0.975 |
| 80° | 0.51 | 17.84 | 49.27 | 0.966 |

**结论**：
1. 直接光 + 天空光在漫反射地形上足以复现宏观明暗，中位远低于 X3 的 ≤8。
2. 阴影区亮度只有 Cycles 的 9%–25%，ΔE 随太阳升高恶化；**GI 缺失是主因**。
3. 屏幕空间 AO 反而有害：`no_ao` 的 p95 多数更低，因为 AO 把 GI 应填充的缝隙压黑。
4. 阴影图只在低太阳角关键（8° 时 p95 9.3→13.8）；高太阳角阴影像素 <1%。
5. 本实验只含漫反射；水面/湿石/玉需要独立 forward pass。

**R2 建议**：deferred 保留 albedo/normal/depth，但增加低频 irradiance volume 或 SSGI；不要用 AO 冒充 GI；镜面/水面走 forward。

## 5. WebGL2 / WebGPU / TSL

| 能力 | WebGL2 | WebGPU | Three.js TSL |
|---|---|---|---|
| 普及 | 高 | 中（浏览器逐步支持） | 依赖 WebGPU/WebGL 后端 |
| 计算着色器 | 无（需 transform feedback/纹理技巧） | 有 | 有（compute） |
| 存储纹理/原子 | 受限 | 有 | 有 |
| 调试 | 成熟 | 发展中 | 节点图可读性一般 |
| 建议 | R2 默认 | R3 起 feature flag | R3 评估，不冻结 |

**路线**：R2 用 WebGL2 + 自定义 shader（天空 LUT、水面 Gerstner、焦散投影、灵气流线）；R3 用 WebGPU 做 FFT 海面/粒子/体积云；TSL 只在确认 WebGPU 后端稳定后引入，不作为唯一路线。

## 6. HPC 基准

512²、60 次 Jacobi；WASM 256²（按 ns/格/迭代）：

| 后端 | ns/格/迭代 | 相对 |
|---|---|---|
| Rust 原生 | 0.17 | 1× |
| Numba | 0.30 | 1.8× |
| WASM | 1.52 | 9× |
| NumPy | 8.73 | 51× |
| Taichi CPU/CUDA | 失败 | 不可用 |

- Rust：离线烘焙/工具链；二进制 168 KB。
- Numba：实验首选，直接复用 NumPy。
- WASM：浏览器内轻量求解（≤256²、≤100 迭代）。
- Taichi 1.7.4 在本机 CPU 校验和不符、CUDA illegal memory access；未解决前不作为依赖。
- 注意：Jacobi 是带宽受限 stencil，FFT/粒子/光追的排序可能不同，需单独基准。
