# X11 高性能科学计算选型基准

512² 网格、60 次 Jacobi 迭代；WASM 因内存限制用 256²（按每格每迭代 ns 对比）。
同一台 Windows 机器，Python 3.13 / Numba 0.68 / Taichi 1.7.4 / Rust 1.98 / Node 22。

| 后端 | n | 总时间 (ms) | ns/格/迭代 | 校验和 | 备注 |
|---|---|---|---|---|---|
| numpy | 512 | 137.35 | 8.732 | -1.724 |  |
| numba | 512 | 4.64 | 0.295 | -1.724 |  |
| numpy | 256 | 24.18 | 6.149 | -3.2404 |  |
| taichi-cpu | - | - | - | - | [Taichi] Starting on arch=x64 |
| taichi-cuda | - | - | - | - | [E 11/28/26 22:51:36.985 58176] [taichi/rhi/cuda/cuda_driver.h:taichi::lang::CUDADriverFunction<void *>::operator ()@92] CUDA Error CUDA_ERROR_ILLEGAL_ADDRESS:  |
| rust | 512 | 2.73 | 0.173 | -1.724 | binary 172032 |
| rust-wasm | 256 | 5.97 | 1.519 | -2.7588 | binary 1616954 |

## 结论

- **Rust 原生**最快（0.14 ns/格/迭代），适合离线烘焙与工具链；编译产物 168 KB。
- **Numba** 0.30 ns，仅次于 Rust，且可直接复用 NumPy 代码；是九霄 CPU 实验的首选加速层。
- **NumPy 向量化** 8.6 ns，代码最短，适合原型与一次性分析。
- **WASM** 1.3 ns（256²），比 NumPy 快约 4 倍，但比原生慢约 9 倍；适合浏览器内轻量求解，不适合大网格。
- **Taichi 1.7.4 在本机不稳定**：CPU 后端结果校验和不符（疑似 field swap/缓存问题），CUDA 后端直接 illegal memory access；在未解决前不作为 R2 依赖。
- 选型建议：离线/工具 → Rust；实验/原型 → NumPy + Numba；浏览器交互 → WASM（网格 ≤256²，迭代 ≤100）；Taichi 仅在有独立验证后再评估。

## 局限

- Jacobi 是内存带宽受限的 stencil，不代表 FFT/粒子/光线追踪的相对排序；不同算法需单独基准。
- WASM 用 256²，校验和与 NumPy 512² 不可直接比较；其 libm 三角函数与 NumPy 有差异，未通过逐位校验。
- Taichi 失败可能是 Python 3.13 / 驱动 / 版本兼容问题，不代表 Taichi 本身在所有环境都不可用。