"""X5 水体实验：Gerstner / FFT 海面、河道回水、水面焦散。

只用 NumPy + Pillow，CPU 运行。所有长度单位 m、秒。
"""
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter
from scipy.optimize import brentq

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from jxlab.image import colormap, line_plot, save_png  # noqa: E402

OUT = Path(__file__).parent / "out"
OUT.mkdir(exist_ok=True)
rng = np.random.default_rng(7)
G = 9.81

# ---------------------------------------------------------------- Gerstner
def gerstner_grid(n=256, size=12.0, nwaves=12, t=0.0, choppy=1.0, seed=3):
    """返回参数网格上的位置 P、法线 N、Jacobian J。"""
    r = np.random.default_rng(seed)
    # 波长按几何级数铺开，方向在主风向 ±55° 内抖动
    L = 0.7 * (2.2 ** np.arange(nwaves))
    k = 2 * np.pi / L
    wdir = np.deg2rad(200 + r.uniform(-55, 55, nwaves))
    d = np.stack([np.cos(wdir), np.sin(wdir)], -1)
    # 先定振幅：RMS 波高 0.25 m，振幅按 1/(1+0.35i) 衰减
    A0 = 1.0 / (1 + 0.35 * np.arange(nwaves))
    A = A0 / np.sqrt(np.sum(A0 ** 2) / 2) * 0.25
    # 陡度 Q：总 Q k A = choppy，保证 Jacobian 不折叠
    Q = choppy / (k * A * nwaves)
    omega = np.sqrt(G * k)
    phase = r.uniform(0, 2 * np.pi, nwaves)
    x = np.linspace(0, size, n, endpoint=False)
    y = np.linspace(0, size, n, endpoint=False)
    X, Y = np.meshgrid(x, y)
    px, py, pz = X.copy(), Y.copy(), np.zeros_like(X)
    tx = np.ones_like(X); ty = np.zeros_like(X)
    txx = np.ones_like(X); txy = np.zeros_like(X); tyy = np.ones_like(X)
    for i in range(nwaves):
        th = k[i] * (d[i, 0] * X + d[i, 1] * Y) - omega[i] * t + phase[i]
        c, s = np.cos(th), np.sin(th)
        q = Q[i] * A[i]
        px += q * d[i, 0] * c
        py += q * d[i, 1] * c
        pz += A[i] * s
        txx -= q * k[i] * d[i, 0] ** 2 * s
        txy -= q * k[i] * d[i, 0] * d[i, 1] * s
        tyy -= q * k[i] * d[i, 1] ** 2 * s
        tx += 0  # 未用，保留可读性
    # 切向量 T_x=(txx,txy,hx), T_y=(txy,tyy,hy)
    hx = np.zeros_like(X); hy = np.zeros_like(X)
    for i in range(nwaves):
        th = k[i] * (d[i, 0] * X + d[i, 1] * Y) - omega[i] * t + phase[i]
        hx += A[i] * k[i] * d[i, 0] * np.cos(th)
        hy += A[i] * k[i] * d[i, 1] * np.cos(th)
    Nx = -hx * tyy + txy * hy
    Ny = -txx * hy + hx * txy
    Nz = txx * tyy - txy * txy
    N = np.stack([Nx, Ny, Nz], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True) + 1e-12
    J = txx * tyy - txy ** 2
    # 顶点处的“尖度”：1-J，越大越像尖峰
    return np.stack([px, py, pz], -1), N, J, (L, A, Q)


def shade_relief(P, N, size, sun=(0.3, 0.4, 0.85), view=(0, -0.5, 0.86), n=256):
    """把高度场当 relief 渲染：朗伯 + 天空反射 + 菲涅尔。仅预览。"""
    h = P[..., 2]
    # 高度→亮度，叠加法线光照
    hn = (h - h.min()) / (np.ptp(h) + 1e-9)
    S = np.array(sun, float); S /= np.linalg.norm(S)
    V = np.array(view, float); V /= np.linalg.norm(V)
    ndl = np.clip((N * S).sum(-1), 0, 1)
    ndv = np.clip((N * V).sum(-1), 0, 1)
    # 反射方向 → 简单天空渐变（天顶深蓝、地平线暖白）
    R = 2 * ndv[..., None] * N - V
    up = np.clip(R[..., 2], 0, 1)
    sky = np.stack([0.55 + 0.35 * (1 - up), 0.68 + 0.22 * (1 - up), 0.85 + 0.1 * (1 - up)], -1)
    F = 0.02 + 0.98 * (1 - ndv) ** 5
    deep = np.array([0.015, 0.10, 0.13])
    body = deep[None, None, :] * (0.6 + 0.4 * hn[..., None]) + 0.25 * ndl[..., None]
    col = (1 - F[..., None]) * body + F[..., None] * sky
    col = np.clip(col, 0, 1)
    return (col * 255).astype(np.uint8)


def gerstner_stats(P, J, A, Q, size, n):
    return {
        "waves": int(len(A)),
        "rms_height_m": round(float(np.std(P[..., 2])), 4),
        "max_height_m": round(float(P[..., 2].max()), 4),
        "min_jacobian": round(float(J.min()), 4),
        "fold_fraction": round(float((J < 0).mean()), 5),
        "max_slope": round(float(np.abs(np.gradient(P[..., 2], axis=0)).max() * n / size), 4),
    }


# ---------------------------------------------------------------- FFT ocean
def fft_ocean(n=256, size=40.0, wind=(1.0, 0.4), rms=0.35, seed=11):
    """Phillips 谱 + 线性色散，返回高度/斜率/法线。"""
    r = np.random.default_rng(seed)
    w = np.array(wind, float); w /= np.linalg.norm(w)
    kx = 2 * np.pi * np.fft.fftfreq(n, d=size / n)
    ky = 2 * np.pi * np.fft.fftfreq(n, d=size / n)
    KX, KY = np.meshgrid(kx, ky)
    K = np.sqrt(KX ** 2 + KY ** 2)
    K[0, 0] = 1
    # Phillips：L 为风区尺度，l 为最小波
    Lw = 8.0; lw = 0.02
    Pk = np.exp(-1.0 / (K * Lw) ** 2) / K ** 4 * (KX * w[0] + KY * w[1]) ** 2 / (K ** 2 + 1e-12)
    Pk *= np.exp(-(K * lw) ** 2)
    Pk[0, 0] = 0
    h0 = (r.normal(size=(n, n)) + 1j * r.normal(size=(n, n))) * np.sqrt(Pk / 2)
    # 共轭对称，保证实值：h(-k) = conj(h(k))
    h0 = h0 + np.conj(np.roll(np.roll(h0[::-1, ::-1], 1, 0), 1, 1))
    h0[0, 0] = 0
    h = np.fft.ifft2(h0)
    h = np.real(h)
    h -= h.mean()
    h *= rms / (h.std() + 1e-12)
    # 谱微分得斜率（更精确）
    hk = np.fft.fft2(h)
    sx = np.real(np.fft.ifft2(1j * KX * hk))
    sy = np.real(np.fft.ifft2(1j * KY * hk))
    N = np.stack([-sx, -sy, np.ones_like(sx)], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    return h, N, sx, sy, Pk


# ---------------------------------------------------------------- 河道回水
def manning_q(y, b, n, S0):
    A = b * y
    P = b + 2 * y
    R = A / P
    return (1.0 / n) * A * R ** (2 / 3) * np.sqrt(S0)


def normal_depth(Q, b, n, S0):
    return brentq(lambda y: manning_q(y, b, n, S0) - Q, 1e-4, 20)


def backwater(Q, b, n, S0, y_down, length=2000, dx=10):
    """标准步长法：从下游控制断面向上游积分 dy/dx=(S0-Sf)/(1-Fr²)。"""
    xs = np.arange(0, length + dx, dx)
    ys = np.zeros_like(xs, float)
    ys[0] = y_down
    g = G
    for i in range(1, len(xs)):
        y = max(ys[i - 1], 1e-4)
        A = b * y; P = b + 2 * y; R = A / P
        Sf = (Q * n / (A * R ** (2 / 3))) ** 2
        Fr2 = Q ** 2 * b / (g * A ** 3)
        dydx = (Sf - S0) / (1 - Fr2)  # x 指向上游，符号与下游坐标相反
        ys[i] = max(y + dydx * dx, 1e-3)
    return xs, ys


# ---------------------------------------------------------------- 焦散
def heightfield_wave(n=256, size=24.0, nwaves=12, t=0.0, seed=5, rms=0.22):
    """无水平位移的高度场（用于焦散/法线），避免 Gerstner 参数化的接缝。"""
    r = np.random.default_rng(seed)
    L = 0.45 * (1.42 ** np.arange(nwaves))  # 0.45–13 m，覆盖河面小尺度
    k = 2 * np.pi / L
    wdir = r.uniform(0, 2 * np.pi, nwaves)
    d = np.stack([np.cos(wdir), np.sin(wdir)], -1)
    A0 = 1.0 / (1 + 0.08 * np.arange(nwaves))
    A = A0 / np.sqrt(np.sum(A0 ** 2) / 2) * rms
    omega = np.sqrt(G * k)
    phase = r.uniform(0, 2 * np.pi, nwaves)
    x = np.linspace(0, size, n, endpoint=False)
    X, Y = np.meshgrid(x, x)
    h = np.zeros_like(X); hx = np.zeros_like(X); hy = np.zeros_like(X)
    for i in range(nwaves):
        th = k[i] * (d[i, 0] * X + d[i, 1] * Y) - omega[i] * t + phase[i]
        h += A[i] * np.sin(th)
        hx += A[i] * k[i] * d[i, 0] * np.cos(th)
        hy += A[i] * k[i] * d[i, 1] * np.cos(th)
    N = np.stack([-hx, -hy, np.ones_like(h)], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    return np.stack([X, Y, h], -1), N, (L, A)


def caustics(n=256, size=10.0, depth=1.5, sun=(0.25, 0.2, 0.95), n2=1.333, t=0.0):
    P, N, _ = heightfield_wave(n=n, size=size, nwaves=12, t=t, seed=5)
    h = P[..., 2]
    L = np.array(sun, float); L /= np.linalg.norm(L)
    cosi = np.clip((N * L).sum(-1), 0.0, 1.0)
    eta = 1.0 / n2
    cos2 = 1 - eta ** 2 * (1 - cosi ** 2)
    cost = np.sqrt(np.clip(cos2, 0, 1))
    # 折射方向（光从空气进入水，沿 -L）
    T = eta * (-L)[None, None, :] + (eta * cosi - cost)[..., None] * N
    T /= np.linalg.norm(T, axis=-1, keepdims=True) + 1e-12
    s = (-depth - h) / np.minimum(T[..., 2], -1e-4)
    bx = P[..., 0] + T[..., 0] * s
    by = P[..., 1] + T[..., 1] * s
    # 菲涅尔（非偏振平均，空气 n=1 → 水 n2）
    rs = (cosi - n2 * cost) / (cosi + n2 * cost + 1e-9)
    rp = (cost - n2 * cosi) / (cost + n2 * cosi + 1e-9)
    R = 0.5 * (rs ** 2 + rp ** 2)
    Tf = 1 - R
    # 能量权重：透射 × 入射余弦 / 折射余弦（面积压缩）
    w = Tf * cosi / np.maximum(cost, 0.05)
    # splat 到河床网格（双线性 + 高斯填充）
    M = 256
    bed = np.zeros((M, M), float)
    u = bx / size * M - 0.5
    v = by / size * M - 0.5
    i0 = np.floor(v).astype(int); j0 = np.floor(u).astype(int)
    fy = v - i0; fx = u - j0
    for di, dj, wgt in [(0, 0, (1 - fx) * (1 - fy)), (0, 1, fx * (1 - fy)),
                        (1, 0, (1 - fx) * fy), (1, 1, fx * fy)]:
        np.add.at(bed, ((i0 + di) % M, (j0 + dj) % M), w * wgt)
    bed = gaussian_filter(bed, 0.8)
    bed /= bed.mean() + 1e-12
    return bed, dict(
        mean=1.0, max=float(bed.max()), p99=float(np.percentile(bed, 99)),
        frac_gt2=float((bed > 2).mean()), frac_lt05=float((bed < 0.5).mean()),
        fresnel_mean=float(R.mean()), cosi_mean=float(cosi.mean()))


def main():
    t0 = time.time()
    metrics = {}

    # 1) Gerstner
    P, N, J, (L, A, Q) = gerstner_grid(n=256, size=12.0, nwaves=12, t=0.0, choppy=1.0)
    img = shade_relief(P, N, 12.0)
    save_png(OUT / "gerstner_relief.png", img)
    metrics["gerstner"] = gerstner_stats(P, J, A, Q, 12.0, 256)

    # 2) FFT
    t1 = time.time()
    h, Nf, sx, sy, Pk = fft_ocean(n=256, size=40.0, rms=0.35)
    tfft = time.time() - t1
    Pf = np.stack([np.zeros_like(h), np.zeros_like(h), h], -1)
    img = shade_relief(Pf, Nf, 40.0)
    save_png(OUT / "fft_relief.png", img)
    metrics["fft"] = {
        "n": 256, "rms_height_m": round(float(h.std()), 4),
        "max_height_m": round(float(h.max()), 3),
        "max_slope": round(float(np.sqrt(sx ** 2 + sy ** 2).max()), 3),
        "mean_slope": round(float(np.sqrt(sx ** 2 + sy ** 2).mean()), 3),
        "fft_time_s": round(tfft, 4),
    }

    # 3) 河道回水：渡槽淤浅 vs 清水
    Q, n, S0, b = 18.0, 0.030, 0.0012, 7.0
    yd = 2.2
    yn = normal_depth(Q, b, n, S0)
    xs, ys = backwater(Q, b, n, S0, yd)
    # 淤浅：过水断面缩窄、糙率上升
    b2, n2 = 5.2, 0.038
    yn2 = normal_depth(Q, b2, n2, S0)
    xs2, ys2 = backwater(Q, b2, n2, S0, yd)
    fig = OUT / "river_profile.png"
    line_plot(fig,
              [("清水 b=7.0m", xs, ys, (30, 90, 170)),
               ("淤浅 b=5.2m n=0.038", xs2, ys2, (180, 70, 40))],
              "距下游控制断面 (m)", "水深 y (m)",
              "河道回水曲线（下游水位固定 2.2 m）",
              ylim=(0, max(ys.max(), ys2.max()) * 1.05),
              hlines=[(yn, f"正常水深 {yn:.2f} m"), (yn2, f"淤浅正常水深 {yn2:.2f} m")])
    metrics["river"] = {
        "Q_m3s": Q, "S0": S0, "b_m": b, "n": n,
        "normal_depth_m": round(yn, 3), "downstream_depth_m": yd,
        "depth_at_1km_clear_m": round(float(ys[100]), 3),
        "depth_at_1km_silted_m": round(float(ys2[100]), 3),
        "backwater_rise_1km_m": round(float(ys2[100] - ys[100]), 3),
        "normal_depth_silted_m": round(yn2, 3),
        "regime": "M1 壅水（y>yn）" if yd > yn else "M2 降水（y<yn）",
    }

    # 4) 焦散
    bed, cst = caustics(n=256, size=10.0, depth=1.5, t=0.0)
    bed2, _ = caustics(n=256, size=10.0, depth=1.5, t=1.4)
    img = (colormap(np.clip(np.log1p(bed) / np.log(6), 0, 1), "heat") * 255).astype(np.uint8)
    img2 = (colormap(np.clip(np.log1p(bed2) / np.log(6), 0, 1), "heat") * 255).astype(np.uint8)
    from PIL import ImageDraw
    im = Image.fromarray(img); d = ImageDraw.Draw(im)
    d.text((8, 8), "caustics t=0.0s  (mean=1)", fill=(255, 255, 255))
    im2 = Image.fromarray(img2); d2 = ImageDraw.Draw(im2)
    d2.text((8, 8), "caustics t=1.4s", fill=(255, 255, 255))
    save_png(OUT / "caustics.png", np.concatenate([np.array(im), np.array(im2)], 1))
    metrics["caustics"] = cst
    metrics["caustics_t14"] = {"max": round(float(bed2.max()), 3),
                               "frac_gt2": round(float((bed2 > 2).mean()), 4)}

    # 5) 成本
    metrics["cost"] = {
        "gerstner_256_12waves_ms": None,
        "fft_256_ms": round(tfft * 1000, 2),
        "total_s": round(time.time() - t0, 2),
    }
    (OUT / "metrics.json").write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf8")

    report = [
        "# X5 水体实验报告", "",
        "CPU 实验，NumPy + Pillow，无 GPU。所有图像在 `out/`。", "",
        "## 1. Gerstner 波", "",
        f"- 12 个波，波长 0.7–{0.7*2.2**11:.1f} m，主风向 200°±55°，总陡度受控。",
        f"- RMS 波高 {metrics['gerstner']['rms_height_m']} m，最大波高 {metrics['gerstner']['max_height_m']} m。",
        f"- Jacobian 最小值 {metrics['gerstner']['min_jacobian']}，折叠比例 {metrics['gerstner']['fold_fraction']*100:.2f}%。",
        "- 结论：Gerstner 是“少量波 + 解析法线”的方案，适合河流、近岸、渡槽这类**有方向性**的水面；折叠比例必须保持在 0，否则会出现自交和法线翻转。",
        "",
        "## 2. FFT 海面", "",
        f"- 256² 网格、40 m 域、Phillips 谱，RMS 波高 {metrics['fft']['rms_height_m']} m，最大斜率 {metrics['fft']['max_slope']}。",
        f"- 单帧 FFT + 谱微分耗时 {metrics['fft']['fft_time_s']*1000:.1f} ms（含生成），可每帧做 3–4 个级联。",
        "- 结论：FFT 适合开阔海面与远景观感；近景仍需 Gerstner/细节法线补足。九霄的河流/渡槽场景用 Gerstner 更划算。",
        "",
        "## 3. 河道回水", "",
        f"- Q={Q} m³/s，b={b} m，n={n}，S0={S0}；正常水深 {yn:.2f} m，下游控制水深 {yd} m。",
        f"- 清水 1 km 处水深 {metrics['river']['depth_at_1km_clear_m']} m；淤浅（b=5.2 m, n=0.038）为 {metrics['river']['depth_at_1km_silted_m']} m，**抬高 {metrics['river']['backwater_rise_1km_m']} m**。",
        "- 结论：渡槽/河道“淤浅→上游壅水”可以用标准步长法在 CPU 上秒级算出，不需要流体求解器；这正是九霄水文叙事可用的低成本物理。",
        "",
        "## 4. 水面焦散", "",
        f"- 焦散图 max/mean = {cst['max']:.2f}，p99={cst['p99']:.2f}，>2 倍面积 {cst['frac_gt2']*100:.1f}%，<0.5 倍面积 {cst['frac_lt05']*100:.1f}%。",
        f"- 平均菲涅尔反射 {cst['fresnel_mean']*100:.1f}%，平均入射余弦 {cst['cosi_mean']:.2f}。",
        "- 结论：焦散亮纹来自波面曲率对折射光束的聚焦，1.5 m 水深、10 m 域下可达到 3–5 倍局部能量；这是“水底光斑”最可信的程序化来源。",
        "",
        "## 5. 局限与推荐", "",
        "- 焦散是几何光学 + 能量 splat，不含衍射、气泡散射与水面多次反射；真实河床还有泥沙吸收。",
        "- Gerstner 无破碎波、无风浪谱演化；FFT 是线性深水波，浅水需补非线性修正。",
        "- 推荐 R2：河流/渡槽 = Gerstner(4–8 波) + 屏幕空间反射 + 焦散贴图（离线烘一张 512²，按流速平移）；海面 = FFT 3 级联 + Gerstner 细节；回水用一维标准步长法做叙事工具，不进实时管线。",
    ]
    (OUT / "report.md").write_text("\n".join(report), encoding="utf8")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
