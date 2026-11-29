"""独立进程：EXR → npy（避免同一 Blender 进程的 Render Result 别名）。"""
import bpy
import sys
import glob
import os
import numpy as np

prefix = sys.argv[sys.argv.index("--") + 1] if "--" in sys.argv else "out/x3"
files = sorted(glob.glob(prefix + "_*.exr"))
for path in files:
    img = bpy.data.images.load(os.path.abspath(path), check_existing=False)
    img.reload()
    img.colorspace_settings.name = "Non-Color"
    w, h = img.size
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    arr = px.reshape(h, w, 4)[::-1].copy()
    np.save(path.replace(".exr", ".npy"), arr)
    print("NPY", os.path.basename(path), float(arr[..., :3].mean()), float(arr[..., :3].max()))
    bpy.data.images.remove(img)
