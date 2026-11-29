"""大气散射：几何、密度、光谱透射率 LUT、单次散射、Hillaire 多次散射近似。

物理模型
--------
* 球形行星，半径 R=6371 km，大气顶 100 km。
* Rayleigh：β_R0=5.5e-6 m⁻¹ @550nm，标高 8 km，∝λ⁻⁴，相函数 3/(16π)(1+μ²)。
* Mie：β_M0=21e-6 m⁻¹，标高 1.2 km，Henyey-Greenstein g=0.8。
* 臭氧：Chappuis 带高斯近似，峰值 602 nm，σ=5.2e-25 m²，层中心 25 km、σ_z=8 km，
  柱浓度 8e22 m⁻²（约 300 DU）。仅吸收，不散射。
* 地面反照率默认 0（与 Hillaire 论文的黑地面参考一致）。
* 多次散射：Hillaire 2020 §5.5 的 Ψ_ms LUT（二次散射球面积分 + f_ms 几何级数）。

所有 LUT 都按波长分离；`TransmittanceLUT` 形状 (n_h, n_mu, n_wl)。
"""
from __future__ import annotations

import numpy as np

R_PLANET = 6371.0e3
H_TOP = 100.0e3
R_TOP = R_PLANET + H_TOP
H_RAYLEIGH = 8000.0
H_MIE = 1200.0
BETA_R0 = 5.5e-6
BETA_M0 = 21.0e-6
MIE_G = 0.8
WL_REF = 550.0
OZONE_CENTER = 25.0e3
OZONE_SIGMA = 8.0e3
OZONE_COLUMN = 8.0e22       # molecules / m^2 (~300 DU)
OZONE_SIGMA_PEAK = 5.2e-25  # m^2 @602nm (Chappuis)


def beta_rayleigh(wl_nm):
    wl = np.asarray(wl_nm, dtype=np.float64)
    return BETA_R0 * (WL_REF / wl) ** 4


def beta_mie(wl_nm):
    return np.full(np.shape(wl_nm), BETA_M0, dtype=np.float64)


def beta_ozone(wl_nm, scale=1.0):
    """臭氧吸收系数（峰值数密度归一，单位 m⁻¹）。Chappuis 带高斯近似。"""
    wl = np.asarray(wl_nm, dtype=np.float64)
    n_peak = OZONE_COLUMN / (np.sqrt(2 * np.pi) * OZONE_SIGMA) * scale
    sigma = OZONE_SIGMA_PEAK * np.exp(-0.5 * ((wl - 602.0) / 48.0) ** 2)
    return sigma * n_peak


def density_rayleigh(h_m):
    h = np.clip(np.asarray(h_m, dtype=np.float64), 0.0, None)
    return np.exp(-h / H_RAYLEIGH)


def density_mie(h_m):
    h = np.clip(np.asarray(h_m, dtype=np.float64), 0.0, None)
    return np.exp(-h / H_MIE)


def density_ozone(h_m):
    h = np.asarray(h_m, dtype=np.float64)
    return np.exp(-0.5 * ((h - OZONE_CENTER) / OZONE_SIGMA) ** 2)


def phase_rayleigh(mu):
    return 3.0 / (16.0 * np.pi) * (1.0 + np.asarray(mu) ** 2)


def phase_mie(mu, g=MIE_G):
    mu = np.asarray(mu, dtype=np.float64)
    g2 = g * g
    return (1 - g2) / (4 * np.pi * (1 + g2 - 2 * g * mu) ** 1.5)


def ray_sphere_far(origin, direction, radius):
    b = np.sum(origin * direction, axis=-1)
    c = np.sum(origin * origin, axis=-1) - radius ** 2
    disc = b * b - c
    t = -b + np.sqrt(np.maximum(disc, 0.0))
    return np.where((disc > 0) & (t > 0), t, np.nan)


def normalize(v):
    return v / np.linalg.norm(v, axis=-1, keepdims=True)


def fibonacci_sphere(n):
    i = np.arange(n) + 0.5
    phi = np.arccos(1 - 2 * i / n)
    theta = np.pi * (1 + 5 ** 0.5) * i
    return np.stack([np.cos(theta) * np.sin(phi),
                     np.sin(theta) * np.sin(phi),
                     np.cos(phi)], axis=-1)


def solar_position(day, minute_of_day, lat_deg, lon_offset_deg=0.0, year_len=365.2422):
    """低精度太阳位置；与 packages/world v0 同一套公式。

    返回 (altitude_deg, azimuth_deg, declination_deg, hour_angle_deg)。
    """
    eps = np.radians(23.44)
    lam = 2 * np.pi * (day - 80.0) / year_len
    dec = np.arcsin(np.sin(eps) * np.sin(lam))
    local_hours = minute_of_day / 60.0 + lon_offset_deg / 15.0
    H = np.radians(15.0 * (local_hours - 12.0))
    lat = np.radians(lat_deg)
    sin_alt = np.sin(lat) * np.sin(dec) + np.cos(lat) * np.cos(dec) * np.cos(H)
    alt = np.arcsin(np.clip(sin_alt, -1, 1))
    az = np.arctan2(-np.sin(H) * np.cos(dec),
                    np.cos(lat) * np.sin(dec) - np.sin(lat) * np.cos(dec) * np.cos(H))
    return (np.degrees(alt), np.degrees(az) % 360.0,
            np.degrees(dec), np.degrees(H))


def sun_direction(alt_deg, az_deg):
    alt, az = np.radians(alt_deg), np.radians(az_deg)
    return np.array([np.cos(alt) * np.sin(az),
                     np.cos(alt) * np.cos(az),
                     np.sin(alt)])


class TransmittanceLUT:
    """T(h, cosθ_sun, λ)。参数化：v=h/H_top，u=0.5+0.5cosθ。"""

    def __init__(self, wavelengths, n_h=64, n_mu=128, steps=24, ozone=True, ozone_scale=1.0):
        self.wl = np.asarray(wavelengths, dtype=np.float64)
        self.n_h, self.n_mu = n_h, n_mu
        self.h_grid = np.linspace(0.0, H_TOP, n_h)
        self.mu_grid = np.linspace(-1.0, 1.0, n_mu)
        self.ozone = ozone
        self.beta_r = beta_rayleigh(self.wl)
        self.beta_m = beta_mie(self.wl)
        self.beta_o = beta_ozone(self.wl, ozone_scale) if ozone else np.zeros_like(self.wl)
        self.data = self._build(steps)

    def _build(self, steps):
        out = np.empty((self.n_h, self.n_mu, self.wl.size))
        for i, h in enumerate(self.h_grid):
            pos = np.array([0.0, 0.0, R_PLANET + h])
            for j, mu in enumerate(self.mu_grid):
                sin_t = np.sqrt(max(0.0, 1 - mu * mu))
                d = np.array([sin_t, 0.0, mu])
                if mu < 0 and np.isfinite(ray_sphere_far(pos, d, R_PLANET)):
                    out[i, j] = 1e9
                    continue
                t_top = ray_sphere_far(pos, d, R_TOP)
                if not np.isfinite(t_top):
                    out[i, j] = 1e9
                    continue
                ts = np.linspace(0, t_top, steps + 1)
                ds = np.diff(ts)
                tm = 0.5 * (ts[:-1] + ts[1:])
                hs = np.sqrt(np.maximum((R_PLANET + h) ** 2 + tm ** 2
                                        + 2 * (R_PLANET + h) * tm * mu, 0)) - R_PLANET
                dr, dm, do = density_rayleigh(hs), density_mie(hs), density_ozone(hs)
                od = np.sum((dr[:, None] * self.beta_r
                             + dm[:, None] * self.beta_m
                             + do[:, None] * self.beta_o) * ds[:, None], axis=0)
                out[i, j] = od
        return out

    def sample(self, h_m, cos_theta):
        v = np.clip(np.asarray(h_m) / H_TOP, 0, 1) * (self.n_h - 1)
        u = (0.5 + 0.5 * np.clip(np.asarray(cos_theta), -1, 1)) * (self.n_mu - 1)
        i0 = np.floor(v).astype(int); i1 = np.minimum(i0 + 1, self.n_h - 1)
        j0 = np.floor(u).astype(int); j1 = np.minimum(j0 + 1, self.n_mu - 1)
        fv = (v - i0)[..., None]; fu = (u - j0)[..., None]
        return (self.data[i0, j0] * (1 - fv) * (1 - fu)
                + self.data[i1, j0] * fv * (1 - fu)
                + self.data[i0, j1] * (1 - fv) * fu
                + self.data[i1, j1] * fv * fu)


class MultipleScatteringLUT:
    """Ψ_ms(h, cosθ_s, λ)，单位 sr⁻¹；Hillaire 2020 式 (5)-(10)。"""

    def __init__(self, wavelengths, trans, n_h=24, n_mu=24, n_dirs=32, steps=20):
        self.wl = np.asarray(wavelengths, dtype=np.float64)
        self.n_h, self.n_mu = n_h, n_mu
        self.h_grid = np.linspace(0.0, H_TOP, n_h)
        self.mu_grid = np.linspace(-1.0, 1.0, n_mu)
        self.dirs = fibonacci_sphere(n_dirs)
        self.steps = steps
        self.trans = trans
        self.beta_r = beta_rayleigh(self.wl)
        self.beta_m = beta_mie(self.wl)
        self.beta_o = trans.beta_o
        self.data = self._build()

    def _build(self):
        out = np.zeros((self.n_h, self.n_mu, self.wl.size))
        for i, h in enumerate(self.h_grid):
            pos = np.array([0.0, 0.0, R_PLANET + h])
            for j, mu in enumerate(self.mu_grid):
                sin_t = np.sqrt(max(0.0, 1 - mu * mu))
                sun = np.array([sin_t, 0.0, mu])
                d = self.dirs
                t_top = ray_sphere_far(pos[None, :], d, R_TOP)
                t_gnd = ray_sphere_far(pos[None, :], d, R_PLANET)
                t_end = np.where(np.isfinite(t_gnd), t_gnd, t_top)
                valid = np.isfinite(t_end)
                t_end = np.where(valid, t_end, 0.0)
                s = np.linspace(0, 1, self.steps + 1)
                t = s[None, :] * t_end[:, None]
                ds = np.diff(t, axis=1)
                tm = 0.5 * (t[:, :-1] + t[:, 1:])
                p = pos[None, None, :] + tm[..., None] * d[:, None, :]
                hp = np.linalg.norm(p, axis=-1) - R_PLANET
                mu_p = np.sum(p * sun, axis=-1) / np.linalg.norm(p, axis=-1)

                br_p = self.beta_r[None, None, :] * density_rayleigh(hp)[..., None]
                bm_p = self.beta_m[None, None, :] * density_mie(hp)[..., None]
                bo_p = self.beta_o[None, None, :] * density_ozone(hp)[..., None]
                beta_sca = br_p + bm_p
                beta_ext = beta_sca + bo_p

                od_cam = np.cumsum(beta_ext * ds[..., None], axis=1) - 0.5 * beta_ext * ds[..., None]
                T_cam = np.exp(-od_cam)
                od_sun = self.trans.sample(hp, mu_p)
                S = np.exp(-np.minimum(od_sun, 50.0))

                L2 = np.sum(beta_sca * T_cam * S * (1 / (4 * np.pi)) * ds[..., None], axis=1)
                f_ms = np.sum(beta_sca * T_cam * ds[..., None], axis=1)
                L2_avg = np.mean(L2[valid], axis=0) if np.any(valid) else np.zeros(self.wl.size)
                f_avg = np.mean(f_ms[valid], axis=0) if np.any(valid) else np.zeros(self.wl.size)
                f_avg = np.clip(f_avg, 0, 0.999)
                out[i, j] = L2_avg / (1 - f_avg)
        return out

    def sample(self, h_m, cos_theta):
        v = np.clip(np.asarray(h_m) / H_TOP, 0, 1) * (self.n_h - 1)
        u = (0.5 + 0.5 * np.clip(np.asarray(cos_theta), -1, 1)) * (self.n_mu - 1)
        i0 = np.floor(v).astype(int); i1 = np.minimum(i0 + 1, self.n_h - 1)
        j0 = np.floor(u).astype(int); j1 = np.minimum(j0 + 1, self.n_mu - 1)
        fv = (v - i0)[..., None]; fu = (u - j0)[..., None]
        return (self.data[i0, j0] * (1 - fv) * (1 - fu)
                + self.data[i1, j0] * fv * (1 - fu)
                + self.data[i0, j1] * (1 - fv) * fu
                + self.data[i1, j1] * fv * fu)


def sun_spectral_irradiance(wl_nm, T=5772.0, scale=1.0):
    from .color import planck
    s = planck(wl_nm, T)
    idx = int(np.argmin(np.abs(np.asarray(wl_nm) - 550.0)))
    return s / s[idx] * scale


class Atmosphere:
    def __init__(self, wavelengths, trans=None, ms=None, ground_albedo=0.0):
        self.wl = np.asarray(wavelengths, dtype=np.float64)
        self.beta_r = beta_rayleigh(self.wl)
        self.beta_m = beta_mie(self.wl)
        self.trans = trans or TransmittanceLUT(self.wl)
        self.beta_o = self.trans.beta_o
        self.ms = ms
        self.ground_albedo = ground_albedo

    def render(self, camera_pos, dirs, sun_dir, n_steps=48, use_ms=True, sun_scale=1.0):
        dirs = np.asarray(dirs, dtype=np.float64)
        shape = dirs.shape[:-1]
        cam = np.asarray(camera_pos, dtype=np.float64)
        t_top = ray_sphere_far(np.broadcast_to(cam, shape + (3,)), dirs, R_TOP)
        t_gnd = ray_sphere_far(np.broadcast_to(cam, shape + (3,)), dirs, R_PLANET)
        hit_ground = np.isfinite(t_gnd)
        t_max = np.where(hit_ground, t_gnd, t_top)
        t_max = np.where(np.isfinite(t_max), t_max, 0.0)

        s = np.linspace(0, 1, n_steps + 1)
        t = (s ** 2)[None, ...] * t_max[..., None]
        ds = np.diff(t, axis=-1)
        tm = 0.5 * (t[..., :-1] + t[..., 1:])
        pos = cam + tm[..., None] * dirs[..., None, :]
        r = np.linalg.norm(pos, axis=-1)
        h = r - R_PLANET
        mu_sun = np.sum(pos * sun_dir, axis=-1) / r

        br = self.beta_r[None, ...] * density_rayleigh(h)[..., None]
        bm = self.beta_m[None, ...] * density_mie(h)[..., None]
        bo = self.beta_o[None, ...] * density_ozone(h)[..., None]
        beta_sca = br + bm
        beta_ext = beta_sca + bo

        od_cam = np.cumsum(beta_ext * ds[..., None], axis=-2) - 0.5 * beta_ext * ds[..., None]
        T_cam = np.exp(-od_cam)
        od_sun = self.trans.sample(h, mu_sun)
        S = np.exp(-np.minimum(od_sun, 50.0))

        mu_view = np.sum(dirs[..., None, :] * sun_dir, axis=-1)
        mu_view = np.broadcast_to(mu_view, h.shape)
        p_r = phase_rayleigh(mu_view)
        p_m = phase_mie(mu_view)

        E = sun_spectral_irradiance(self.wl, scale=sun_scale)
        single = (br * p_r[..., None] + bm * p_m[..., None]) * S
        if use_ms and self.ms is not None:
            psi = self.ms.sample(h, mu_sun)
            single = single + beta_sca * psi
        L = np.sum(T_cam * single * E[None, ...] * ds[..., None], axis=-2)
        L = np.where(hit_ground[..., None], 0.0, L)
        return L


def srgb_image_from_radiance(L, exposure=1.0, tonemap="aces"):
    from .color import (spectrum_to_xyz, xyz_to_linear_srgb, srgb_encode,
                        tonemap_aces, tonemap_reinhard, tonemap_agx_like)
    wl = np.linspace(400, 700, L.shape[-1])
    xyz = spectrum_to_xyz(L, wl)
    rgb = xyz_to_linear_srgb(xyz) * exposure
    rgb = np.maximum(rgb, 0)
    if tonemap == "aces":
        rgb = tonemap_aces(rgb)
    elif tonemap == "reinhard":
        rgb = tonemap_reinhard(rgb)
    elif tonemap == "agx":
        rgb = tonemap_agx_like(rgb)
    else:
        rgb = np.clip(rgb, 0, 1)
    return srgb_encode(rgb)
