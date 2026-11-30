#!/usr/bin/env python3
"""Structural integrity check for .safetensors files.

Checks declared length and validates the tensor index with the installed
safetensors package. Maps each file without reading tensor payloads.
"""
import json
import struct
import sys
from pathlib import Path

from safetensors import SafetensorError, safe_open


def inspect(path: Path) -> dict:
    size = path.stat().st_size
    with path.open("rb") as fh:
        head = fh.read(8)
        if len(head) < 8:
            return {"path": str(path), "error": "file shorter than 8 bytes", "file_size": size}
        (hlen,) = struct.unpack("<Q", head)
        if hlen <= 0 or hlen > min(size - 8, 100_000_000):
            return {"path": str(path), "error": f"bad header length {hlen}", "file_size": size}
        raw = fh.read(hlen)
    try:
        header = json.loads(raw)
    except Exception as exc:  # noqa: BLE001
        return {"path": str(path), "error": f"header not JSON: {exc}", "file_size": size}
    try:
        with safe_open(path, framework="numpy", device="cpu") as checkpoint:
            if not checkpoint.keys():
                return {"path": str(path), "error": "no tensors", "file_size": size}
    except (SafetensorError, OSError, ValueError, TypeError) as exc:
        return {"path": str(path), "error": str(exc), "file_size": size}
    meta = header.pop("__metadata__", None)
    max_end = 0
    tensors = 0
    dtypes = {}
    for name, info in header.items():
        try:
            end = info["data_offsets"][1]
        except Exception:  # noqa: BLE001
            return {"path": str(path), "error": f"tensor {name} has invalid data_offsets", "file_size": size}
        max_end = max(max_end, end)
        tensors += 1
        dtypes[info.get("dtype", "?")] = dtypes.get(info.get("dtype", "?"), 0) + 1
    declared = 8 + hlen + max_end
    return {
        "path": str(path),
        "file_size": size,
        "header_len": hlen,
        "declared_total": declared,
        "delta_bytes": size - declared,
        "complete": size == declared,
        "truncated_by": max(0, declared - size),
        "tensors": tensors,
        "dtypes": dtypes,
        "metadata_keys": sorted(meta.keys())[:8] if isinstance(meta, dict) else None,
    }


def main(argv: list[str]) -> int:
    roots = [Path(a) for a in argv[1:]] or [Path(".")]
    targets: list[Path] = []
    for root in roots:
        if root.is_file():
            targets.append(root)
        else:
            targets.extend(sorted(root.rglob("*.safetensors")))
    if not targets:
        print("FAIL 没有找到任何 .safetensors 文件（空跑不算通过）")
        return 1
    results = [inspect(p) for p in targets]
    print(json.dumps(results, indent=2, ensure_ascii=False))
    bad = [r for r in results if r.get("error") or not r.get("complete")]
    if bad:
        print(f"FAIL {len(bad)}/{len(results)} 个文件不完整或头部损坏: "
              + ", ".join(str(Path(r['path']).name) for r in bad[:8]))
        return 1
    print(f"PASS {len(results)} 个 safetensors 结构完整（声明长度与文件字节数一致）")
    return 0


if __name__ == "__main__":
    raise SystemExit(main(sys.argv))
