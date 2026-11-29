"""X12 灵气场：标量势、通量、流线、临界点拓扑。

2D 泊松方程 ∇²Φ = -ρ，Dirichlet 边界（阵外为 0），源为 5 个“灵脉节点”。
对比稀疏直接解与 Jacobi 预条件 CG，给出 CPU 成本与误差。
"""
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy.sparse import diags, eye, kron
from scipy.sparse.linalg import cg, spsolve

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from jxlab.image import colormap, save_png  # noqa: E402

OUT = Path(__file__).parent / "out"
OUT.mkdir(exist_ok=True)
N = 160
L = 1024.0
DX = L / N
KAPPA = 1.0


def build_poisson(n=N, dx=DX):
    """5 点 Laplace，Dirichlet 边界（边界值 0，不进入未知量）。"""
    m = n - 2
    T = diags([1, -4, 1], [-1, 0, 1], shape=(m, m)) / dx ** 2
    I = eye(m)
    A = (kron(I, T) + kron(T, I)).tocsr()
    return A, m


def sources(n=N):
    rho = np.zeros((n, n), float)
    pts = [(0.22, 0.30, 1.0), (0.35, 0.66, 0.7), (0.55, 0.44, 1.2),
           (0.72, 0.25, 0.5), (0.80, 0.72, 0.9)]
    yy, xx = np.mgrid[0:n, 0:n]
    for fx, fy, q in pts:
        cx, cy = fx * (n - 1), fy * (n - 1)
        rho += q * np.exp(-((xx - cx) ** 2 + (yy - cy) ** 2) / (2 * (n * 0.045) ** 2))
    rho /= rho.max()
    return rho, pts


def solve_direct(A, rho):
    rhs = rho[1:-1, 1:-1].ravel()
    t = time.time()
    phi = spsolve(A, rhs)
    return phi.reshape(N - 2, N - 2), time.time() - t, 0


def solve_cg(A, rho, tol=1e-6, maxiter=4000):
    rhs = rho[1:-1, 1:-1].ravel()
    d = A.diagonal()
    M = diags(1.0 / d)
    it = {"n": 0}
    hist = []

    def cb(xk):
        r = rhs - A @ xk
        hist.append(float(np.linalg.norm(r) / np.linalg.norm(rhs)))
        it["n"] += 1

    t = time.time()
    phi, info = cg(A, rhs, rtol=tol, maxiter=maxiter, M=M, callback=cb)
    return phi.reshape(N - 2, N - 2), time.time() - t, it["n"], hist, info


def gradient(phi_full, dx=DX):
    gy, gx = np.gradient(phi_full, dx)
    return -gx, -gy  # v = -∇Φ


def streamlines(vx, vy, seeds, steps=420, h=None):
    h = h or DX * 0.6
    vmax = float(np.hypot(vx, vy).max()) + 1e-12
    lines = []
    n = vx.shape[0]
    for sx, sy in seeds:
        p = np.array([sx, sy], float)
        line = [p.copy()]
        for _ in range(steps):
            def f(q):
                i = int(np.clip(q[0], 0, n - 2)); j = int(np.clip(q[1], 0, n - 2))
                fx, fy = q[0] - i, q[1] - j
                u = (vx[j, i] * (1 - fx) * (1 - fy) + vx[j, i + 1] * fx * (1 - fy)
                     + vx[j + 1, i] * (1 - fx) * fy + vx[j + 1, i + 1] * fx * fy)
                v = (vy[j, i] * (1 - fx) * (1 - fy) + vy[j, i + 1] * fx * (1 - fy)
                     + vy[j + 1, i] * (1 - fx) * fy + vy[j + 1, i + 1] * fx * fy)
                m = np.hypot(u, v) + 1e-12
                return np.array([u / m, v / m])
            k1 = f(p); k2 = f(p + 0.5 * h * k1)
            k3 = f(p + 0.5 * h * k2); k4 = f(p + h * k3)
            p = p + h / 6 * (k1 + 2 * k2 + 2 * k3 + k4)
            if not (0 <= p[0] < n - 1 and 0 <= p[1] < n - 1):
                break
            if np.hypot(vx[int(p[1]), int(p[0])], vy[int(p[1]), int(p[0])]) < 1e-3 * vmax:
                break
            line.append(p.copy())
        lines.append(np.array(line))
    return lines


def critical_points(phi):
    """势场临界点：Φ 的极大（源）、极小（汇）、鞍点（Hessian 行列式 < 0）。"""
    from scipy.ndimage import gaussian_filter, maximum_filter, minimum_filter
    ps = gaussian_filter(phi, 1.0)
    gy, gx = np.gradient(ps)
    hxx = np.gradient(gx, axis=1)
    hyy = np.gradient(gy, axis=0)
    hxy = np.gradient(gx, axis=0)
    det = hxx * hyy - hxy ** 2
    gradmag = np.hypot(gx, gy)
    interior = np.zeros_like(phi, bool); interior[12:-12, 12:-12] = True
    maxm = (ps == maximum_filter(ps, 11)) & interior
    minm = (ps == minimum_filter(ps, 11)) & interior & (ps < 0.08 * ps.max())
    # 鞍点要求梯度接近 0 且 Hessian 行列式明显为负，避免平坦区噪声
    sadd = ((det < -1e-4) & (gradmag < np.percentile(gradmag, 1.5))
            & interior & ~maxm & ~minm)
    pts = []
    for mask, kind in [(maxm, "源（Φ极大）"), (minm, "汇（Φ极小）"), (sadd, "鞍点")]:
        for j, i in zip(*np.nonzero(mask)):
            if not any(abs(i - q[0]) < 4 and abs(j - q[1]) < 4 for q in pts):
                pts.append((float(i), float(j), kind))
    return pts


def render(phi, vx, vy, lines, pts, path):
    n = phi.shape[0]
    pn = (phi - phi.min()) / (np.ptp(phi) + 1e-9)
    b = (colormap(pn, "water") * 255).astype(np.uint8)
    im = Image.fromarray(b)
    d = ImageDraw.Draw(im)
    # 等势线
    for level in np.linspace(0.1, 0.9, 9):
        mask = np.abs(pn - level) < 0.004
        im = np.array(im)
        im[mask] = [235, 235, 220]
        im = Image.fromarray(im)
    d = ImageDraw.Draw(im)
    for ln in lines:
        if len(ln) < 2:
            continue
        d.line([(p[0], p[1]) for p in ln], fill=(255, 230, 140), width=1)
    for x, y, kind in pts:
        col = {"汇（Φ极小）": (255, 255, 255), "源（Φ极大）": (255, 90, 70),
               "鞍点": (255, 210, 60)}[kind]
        d.ellipse([x - 4, y - 4, x + 4, y + 4], outline=col, width=2)
    d.text((8, 8), "Φ field + streamlines (yellow) + critical points", fill=(255, 255, 255))
    im.save(path)
    return im


def main():
    t0 = time.time()
    rho, pts_src = sources()
    A, m = build_poisson()
    phi_d, t_d, _ = solve_direct(A, rho)
    phi_c, t_c, its, hist, info = solve_cg(A, rho)
    phi_d = -phi_d
    phi_c = -phi_c
    rel = float(np.linalg.norm(phi_c - phi_d) / (np.linalg.norm(phi_d) + 1e-12))

    phi = np.zeros((N, N))
    phi[1:-1, 1:-1] = phi_d
    # 叠加一个均匀“灵风”背景势，形成绕流与分水岭（否则孤立源只有径向斑块）
    X = np.arange(N)[None, :]
    phi += phi.max() * 0.06 * (X / (N - 1) - 0.5)
    vx, vy = gradient(phi)
    # 种子：左侧入口一排 + 每个源外侧一圈
    seeds = [(0.07 * N, y) for y in np.linspace(0.08, 0.92, 14)]
    for p in pts_src:
        cx, cy = p[0] * (N - 1), p[1] * (N - 1)
        for th in np.linspace(0, 2 * np.pi, 8, endpoint=False):
            seeds.append((cx + 0.07 * N * np.cos(th), cy + 0.07 * N * np.sin(th)))
    lines = streamlines(vx, vy, seeds)
    pts = critical_points(phi)
    im = render(phi, vx, vy, lines, pts, str(OUT / "qi_field.png"))

    # 通量强度图
    mag = np.hypot(vx, vy)
    mn = (mag - mag.min()) / (np.ptp(mag) + 1e-9)
    save_png(OUT / "qi_flux.png", (colormap(mn, "heat") * 255).astype(np.uint8))

    metrics = {
        "grid": N, "domain_m": L, "dx_m": round(DX, 3),
        "sources": len(pts_src),
        "direct": {"time_s": round(t_d, 4), "unknowns": m * m},
        "cg": {"time_s": round(t_c, 4), "iterations": its, "rel_error": round(rel, 6),
               "info": int(info), "residual_first": round(hist[0], 4) if hist else None,
               "residual_last": round(hist[-1], 6) if hist else None},
        "field": {"phi_min": round(float(phi.min()), 4), "phi_max": round(float(phi.max()), 4),
                  "flux_max": round(float(mag.max()), 4), "flux_mean": round(float(mag.mean()), 4)},
        "topology": {"critical_points": len(pts),
                     "kinds": {k: sum(1 for p in pts if p[2] == k) for k in
                               ["源（Φ极大）", "汇（Φ极小）", "鞍点"]}},
        "total_s": round(time.time() - t0, 2),
    }
    (OUT / "metrics.json").write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf8")

    report = [
        "# X12 灵气场实验报告", "",
        f"{N}² 网格，域 {L:.0f} m，Dirichlet 边界（阵外 Φ=0），5 个灵脉源。CPU。", "",
        "## 1. 方程与数值", "",
        "- 模型：∇²Φ = -ρ/σ，σ=1；ρ 为 5 个高斯源。边界 Φ=0 代表“阵外无灵”。",
        "- 稀疏直接解（SuperLU）与 Jacobi 预条件 CG 对比：",
        f"  - 直接解 {t_d*1000:.1f} ms；CG {t_c*1000:.1f} ms、{its} 次迭代，相对误差 {rel:.2e}。",
        f"  - 未知量 {m*m}，5 点 Laplacian，DX={DX:.1f} m。",
        "- 结论：这个规模直接解已经够快；CG 的优势要到 512² 以上或每帧重解时才出现。",
        "",
        "## 2. 场与拓扑", "",
        f"- Φ 范围 [{phi.min():.3f}, {phi.max():.3f}]，|v| 最大 {mag.max():.3f}。",
        f"- 临界点 {len(pts)} 个：{metrics['topology']['kinds']}。",
        "- 源是 Φ 的极大值（v 向外），汇是极小值（v 向内），鞍点连接不同灵脉盆地；这正是“灵脉走向/节点”的可计算定义。",
        "",
        "## 3. 艺术潜力", "",
        "- 金色流线 + 等势线 + 临界点标记，可以直接做成“望气”界面；参数改 κ 或源强，场会重新组织。",
        "- 若把 Φ 当作高度场做 marching squares，可生成“灵雾等高线”；若把 |v| 当作密度，可生成流动的灵尘。",
        "",
        "## 4. 局限与推荐", "",
        "- 线性 Poisson 不含“灵气屏蔽/饱和”：真实设定里 Φ 高到一定程度应改变 σ(Φ)，需要非线性迭代。",
        "- Dirichlet 边界是理想化“阵”，实际九霄地形边界应换成吸收/辐射条件或远场近似。",
        "- 推荐 R2：把 Φ 离线烘成 256² 纹理，运行时用流线粒子 + 临界点 POI；非线性屏蔽留到 R3。",
    ]
    (OUT / "report.md").write_text("\n".join(report), encoding="utf8")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
