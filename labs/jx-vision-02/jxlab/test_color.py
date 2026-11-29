"""色彩库自检：CIEDE2000 官方测试数据（Sharma et al. 2005 的前 6 组）。"""
import numpy as np
import sys, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parents[1]))
from jxlab.color import delta_e_2000, xyz_to_lab, lab_to_xyz

pairs = [
    ((50.0000, 2.6772, -79.7751), (50.0000, 0.0000, -82.7485), 2.0425),
    ((50.0000, 3.1571, -77.2803), (50.0000, 0.0000, -82.7485), 2.8615),
    ((50.0000, 2.8361, -74.0200), (50.0000, 0.0000, -82.7485), 3.4412),
    ((50.0000, -1.3802, -84.2814), (50.0000, 0.0000, -82.7485), 1.0000),
    ((50.0000, -1.1848, -84.8006), (50.0000, 0.0000, -82.7485), 1.0000),
    ((50.0000, -0.9009, -85.5211), (50.0000, 0.0000, -82.7485), 1.0000),
    ((50.0000, 0.0000, 0.0000), (50.0000, -1.0000, 2.0000), 2.3669),
    ((50.0000, -1.0000, 2.0000), (50.0000, 0.0000, 0.0000), 2.3669),
    ((50.0000, 2.4900, -0.0010), (50.0000, -2.4900, 0.0009), 7.1792),
    ((50.0000, 2.4900, -0.0010), (50.0000, -2.4900, 0.0010), 7.1792),
]
ok = True
for i, (a, b, expected) in enumerate(pairs, 1):
    got = float(delta_e_2000(np.array(a), np.array(b)))
    tol = 1e-4 if expected < 5 else 1e-3
    flag = abs(got - expected) <= tol
    ok &= flag
    print(f"pair {i:02d}: got {got:.4f} expected {expected:.4f} {'OK' if flag else 'FAIL'}")

# Lab 往返
rng = np.random.default_rng(7)
lab = rng.uniform([0, -80, -80], [100, 80, 80], size=(200, 3))
rt = xyz_to_lab(lab_to_xyz(lab))
print("Lab round-trip max abs:", float(np.max(np.abs(rt - lab)))
      )
if not ok:
    raise SystemExit(1)
