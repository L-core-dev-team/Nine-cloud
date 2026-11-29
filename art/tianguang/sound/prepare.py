"""Cut the three CC0 stems from the R2 reserve. Usage: python prepare.py RESERVE_ROOT."""
import hashlib
import json
import math
from array import array
from pathlib import Path
import subprocess
import sys

root = Path(sys.argv[1])
out = Path(__file__).resolve().parents[3] / "apps/web/public/tianguang/sound"
out.mkdir(parents=True, exist_ok=True)
sources = [
    ("river", "water/sea-and-river-wave-sounds", "VistulaShort_0.mp3", 13, 18),
    ("wind", "wind/wind", "wind/Wind2.ogg", 0, 12),
    ("leaves", "vegetation/20-rustles-dry-leaves", "rustle/rustle05.flac", 0, 3),
]
manifest = []
rate = 24000
for name, pack, file, start, length in sources:
    folder = root / "04_Audio" / pack
    source = folder / file
    info = json.loads((folder / "_asset.json").read_text(encoding="utf-8-sig"))
    source_sha = hashlib.sha256(source.read_bytes()).hexdigest()
    assert info["license"] == "CC0-1.0" and any(f["sha256"] == source_sha for f in info["files"])
    decoded = subprocess.check_output(["ffmpeg", "-v", "error", "-ss", str(start), "-i", str(source),
        "-t", str(length), "-af", "highpass=f=65,lowpass=f=6800", "-ac", "1", "-ar", str(rate), "-f", "f32le", "-"])
    samples = array("f", decoded)
    if name != "leaves":
        cross = min(rate, len(samples) // 5)
        for i in range(cross):
            t = (i + 0.5) / cross
            samples[-cross+i] = samples[-cross+i] * math.cos(t*math.pi/2) + samples[i] * math.sin(t*math.pi/2)
        del samples[:cross]
    rms = math.sqrt(sum(x*x for x in samples)/len(samples))
    gain = min(0.085/max(rms, 1e-8), 0.65/max(abs(x) for x in samples))
    pcm = array("f", (x*gain for x in samples))
    # Fixed codec settings and no inherited metadata. The loop beds crossfade in sample space.
    target = out / (name + ".mp3")
    subprocess.run(["ffmpeg","-v","error","-y","-f","f32le","-ar",str(rate),"-ac","1","-i","-",
        "-map_metadata","-1","-c:a","libmp3lame","-b:a","64k",str(target)],input=pcm.tobytes(),check=True)
    manifest.append(dict(assetId="r2-sound-"+name, kind="audio", source=info["source_url"],
        producer=info["author"], license=info["license"], sourceSha256=source_sha, file=target.name,
        seconds=round(len(samples)/rate,3), sha256=hashlib.sha256(target.read_bytes()).hexdigest(), aigc=False))
(out / "sources.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2)+"\n", encoding="utf-8", newline="\n")
