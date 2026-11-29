import sys, pathlib, json
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[2]))
import numpy as np
from scipy.optimize import brentq
from jxlab.atmosphere import *
from jxlab.color import *

WL = np.array([400, 440, 480, 520, 560, 600, 650, 700], dtype=np.float64)
H, W = 128, 256
lon = np.linspace(-180, 180, W, endpoint=False) + 90
lat = 90 - (np.arange(H) + 0.5) / H * 180
az, el = np.meshgrid(np.radians(lon), np.radians(lat))
dirs = np.stack([np.cos(el) * np.sin(az), np.cos(el) * np.cos(az), np.sin(el)], -1)
cam = np.array([0, 0, R_PLANET + 2.0])
mask = (lat > 2)[:, None] & np.ones((H, W), bool)

def de_for(scale, e):
    tr = TransmittanceLUT(WL, 48, 96, 24, ozone=True, ozone_scale=scale)
    ms = MultipleScatteringLUT(WL, tr, n_h=16, n_mu=16, n_dirs=16, steps=12)
    atm = Atmosphere(WL, tr, ms)
    L = atm.render(cam, dirs, sun_direction(e, 90), 40, True)
    Y = spectrum_to_xyz(L, WL)[..., 1]
    ref = np.load(f"out/blender_M_e{e}.npy")[..., :3].astype(float)
    Yr = luminance(ref)
    m = mask & (Yr > 0.02) & (Y > 0.004)
    s = float(np.median(Yr[m]) / np.median(Y[m]))
    med = float(np.median(Yr[m]))
    x = brentq(lambda v: float(tonemap_aces(np.array(v))) - 0.18, 1e-4, 1e4) / med
    ours = srgb_image_from_radiance(L, exposure=s * x)
    refd = display_from_linear_rgb(ref, exposure=x)
    de = delta_e_2000(xyz_to_lab(linear_srgb_to_xyz(ours)), xyz_to_lab(linear_srgb_to_xyz(refd)))
    return float(np.median(de[m])), float(np.median(Y[m]) / np.median(Yr[m]))

rows = []
for scale in [0.0, 0.35, 0.7, 1.0, 1.4]:
    for e in [-3, 0, 2, 5]:
        de, ratio = de_for(scale, e)
        rows.append({"ozone_scale": scale, "elev": e, "de00": round(de, 2), "Y_ratio": round(ratio, 3)})
        print(rows[-1])
pathlib.Path("out/ozone_sweep.json").write_text(json.dumps(rows, indent=2), encoding="utf8")
