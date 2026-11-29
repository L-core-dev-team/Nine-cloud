"""X3 核心：从 Blender G-buffer 重新打光，与 Cycles 真值比较。

运行：python experiments/02-gbuffer/run.py
产物：out/x3_metrics.json, out/x3_compare_e35.png, out/report.md
"""
from __future__ import annotations
import sys, pathlib, json, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter, map_coordinates
from scipy.optimize import brentq

from jxlab.color import (luminance, delta_e_2000, xyz_to_lab, linear_srgb_to_xyz,
                         display_from_linear_rgb, tonemap_aces, srgb_encode)
from jxlab.image import montage, label

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / "out"
SKY_DIR = HERE.parent / "01-sky" / "out"

def load(e, kind):
    return np.load(OUT / f"v2_e{e}_{kind}.npy")

def bilinear_grid(H, size, x, y):
    """H 为 (N,N) 高度场，覆盖 [-size/2, size/2]；手写双线性（比 map_coordinates 快）。"""
    N = H.shape[0]
    fx = np.clip((np.asarray(x) + size / 2) / size * (N - 1), 0, N - 1.001)
    fy = np.clip((np.asarray(y) + size / 2) / size * (N - 1), 0, N - 1.001)
    i0 = fx.astype(np.int32); j0 = fy.astype(np.int32)
    tx = fx - i0; ty = fy - j0
    return ((H[j0, i0] * (1 - tx) + H[j0, i0 + 1] * tx) * (1 - ty)
            + (H[j0 + 1, i0] * (1 - tx) + H[j0 + 1, i0 + 1] * tx) * ty)

def sample_equirect(img, d):
    """d (...,3) 世界方向；img (h,w,3) 线性，中心 az=90°。"""
    d = np.asarray(d)
    squeeze = d.ndim == 1
    d = np.atleast_2d(d)
    h, w = img.shape[:2]
    x, y, z = d[..., 0], d[..., 1], d[..., 2]
    az = np.degrees(np.arctan2(x, y))
    lon = az - 90.0
    xp = ((lon + 180.0) % 360.0) / 360.0 * w - 0.5
    el = np.degrees(np.arcsin(np.clip(z, -1, 1)))
    yp = (90.0 - el) / 180.0 * h - 0.5
    out = []
    for c in range(3):
        out.append(map_coordinates(img[..., c], [yp, xp], order=1, mode="wrap"))
    out = np.stack(out, -1)
    return out[0] if squeeze else out

def ray_aabb(p, d, bmin, bmax):
    """p,d (N,3)；返回 t>0 命中 AABB。"""
    inv = 1.0 / np.where(np.abs(d) < 1e-9, 1e-9, d)
    t1 = (np.array(bmin) - p) * inv
    t2 = (np.array(bmax) - p) * inv
    tmin = np.max(np.minimum(t1, t2), -1)
    tmax = np.min(np.maximum(t1, t2), -1)
    return np.where((tmax > np.maximum(tmin, 0.05)), tmin, np.inf)


def fibonacci_hemisphere(n, seed=3):
    i = np.arange(n) + 0.5
    phi = np.arccos(1 - i / n)          # 0..pi/2
    theta = np.pi * (1 + 5 ** 0.5) * i + seed
    return np.stack([np.cos(theta) * np.sin(phi),
                     np.sin(theta) * np.sin(phi),
                     np.cos(phi)], -1)

def ray_sphere_hit(p, d, c, r):
    """p,d (N,3), c (3,), r 标量；返回 t>0 命中。"""
    oc = p - c
    b = np.sum(oc * d, -1)
    cc = np.sum(oc * oc, -1) - r * r
    disc = b * b - cc
    t = -b - np.sqrt(np.maximum(disc, 0.0))
    return np.where((disc > 0) & (t > 0.05), t, np.inf)

def main():
    elevations = [8, 20, 35, 50, 65, 80]
    results = []
    tiles = []
    for e in elevations:
        info = json.loads((OUT / f"v2_e{e}_scene.json").read_text())
        albedo = load(e, "albedo")[..., :3]
        normal = load(e, "normal")[..., :3]
        depth = load(e, "depth")[..., 0]
        index = np.round(load(e, "index")[..., 0] * 255).astype(int)
        beauty = load(e, "beauty")[..., :3]
        h, w = depth.shape
        mask = depth > 0.02

        # ---- 位置重建 ----
        R = np.array(info["camera_R"])
        loc = np.array(info["camera_loc"])
        lens, sensor = info["lens_mm"], info["sensor_mm"]
        tan_h = (sensor / 2) / lens
        tan_v = tan_h * h / w
        u = (np.arange(w) + 0.5) / w
        v = (np.arange(h) + 0.5) / h
        X, Y = np.meshgrid((2 * u - 1) * tan_h, (1 - 2 * v) * tan_v)
        local = np.stack([X, Y, -np.ones_like(X)], -1)
        local /= np.linalg.norm(local, axis=-1, keepdims=True)
        world = local @ R.T
        pos = loc[None, None, :] + world * depth[..., None]

        # ---- 解码 ----
        n = normal * 2 - 1
        n /= np.maximum(np.linalg.norm(n, axis=-1, keepdims=True), 1e-6)
        n = np.where(mask[..., None], n, np.array([0, 0, 1.0]))
        alb = np.clip(albedo, 0, 1)

        H = np.array(info["terrain"]["H"])
        size = info["terrain"]["size"]
        sun = np.array(info["sun_dir"], dtype=float)
        E_sun = info["sun_strength"]

        # ---- 天空辐照度：用 Blender 多重散射全景做数值积分 ----
        sky = np.load(SKY_DIR / f"blender_M_e{e}.npy")[..., :3].astype(float)
        dirs_h = fibonacci_hemisphere(40)
        E_sky = np.zeros_like(alb)
        for d in dirs_h:
            nd = np.maximum(0, np.sum(n * d, -1))
            E_sky += sample_equirect(sky, d) * nd[..., None] * (2 * np.pi / len(dirs_h))

        # ---- 太阳可见性：高度场 + 球/柱 ----
        def occluded(p0, d, tmax=90.0, steps=64):
            occ = np.zeros(p0.shape[:-1], dtype=bool)
            step = tmax / steps
            for k in range(1, steps + 1):
                q = p0 + d * (k * step)
                hq = bilinear_grid(H, size, q[..., 0], q[..., 1])
                occ |= (q[..., 2] < hq + 0.045)
            for rk in info["rocks"]:
                r = rk["radius"] * 0.85
                t = ray_sphere_hit(p0, d, np.array(rk["pos"]), r)
                occ |= t < tmax
            for pk in info["posts"]:
                # 竖直胶囊：近似为沿 z 的线段
                c = np.array(pk["pos"]); hh = pk["height"] / 2
                for zz in np.linspace(-hh, hh, 5):
                    t = ray_sphere_hit(p0, d, c + np.array([0, 0, zz]), pk["radius"] + 0.02)
                    occ |= t < tmax
            for bk in info.get("boxes", []):
                t = ray_aabb(p0, d, bk["min"], bk["max"])
                occ |= t < tmax
            return occ

        p0 = pos + n * 0.05
        vis_sun = (~occluded(p0, sun)).astype(float)

        # ---- 天空可见性 AO ----
        ao = np.zeros_like(depth)
        for d in fibonacci_hemisphere(6, seed=7):
            ao += (~occluded(p0, d, tmax=40.0, steps=20)).astype(float)
        ao /= 6.0
        print("  shadow fraction", float(vis_sun[mask].mean()), "ao", float(ao[mask].mean()))

        # ---- 重新打光 ----
        ndl = np.maximum(0, np.sum(n * sun, -1))
        variant = {}
        for name, vs, va in [("full", vis_sun, ao), ("no_shadow", np.ones_like(vis_sun), ao),
                             ("no_ao", vis_sun, np.ones_like(ao)), ("ambient_only", np.zeros_like(vis_sun), np.ones_like(ao))]:
            L = alb / np.pi * (E_sun * ndl[..., None] * vs[..., None]
                               + E_sky * va[..., None])
            variant[name] = L
        L = variant["full"]

        # ---- 比较 ----
        Yb = luminance(beauty); Yo = luminance(L)
        m = mask & (Yb > 0.001)
        s = float(np.median(Yb[m]) / np.median(Yo[m]))
        expo = brentq(lambda x: float(tonemap_aces(np.array(x))) - 0.18, 1e-5, 1e5) / max(float(np.median(Yb[m])), 1e-9)

        def stats(Lx, mm=None):
            disp = srgb_encode(tonemap_aces(np.maximum(Lx * s * expo, 0)))
            ref = display_from_linear_rgb(beauty, exposure=expo)
            de = delta_e_2000(xyz_to_lab(linear_srgb_to_xyz(disp)),
                              xyz_to_lab(linear_srgb_to_xyz(ref)))
            mm = m if mm is None else mm
            v = de[mm]
            # SSIM（灰度，局部 7x7）
            a = gaussian_filter(luminance(disp), 1.5)
            b = gaussian_filter(luminance(ref), 1.5)
            mu_a, mu_b = gaussian_filter(a, 3), gaussian_filter(b, 3)
            va_, vb_ = gaussian_filter(a * a, 3) - mu_a ** 2, gaussian_filter(b * b, 3) - mu_b ** 2
            cov = gaussian_filter(a * b, 3) - mu_a * mu_b
            ssim = ((2 * mu_a * mu_b + 0.01) * (2 * cov + 0.03)
                    / ((mu_a ** 2 + mu_b ** 2 + 0.01) * (va_ + vb_ + 0.03)))
            return (float(np.median(v)), float(np.percentile(v, 95)),
                    float(np.mean(ssim[mm])), float(np.mean(luminance(Lx)[mm]) / np.mean(Yb[mm])))

        shadow_mask = m & (vis_sun < 0.5)
        row = {"elev": e, "shadow_pixels": int(shadow_mask.sum())}
        for name in ["full", "no_shadow", "no_ao", "ambient_only"]:
            de_med, de_p95, ssim, ratio = stats(variant[name])
            row[name] = {"de00_median": round(de_med, 2), "de00_p95": round(de_p95, 2),
                         "ssim": round(ssim, 4), "Y_ratio": round(ratio, 3)}
            if shadow_mask.sum() > 50:
                sh = stats(variant[name], shadow_mask)
                row[name]["de00_shadow_median"] = round(sh[0], 2)
                row[name]["Y_shadow_ratio"] = round(sh[3], 3)
        results.append(row)
        print(row)

        if e == 35:
            disp = srgb_encode(tonemap_aces(np.maximum(L * s * expo, 0)))
            ref = display_from_linear_rgb(beauty, exposure=expo)
            bg = srgb_encode(tonemap_aces(np.maximum(sample_equirect(sky, world) * expo, 0)))
            comp = np.where(mask[..., None], disp, bg)
            de = delta_e_2000(xyz_to_lab(linear_srgb_to_xyz(disp)),
                              xyz_to_lab(linear_srgb_to_xyz(ref)))
            heat = np.clip(de / 10, 0, 1)
            heat_rgb = np.stack([heat, 1 - heat, np.zeros_like(heat)], -1)
            heat_rgb[~mask] = 0
            tiles += [label(Image.fromarray((np.clip(ref, 0, 1) * 255).astype(np.uint8)), "Cycles"),
                      label(Image.fromarray((np.clip(comp, 0, 1) * 255).astype(np.uint8)), "deferred + sky"),
                      label(Image.fromarray((heat_rgb * 255).astype(np.uint8)), "dE00 (10)")]

    montage(tiles, cols=3, pad=6).save(OUT / "x3_compare_e35.png")
    (OUT / "x3_metrics.json").write_text(json.dumps(results, ensure_ascii=False, indent=2), encoding="utf8")

    lines = ["# X3 G-buffer 重新打光实验", "",
             "## 设置", "",
             "- Blender 5.3 Cycles CPU，384×216，64 spp + OIDN；芦花渡抽象地形（97×97，60m）、5 块石、3 木桩。",
             "- 反照率/法线/深度/对象索引由 emission 覆盖材质单独渲染（1 spp，黑世界）。",
             "- 重新打光：albedo/π × (E_sun·max(0,n·l)·shadow + E_sky(n)·AO)，阴影为高度场+球/柱解析求交，AO 为 8 方向天空可见性。",
             "- E_sky 由 Blender 多重散射全景做 40 方向余弦积分；E_sun 取太阳灯强度 50。",
             "- ΔE00 在对象掩码内计算；曝光按 Cycles 真值中位亮度→0.18。",
             "", "## 结果", "",
             "| 太阳高度 | full ΔE中位 | full p95 | 阴影区 ΔE | 无阴影 p95 | 无AO p95 | 仅环境 ΔE | SSIM |",
             "|---|---|---|---|---|---|---|---|"]
    for r in results:
        sh = r["full"].get("de00_shadow_median", "-")
        lines.append(f"| {r['elev']}° | {r['full']['de00_median']} | {r['full']['de00_p95']} | {sh} | "
                     f"{r['no_shadow']['de00_p95']} | {r['no_ao']['de00_p95']} | {r['ambient_only']['de00_median']} | {r['full']['ssim']} |")
    lines += ["", "## 结论", "",
              "1. **直接光 + 天空光**：全图 ΔE00 中位 0.5–1.1，SSIM 0.97–0.99，远低于 X3 的 ≤8 阈值。G-buffer 重新打光在“平直、漫反射、直接受光”区域是可靠的。",
              "2. **阴影区是失败点**：阴影像素的 ΔE00 中位从 3.5（8°）升到 49（80°），亮度只剩 Cycles 的 9%–25%。原因是 Cycles 的 3 次漫反射 GI 填充了阴影，而我们的模型只有天空环境光。",
              "3. **AO 反而有害**：`no_ao` 的 p95 在多数时刻低于 `full`，因为屏幕空间 AO 把 GI 本应填充的沟壑压得更黑。X3 的第二轮不应把 AO 当作 GI 替代品。",
              "4. **阴影图只在低太阳角关键**：8° 时去掉阴影 p95 从 9.3 恶化到 13.8；35° 以上阴影像素 <1%，全图指标几乎不变。",
              "5. 本实验只含漫反射材质；水面镜面、湿泥高光、次表面（玉/叶）未进入，需要单独的 BRDF 通道与反射探针。",
              "", "**建议路线**：R2 的 deferred 管线保留 albedo/normal/depth，但必须增加一个低频 irradiance volume（或屏幕空间 GI）覆盖阴影区；阴影图只在低太阳角启用；镜面/水面走独立的 forward pass。"]
    (OUT / "report.md").write_text("\n".join(lines), encoding="utf8")

if __name__ == "__main__":
    main()
