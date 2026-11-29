import sys, pathlib, time
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import numpy as np
from jxlab.atmosphere import (Atmosphere, TransmittanceLUT, MultipleScatteringLUT,
                              R_PLANET, sun_direction)
from jxlab.color import luminance

WL = np.array([400, 440, 480, 520, 560, 600, 650, 700], dtype=np.float64)

t0 = time.time()
tr = TransmittanceLUT(32, 64, 550.0, 16)
print("trans LUT", tr.data.shape, time.time() - t0)
ms = MultipleScatteringLUT(WL, tr, n_h=12, n_mu=12, n_dirs=16, steps=10)
print("ms LUT", ms.data.shape, time.time() - t0)
atm = Atmosphere(WL, tr, ms)

# 相机在 30N，朝东，太阳高度 5 度，方位 90 度
cam = np.array([0.0, 0.0, R_PLANET + 2.0])
H, W = 48, 96
az = np.linspace(-60, 60, W)
el = np.linspace(-2, 45, H)
azg, elg = np.meshgrid(np.radians(az), np.radians(el))
dirs = np.stack([np.cos(elg) * np.sin(azg), np.cos(elg) * np.cos(azg), np.sin(elg)], axis=-1)
sun = sun_direction(5.0, 90.0)

t0 = time.time()
L = atm.render(cam, dirs, sun, n_steps=24, use_ms=False)
print("render single", L.shape, time.time() - t0, "max", L.max())
Lms = atm.render(cam, dirs, sun, n_steps=24, use_ms=True)
print("render ms", time.time() - t0, "max", Lms.max())
print("ratio median", float(np.median(Lms / np.maximum(L, 1e-9))))

from jxlab.atmosphere import srgb_image_from_radiance
img = srgb_image_from_radiance(Lms, exposure=0.5)
print("img", img.shape, img.min(), img.max())
from PIL import Image
Image.fromarray((np.clip(img, 0, 1) * 255).astype(np.uint8)).save("smoke.png")
print("saved")
