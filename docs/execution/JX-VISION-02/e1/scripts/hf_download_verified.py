#!/usr/bin/env python3
"""HF 单文件下载器（E1.2 审查修订版）：固定 revision + 匿名 + 严格 SHA-256。

对应审查要求：
  * `--revision` 支持固定 commit；`--strict` 时必须是 40 位 commit，禁止 main/master；
  * `--strict` 必须提供 `--sha256`，且该哈希必须与 HF API 返回的 LFS SHA-256 一致；
  * 未提供预期哈希时绝不标记“完整性通过”；
  * 始终 `token=False` 并禁用隐式 token，公开模型匿名下载不携带私人令牌；
  * 成功/失败都写收据，收据名带唯一 run_id，不覆盖历史。

依赖：pip install huggingface_hub
用法：
  python hf_download_verified.py --repo black-forest-labs/FLUX.2-klein-4B \
    --file flux-2-klein-4b.safetensors --revision <40-hex> \
    --sha256 <64-hex> --dest <MODEL_DIR> --strict
"""
from __future__ import annotations

import argparse
import hashlib
import json
import os
import re
import time
import uuid
from pathlib import Path

# 必须在导入 huggingface_hub 前禁用隐式 token。
os.environ["HF_HUB_DISABLE_IMPLICIT_TOKEN"] = "1"
for _k in ("HF_TOKEN", "HUGGING_FACE_HUB_TOKEN", "HUGGINGFACEHUB_API_TOKEN"):
    os.environ.pop(_k, None)

from huggingface_hub import HfApi, hf_hub_download  # noqa: E402

SHA_RE = re.compile(r"^[0-9a-f]{64}$")
REV_RE = re.compile(r"^[0-9a-f]{40}$")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda: fh.read(1 << 24), b""):
            h.update(block)
    return h.hexdigest()


def upstream_sha(repo: str, file: str, revision: str) -> tuple[str, int]:
    info = HfApi().model_info(repo, revision=revision, files_metadata=True, token=False)
    for sib in info.siblings or []:
        if sib.rfilename == file:
            lfs = getattr(sib, "lfs", None)
            sha = (lfs.get("sha256") if isinstance(lfs, dict) else None) or getattr(sib, "sha256", None)
            size = (lfs.get("size") if isinstance(lfs, dict) else None) or getattr(sib, "size", None)
            return str(sha or "").lower(), int(size or 0)
    raise RuntimeError(f"HF API 在 revision {revision} 中找不到 {file}")


def write_receipt(path: Path, receipt: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(receipt, indent=2, ensure_ascii=False), encoding="utf-8")


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--file", required=True)
    ap.add_argument("--dest", required=True)
    ap.add_argument("--revision", default="main")
    ap.add_argument("--sha256", default=None)
    ap.add_argument("--bytes", type=int, default=None)
    ap.add_argument("--strict", action="store_true")
    args = ap.parse_args()

    run_id = time.strftime("%Y%m%dT%H%M%S") + "-" + uuid.uuid4().hex[:8]
    dest_dir = Path(args.dest)
    receipt_path = dest_dir / "receipts" / f"{Path(args.file).name}.{run_id}.json"
    receipt = {
        "run_id": run_id, "repo": args.repo, "file": args.file,
        "revision": args.revision, "dest": str(dest_dir / Path(args.file).name),
        "strict": args.strict, "anonymous": True, "ok": False,
    }
    try:
        if args.strict:
            if not REV_RE.match(args.revision):
                raise RuntimeError("strict 模式 --revision 必须是 40 位 commit SHA，不能使用 main/master")
            if not args.sha256:
                raise RuntimeError("strict 模式必须提供可信上游 --sha256；无哈希不得标记完整性通过")
            if not SHA_RE.match(args.sha256.lower()):
                raise RuntimeError("--sha256 必须是 64 位十六进制")
        up_sha, up_size = upstream_sha(args.repo, args.file, args.revision)
        receipt.update({"upstream_sha256": up_sha, "upstream_bytes": up_size})
        if not up_sha or not up_size:
            raise RuntimeError("HF 上游未提供 LFS SHA256/字节数，无法做可信校验")
        if args.bytes is not None and args.bytes != up_size:
            raise RuntimeError(f"--bytes 与上游不符: {args.bytes} != {up_size}")
        if args.strict and args.sha256.lower() != up_sha:
            raise RuntimeError("--sha256 与 HF 上游 LFS SHA256 不一致")
        expected = (args.sha256 or up_sha).lower()

        dest_dir.mkdir(parents=True, exist_ok=True)
        t0 = time.time()
        path = Path(hf_hub_download(
            repo_id=args.repo, filename=args.file, revision=args.revision,
            local_dir=str(dest_dir), token=False,
        ))
        size = path.stat().st_size
        digest = sha256_file(path)
        receipt.update({
            "path": str(path), "seconds": round(time.time() - t0, 1),
            "bytes": size, "sha256": digest,
            "size_match": size == up_size, "hash_match": digest == expected,
        })
        receipt["ok"] = bool(receipt["size_match"] and receipt["hash_match"] and args.sha256)
        write_receipt(receipt_path, receipt)
        print(json.dumps(receipt, ensure_ascii=False))
        return 0 if receipt["ok"] else 2
    except Exception as exc:
        receipt["error"] = f"{type(exc).__name__}: {exc}"
        write_receipt(receipt_path, receipt)
        print(json.dumps(receipt, ensure_ascii=False))
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
