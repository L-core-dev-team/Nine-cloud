"""Bind shipped pixels to their source license records and exact derived bytes."""
import hashlib
import json
import sys
from pathlib import Path

scratch,reserve=map(Path,sys.argv[1:3])
public=Path(__file__).resolve().parents[2]/"apps/web/public/tianguang"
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
data={"producer":"Nine-cloud R2 / Blender Cycles OptiX", "kind":"interactive scene plates",
      "sources":sources,"files":files,"soundCredits":"sound/sources.json",
      "aigc":False,"note":"The separately reviewed X1(b) comparison is kept outside the player bundle."}
(Path(__file__).parent/"manifest.json").write_text(json.dumps(data,ensure_ascii=False,indent=2)+"\n",encoding="utf8",newline="\n")
