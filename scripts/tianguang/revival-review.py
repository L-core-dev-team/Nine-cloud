"""Assemble review sheets from actual Playwright captures. Full frames retain all UI."""
import argparse
import json
from pathlib import Path

from PIL import Image, ImageChops, ImageDraw, ImageFont, ImageStat

parser = argparse.ArgumentParser()
parser.add_argument("matrix", type=Path)
parser.add_argument("media", type=Path)
parser.add_argument("output", type=Path)
args = parser.parse_args()
src, media, output = args.matrix, args.media, args.output
output.mkdir(parents=True, exist_ok=True)
styles = ["classic", "atlas", "scroll"]
names = ["原版", "天光", "手卷"]
fonts = [Path("C:/Windows/Fonts/msyh.ttc"), Path("/usr/share/fonts/opentype/noto/NotoSansCJK-Regular.ttc")]
font_path = next((str(p) for p in fonts if p.is_file()), None)

def font(size):
    return ImageFont.truetype(font_path, size) if font_path else ImageFont.load_default(size=size)

def sheet(name, title, headers, rows, tile_size, scene_only=False):
    w,h = tile_size
    gap, left, top = 10, 125, 88
    canvas = Image.new("RGB", (left+(w+gap)*len(headers), top+(h+gap)*len(rows)), "#161d20")
    draw = ImageDraw.Draw(canvas)
    draw.text((20,10), title, font=font(26), fill="#f3ebda")
    for col, header in enumerate(headers):
        draw.text((left+col*(w+gap),52),header,font=font(21),fill="#dab576")
    for row,(label,paths) in enumerate(rows):
        y=top+row*(h+gap)
        draw.text((15,y+6),label,font=font(17),fill="#f3ebda",spacing=7)
        for col,path in enumerate(paths):
            with Image.open(path) as im:
                frame=im.convert("RGB")
            if scene_only:
                frame=frame.crop((0,40,1600,612))
            frame.thumbnail((w,h),Image.Resampling.LANCZOS)
            canvas.paste(frame,(left+col*(w+gap)+(w-frame.width)//2,y+(h-frame.height)//2))
    canvas.save(output/name,quality=88,optimize=True,subsampling=0)

def scene_files(label,width=1600):
    return [src/s/(label+"-"+str(width)+".png") for s in styles]

keyframes=[("芦花渡","arrival"),("与岑九谈","talk"),("望气台","overlook"),("折桂坪","ridge"),("卷宗","reading")]
sheet("three-directions.jpg","同一回合、同一机位 · 完整游戏画面",names,
      [(name,scene_files(label)) for name,label in keyframes],(480,270))
cameras=[("远望","wide"),("平视","approach"),("近景","interaction"),("细察","detail")]
places=[("渡","ferry"),("台","platform"),("坪","settlement")]
sheet("twelve-cameras.jpg","三地十二镜 · 桌面实拍上部取景",names,
      [(place+" · "+name,scene_files(prefix+"-"+camera)) for place,prefix in places for name,camera in cameras],(440,158),True)
sheet("three-sizes.jpg","与岑九谈 · 三种浏览器视口",names,
      [(str(w)+" px",scene_files("talk",w)) for w in [390,834,1600]],(440,530))
data=json.loads((src/"same-state.json").read_text(encoding="utf8"))
for checkpoint in data["checkpoints"]:
    group=[r for r in data["record"] if r["label"]==checkpoint["label"]]
    assert len(group)==9 and len({(r["art"],r["width"]) for r in group})==9
    assert {r["stateSha256"] for r in group}=={checkpoint["stateSha256"]}
    for r in group:
        assert (src/r["art"]/(r["label"]+"-"+str(r["width"])+".png")).is_file()
base=src/"baseline"
with Image.open(base/"b20b-stage.png") as old, Image.open(base/"classic-stage.png") as retained:
    assert old.size==retained.size
    diff=ImageChops.difference(old.convert("RGB"),retained.convert("RGB"))
    baseline={"size":old.size,"pixelIdentical":diff.getbbox() is None,"meanAbsoluteRGB":ImageStat.Stat(diff).mean}
ratios={}
for s in styles:
    records=json.loads((src/s/"contrast.json").read_text(encoding="utf8"))
    ratios[s]={"samples":len(records),"failed":sum(r["ratio"]<r["minimum"] for r in records),"minimum":min(r["ratio"] for r in records)}
summary={"comparisons":len(data["record"]),"checkpoints":data["checkpoints"],"baselineStage":baseline,
    "contrastAtLookout":ratios,"desktopContextLossMs":json.loads((src/"desktop-context-loss.json").read_text()),
    "quoteLanding":json.loads((src/"quote-landing.json").read_text())}
if (media/"daylight/daylight.json").exists():
    lighting=json.loads((media/"daylight/daylight.json").read_text())
    assert len(lighting)==3
    sheet("daylight.jpg","望气台 · 同一存档与固定远望机位",names,
          [(r["clock"],[media/"daylight"/(r["label"]+"-"+s+".png") for s in styles]) for r in lighting],(480,172),True)
    summary["daylight"]=lighting
(output/"review.json").write_text(json.dumps(summary,ensure_ascii=False,indent=2)+"\n",encoding="utf8",newline="\n")
