"""相机与镜头数学：透视光线、薄透镜景深、曝光。"""
from __future__ import annotations
import numpy as np


def perspective_dirs(width: int, height: int, az_deg: float, el_deg: float,
                     hfov_deg: float = 60.0, roll_deg: float = 0.0) -> np.ndarray:
    """返回 (H,W,3) 的世界方向（x 东、y 北、z 天顶）。"""
    aspect = width / height
    tan_h = np.tan(np.radians(hfov_deg) / 2)
    tan_v = tan_h / aspect
    xs = np.linspace(-1, 1, width) * tan_h
    ys = np.linspace(1, -1, height) * tan_v
    xg, yg = np.meshgrid(xs, ys)
    # 相机局部坐标：右、上、前
    f = np.array([np.cos(np.radians(el_deg)) * np.sin(np.radians(az_deg)),
                  np.cos(np.radians(el_deg)) * np.cos(np.radians(az_deg)),
                  np.sin(np.radians(el_deg))])
    up0 = np.array([0.0, 0.0, 1.0])
    right = np.cross(f, up0)
    right /= np.linalg.norm(right)
    up = np.cross(right, f)
    d = f[None, None, :] + xg[..., None] * right + yg[..., None] * up
    if roll_deg:
        r = np.radians(roll_deg)
        d = d * np.cos(r) + np.cross(f, d) * np.sin(r) + f[None, None, :] * np.sum(d * f, -1, keepdims=True) * (1 - np.cos(r))
    return d / np.linalg.norm(d, axis=-1, keepdims=True)


def coc_diameter(f_mm: float, N: float, focus_m: float, depth_m: np.ndarray,
                 sensor_mm: float = 36.0, image_px: int = 1920) -> np.ndarray:
    """薄透镜弥散圆直径（mm）。depth 为物距（m），返回 mm。"""
    f = f_mm * 1e-3
    s = focus_m
    s2 = np.asarray(depth_m, dtype=np.float64)
    # 像距 1/s' = 1/f - 1/s；焦平面处的像距
    s_prime = 1.0 / (1.0 / f - 1.0 / s)
    s2_prime = 1.0 / (1.0 / f - 1.0 / np.maximum(s2, f * 1.01))
    aperture = f / N
    return aperture * np.abs(s2_prime - s_prime) / s2_prime * 1e3


def hyperfocal_m(f_mm: float, N: float, coc_mm: float = 0.03) -> float:
    f = f_mm * 1e-3
    c = coc_mm * 1e-3
    return (f * f) / (N * c) + f
