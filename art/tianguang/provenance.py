"""Bind shipped pixels to their source license records and exact derived bytes."""
import hashlib
import json
import sys
from pathlib import Path

scratch,reserve=map(Path,sys.argv[1:3])
public=Path(__file__).resolve().parents[2]/"art/tianguang/runtime"
def digest(f):
    return hashlib.sha256(f.read_bytes()).hexdigest()
sources=[]
for rel in json.loads((scratch/"sources.json").read_text(encoding="utf8")):
    src=reserve/rel
    meta=next(p/"_asset.json" for p in src.parents if (p/"_asset.json").is_file())
    row=json.loads(meta.read_text(encoding="utf-8-sig"))
    assert row["license"]=="CC0-1.0" and (reserve/row["license_snapshot"]).is_file()
    sources.append(dict(asset=row["id"],file=src.name,sourceUrl=row["source_url"],license=row["license"],sha256=digest(src)))
files=[dict(path=f.relative_to(public).as_posix(),bytes=f.stat().st_size,sha256=digest(f))
       for f in sorted(public.rglob("*")) if f.is_file() and f.parent!=public]
data={"producer":"Nine-cloud R2-A+ / Blender Cycles OptiX, digital matte painting", "kind":"interactive scene plates",
      "characterBase":{"asset":"MakeHuman hm08 head extracted from MPFB2 base.obj","license":"CC0-1.0",
      "sourceUrl":"https://github.com/makehumancommunity/mpfb2/blob/d9648f3257a0b9712281d466245f30d656250154/src/mpfb/data/3dobjs/base.obj",
      "sourceSha256":"8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c",
      "derivedSha256":digest(Path(__file__).with_name("cenjiu-head.json.gz"))},
      "sources":sources,"files":files,"soundCredits":"sound/sources.json",
      "aigc":True,"generatedArt":{"method":"OpenAI image generation, original actor-free matte and character illustration","sourceFiles":["revival/river.webp","revival/lookout.webp","revival/road.webp","revival/cenjiu.webp"],"derivedSuffix":".paint.webp","compositor":"revival/paint.py"},"note":"The separately reviewed X1(b) comparison is kept outside the player bundle."}
(Path(__file__).parent/"manifest.json").write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf8",newline="\n")
