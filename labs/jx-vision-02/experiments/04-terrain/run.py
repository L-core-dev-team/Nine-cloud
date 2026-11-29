"""X6 地形：fBm 山脉、雨滴侵蚀、D8 汇流与植被适生度。

NumPy + SciPy + Numba（可选），CPU 运行；256² 高度场，域 512 m。
"""
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt, gaussian_filter, zoom, sobel

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from jxlab.image import colormap, save_png  # noqa: E402

OUT = Path(__file__).parent / "out"
OUT.mkdir(exist_ok=True)

N = 256
SIZE = 1024.0  # m
DX = SIZE / N


def fbm(n=N, octaves=7, seed=21):
    r = np.random.default_rng(seed)
    h = np.zeros((n, n), float)
    amp = 1.0
    for o in range(octaves):
        m = max(2, n // (2 ** o))
        g = r.normal(size=(m + 2, m + 2))
        g = zoom(g, n / m, order=3)[:n, :n]
        h += amp * g
        amp *= 0.5
    h -= h.mean()
    h /= h.std() + 1e-9
    return h


def ridged(h):
    return 1.0 - np.abs(h)


def make_terrain():
    base = fbm(octaves=4, seed=21)
    m = fbm(octaves=4, seed=33)
    m = (m - m.min()) / (np.ptp(m) + 1e-9)
    # 西高东低的宏观坡度 + 宽高山体 + 脊线细节
    x = np.linspace(0, 1, N)[None, :]
    ramp = np.clip(1.1 - 0.9 * x, 0, 1)
    mount = 160 * (m ** 1.5) * ramp
    ridge = 35 * ridged(fbm(octaves=3, seed=44)) * ramp
    H = 6 + 8 * base + mount + ridge + 14 * ramp
    # 一条从西向东的河道：y = 0.56 + 0.045 sin(x*9)
    y = np.linspace(0, 1, N)[:, None]
    cy = 0.56 + 0.045 * np.sin(9.0 * x)
    d = (y - cy) / 0.020
    H -= 8.0 * np.exp(-d ** 2)
    H = gaussian_filter(H, 2.5)
    return H


# ---------------------------------------------------------------- 侵蚀
def erosion_kernel(H, droplets=60000, steps=30, radius=2, seed=5):
    try:
        from numba import njit
        return _erosion_numba(H, droplets, steps, radius, seed)
    except Exception as e:  # pragma: no cover
        print("numba 不可用，退化到纯 Python", e)
        return _erosion_py(H, droplets, steps, radius, seed)


def _brush(radius):
    r = int(radius)
    yy, xx = np.mgrid[-r:r + 1, -r:r + 1]
    w = np.clip(1 - np.sqrt(xx ** 2 + yy ** 2) / (r + 0.5), 0, 1)
    return w / w.sum()


def _erosion_py(H, droplets, steps, radius, seed):
    r = np.random.default_rng(seed)
    h = H.copy()
    brush = _brush(radius)
    br = brush.shape[0] // 2
    n = h.shape[0]
    for _ in range(droplets):
        x = r.uniform(0, n - 1); y = r.uniform(0, n - 1)
        vx = vy = 0.0; water = 1.0; sed = 0.0
        for _s in range(steps):
            ix, iy = int(x), int(y)
            if ix < 1 or iy < 1 or ix >= n - 2 or iy >= n - 2:
                break
            fx, fy = x - ix, y - iy
            h00, h10 = h[iy, ix], h[iy, ix + 1]
            h01, h11 = h[iy + 1, ix], h[iy + 1, ix + 1]
            gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy
            gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx
            vx = vx * 0.05 - gx * 0.95
            vy = vy * 0.05 - gy * 0.95
            speed = np.hypot(vx, vy)
            if speed < 1e-6:
                vx = r.uniform(-1, 1); vy = r.uniform(-1, 1); speed = np.hypot(vx, vy)
            vx /= speed; vy /= speed
            x += vx; y += vy
            ix, iy = int(x), int(y)
            if ix < 1 or iy < 1 or ix >= n - 2 or iy >= n - 2:
                break
            h_old = h[iy, ix]
            cap = max(-(gx * vx + gy * vy), 0.01) * speed * water * 4.0
            if sed > cap:
                dep = min(sed - cap, 0.5 * (sed - cap))
                # 在 brush 内沉积
                for by in range(-br, br + 1):
                    for bx in range(-br, br + 1):
                        yy, xx = iy + by, ix + bx
                        if 0 <= yy < n and 0 <= xx < n:
                            h[yy, xx] += dep * brush[by + br, bx + br]
                sed -= dep
            else:
                er = min((cap - sed) * 0.3, 0.5)
                for by in range(-br, br + 1):
                    for bx in range(-br, br + 1):
                        yy, xx = iy + by, ix + bx
                        if 0 <= yy < n and 0 <= xx < n:
                            take = min(er * brush[by + br, bx + br], max(h[yy, xx] - h_old, 0))
                            h[yy, xx] -= take
                            sed += take
            water *= 0.99
        # 蒸发后把剩余泥沙放下
        if sed > 0:
            h[iy, ix] += sed
    return h


def _erosion_numba(H, droplets, steps, radius, seed):
    import numpy as np
    from numba import njit

    @njit(cache=True)
    def kernel(h, droplets, steps, br, brush, seed):
        np.random.seed(seed)
        n = h.shape[0]
        for _ in range(droplets):
            x = np.random.rand() * (n - 1)
            y = np.random.rand() * (n - 1)
            vx = 0.0; vy = 0.0; water = 1.0; sed = 0.0
            for _s in range(steps):
                ix = int(x); iy = int(y)
                if ix < 1 or iy < 1 or ix >= n - 2 or iy >= n - 2:
                    break
                fx = x - ix; fy = y - iy
                h00 = h[iy, ix]; h10 = h[iy, ix + 1]
                h01 = h[iy + 1, ix]; h11 = h[iy + 1, ix + 1]
                gx = (h10 - h00) * (1 - fy) + (h11 - h01) * fy
                gy = (h01 - h00) * (1 - fx) + (h11 - h10) * fx
                vx = vx * 0.05 - gx * 0.95
                vy = vy * 0.05 - gy * 0.95
                speed = np.sqrt(vx * vx + vy * vy)
                if speed < 1e-6:
                    vx = np.random.rand() * 2 - 1
                    vy = np.random.rand() * 2 - 1
                    speed = np.sqrt(vx * vx + vy * vy)
                vx /= speed; vy /= speed
                x += vx; y += vy
                ix = int(x); iy = int(y)
                if ix < 1 or iy < 1 or ix >= n - 2 or iy >= n - 2:
                    break
                h_old = h[iy, ix]
                cap = max(-(gx * vx + gy * vy), 0.01) * speed * water * 1.2
                if sed > cap:
                    dep = min(sed - cap, 0.25 * (sed - cap))
                    for by in range(-br, br + 1):
                        for bx in range(-br, br + 1):
                            yy = iy + by; xx = ix + bx
                            if 0 <= yy < n and 0 <= xx < n:
                                h[yy, xx] += dep * brush[by + br, bx + br]
                    sed -= dep
                else:
                    er = min((cap - sed) * 0.15, 0.3)
                    for by in range(-br, br + 1):
                        for bx in range(-br, br + 1):
                            yy = iy + by; xx = ix + bx
                            if 0 <= yy < n and 0 <= xx < n:
                                take = min(er * brush[by + br, bx + br], max(h[yy, xx] - h_old, 0.0))
                                h[yy, xx] -= take
                                sed += take
                water *= 0.99
            if sed > 0:
                h[iy, ix] += sed
        return h

    brush = _brush(radius)
    br = brush.shape[0] // 2
    return kernel(H.copy(), droplets, steps, br, brush, seed)


# ---------------------------------------------------------------- 汇流
def priority_fill(H, eps=1e-4):
    import heapq
    n = H.shape[0]
    filled = H.copy()
    seen = np.zeros_like(H, bool)
    heap = []
    for i in range(n):
        for j in (0, n - 1):
            heapq.heappush(heap, (filled[i, j], i, j)); seen[i, j] = True
    for j in range(n):
        for i in (0, n - 1):
            if not seen[i, j]:
                heapq.heappush(heap, (filled[i, j], i, j)); seen[i, j] = True
    while heap:
        z, i, j = heapq.heappop(heap)
        for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
            a, b = i + di, j + dj
            if 0 <= a < n and 0 <= b < n and not seen[a, b]:
                filled[a, b] = max(filled[a, b], z + eps)
                seen[a, b] = True
                heapq.heappush(heap, (filled[a, b], a, b))
    return filled


def d8_flow(H):
    n = H.shape[0]
    down = -np.ones((n, n), np.int32)
    for i in range(1, n - 1):
        for j in range(1, n - 1):
            best = 1e9; bi = bj = -1
            for di, dj in ((-1, -1), (-1, 0), (-1, 1), (0, -1), (0, 1), (1, -1), (1, 0), (1, 1)):
                z = H[i + di, j + dj]
                dist = 1.4142 if di and dj else 1.0
                s = (H[i, j] - z) / dist
                if s > 0 and z < best - 1e-12:
                    best = z; bi = i + di; bj = j + dj
            if bi >= 0:
                down[i, j] = bi * n + bj
    return down


def accumulate(down, H):
    n = H.shape[0]
    order = np.argsort(H.ravel())[::-1]
    acc = np.ones(n * n, np.int64)
    for k in order:
        d = down.ravel()[k]
        if d >= 0:
            acc[d] += acc[k]
    return acc.reshape(n, n)


def strahler(down, acc, river_mask):
    n = down.shape[0]
    nn = n * n
    ups = [[] for _ in range(nn)]
    for k in range(nn):
        d = down.ravel()[k]
        if d >= 0 and river_mask.ravel()[k] and river_mask.ravel()[d]:
            ups[d].append(k)
    so = np.zeros(nn, np.int8)
    for k in np.argsort(acc.ravel()):  # 上游先处理
        if not river_mask.ravel()[k]:
            continue
        o = [so[u] for u in ups[k]]
        if not o:
            so[k] = 1
        else:
            m = max(o)
            so[k] = m + 1 if o.count(m) >= 2 else m
    return so.reshape(n, n), ups


# ---------------------------------------------------------------- 着色
def hillshade(H, az=315, alt=45, z=1.0):
    gy, gx = np.gradient(H, DX)
    slope = np.pi / 2 - np.arctan(np.hypot(gx, gy) * z)
    aspect = np.arctan2(-gx, gy)
    az = np.deg2rad(360 - az + 90)
    alt = np.deg2rad(alt)
    hs = np.sin(alt) * np.sin(slope) + np.cos(alt) * np.cos(slope) * np.cos(az - aspect)
    return np.clip(hs, 0, 1)


def color_relief(H, hs, water=None):
    hn = (H - H.min()) / (np.ptp(H) + 1e-9)
    rgb = colormap(hn, "earth")
    shade = (0.35 + 0.65 * hs)[..., None]
    rgb = rgb * shade
    if water is not None:
        rgb[water] = np.array([0.10, 0.35, 0.52])
    return (np.clip(rgb, 0, 1) * 255).astype(np.uint8)


def main():
    t0 = time.time()
    H0 = make_terrain()
    hs0 = hillshade(H0)
    save_png(OUT / "terrain_before.png", color_relief(H0, hs0))

    t1 = time.time()
    H1 = erosion_kernel(H0, droplets=120000, steps=30, radius=2, seed=5)
    t_ero = time.time() - t1
    hs1 = hillshade(H1)
    save_png(OUT / "terrain_after.png", color_relief(H1, hs1))

    diff = H1 - H0
    dn = (diff - diff.min()) / (np.ptp(diff) + 1e-9)
    save_png(OUT / "erosion_diff.png", (colormap(dn, "heat") * 255).astype(np.uint8))

    t2 = time.time()
    Hf = priority_fill(H1)
    down = d8_flow(Hf)
    acc = accumulate(down, Hf)
    river = acc > 200
    so, _ups = strahler(down, acc, river)
    t_flow = time.time() - t2
    rgb = color_relief(H1, hs1, river)
    save_png(OUT / "rivers.png", rgb)

    # 植被适生度
    slope_deg = np.rad2deg(np.arctan(np.hypot(*np.gradient(H1, DX))))
    dist_river = distance_transform_edt(~river) * DX
    moist = np.exp(-dist_river / 60.0)
    suit = (np.clip(1 - slope_deg / 35, 0, 1) ** 1.0
            * np.clip(1 - (H1 - 75) / 80, 0, 1)
            * (0.35 + 0.65 * moist))
    suit = gaussian_filter(suit, 2)
    sn = np.clip(suit, 0, 1)
    veg = np.stack([0.25 + 0.45 * sn, 0.35 + 0.55 * sn, 0.18 + 0.25 * sn], -1)
    veg = veg * (0.45 + 0.55 * hs1[..., None])
    save_png(OUT / "vegetation.png", (np.clip(veg, 0, 1) * 255).astype(np.uint8))

    # 统计
    area = DX * DX
    river_area = float(river.sum() * area)
    mainstream = int(so.max())
    metrics = {
        "grid": N, "domain_m": SIZE, "dx_m": DX,
        "erosion": {
            "droplets": 120000, "steps": 30,
            "time_s": round(t_ero, 2),
            "eroded_volume_m3": round(float(np.maximum(-diff, 0).sum() * area), 1),
            "deposited_volume_m3": round(float(np.maximum(diff, 0).sum() * area), 1),
            "mean_abs_change_m": round(float(np.abs(diff).mean()), 3),
            "p99_change_m": round(float(np.percentile(np.abs(diff), 99)), 2),
        },
        "hydrology": {
            "fill_flow_time_s": round(t_flow, 2),
            "river_threshold_cells": 200,
            "river_area_km2": round(river_area / 1e6, 3),
            "drainage_density_km_per_km2": round(float((river.sum() * DX / 1000) / (SIZE * SIZE / 1e6)), 2),
            "max_strahler": int(mainstream),
        },
        "vegetation": {
            "suitable_fraction": round(float((suit > 0.5).mean()), 3),
            "mean_suitability": round(float(suit.mean()), 3),
        },
        "total_s": round(time.time() - t0, 2),
    }
    (OUT / "metrics.json").write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf8")

    report = [
        "# X6 地形实验报告", "",
        "256² 高度场，域 512 m，CPU + Numba；图像在 `out/`。", "",
        "## 1. fBm + ridged 山脉", "",
        "- 7 octave fBm + 6 octave ridged 噪声，西高东低 ramp，河道用高斯槽下切 8 m。",
        "- 这是“形状”层：便宜、可控、可无缝；缺点是缺少真实的坡面过程。",
        "",
        "## 2. 雨滴侵蚀", "",
        f"- 120k 滴、30 步、半径 2 的 brush，耗时 {t_ero:.1f} s（Numba）。",
        f"- 侵蚀体积 {metrics['erosion']['eroded_volume_m3']:.0f} m³，沉积 {metrics['erosion']['deposited_volume_m3']:.0f} m³，平均 |ΔH| {metrics['erosion']['mean_abs_change_m']} m。",
        "- 侵蚀把 fBm 的“棉花”变成有沟壑、有冲积扇的地形；这是九霄山地可读性的关键一步。",
        "",
        "## 3. D8 汇流与 Strahler", "",
        f"- 优先洪泛填洼 + D8 + 累积，耗时 {t_flow:.1f} s。",
        f"- 河网面积 {metrics['hydrology']['river_area_km2']} km²，沟壑密度 {metrics['hydrology']['drainage_density_km_per_km2']} km/km²，最大 Strahler 级 {mainstream}。",
        "- 河网是从侵蚀后的地形“长”出来的，不是画上去的；这让渡槽、峡谷、冲积扇的位置自洽。",
        "",
        "## 4. 植被适生度", "",
        f"- 坡度、海拔、离河距离湿度三因子相乘，适生区占比 {metrics['vegetation']['suitable_fraction']*100:.1f}%。",
        "- 这是生态分布的“先验”，不是物种竞争模拟；R2 可用它做植被密度图，R3 再上竞争/演替。",
        "",
        "## 5. 局限与推荐", "",
        "- 雨滴侵蚀是 Beyer 2016 的简化版，没有分层岩性、滑坡、河道侧蚀；参数未做地质校准。",
        "- D8 在平坦区有方向偏置；填洼会抬高真实洼地。九霄的喀斯特/天坑需要单独的溶蚀模型。",
        "- 推荐 R2：离线烘 512² 地形（fBm + 一次侵蚀 + 汇流），运行时只做 LOD 与法线；植被用适生度图 + 实例化。",
    ]
    (OUT / "report.md").write_text("\n".join(report), encoding="utf8")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
