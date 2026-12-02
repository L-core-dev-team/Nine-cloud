"""Build the two OFL web subsets from local copies of the original font files."""
import argparse
from pathlib import Path
from fontTools import subset
from fontTools.ttLib import TTFont

args = argparse.ArgumentParser()
args.add_argument("inscription", type=Path, help="ZhiMangXing-Regular.ttf")
args.add_argument("passage", type=Path, help="LXGWWenKai-Regular.ttf")
options = args.parse_args()
target = Path(__file__).resolve().parents[2] / "art/tianguang/atelier"
characters = "".join((target / name).read_text(encoding="utf8") for name in ("study.js", "index.html", "study.css"))
characters += "折桂坪落石堵渡礁石小径作业位落笔返舟回望"
for original, name in [(options.inscription, "Inscription"), (options.passage, "Passage")]:
    font = TTFont(original)
    settings = subset.Options()
    settings.flavor = "woff2"
    selected = subset.Subsetter(options=settings)
    selected.populate(text=characters)
    selected.subset(font)
    for entry in font['name'].names:
        if entry.nameID in (1, 3, 4, 6, 16):
            entry.string = ('Jiuxiao' + name).encode(entry.getEncoding())
    font.flavor = "woff2"
    font.save(target / (name + ".woff2"))
