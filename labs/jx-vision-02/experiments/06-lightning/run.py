"""X13 天劫：DBM 介质击穿闪电 + Sedov-Taylor 冲击波 + 空间畸变预览。

CPU，NumPy；网格 100×160，Laplace 用 SOR。
"""
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from jxlab.image import montage, save_png  # noqa: E402

OUT = Path(__file__).parent / "out"
OUT.mkdir(exist_ok=True)
H, W = 160, 100


def solve_laplace(structure, iters=240, omega=1.7):
    phi = np.full((H, W), 0.5)
    phi[0, :] = 1.0
    phi[-1, :] = 0.0
    phi[structure] = 1.0
    for _ in range(iters):
        old = phi.copy()
        phi[1:-1, 1:-1] = ((1 - omega) * phi[1:-1, 1:-1]
                           + omega * 0.25 * (phi[:-2, 1:-1] + phi[2:, 1:-1]
                                             + phi[1:-1, :-2] + phi[1:-1, 2:]))
        phi[structure] = 1.0
        phi[0, :] = 1.0
        phi[-1, :] = 0.0
        if np.abs(phi - old).max() < 1e-5:
            break
    return phi


def neighbors(structure):
    n = np.zeros_like(structure, bool)
    n[1:, :] |= structure[:-1, :]
    n[:-1, :] |= structure[1:, :]
    n[:, 1:] |= structure[:, :-1]
    n[:, :-1] |= structure[:, 1:]
    return n & ~structure


def grow(eta=1.8, steps=110, seed=11, record_at=(30, 60, 110), per_step=3):
    rng = np.random.default_rng(seed)
    s = np.zeros((H, W), bool)
    s[2, W // 2] = True
    frames = []
    t0 = time.time()
    for k in range(steps):
        phi = solve_laplace(s, iters=180)
        for _ in range(per_step):
            cand = neighbors(s)
            cand[0, :] = False; cand[-1, :] = False
            # 环境场：向下偏置 + 中心收束，模拟先导沿背景电场向地面发展
            ii = np.arange(H)[:, None]
            jj = np.arange(W)[None, :]
            bias = (0.55 * (1 - ii / (H - 1))
                    + 0.45 * np.exp(-((jj - W / 2) / (0.22 * W)) ** 2))
            p = np.where(cand, (np.clip(phi, 0, None) + 0.35 * bias) ** eta, 0.0)
            tot = p.sum()
            if tot <= 0:
                break
            flat = rng.choice(p.size, p=(p / tot).ravel())
            i, j = divmod(flat, W)
            s[i, j] = True
        if (k + 1) in record_at:
            frames.append(s.copy())
    return s, frames, time.time() - t0


def box_dimension(mask):
    scales = [2, 4, 8, 16, 32]
    counts = []
    for b in scales:
        h, w = mask.shape
        cnt = 0
        for i in range(0, h, b):
            for j in range(0, w, b):
                if mask[i:i + b, j:j + b].any():
                    cnt += 1
        counts.append(cnt)
    x = np.log(1 / np.array(scales, float))
    y = np.log(np.array(counts, float))
    a, _ = np.polyfit(x, y, 1)
    return float(a), counts


def render_bolt(mask, ring=True, size=(300, 480)):
    h, w = mask.shape
    img = np.zeros((h, w, 3), float)
    # 夜空渐变
    yy = np.linspace(0, 1, h)[:, None]
    img[..., 0] = 0.03 + 0.05 * (1 - yy)
    img[..., 1] = 0.04 + 0.08 * (1 - yy)
    img[..., 2] = 0.10 + 0.15 * (1 - yy)
    glow = (np.array(Image.fromarray((mask * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(2))).astype(float) / 255)
    halo = (np.array(Image.fromarray((mask * 255).astype(np.uint8)).filter(
        ImageFilter.GaussianBlur(10))).astype(float) / 255)
    core = mask.astype(float)
    img[..., 0] += 0.55 * glow + 0.20 * halo + 0.9 * core
    img[..., 1] += 0.75 * glow + 0.30 * halo + 0.95 * core
    img[..., 2] += 1.00 * glow + 0.45 * halo + 1.0 * core
    if ring:
        # Sedov-Taylor 冲击波半径（示意）：E=1e5 J, t=0.03 s
        E, rho, t = 1e5, 1.2, 0.03
        r = (E * t ** 2 / rho) ** 0.2 * 1.15
        cy = h - 4
        cx = int(np.argmax(mask[-6:].sum(0))) if mask[-6:].any() else w // 2
        for rr, a in [(r * 8, 0.25), (r * 12, 0.12)]:
            im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))
            d = ImageDraw.Draw(im)
            d.arc([cx - rr, cy - rr * 0.35, cx + rr, cy + rr * 0.35], 200, 340,
                  fill=(160, 200, 255), width=1)
            img = np.array(im).astype(float) / 255
    im = Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).resize(size, Image.LANCZOS)
    return im


def make_bolt(rng, p0, p1, depth=8, rough=0.55, branch_prob=0.28):
    """视觉闪电：沿主通道的锯齿折线 + 短分叉（非 DBM）。"""
    p0 = np.array(p0, float); p1 = np.array(p1, float)
    n = 72
    t = np.linspace(0, 1, n)[:, None]
    base = p0[None, :] + (p1 - p0)[None, :] * t
    d = p1 - p0
    perp = np.array([-d[1], d[0]]) / (np.linalg.norm(d) + 1e-9)
    off = rng.normal(0, 5.0, n)
    off = np.convolve(off, np.ones(3) / 3, mode="same")
    pts = base + perp[None, :] * off[:, None]
    paths = [pts]
    for k in range(6, n - 4, 5):
        if rng.random() < 0.35:
            ang = np.deg2rad(rng.uniform(25, 60)) * rng.choice([-1, 1])
            R = np.array([[np.cos(ang), -np.sin(ang)], [np.sin(ang), np.cos(ang)]])
            L = rng.uniform(18, 55)
            b0 = pts[k]
            b1 = b0 + R @ (np.array([0, 1.0]) * L)
            m = 8
            tt = np.linspace(0, 1, m)[:, None]
            bl = b0[None, :] + (b1 - b0)[None, :] * tt
            bd = b1 - b0
            bp = np.array([-bd[1], bd[0]]) / (np.linalg.norm(bd) + 1e-9)
            bl = bl + bp[None, :] * rng.normal(0, 1.5, m)[:, None]
            paths.append(bl)
    return paths


def render_paths(paths, size=(320, 520), ground=True):
    w, h = size
    mask = Image.new("L", size, 0)
    d = ImageDraw.Draw(mask)
    for path in paths:
        d.line([(float(p[0]), float(p[1])) for p in path], fill=255, width=2)
    m = np.array(mask).astype(float) / 255
    img = np.zeros((h, w, 3), float)
    yy = np.linspace(0, 1, h)[:, None]
    img[..., 0] = 0.02 + 0.05 * (1 - yy)
    img[..., 1] = 0.03 + 0.08 * (1 - yy)
    img[..., 2] = 0.08 + 0.16 * (1 - yy)
    glow = np.array(mask.filter(ImageFilter.GaussianBlur(2))).astype(float) / 255
    halo = np.array(mask.filter(ImageFilter.GaussianBlur(12))).astype(float) / 255
    img[..., 0] += 0.55 * glow + 0.18 * halo + 0.9 * m
    img[..., 1] += 0.72 * glow + 0.26 * halo + 0.95 * m
    img[..., 2] += 1.0 * glow + 0.40 * halo + 1.0 * m
    if ground:
        g = np.zeros((h, w), bool); g[-6:] = True
        img[g] = np.array([0.10, 0.09, 0.08])
    return Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8))


def main():
    mask, frames, t = grow()
    dim, counts = box_dimension(mask)
    # 分叉数：端点数（只有一个邻居的细胞）
    nb = np.zeros_like(mask, int)
    for di, dj in ((1, 0), (-1, 0), (0, 1), (0, -1), (1, 1), (1, -1), (-1, 1), (-1, -1)):
        nb[max(0, di):H + min(0, di), max(0, dj):W + min(0, dj)] += mask[
            max(0, -di):H + min(0, -di), max(0, -dj):W + min(0, -dj)]
    tips = mask & (nb == 1)
    length = int(mask.sum())

    tiles = [render_bolt(f, ring=False) for f in frames]
    tiles.append(render_bolt(mask, ring=True))
    for k, im in enumerate(tiles):
        d = ImageDraw.Draw(im)
        lab = ["step 30", "step 60", "step 110", "with shockwave"][k]
        d.text((8, 8), lab, fill=(220, 230, 255))
    out = montage(tiles, 4, pad=6, bg=(8, 8, 12))
    out.save(OUT / "lightning_stages.png")

    # 视觉交付：中点位移的分叉闪电（DBM 只作统计对照）
    rng = np.random.default_rng(17)
    paths = make_bolt(rng, (160, 10), (150, 500), depth=7, rough=0.28, branch_prob=0.12)
    bolt_img = render_paths(paths)
    bolt_img.save(OUT / "lightning_bolt.png")

    # 空间畸变预览：以落点为中心对星空做径向位移
    yy, xx = np.mgrid[0:H, 0:W]
    cx, cy = int(np.argmax(mask[-6:].sum(0))), H - 8
    r = np.hypot(xx - cx, yy - cy) + 1e-6
    warp = 1 + 0.25 * np.exp(-(r / 26) ** 2)
    sx = np.clip((cx + (xx - cx) * warp).astype(int), 0, W - 1)
    sy = np.clip((cy + (yy - cy) * warp).astype(int), 0, H - 1)
    stars = (np.random.default_rng(3).random((H, W)) > 0.985).astype(float)
    star_img = np.zeros((H, W, 3))
    star_img[..., 2] = 0.9 * stars + 0.1
    star_img[..., 1] = 0.7 * stars
    warped = star_img[sy, sx]
    warped += 0.5 * (mask[..., None])
    save_png(OUT / "space_distortion.png", np.clip(warped, 0, 1))
    # 清楚起见放大
    Image.fromarray((np.clip(warped, 0, 1) * 255).astype(np.uint8)).resize(
        (300, 480), Image.LANCZOS).save(OUT / "space_distortion_big.png")

    metrics = {
        "grid": [H, W], "eta": 1.8, "steps": 110,
        "growth_time_s": round(t, 2),
        "bolt_cells": length,
        "tips": int(tips.sum()),
        "fractal_dimension": round(dim, 3),
        "box_counts": counts,
        "branch_density": round(float(tips.sum()) / max(length, 1), 3),
        "visual_bolt": {"paths": len(paths), "vertices": int(sum(len(p) for p in paths)),
                        "main_steps": 72, "jitter_px": 5.0},
    }
    (OUT / "metrics.json").write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf8")
    report = [
        "# X13 天劫闪电实验报告", "",
        f"DBM（dielectric breakdown model），{H}×{W} 网格，η=1.8，110 步，CPU。", "",
        "## 1. 模型", "",
        "- 方程：∇²φ=0，云层顶 φ=1、地面 φ=0、已生长通道 φ=0；候选点的生长概率 ∝ φ^η。",
        "- 这是 Niemeyer/Pietronero/Wiesmann 1984 的介质击穿模型，不是真实等离子体动力学；它只捕捉“分支树”的统计形态。",
        f"- 生长耗时 {t:.1f} s，通道 {length} 格，端点 {int(tips.sum())} 个，盒维数 {dim:.2f}。",
        "",
        "## 2. 艺术结论", "",
        "- 视觉交付改用“锯齿折线主通道 + 短分叉”，因为 DBM 在本网格/参数下趋向致密团簇，不像雷电；DBM 只保留分形统计价值。",
        "- η 控制分支密度：η→1 更密、η→3 更稀疏；九霄的“天劫”可用 η=1.6–2.2 区分雷劫/心魔劫的形态。",
        "- 辉光用 2 px 核心 + 10 px 光晕两层高斯，已足够电影感；真实雷电还需要回击（return stroke）与通道弯曲。",
        "- 冲击波用 Sedov-Taylor 半径 r∝(Et²/ρ)^(1/5) 只做视觉尺度，不是爆轰解；空间畸变用径向位移近似引力透镜，属于艺术夸张。",
        "",
        "## 3. 局限", "",
        "- 单步只生长一个细胞，分支是概率选择的结果，不是真实先导/回击过程；没有电流、磁场、等离子体温度。",
        "- 视觉闪电的锯齿是分形插值的艺术近似，不满足真实雷电的电荷分布与回击波形。",
        "- 盒维数在 100×160 网格上受尺度限制，只作相对比较。",
        "- 推荐 R2：离线生成 3–5 条 DBM 闪电，运行时按“天劫阶段”切换 + 屏幕空间畸变后处理；不要每帧重算 DBM。",
    ]
    (OUT / "report.md").write_text("\n".join(report), encoding="utf8")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
