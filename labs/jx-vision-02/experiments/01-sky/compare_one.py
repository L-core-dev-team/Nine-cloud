import sys, pathlib, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import numpy as np
from PIL import Image
from scipy.optimize import brentq
from jxlab.atmosphere import (Atmosphere, TransmittanceLUT, MultipleScatteringLUT,
                              R_PLANET, sun_direction, srgb_image_from_radiance)
from jxlab.color import (linear_srgb_to_xyz, xyz_to_lab, delta_e_2000,
                         luminance, display_from_linear_rgb, spectrum_to_xyz, tonemap_aces)

WL = np.array([400, 440, 480, 520, 560, 600, 650, 700], dtype=np.float64)
H, W = 128, 256

def equirect_dirs(h=H, w=W, az_offset=90.0):
    lon = np.linspace(-180, 180, w, endpoint=False) + az_offset
    lat = 90.0 - (np.arange(h) + 0.5) / h * 180.0
    az, el = np.meshgrid(np.radians(lon), np.radians(lat))
    return np.stack([np.cos(el) * np.sin(az), np.cos(el) * np.cos(az), np.sin(el)], axis=-1), lat

tr = TransmittanceLUT(64, 128, 550.0, 32)
ms = MultipleScatteringLUT(WL, tr, n_h=24, n_mu=24, n_dirs=32, steps=20)
atm = Atmosphere(WL, tr, ms)
dirs, lat = equirect_dirs()
cam = np.array([0.0, 0.0, R_PLANET + 2.0])
L = atm.render(cam, dirs, sun_direction(5.0, 90.0), n_steps=40, use_ms=True)

ref = np.load("out/blender_ms_e5.npy")[..., :3].astype(np.float64)
mask = lat > 1.5
Y_ours = spectrum_to_xyz(L, WL)[..., 1]
Y_ref = luminance(ref)
s = float(np.median(Y_ref[mask]) / np.median(Y_ours[mask]))
p90 = float(np.percentile(Y_ref[mask], 90))
med = float(np.median(Y_ref[mask]))
ex = brentq(lambda x: float(tonemap_aces(np.array(x))) - 0.18, 0.001, 100)
print("scale", s, "median Y ours/ref", np.median(Y_ours[mask]), med, "p90", p90, "exposure", ex)
do = srgb_image_from_radiance(L, exposure=s * ex)
db = display_from_linear_rgb(ref, exposure=ex)
de = delta_e_2000(xyz_to_lab(linear_srgb_to_xyz(do)), xyz_to_lab(linear_srgb_to_xyz(db)))
for name, m in [("all sky", mask), ("el>20", lat > 20), ("el 2-10", (lat > 1.5) & (lat < 10))]:
    v = de[m]
    print(name, "median", round(float(np.median(v)), 2), "p95", round(float(np.percentile(v, 95)), 2))
Image.fromarray((np.clip(do, 0, 1) * 255).astype(np.uint8)).save("out/ours_e5_b.png")
Image.fromarray((np.clip(db, 0, 1) * 255).astype(np.uint8)).save("out/blender_e5_b.png")
