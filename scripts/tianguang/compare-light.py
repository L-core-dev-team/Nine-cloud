"""Compare sRGB browser captures against independent AgX Cycles references, including shadow pixels."""
import argparse
import json
import sys
from pathlib import Path
import numpy as np
from PIL import Image

p = argparse.ArgumentParser()
p.add_argument("lab",type=Path,help="PR 131 labs/jx-vision-02")
p.add_argument("truth",type=Path)
p.add_argument("capture",type=Path)
args=p.parse_args()
sys.path.insert(0,str(args.lab))
from jxlab.color import delta_e_2000, srgb_decode, linear_srgb_to_xyz, xyz_to_lab

capture=json.loads((args.capture/"capture.json").read_text(encoding="utf-8"))
assert capture["mode"] == "actual"
def linear(pic):
    return srgb_decode(np.asarray(pic.convert("RGB").resize((640,360),Image.Resampling.LANCZOS))/255.)
def lab(rgb):
    return xyz_to_lab(linear_srgb_to_xyz(rgb))
rows=[]
for frame in capture["frames"]:
    m=frame["gameMinute"]
    base=linear(Image.open(args.truth/frame["placeId"]/f'{frame["camera"]}-{m:04}.png'))
    lum=base@np.array([.2126,.7152,.0722])
    for tier in ["T1","T2"]:
        actual=linear(Image.open(args.capture/f"{tier}-{m}.png"))
        diff=delta_e_2000(lab(base),lab(actual))
        def stats(mask):
            return [round(float(np.percentile(diff[mask],q)),2) for q in (50,95)]
        rows.append(dict(minute=m,tier=tier,all=stats(lum>=0),shadow=stats(lum<=np.quantile(lum,.25)),
                         highlights=stats(lum>=np.quantile(lum,.9))))
(args.capture/"delta-e.json").write_text(json.dumps(rows,indent=2)+"\n",encoding="utf-8")
print(rows)
