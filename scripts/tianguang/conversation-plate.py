"""Remove the archived repaint's ambiguous distant figure, birds and duplicated pole reflections.
Sample open water alongside each patch at the same height, keeping the boatman's hand and pole.
"""
from pathlib import Path
from hashlib import sha256
import json
from PIL import Image, ImageDraw, ImageFilter
root = Path(__file__).resolve().parents[2] / "art/tianguang"
source = Image.open(root/"runtime/fidelity/cenjiu-dawn.webp").convert("RGB")
w,h = source.size
image = source.copy()
def water_patch(box, sample):
    x0,y0,x1,y1 = (round(n*s) for n,s in zip(box,[w,h,w,h]))
    sx0,sx1 = (round(n*w) for n in sample)
    patch = source.crop((sx0,y0,sx1,y1)).resize((x1-x0,y1-y0))
    mask = Image.new("L",image.size)
    ImageDraw.Draw(mask).rounded_rectangle((x0+4,y0+4,x1-4,y1-4),radius=12,fill=255)
    layer=image.copy()
    layer.paste(patch,(x0,y0))
    image.paste(layer,mask=mask.filter(ImageFilter.GaussianBlur(4)))
water_patch((.596,.442,.764,.704),(.767,.792))
water_patch((.392,.568,.469,.68),(.325,.39))
path=root/"runtime/fidelity/conversation.webp"
image.save(path,quality=94)
mfile=root/"manifest.json"
manifest=json.loads(mfile.read_text(encoding="utf-8"))
entry={"path":"fidelity/conversation.webp","bytes":path.stat().st_size,"sha256":sha256(path.read_bytes()).hexdigest()}
manifest["files"]=[f for f in manifest["files"] if f["path"]!=entry["path"]]+[entry]
mfile.write_text(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n",encoding="utf-8")
