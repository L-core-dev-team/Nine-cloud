"""Poisson-Jacobi 内核基准：NumPy / Numba / Taichi CPU / Taichi CUDA。

用法：python bench.py [numpy|numba|taichi-cpu|taichi-cuda|all]
输出 JSON 到 stdout。
"""
import json
import sys
import time

import numpy as np

N = int(sys.argv[2]) if len(sys.argv) > 2 else 512
ITERS = 60


def init_fields():
    y, x = np.mgrid[0:N, 0:N]
    u = (np.sin(x / N * 6 * np.pi) * np.cos(y / N * 4 * np.pi)).astype(np.float64)
    u[0, :] = u[-1, :] = u[:, 0] = u[:, -1] = 0
    return u


def jacobi_numpy(u, iters):
    un = np.zeros_like(u)
    t = time.perf_counter()
    for _ in range(iters):
        un[1:-1, 1:-1] = 0.25 * (u[:-2, 1:-1] + u[2:, 1:-1] + u[1:-1, :-2] + u[1:-1, 2:])
        u, un = un, u
    dt = time.perf_counter() - t
    return u, dt


def jacobi_numba(u, iters):
    from numba import njit

    u0 = u.copy()

    @njit(cache=True)
    def step(u, un, n):
        for i in range(1, n - 1):
            for j in range(1, n - 1):
                un[i, j] = 0.25 * (u[i - 1, j] + u[i + 1, j] + u[i, j - 1] + u[i, j + 1])

    un = np.zeros_like(u)
    step(u, un, N)  # 编译预热
    # 重置，保证计时段正好 iters 次
    u = u0.copy(); un = np.zeros_like(u)
    t = time.perf_counter()
    for _ in range(iters):
        step(u, un, N)
        u, un = un, u
    dt = time.perf_counter() - t
    return u, dt


def jacobi_taichi(u, iters, arch):
    import taichi as ti
    if arch == ti.cuda:
        ti.init(arch=arch, device_memory_fraction=0.15, log_level=ti.WARN)
    else:
        ti.init(arch=arch, cpu_max_num_threads=1, log_level=ti.WARN)
    uf = ti.field(dtype=ti.f32, shape=(N, N))
    un = ti.field(dtype=ti.f32, shape=(N, N))
    uf.from_numpy(u.astype(np.float32))

    @ti.kernel
    def step(u: ti.template(), tmp: ti.template()):
        for i, j in ti.ndrange(1, N - 1):
            tmp[i, j] = 0.25 * (u[i - 1, j] + u[i + 1, j] + u[i, j - 1] + u[i, j + 1])
        for i, j in ti.ndrange(1, N - 1):
            u[i, j] = tmp[i, j]

    step(uf, un); ti.sync()
    uf.from_numpy(u.astype(np.float32))  # 重置
    t = time.perf_counter()
    for _ in range(iters):
        step(uf, un)
    ti.sync()
    dt = time.perf_counter() - t
    return uf.to_numpy().astype(np.float64), dt


def residual(u):
    un = np.zeros_like(u)
    un[1:-1, 1:-1] = 0.25 * (u[:-2, 1:-1] + u[2:, 1:-1] + u[1:-1, :-2] + u[1:-1, 2:])
    return float(np.linalg.norm(un - u) / (np.linalg.norm(u) + 1e-12))


def run(kind):
    u0 = init_fields()
    if kind == "numpy":
        u, dt = jacobi_numpy(u0.copy(), ITERS)
    elif kind == "numba":
        u, dt = jacobi_numba(u0.copy(), ITERS)
    elif kind == "taichi-cpu":
        u, dt = jacobi_taichi(u0.copy(), ITERS, __import__("taichi").cpu)
    elif kind == "taichi-cuda":
        u, dt = jacobi_taichi(u0.copy(), ITERS, __import__("taichi").cuda)
    else:
        raise SystemExit(kind)
    return {"backend": kind, "n": N, "iters": ITERS, "seconds": round(dt, 5),
            "ns_per_cell_iter": round(dt / (N * N * ITERS) * 1e9, 3),
            "residual": round(residual(u), 6),
            "checksum": round(float(u.sum()), 4)}


if __name__ == "__main__":
    kind = sys.argv[1] if len(sys.argv) > 1 else "all"
    if kind == "all":
        out = []
        for k in ["numpy", "numba", "taichi-cpu", "taichi-cuda"]:
            try:
                out.append(run(k))
            except Exception as e:
                out.append({"backend": k, "error": f"{type(e).__name__}: {str(e)[:160]}"})
        print(json.dumps(out, indent=2))
    else:
        print(json.dumps(run(kind), indent=2))
