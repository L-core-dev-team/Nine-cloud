"""JX-VISION-02 X4：光谱大气散射、多次散射近似与 Blender 多重散射天空对照。

运行：
  python experiments/01-sky/run.py
产物：out/*.png, out/metrics.json, out/report.md
"""
from __future__ import annotations
import sys, pathlib, json, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))

import numpy as np
from PIL import Image
from scipy.optimize import brentq

from jxlab.atmosphere import (Atmosphere, TransmittanceLUT, MultipleScatteringLUT,
                              R_PLANET, sun_direction, solar_position,
                              srgb_image_from_radiance, sun_spectral_irradiance)
from jxlab.color import (spectrum_to_xyz, xyz_to_lab, delta_e_2000,
                         luminance, display_from_linear_rgb, srgb_encode,
                         tonemap_aces, xyz_to_linear_srgb, linear_srgb_to_xyz, cmf_xyz)
from jxlab.camera import perspective_dirs
from jxlab.image import save_png, label, montage

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE / "out"
OUT.mkdir(exist_ok=True)
WL = np.array([400, 440, 480, 520, 560, 600, 650, 700], dtype=np.float64)
H, W = 128, 256

def equirect_dirs(h=H, w=W):
    # Blender 等距柱状全景：中心 = 相机前方 = +X（方位 90°）
    lon = np.linspace(-180, 180, w, endpoint=False) + 90.0
    lat = 90.0 - (np.arange(h) + 0.5) / h * 180.0
    az, el = np.meshgrid(np.radians(lon), np.radians(lat))
    return np.stack([np.cos(el) * np.sin(az), np.cos(el) * np.cos(az), np.sin(el)], axis=-1), lat


def tone_reference(Y_ref, exposure=None):
    if exposure is None:
        med = float(np.median(Y_ref))
        exposure = brentq(lambda x: float(tonemap_aces(np.array(x))) - 0.18, 1e-4, 1e4)
        exposure = exposure / max(med, 1e-9)
    return exposure


def chromaticity(xyz):
    s = np.sum(xyz, axis=-1, keepdims=True)
    return xyz[..., :2] / np.maximum(s, 1e-12)


def fit_four_bands(train_L, train_xyz, wl_grid):
    """在给定波长组合上拟合 4 个波段的 XYZ 贡献矩阵，返回 (wl4, weights, pred_xyz)。"""
    from itertools import combinations
    idx_grid = np.arange(wl_grid.size)
    best = None
    for combo in combinations(idx_grid, 4):
        wl4 = wl_grid[list(combo)]
        A = train_L[:, list(combo)]
        # 最小二乘解 C (4x3)： A C = XYZ
        C, *_ = np.linalg.lstsq(A, train_xyz, rcond=None)
        pred = A @ C
        err = np.mean((pred - train_xyz) ** 2)
        if best is None or err < best[0]:
            best = (err, wl4, C)
    err, wl4, C = best
    return wl4, C, err


def main():
    t_start = time.time()
    tr = TransmittanceLUT(WL, 64, 128, 32, ozone=True)
    t_tr = time.time() - t_start
    ms = MultipleScatteringLUT(WL, tr, n_h=24, n_mu=24, n_dirs=32, steps=20)
    t_ms = time.time() - t_tr
    atm = Atmosphere(WL, tr, ms)
    lut_bytes = tr.data.nbytes + ms.data.nbytes

    dirs, lat = equirect_dirs()
    cam = np.array([0.0, 0.0, R_PLANET + 2.0])
    mask_geom = (lat > 2.0)[:, None] & np.ones((H, W), dtype=bool)

    rows = []
    cache = {}
    for e in [-3, 0, 2, 5, 15, 35, 60]:
        sun = sun_direction(e, 90.0)
        t0 = time.time()
        Ls = atm.render(cam, dirs, sun, n_steps=40, use_ms=False)
        Lm = atm.render(cam, dirs, sun, n_steps=40, use_ms=True)
        dt = time.time() - t0
        ref_s = np.load(OUT / f"blender_S_e{e}.npy")[..., :3].astype(float)
        ref_m = np.load(OUT / f"blender_M_e{e}.npy")[..., :3].astype(float)

        Y_os = spectrum_to_xyz(Ls, WL)[..., 1]
        Y_om = spectrum_to_xyz(Lm, WL)[..., 1]
        Y_bs = luminance(ref_s)
        Y_bm = luminance(ref_m)
        mask = mask_geom & (Y_bm > 0.02) & (Y_om > 0.004)

        # 以 Blender 多重散射为参考，统一曝光：中位亮度 → 0.18
        scale = float(np.median(Y_bm[mask]) / np.median(Y_om[mask]))
        expo = tone_reference(Y_bm[mask])

        def de_stats(L):
            disp = srgb_image_from_radiance(L, exposure=scale * expo)
            ref_disp = display_from_linear_rgb(ref_m, exposure=expo)
            de = delta_e_2000(xyz_to_lab(linear_srgb_to_xyz(disp)),
                              xyz_to_lab(linear_srgb_to_xyz(ref_disp)))
            v = de[mask]
            return float(np.median(v)), float(np.percentile(v, 95))

        de_m = de_stats(Lm)
        de_s = de_stats(Ls)
        # 色度误差（与曝光无关）
        xy_o = chromaticity(spectrum_to_xyz(Lm, WL))
        xy_b = chromaticity(linear_srgb_to_xyz(ref_m))
        dxy = np.linalg.norm(xy_o - xy_b, axis=-1)[mask]

        rows.append({
            "sun_elevation_deg": e,
            "ms_gain_ours": float(np.median(Y_om[mask]) / np.median(Y_os[mask])),
            "ms_gain_blender": float(np.median(Y_bm[mask]) / np.median(Y_bs[mask])),
            "de00_ms_vs_blender_median": round(de_m[0], 2),
            "de00_ms_vs_blender_p95": round(de_m[1], 2),
            "de00_single_vs_blender_median": round(de_s[0], 2),
            "de00_single_vs_blender_p95": round(de_s[1], 2),
            "chromaticity_rmse_1e3": round(float(np.sqrt(np.mean(dxy ** 2))) * 1e3, 2),
            "render_pairs_sec": round(dt, 2),
        })
        cache[e] = (Lm, Ls, ref_m, ref_s, de_m)
        print("e", e, rows[-1])

    # --- 拼版：5° 与 35° ---
    tiles = []
    expo = tone_reference(luminance(cache[5][2])[mask_geom])
    for e in [5, 35]:
        Lm, Ls, ref_m, ref_s, de_m = cache[e]
        sc = float(np.median(luminance(ref_m)[mask_geom]) / np.median(spectrum_to_xyz(Lm, WL)[..., 1][mask_geom]))
        ours = srgb_image_from_radiance(Lm, exposure=sc * expo)
        ours_s = srgb_image_from_radiance(Ls, exposure=sc * expo)
        blender = display_from_linear_rgb(ref_m, exposure=expo)
        # ΔE 热图
        de = delta_e_2000(xyz_to_lab(linear_srgb_to_xyz(ours)),
                          xyz_to_lab(linear_srgb_to_xyz(blender)))
        heat = np.clip(de / 12.0, 0, 1)
        heat_rgb = np.stack([heat, 1 - heat, np.zeros_like(heat)], -1)
        heat_rgb[~mask_geom] = 0
        tiles += [label(Image.fromarray((ours * 255).astype(np.uint8)), f"ours MS e={e}"),
                  label(Image.fromarray((blender * 255).astype(np.uint8)), f"Blender MS e={e}"),
                  label(Image.fromarray((heat_rgb * 255).astype(np.uint8)), f"dE00 (max 12) med {de_m[0]:.1f}")]
    montage(tiles, cols=3, pad=6).save(OUT / "montage_compare.png")

    # --- 4 波段拟合：在 16 波段参考上选 4 个波长，使其 XYZ 贡献矩阵最优 ---
    WL16 = np.arange(400, 701, 20.0)
    tr16 = TransmittanceLUT(WL16, 32, 64, 20, ozone=True)
    ms16 = MultipleScatteringLUT(WL16, tr16, n_h=16, n_mu=16, n_dirs=16, steps=12)
    atm16 = Atmosphere(WL16, tr16, ms16)
    train_L, train_xyz = [], []
    for e in [0, 2, 5, 15, 35, 60]:
        sun = sun_direction(e, 90.0)
        L = atm16.render(cam, dirs[::8, ::8], sun, n_steps=32, use_ms=True)
        train_L.append(L.reshape(-1, WL16.size))
        train_xyz.append(spectrum_to_xyz(L, WL16).reshape(-1, 3))
    train_L = np.concatenate(train_L, 0)
    train_xyz = np.concatenate(train_xyz, 0)
    ok = train_xyz[:, 1] > 0.01
    train_L, train_xyz = train_L[ok], train_xyz[ok]
    wl4, C4, fit_err = fit_four_bands(train_L, train_xyz, WL16)
    # 用 4 波段重建 5° 的 16 波段天空
    L16 = atm16.render(cam, dirs, sun_direction(5.0, 90.0), n_steps=40, use_ms=True)
    xyz16 = spectrum_to_xyz(L16, WL16)
    idx4 = [int(np.argmin(np.abs(WL16 - w))) for w in wl4]
    A4 = L16[..., idx4]
    xyz4 = np.einsum("...j,jk->...k", A4, C4)
    de_4 = delta_e_2000(xyz_to_lab(np.maximum(xyz16, 1e-9)),
                        xyz_to_lab(np.maximum(xyz4, 1e-9)))
    m4 = mask_geom & (xyz16[..., 1] > 0.02)
    four_band = {
        "wavelengths_nm": [float(w) for w in wl4],
        "xyz_contribution_matrix": C4.tolist(),
        "fit_mse": float(fit_err),
        "de00_on_sky_median": float(np.median(de_4[m4])),
        "de00_on_sky_p95": float(np.percentile(de_4[m4], 95)),
    }
    print("four band", four_band["wavelengths_nm"], four_band["de00_on_sky_median"])

    # --- 日落序列（芦花渡，第 263 日，26.5°N） ---
    strip_times = list(range(16 * 60, 19 * 60 + 1, 15))
    strip_dirs = perspective_dirs(480, 270, az_deg=270.0, el_deg=1.0, hfov_deg=55.0)
    ground = strip_dirs[..., 2] < -0.004
    frames_fixed, frames_auto, meta = [], [], []
    # 固定曝光以“太阳 8°”的黄昏天空为基准，而不是正午，避免日落被压成白
    L_ref = atm.render(cam, perspective_dirs(64, 36, 270, 8, 55), sun_direction(8.0, 270.0), 40, True)
    Y_ref = float(np.median(spectrum_to_xyz(L_ref, WL)[..., 1]))
    fixed_scale = 0.30 / max(Y_ref, 1e-9)
    for tm in strip_times:
        alt, az, dec, ha = solar_position(263, tm, 26.5)
        L = atm.render(cam, strip_dirs, sun_direction(alt, az), n_steps=40, use_ms=True)
        Y = spectrum_to_xyz(L, WL)[..., 1]
        auto_scale = 0.18 / max(float(np.median(Y)), 1e-9)
        f_fix = srgb_image_from_radiance(L, exposure=fixed_scale, tonemap="aces")
        f_auto = srgb_image_from_radiance(L, exposure=auto_scale, tonemap="aces")
        # 暗地面剪影：近地平线略暖，向上迅速变黑
        el = np.arcsin(np.clip(strip_dirs[..., 2], -1, 1))
        warm = np.exp(-np.abs(el) * 18.0)
        gcol = np.stack([0.012 + 0.03 * warm, 0.010 + 0.018 * warm, 0.009 + 0.010 * warm], -1)
        f_fix = np.where(ground[..., None], gcol, f_fix)
        f_auto = np.where(ground[..., None], gcol, f_auto)
        frames_fixed.append(label(Image.fromarray((np.clip(f_fix, 0, 1) * 255).astype(np.uint8)),
                                  f"{tm//60:02d}:{tm%60:02d} alt {alt:+.1f}", (8, 6)))
        frames_auto.append(label(Image.fromarray((np.clip(f_auto, 0, 1) * 255).astype(np.uint8)),
                                 f"{tm//60:02d}:{tm%60:02d} alt {alt:+.1f}", (8, 6)))
        meta.append({"minute": tm, "sun_alt": round(float(alt), 2),
                     "sun_az": round(float(az), 2)})
    cols = 4
    montage(frames_fixed, cols=cols, pad=6).save(OUT / "sunset_fixed.png")
    montage(frames_auto, cols=cols, pad=6).save(OUT / "sunset_auto.png")

    metrics = {
        "wavelengths_nm": WL.tolist(),
        "transmittance_lut": {"shape": list(tr.data.shape), "build_sec": round(t_tr, 3)},
        "multiple_scattering_lut": {"shape": list(ms.data.shape), "build_sec": round(t_ms, 3)},
        "lut_total_bytes": int(lut_bytes),
        "sky_comparison": rows,
        "four_band_fit": four_band,
        "sunset_frames": meta,
        "note": "ours 与 Blender 均为黑地面（albedo=0）；曝光按 Blender 多重散射中位亮度归一；"
                "Blender 使用 MULTIPLE_SCATTERING/SINGLE_SCATTERING 天空，512x256 等距柱状全景。",
    }
    (OUT / "metrics.json").write_text(json.dumps(metrics, ensure_ascii=False, indent=2), encoding="utf8")

    # 报告
    lines = ["# X4 天光实验报告", "",
             "## 对照条件", "",
             "- 本机 Blender 5.3 Cycles CPU，等距柱状全景 256×128，1 sample，sun_disc=off，ground_albedo=0。",
             "- 我们的模型：Rayleigh β0=5.5e-6 m⁻¹（∝λ⁻⁴）、Mie β0=21e-6 m⁻¹（标高 1.2 km，g=0.8）、8 波段 400–700 nm、黑地面。",
             "- 光照归一：两图在 el>2° 的中位亮度对齐，再以中位亮度→0.18 的曝光做 ACES 显示，最后计算 CIEDE2000。",
             "",
             "## 结果", "",
             "| 太阳高度 | MS 增益(我们/Blender) | ΔE00 中位(MS) | ΔE00 p95(MS) | ΔE00 中位(单次) | 色度 RMSE(1e-3) |",
             "|---|---|---|---|---|---|"]
    for r in rows:
        lines.append(f"| {r['sun_elevation_deg']}° | {r['ms_gain_ours']:.2f} / {r['ms_gain_blender']:.2f} | "
                     f"{r['de00_ms_vs_blender_median']} | {r['de00_ms_vs_blender_p95']} | "
                     f"{r['de00_single_vs_blender_median']} | {r['chromaticity_rmse_1e3']} |")
    lines += ["", "## 4 波段光谱采样拟合", "",
              f"- 最优波长：{four_band['wavelengths_nm']} nm",
              f"- 天空 ΔE00 中位：{four_band['de00_on_sky_median']:.2f}，p95：{four_band['de00_on_sky_p95']:.2f}",
              "", "## 成本", "",
              f"- 透射率 LUT：{tr.data.shape}，构建 {t_tr:.2f}s；多次散射 Ψ LUT：{ms.data.shape}，构建 {t_ms:.2f}s。",
              f"- LUT 合计 {lut_bytes/1024:.0f} KiB；256×128 单帧双模型渲染约 {rows[0]['render_pairs_sec']:.2f}s（CPU）。",
              ]
    (OUT / "report.md").write_text("\n".join(lines), encoding="utf8")
    print("done", time.time() - t_start)

if __name__ == "__main__":
    main()
