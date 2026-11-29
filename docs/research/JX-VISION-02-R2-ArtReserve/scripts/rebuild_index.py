#!/usr/bin/env python3
"""Rebuild a public asset index from per-asset _asset.json records.

Usage:
    JX_ART_RESERVE=/path/to/R2-ArtReserve-v1 python3 rebuild_index.py
"""
import csv
import json
import os
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(os.environ.get("JX_ART_RESERVE", ""))
if not ROOT or not ROOT.exists():
    raise SystemExit("set JX_ART_RESERVE to the local reserve root")

OUT = ROOT / "00_INDEX"
NOW = datetime.now(ZoneInfo("Asia/Shanghai")).isoformat(timespec="seconds")


def kind_of(asset_id):
    if asset_id.startswith(("ph-tex", "acg-")):
        return "texture"
    if asset_id.startswith("ph-hdri"):
        return "hdri"
    if asset_id.startswith(("ph-model", "oga-model")):
        return "model"
    if asset_id.startswith("oga-"):
        return "audio"
    if asset_id.startswith("font-"):
        return "font"
    if asset_id.startswith("ref-"):
        return "reference"
    return "other"


def main():
    records = []
    for path in sorted(ROOT.rglob("_asset.json")):
        rec = json.loads(path.read_text(encoding="utf-8"))
        rec["assetKind"] = kind_of(rec["id"])
        rec["primaryFile"] = next((f["path"] for f in rec.get("files", [])), "")
        rec["primarySha256"] = next((f.get("sha256", "") for f in rec.get("files", [])), "")
        records.append(rec)

    records.sort(key=lambda r: (r["assetKind"], r.get("category", ""), r["id"]))
    manifest = {
        "schema": "jx-art-reserve/1.0",
        "project": "九霄 / JX-VISION-02 R2 艺术资产储备",
        "created_at": NOW,
        "asset_count": len(records),
        "records": records,
    }
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "asset-index.json").write_text(json.dumps(manifest, ensure_ascii=False, indent=2), encoding="utf-8")

    cols = ["id", "title", "assetKind", "category", "source", "license", "attribution_required",
            "attribution_text", "resolution", "quality", "recommended_use", "primaryFile",
            "primarySha256", "source_url"]
    with (OUT / "asset-index.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.DictWriter(f, fieldnames=cols, extrasaction="ignore")
        w.writeheader()
        for r in records:
            w.writerow({k: r.get(k) for k in cols})

    with (OUT / "license-ledger.csv").open("w", newline="", encoding="utf-8-sig") as f:
        w = csv.writer(f)
        w.writerow(["id", "title", "source", "license", "license_url", "attribution_required",
                    "attribution_text", "commercial_use", "derivatives", "share_alike"])
        for r in records:
            w.writerow([r["id"], r["title"], r["source"], r["license"], r["license_url"],
                        r["attribution_required"], r.get("attribution_text", ""),
                        r.get("commercial_use", ""), r.get("derivatives", ""), r.get("share_alike", False)])
    print(f"records={len(records)} out={OUT}")


if __name__ == "__main__":
    main()
