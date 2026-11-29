"""色彩科学：光谱→XYZ、sRGB、CIELAB、CIEDE2000、色调映射。

约定
----
* 线性 RGB 使用 Rec.709 / sRGB 基色，D65 白点。
* 光谱波长单位 nm。
* 所有函数接受/返回 float64 ndarray，形状由调用方决定（最后一维为波长时用 axis=-1）。
"""
from __future__ import annotations

import numpy as np

# --- CIE 1931 2° 配色函数：Wyman, Sloan & Shirley (2013) 解析拟合 ---
# 论文：Simple Analytic Approximations to the CIE XYZ Color Matching Functions,
# Journal of Computer Graphics Techniques, 2(1), 2013.


def cmf_xyz(wl: np.ndarray) -> np.ndarray:
    """返回 (..., 3) 的 CIE XYZ 配色函数值（未归一化，峰值为 1 量级）。"""
    wl = np.asarray(wl, dtype=np.float64)
    x = (1.056 * np.exp(-0.5 * ((wl - 599.8) / 37.0) ** 2)
         + 0.362 * np.exp(-0.5 * ((wl - 442.0) / 16.0) ** 2)
         - 0.065 * np.exp(-0.5 * ((wl - 501.1) / 20.4) ** 2))
    y = (0.821 * np.exp(-0.5 * ((wl - 568.8) / 46.9) ** 2)
         + 0.286 * np.exp(-0.5 * ((wl - 530.9) / 16.3) ** 2))
    z = (1.671 * np.exp(-0.5 * ((wl - 438.0) / 24.0) ** 2)
         + 0.318 * np.exp(-0.5 * ((wl - 629.0) / 40.0) ** 2))
    return np.stack([x, y, z], axis=-1)


def planck(wl_nm: np.ndarray, T: float = 5772.0) -> np.ndarray:
    """普朗克黑体光谱辐亮度（相对值，W·m⁻²·sr⁻¹·nm⁻¹ 的比例）。"""
    wl = np.asarray(wl_nm, dtype=np.float64) * 1e-9
    h, c, k = 6.62607015e-34, 2.99792458e8, 1.380649e-23
    a = 2 * h * c ** 2 / wl ** 5
    b = np.expm1(h * c / (wl * k * T))
    return a / b


def spectrum_to_xyz(spd: np.ndarray, wl: np.ndarray) -> np.ndarray:
    """对光谱做梯形积分，返回 XYZ（与 spd 同形状去掉最后一维 + 3）。"""
    spd = np.asarray(spd, dtype=np.float64)
    wl = np.asarray(wl, dtype=np.float64)
    cmf = cmf_xyz(wl)
    # 波长间隔权重（nm）
    dw = np.gradient(wl)
    return np.sum(spd[..., None] * cmf * dw[:, None], axis=-2)


def xyz_to_linear_srgb(xyz: np.ndarray) -> np.ndarray:
    M = np.array([[3.2406, -1.5372, -0.4986],
                  [-0.9689, 1.8758, 0.0415],
                  [0.0557, -0.2040, 1.0570]])
    return np.einsum("...j,ij->...i", xyz, M)


def linear_srgb_to_xyz(rgb: np.ndarray) -> np.ndarray:
    M = np.array([[0.4124, 0.3576, 0.1805],
                  [0.2126, 0.7152, 0.0722],
                  [0.0193, 0.1192, 0.9505]])
    return np.einsum("...j,ij->...i", rgb, M)


def srgb_encode(x: np.ndarray) -> np.ndarray:
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.0031308, 12.92 * x, 1.055 * np.power(x, 1 / 2.4) - 0.055)


def srgb_decode(x: np.ndarray) -> np.ndarray:
    x = np.clip(x, 0.0, 1.0)
    return np.where(x <= 0.04045, x / 12.92, ((x + 0.055) / 1.055) ** 2.4)


def xyz_to_lab(xyz: np.ndarray, white=(0.95047, 1.0, 1.08883)) -> np.ndarray:
    xyz = np.asarray(xyz, dtype=np.float64)
    r = xyz / np.asarray(white, dtype=np.float64)
    eps, kappa = 216 / 24389, 24389 / 27

    def f(t):
        return np.where(t > eps, np.cbrt(t), (kappa * t + 16) / 116)

    fx, fy, fz = f(r[..., 0]), f(r[..., 1]), f(r[..., 2])
    return np.stack([116 * fy - 16, 500 * (fx - fy), 200 * (fy - fz)], axis=-1)


def lab_to_xyz(lab: np.ndarray, white=(0.95047, 1.0, 1.08883)) -> np.ndarray:
    lab = np.asarray(lab, dtype=np.float64)
    fy = (lab[..., 0] + 16) / 116
    fx = fy + lab[..., 1] / 500
    fz = fy - lab[..., 2] / 200
    eps, kappa = 216 / 24389, 24389 / 27

    def finv(t):
        t3 = t ** 3
        return np.where(t3 > eps, t3, (116 * t - 16) / kappa)

    return np.stack([finv(fx), finv(fy), finv(fz)], axis=-1) * np.asarray(white)


def _deg(x):
    return np.degrees(x)


def delta_e_2000(lab1: np.ndarray, lab2: np.ndarray, kL=1.0, kC=1.0, kH=1.0) -> np.ndarray:
    """CIEDE2000，向量化实现。遵循 Sharma, Wu & Dalal (2005) 的算法。"""
    L1, a1, b1 = [np.asarray(v, dtype=np.float64) for v in np.moveaxis(lab1, -1, 0)]
    L2, a2, b2 = [np.asarray(v, dtype=np.float64) for v in np.moveaxis(lab2, -1, 0)]

    C1 = np.hypot(a1, b1)
    C2 = np.hypot(a2, b2)
    Cbar = 0.5 * (C1 + C2)
    G = 0.5 * (1 - np.sqrt(Cbar ** 7 / (Cbar ** 7 + 25.0 ** 7 + 1e-30)))
    a1p = (1 + G) * a1
    a2p = (1 + G) * a2
    C1p = np.hypot(a1p, b1)
    C2p = np.hypot(a2p, b2)

    h1p = np.where((b1 == 0) & (a1p == 0), 0.0, _deg(np.arctan2(b1, a1p)) % 360.0)
    h2p = np.where((b2 == 0) & (a2p == 0), 0.0, _deg(np.arctan2(b2, a2p)) % 360.0)

    dLp = L2 - L1
    dCp = C2p - C1p
    dh = h2p - h1p
    dhp = np.where(C1p * C2p == 0, 0.0,
                   np.where(np.abs(dh) <= 180, dh,
                            np.where(dh > 180, dh - 360, dh + 360)))
    dHp = 2 * np.sqrt(C1p * C2p) * np.sin(np.radians(dhp) / 2)

    Lbarp = 0.5 * (L1 + L2)
    Cbarp = 0.5 * (C1p + C2p)
    hbarp = np.where(C1p * C2p == 0, h1p + h2p,
                     np.where(np.abs(h1p - h2p) <= 180, 0.5 * (h1p + h2p),
                              np.where(h1p + h2p < 360, 0.5 * (h1p + h2p + 360),
                                       0.5 * (h1p + h2p - 360))))

    T = (1 - 0.17 * np.cos(np.radians(hbarp - 30))
         + 0.24 * np.cos(np.radians(2 * hbarp))
         + 0.32 * np.cos(np.radians(3 * hbarp + 6))
         - 0.20 * np.cos(np.radians(4 * hbarp - 63)))
    dtheta = 30 * np.exp(-((hbarp - 275) / 25) ** 2)
    RC = 2 * np.sqrt(Cbarp ** 7 / (Cbarp ** 7 + 25.0 ** 7 + 1e-30))
    SL = 1 + (0.015 * (Lbarp - 50) ** 2) / np.sqrt(20 + (Lbarp - 50) ** 2)
    SC = 1 + 0.045 * Cbarp
    SH = 1 + 0.015 * Cbarp * T
    RT = -np.sin(np.radians(2 * dtheta)) * RC

    return np.sqrt((dLp / (kL * SL)) ** 2
                   + (dCp / (kC * SC)) ** 2
                   + (dHp / (kH * SH)) ** 2
                   + RT * (dCp / (kC * SC)) * (dHp / (kH * SH)))


# --- 色调映射 ---
def tonemap_reinhard(x: np.ndarray, key: float = 0.18) -> np.ndarray:
    return x / (1 + x)


def tonemap_aces(x: np.ndarray) -> np.ndarray:
    """ACES 近似（Narkowicz 2015 拟合），用于展示，不是 ACES 官方 ODT。"""
    a, b, c, d, e = 2.51, 0.03, 2.43, 0.59, 0.14
    return np.clip((x * (a * x + b)) / (x * (c * x + d) + e), 0, 1)


def tonemap_agx_like(x: np.ndarray) -> np.ndarray:
    """AgX 风格：对数压缩 + 高光去饱和的近似，仅用于对比曲线，不是 Blender AgX。"""
    x = np.maximum(x, 1e-6)
    y = np.log2(x / 0.18 + 1e-6) * 0.5 + 0.5
    return np.clip(1 - np.exp(-np.exp(y * 3.0)), 0, 1)


def luminance(rgb: np.ndarray) -> np.ndarray:
    return 0.2126 * rgb[..., 0] + 0.7152 * rgb[..., 1] + 0.0722 * rgb[..., 2]


def display_from_linear_rgb(rgb: np.ndarray, exposure: float = 1.0,
                            tonemap: str = "aces") -> np.ndarray:
    """线性 RGB（Rec.709）→ 显示 sRGB，含曝光与色调映射。"""
    rgb = np.maximum(np.asarray(rgb, dtype=np.float64) * exposure, 0)
    if tonemap == "aces":
        rgb = tonemap_aces(rgb)
    elif tonemap == "reinhard":
        rgb = tonemap_reinhard(rgb)
    elif tonemap == "agx":
        rgb = tonemap_agx_like(rgb)
    else:
        rgb = np.clip(rgb, 0, 1)
    return srgb_encode(rgb)


def spatial_delta_e(img1_linear_rgb: np.ndarray, img2_linear_rgb: np.ndarray,
                    mask: np.ndarray | None = None) -> dict:
    """两张线性 sRGB 图像的 CIEDE2000 统计。忽略 NaN 与可选掩码外的像素。"""
    lab1 = xyz_to_lab(linear_srgb_to_xyz(np.clip(img1_linear_rgb, 1e-9, None)))
    lab2 = xyz_to_lab(linear_srgb_to_xyz(np.clip(img2_linear_rgb, 1e-9, None)))
    de = delta_e_2000(lab1, lab2)
    valid = np.isfinite(de)
    if mask is not None:
        valid &= mask
    vals = de[valid]
    return {
        "median": float(np.median(vals)),
        "mean": float(np.mean(vals)),
        "p95": float(np.percentile(vals, 95)),
        "max": float(np.max(vals)),
        "n": int(vals.size),
    }
