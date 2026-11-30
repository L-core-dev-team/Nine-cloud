"""Convert multipart Cycles EXR to runtime maps. Requires OpenEXR 3, NumPy and Pillow."""
import argparse
from pathlib import Path

import numpy as np
import OpenEXR
from PIL import Image

parser = argparse.ArgumentParser()
parser.add_argument("scratch", type=Path)
parser.add_argument("--phase", choices=["base", "lights", "all"], default="all")
parser.add_argument("--state",choices=["arrival","cleared"],default="arrival")
args = parser.parse_args()
out = Path(__file__).resolve().parents[2] / "art/tianguang/runtime"
places = ["loc_luhuadu", "loc_wangqitai", "loc_zheguiping"]
cameras = ["wide", "approach", "interaction", "detail"]

def rgb8(linear):
    return np.clip(np.rint(linear * 255), 0, 255).astype(np.uint8)

for place in places:
    if args.state=="cleared":
        if place=="loc_zheguiping": continue
        place += "-cleared"
    folder = args.scratch / place
    target = out / place
    target.mkdir(parents=True, exist_ok=True)
    for camera in cameras:
        base = folder / (camera + "-0300")
        if args.phase in ("base", "all"):
            exr = OpenEXR.File(str(base.with_suffix(".exr")), separate_channels=True)
            channels = {name: chan.pixels.astype(np.float32) for part in exr.parts for name, chan in part.channels.items()}
            def get(layer, keys):
                return np.stack([channels["ViewLayer." + layer + "." + k] for k in keys], axis=-1)
            norm = get("Normal", "XYZ")
            diffuse = np.maximum(0, get("Diffuse Color", "RGB"))
            depth = get("Depth", "Z")[:,:,0]
            mask = get("Object Index", "X")[:,:,0]
            assert np.any(np.abs(norm) > .5) and np.any(mask > 0)
            Image.fromarray(rgb8(norm * .5 + .5)).resize((640,360),Image.Resampling.NEAREST).save(target / (camera+".normal.png"), optimize=True)
            albedo = np.where(diffuse <= .0031308, diffuse * 12.92, 1.055 * diffuse**(1/2.4) - .055)
            Image.fromarray(rgb8(albedo)).resize((640,360),Image.Resampling.LANCZOS).save(target / (camera+".albedo.webp"), quality=88)
            z = np.log1p(np.clip(depth,0,2400))/np.log1p(2400)
            Image.fromarray(rgb8(z)).resize((640,360),Image.Resampling.NEAREST).save(target / (camera+".depth.png"))
            Image.fromarray(np.clip(mask,0,255).astype(np.uint8)).resize((640,360),Image.Resampling.NEAREST).save(target / (camera+".mask.png"))
            Image.open(base.with_suffix(".png")).convert("RGB").save(target / (camera+".webp"), quality=91,method=6)
            if place in ("loc_wangqitai","loc_luhuadu"):
                with Image.open(folder/(camera+"-flock-0300.png")) as birds:
                    birds.convert("RGBA").save(target/(camera+".flock.webp"),quality=92,method=6)
            if place=="loc_luhuadu":
                character=Image.open(folder/(camera+"-cenjiu-0300.png")).convert("RGBA")
                character.save(target/(camera+".cenjiu.webp"),quality=92,method=6)
                if camera=="interaction":
                    with Image.open(folder/"interaction-portrait-0300.png") as portrait:
                        portrait.convert("RGB").save(target/"cenjiu-portrait.webp",quality=91,method=6)
            metadata = (folder / (camera+".camera.json")).read_text(encoding="utf-8")
            (target / (camera+".camera.json")).write_text(metadata,encoding="utf-8",newline="\n")
        if args.phase in ("lights","all"):
            for minute in (300,350,570,840,1010,1055,1170):
                with Image.open(folder / f"{camera}-{minute:04}.png") as pic:
                    pic.convert("RGB").resize((640,360), Image.Resampling.LANCZOS).save(
                        target / f"{camera}.light-{minute:04}.webp", quality=90, method=5)
