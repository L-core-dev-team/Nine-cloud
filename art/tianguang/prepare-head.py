"""Extract a small printable head from the pinned CC0 MakeHuman hm08 base mesh."""
import gzip
import hashlib
import json
import sys
from pathlib import Path

source = Path(sys.argv[1]).read_bytes()
expected = "8e761e6624b8f54536409135d1636da63b32486a90d4897f84e121d144f6fb4c"
if hashlib.sha256(source).hexdigest() != expected:
    raise ValueError("Expected the CC0 hm08 mesh from the recorded MPFB revision")
vertices, faces, indices = [], [], {}
group = None
for line in source.decode().splitlines():
    fields = line.split()
    if not fields:
        continue
    if fields[0] == "v":
        vertices.append(list(map(float, fields[1:4])))
    elif fields[0] == "g":
        group = fields[1]
    elif fields[0] == "f" and group == "body":
        ring = [int(corner.split("/")[0])-1 for corner in fields[1:]]
        if any(vertices[i][1] < 5.52 or (vertices[i][1] < 6.17 and abs(vertices[i][0]) > .57) for i in ring):
            continue
        for i in ring:
            indices.setdefault(i, len(indices))
        faces.append([indices[i] for i in ring])
data = {"vertices": [vertices[i] for i in indices], "faces": faces}
dest = Path(__file__).with_name("cenjiu-head.json.gz")
dest.write_bytes(gzip.compress(json.dumps(data, separators=(",", ":")).encode(), mtime=0))
print(dest.name, len(indices), "vertices", len(faces), "faces")
