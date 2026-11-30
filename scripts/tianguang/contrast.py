"""Compare real browser text runs with their composited black/white background bounds."""
import json
import re
import sys
from pathlib import Path
from PIL import Image

root=Path(sys.argv[1])
def luminance(rgb):
    channels=[c/255 for c in rgb]
    linear=[v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4 for v in channels]
    return sum(x*y for x,y in zip(linear,[.2126,.7152,.0722]))

rows=[]
for width in [390,834,1600]:
    boxes=json.loads((root/f"contrast-{width}.json").read_text(encoding="utf8"))
    for tone in ["black","white"]:
        image=Image.open(root/f"contrast-{width}-{tone}.png").convert("RGB")
        for box in boxes:
            bg=image.getpixel((int(box["x"]),int(box["y"])))
            color=[float(s) for s in re.findall(r"[\d.]+",box["color"])]
            alpha=box["opacity"]*(color[3] if len(color)>3 else 1)
            text=[alpha*c+(1-alpha)*b for c,b in zip(color,bg)]
            a,b=sorted([luminance(text),luminance(bg)])
            rows.append(dict(width=width,background=tone,label=box["label"],ratio=round((b+.05)/(a+.05),3),minimum=box["minimum"]))
(root/"contrast.json").write_text(json.dumps(rows,ensure_ascii=False,indent=1)+"\n",encoding="utf8",newline="\n")
fail=[r for r in rows if r["ratio"]<r["minimum"]]
print(len(rows),"samples;",len(fail),"failures;",sorted(rows,key=lambda r:r["ratio"])[:4])
if fail: raise SystemExit(1)
