#!/usr/bin/env python3
"""ModelScope 单文件下载器：固定 revision + 上游 SHA-256 + 失败收据。

设计对应 E1.2 审查要求：
  * `--revision` 必须是 40 位 commit，不能用可变的 master/main；
  * `--strict` 必须提供 `--sha256`，且该哈希必须与 ModelScope API 返回的上游
    Sha256 完全一致；缺哈希或哈希不符时不得标记完整性通过；
  * 全程匿名，不读取任何 token / cookie / netrc；
  * 失败也写收据，收据名带唯一 run_id，绝不覆盖历史。

用法：
  python ms_download_verified.py --repo Comfy-Org/flux2-klein-4B \
    --file split_files/text_encoders/qwen_3_4b.safetensors \
    --revision <40-hex-commit> \
    --sha256 <64-hex-upstream-sha256> \
    --out-dir <MODEL_DIR> --strict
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
from urllib.parse import quote

import requests

API = "https://modelscope.cn/api/v1/models"
SHA_RE = re.compile(r"^[0-9a-f]{64}$")
REV_RE = re.compile(r"^[0-9a-f]{40}$")


def sha256_file(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as fh:
        for block in iter(lambda: fh.read(1 << 24), b""):
            h.update(block)
    return h.hexdigest()


def upstream_meta(repo: str, file: str, revision: str) -> dict:
    """只查询目标文件所在目录，不做全树递归（避免目录环/重复请求）。"""
    url = f"{API}/{repo}/repo/files"
    parent = str(Path(file).parent)
    root = "" if parent in ("", ".") else parent.replace("\\", "/")
    last = None
    for attempt in range(3):
        try:
            r = requests.get(url, params={"Revision": revision, "Root": root}, timeout=60)
            r.raise_for_status()
            payload = r.json()
            if payload.get("Code") != 200:
                raise RuntimeError(f"ModelScope API 错误: {payload}")
            for item in payload["Data"].get("Files", []):
                if item.get("Path", "") == file:
                    return item
            raise RuntimeError(f"在 revision {revision} 的 {root or '/'} 中找不到 {file}")
        except Exception as exc:  # network/SSL 偶发，重试后仍失败才抛出
            last = exc
            time.sleep(2 * (attempt + 1))
    raise RuntimeError(f"查询上游元数据失败: {last}")


def write_receipt(path: Path, receipt: dict) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(receipt, indent=2, ensure_ascii=False), encoding="utf-8")


def download(url: str, dest: Path, expected_bytes: int, timeout: tuple[int, int] = (20, 120)) -> None:
    part = dest.with_suffix(dest.suffix + ".part")
    existing = part.stat().st_size if part.exists() else 0
    headers = {"Range": f"bytes={existing}-"}  # 即使 existing=0 也用 Range，强制走 CDN 206，避免大文件整段 GET 卡住
    print(f"[dl] start {dest.name} existing={existing}", flush=True)
    with requests.get(url, headers=headers, stream=True, timeout=timeout, allow_redirects=True) as r:
        print(f"[dl] HTTP {r.status_code} content-length={r.headers.get('content-length')}", flush=True)
        if r.status_code == 416 and existing == expected_bytes:
            return
        if r.status_code not in (200, 206):
            raise RuntimeError(f"HTTP {r.status_code}: {r.text[:300]}")
        mode = "ab" if r.status_code == 206 and existing else "wb"
        written = 0
        with part.open(mode) as fh:
            for chunk in r.iter_content(1 << 20):
                if chunk:
                    fh.write(chunk)
                    written += len(chunk)
                    if written % (100 << 20) < (1 << 20):
                        print(f"[dl] {written // (1 << 20)} MiB", flush=True)
    if part.stat().st_size != expected_bytes:
        raise RuntimeError(f"字节数不符: got {part.stat().st_size}, expected {expected_bytes}")
    os.replace(part, dest)


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--file", required=True)
    ap.add_argument("--revision", required=True)
    ap.add_argument("--sha256", default=None)
    ap.add_argument("--bytes", type=int, default=None)
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--strict", action="store_true")
    args = ap.parse_args()

    run_id = time.strftime("%Y%m%dT%H%M%S") + "-" + uuid.uuid4().hex[:8]
    dest = Path(args.out_dir) / Path(args.file).name
    receipt_path = Path(args.out_dir) / "receipts" / f"{dest.stem}.{run_id}.json"
    receipt = {
        "run_id": run_id, "repo": args.repo, "file": args.file,
        "revision": args.revision, "dest": str(dest), "strict": args.strict,
        "anonymous": True, "ok": False,
    }

    try:
        if not REV_RE.match(args.revision):
            raise RuntimeError("--revision 必须是 40 位 commit SHA，不能使用 master/main")
        meta = upstream_meta(args.repo, args.file, args.revision)
        up_sha = (meta.get("Sha256") or "").lower()
        up_size = int(meta.get("Size") or 0)
        receipt.update({"upstream_sha256": up_sha, "upstream_bytes": up_size})
        if up_size <= 0 or not SHA_RE.match(up_sha):
            raise RuntimeError("上游未提供有效 SHA256/字节数，拒绝下载")
        if args.bytes is not None and args.bytes != up_size:
            raise RuntimeError(f"--bytes 与上游不符: {args.bytes} != {up_size}")
        if args.strict:
            if not args.sha256:
                raise RuntimeError("strict 模式必须提供可信上游 --sha256")
            if args.sha256.lower() != up_sha:
                raise RuntimeError("--sha256 与上游 API 返回的 Sha256 不一致")
        expected_sha = (args.sha256 or up_sha).lower()

        dest.parent.mkdir(parents=True, exist_ok=True)
        if dest.exists() and dest.stat().st_size == up_size:
            digest = sha256_file(dest)
            receipt.update({"reused": True, "sha256": digest, "bytes": dest.stat().st_size})
            receipt["hash_match"] = digest == expected_sha
            receipt["ok"] = bool(receipt["hash_match"]) and (not args.strict or args.sha256 is not None)
            write_receipt(receipt_path, receipt)
            print(json.dumps(receipt, ensure_ascii=False))
            return 0 if receipt["ok"] else 2

        url = f"{API}/{args.repo}/repo?Revision={args.revision}&FilePath={quote(args.file)}"
        t0 = time.time()
        download(url, dest, up_size)
        digest = sha256_file(dest)
        receipt.update({
            "seconds": round(time.time() - t0, 1), "bytes": dest.stat().st_size,
            "sha256": digest, "hash_match": digest == expected_sha,
            "size_match": dest.stat().st_size == up_size,
        })
        receipt["ok"] = bool(receipt["hash_match"] and receipt["size_match"])
        if args.strict and not args.sha256:
            receipt["ok"] = False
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
