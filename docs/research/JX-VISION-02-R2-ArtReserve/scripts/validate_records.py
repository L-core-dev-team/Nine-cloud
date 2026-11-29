#!/usr/bin/env python3
"""Validate local reserve records before they enter an R2 manifest.

Usage:
    JX_ART_RESERVE=/path/to/R2-ArtReserve-v1 python3 validate_records.py [--hash]

Checks required fields, known license codes, snapshot/file existence, and optional SHA-256.
"""
import argparse
import hashlib
import json
import os
from pathlib import Path

ROOT = Path(os.environ.get("JX_ART_RESERVE", ""))
if not ROOT or not ROOT.exists():
    raise SystemExit("set JX_ART_RESERVE to the local reserve root")

REQUIRED = ["id", "title", "source", "source_url", "license", "license_url",
            "attribution_required", "commercial_use", "derivatives"]
LICENSES = {"CC0-1.0", "CC0", "CC-BY-3.0", "CC-BY-4.0", "CC-BY-SA-4.0",
            "OFL-1.1", "Public domain"}


def sha256(path):
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--hash", action="store_true", help="recompute SHA-256 for every file")
    args = parser.parse_args()

    errors = []
    ids = set()
    count = 0
    for record in sorted(ROOT.rglob("_asset.json")):
        count += 1
        try:
            rec = json.loads(record.read_text(encoding="utf-8"))
        except Exception as exc:  # noqa: BLE001
            errors.append(f"{record}: unreadable: {exc}")
            continue
        for field in REQUIRED:
            if field not in rec:
                errors.append(f"{rec.get('id', record)}: missing {field}")
        if rec.get("id") in ids:
            errors.append(f"{rec.get('id')}: duplicate id")
        ids.add(rec.get("id"))
        if rec.get("license") not in LICENSES:
            errors.append(f"{rec.get('id')}: unknown license {rec.get('license')}")
        if rec.get("license") == "CC-BY-3.0" and not rec.get("attribution_required"):
            errors.append(f"{rec.get('id')}: CC-BY must require attribution")
        snap = rec.get("license_snapshot")
        if not snap:
            errors.append(f"{rec.get('id')}: missing license_snapshot")
        elif not (ROOT / snap).exists():
            errors.append(f"{rec.get('id')}: snapshot missing {snap}")
        for f in rec.get("files", []):
            path = ROOT / f["path"]
            if not path.exists():
                errors.append(f"{rec.get('id')}: file missing {f['path']}")
            elif args.hash and sha256(path) != f.get("sha256"):
                errors.append(f"{rec.get('id')}: sha256 mismatch {f['path']}")

    print(f"records={count} errors={len(errors)}")
    for err in errors:
        print("ERR", err)
    raise SystemExit(1 if errors else 0)


if __name__ == "__main__":
    main()
