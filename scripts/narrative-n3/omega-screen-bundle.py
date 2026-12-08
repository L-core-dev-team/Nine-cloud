"""Build or verify a portable private screen archive using the Python standard library."""
import argparse
import hashlib
import json
from collections import Counter
from decimal import Decimal
from pathlib import Path
from zipfile import ZipFile, ZIP_DEFLATED


def sha(data):
    return hashlib.sha256(data).hexdigest()


def require(value, message):
    if not value:
        raise ValueError(message)


def verify(read, names, expected):
    data = read("manifest.json")
    require(sha(data) == expected, "manifest digest")
    manifest = json.loads(data)
    referenced = {"manifest.json", "terms.json"}
    terms_bytes = read("terms.json")
    require(sha(terms_bytes) == manifest["termsSha256"], "terms digest")
    terms = json.loads(terms_bytes, parse_float=Decimal)
    cells = manifest["cells"]
    scenes = {"quiet", "refusal", "material", "time", "revisit", "knowledge"}
    arms = {"N3-H", "Omega"}
    models = set(terms["models"])
    actual = Counter((c["scene"], c["model"], c["arm"]) for c in cells)
    require(actual == Counter((s, m, a) for s in scenes for m in models for a in arms), "matrix")
    require(len(cells) == 24 and [c["order"] for c in cells] == list(range(1, 25)), "schedule")
    require(all((a["scene"], a["model"]) == (b["scene"], b["model"])
                for a, b in zip(cells[::2], cells[1::2])), "contiguous pairs")
    reserve = Decimal(0)
    for c in cells:
        raw = read(c["file"])
        referenced.add(c["file"])
        require(len(raw) == c["bytes"] and sha(raw) == c["wireSha256"], "wire identity")
        wire = json.loads(raw)
        require(wire["model"] == c["model"] and c["inputReserve"] == 8192 and
                c["maxOutputTokens"] == wire.get("max_tokens", wire.get("max_output_tokens")) == 2048, "model limits")
        m = terms["models"][c["model"]]
        if "service_tier" in wire:
            require(wire["service_tier"] == "default" and wire["reasoning"]["effort"] == "none"
                    and "temperature" not in wire, "Responses parameters")
        else:
            require(wire["thinking"]["type"] == "disabled" and wire["temperature"] == 0.8, "Chat parameters")
        cost = ((8192 * m["reservedInputPerMillion"] + 2048 * m["outputPerMillion"])
                * m.get("regionalFactor", 1) / 1000000)
        require(cost == m["perCell"] and cost * 12 == m["reserve"], "reservation")
        reserve += cost
    require(reserve == terms["totalConditionalReserve"] <= terms["proposedDispatchCap"], "total")
    briefs, traces = {}, {}
    for b in manifest["bindings"]:
        if "arm" in b:
            file = b["briefFile"]
            raw = read(file)
            require(sha(raw) == b["briefSha256"], "brief identity")
            brief = json.loads(raw)
            require(isinstance(brief["feedback"], list) and isinstance(brief["anchors"], list), "delivery inputs")
            briefs[b["scene"], b["arm"]] = brief["binding"]["receiptId"]
        else:
            file = b["scene"] + "-authority.json"
            require(sha(read(file)) == b["traceSha256"], "trace identity")
            traces[b["scene"]] = b["receiptDigest"]
        referenced.add(file)
    require(set(traces) == scenes and briefs == {(s, a): traces[s] for s in scenes for a in arms}, "receipt binding")
    require(len(names) == len(referenced) and set(names) == referenced, "unexpected archive members")
    return manifest


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("archive", type=Path)
    parser.add_argument("manifest_sha")
    parser.add_argument("--from-directory", type=Path)
    args = parser.parse_args()
    if args.from_directory:
        files = list(args.from_directory.iterdir())
        verify(lambda n: (args.from_directory / n).read_bytes(), [p.name for p in files], args.manifest_sha)
        with ZipFile(args.archive, "x", compression=ZIP_DEFLATED) as archive:
            for p in sorted(files):
                archive.write(p, p.name)
    with ZipFile(args.archive) as archive:
        verify(archive.read, archive.namelist(), args.manifest_sha)
    print(json.dumps({"manifestSha256": args.manifest_sha, "archiveSha256": sha(args.archive.read_bytes()),
                      "cells": 24, "pairs": 12, "traces": 6, "deliveryBriefs": 12, "conditionalUSD": "0.0995328"}))
