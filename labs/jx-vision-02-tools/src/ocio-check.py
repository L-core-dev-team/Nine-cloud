"""OCIO / OpenEXR minimal verification using Blender's bundled stack.

Checks:
  1. load Blender's ACES/AgX-capable OCIO config
  2. apply Standard / AgX / Filmic display views to scene-linear patches
  3. round-trip a half-float EXR (values up to 8.0) through OpenImageIO
  4. write an 8-bit AgX preview PNG
"""
import json, os, sys
import numpy as np
import PyOpenColorIO as ocio
import OpenImageIO as oiio

ROOT = os.environ.get('JX_BLENDER_ROOT')
if not ROOT:
    raise SystemExit('set JX_BLENDER_ROOT to the Blender install directory (contains 5.3/python)')
CFG = os.path.join(ROOT, r'5.3\datafiles\colormanagement\config.ocio')
OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', 'out', 'ocio'))
os.makedirs(OUT, exist_ok=True)

cfg = ocio.Config.CreateFromFile(CFG)
lin = cfg.getColorSpace(ocio.ROLE_SCENE_LINEAR).getName()
patches = [
    [0.18, 0.18, 0.18],
    [0.5, 0.25, 0.08],
    [1.0, 0.55, 0.22],
    [4.0, 2.0, 0.6],
    [0.02, 0.05, 0.11],
]

def view_rgb(view):
    t = ocio.DisplayViewTransform(src=lin, display='sRGB', view=view)
    cpu = cfg.getProcessor(t).getDefaultCPUProcessor()
    out = []
    for p in patches:
        v = cpu.applyRGB(list(p))
        out.append([round(x, 5) for x in v])
    return out

views = {v: view_rgb(v) for v in ['Standard', 'AgX', 'Filmic']}

# ---- EXR round trip ----
W, H = 128, 64
x = np.linspace(0, 1, W, dtype=np.float32)
y = np.linspace(0, 1, H, dtype=np.float32)[:, None]
r = (x[None, :] ** 2) * 6.0
g = (y ** 1.5) * 4.0
b = np.clip(1.0 - x[None, :] * 0.8 + y * 0.3, 0, 1) * 2.0
img = np.stack([np.broadcast_to(r, (H, W)), np.broadcast_to(g, (H, W)), np.broadcast_to(b, (H, W))], axis=-1).astype(np.float32)

exr = os.path.join(OUT, 'hdr-test.exr')
spec = oiio.ImageSpec(W, H, 3, oiio.FLOAT)
spec.attribute('compression', 'zip')
out = oiio.ImageOutput.create(exr)
out.open(exr, spec)
out.write_image(img)
out.close()

inp = oiio.ImageInput.open(exr)
back = inp.read_image(format='float')
meta = inp.spec()
inp.close()
back = np.asarray(back, dtype=np.float32).reshape(H, W, 3)
err = float(np.abs(back - img).max())

# ---- AgX tonemap preview ----
t = ocio.DisplayViewTransform(src=lin, display='sRGB', view='AgX')
cpu = cfg.getProcessor(t).getDefaultCPUProcessor()
flat = back.reshape(-1, 3).copy()
for i in range(flat.shape[0]):
    flat[i] = cpu.applyRGB([float(flat[i, 0]), float(flat[i, 1]), float(flat[i, 2])])
srgb = np.clip(flat.reshape(H, W, 3), 0, 1)
png = (srgb ** (1 / 2.2) * 255).astype(np.uint8)  # preview encode only
png_path = os.path.join(OUT, 'agx-preview.png')
spec8 = oiio.ImageSpec(W, H, 3, oiio.UINT8)
o8 = oiio.ImageOutput.create(png_path)
o8.open(png_path, spec8)
o8.write_image(png)
o8.close()

report = {
    'ocioVersion': ocio.__version__,
    'oiioVersion': oiio.__version__,
    'config': CFG,
    'configName': cfg.getName(),
    'sceneLinear': lin,
    'displays': list(cfg.getDisplays()),
    'srgbViews': list(cfg.getViews('sRGB')),
    'patchesIn': patches,
    'viewsOut': views,
    'exr': {
        'file': 'hdr-test.exr',
        'width': meta.width, 'height': meta.height,
        'channels': meta.nchannels,
        'format': str(meta.format),
        'compression': meta.get_string_attribute('compression'),
        'maxValue': float(back.max()),
        'minValue': float(back.min()),
        'roundTripMaxError': err,
        'bytes': os.path.getsize(exr),
    },
    'preview': 'agx-preview.png',
}
with open(os.path.join(OUT, 'ocio-report.json'), 'w', encoding='utf-8') as f:
    json.dump(report, f, ensure_ascii=False, indent=2)
print(json.dumps(report, ensure_ascii=False, indent=2)[:4000])



