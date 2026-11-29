#!/usr/bin/env python3
"""sam-segment.py — MobileSAM 点提示分割 CLI（GPU）。

用法：
  python sam-segment.py --repo <MobileSAM 仓库> --ckpt <mobile_sam.pt> \
    --image <输入图> --point 420,500 --out-dir <输出目录>

输出：mask PNG、overlay PNG、receipt JSON（含 score/area/seconds）。
"""
from __future__ import annotations

import argparse
import json
import sys
import time
from pathlib import Path

import numpy as np
from PIL import Image


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--repo", required=True)
    ap.add_argument("--ckpt", required=True)
    ap.add_argument("--image", required=True)
    ap.add_argument("--point", required=True, help="x,y（图像像素坐标）")
    ap.add_argument("--out-dir", required=True)
    ap.add_argument("--device", default="cuda")
    args = ap.parse_args()

    sys.path.insert(0, args.repo)
    from mobile_sam import SamPredictor, sam_model_registry

    x, y = [int(v.strip()) for v in args.point.split(",", 1)]
    out = Path(args.out_dir)
    out.mkdir(parents=True, exist_ok=True)
    image = Image.open(args.image).convert("RGB")
    arr = np.array(image)

    t0 = time.time()
    sam = sam_model_registry["vit_t"](checkpoint=args.ckpt)
    sam.to(args.device)
    sam.eval()
    predictor = SamPredictor(sam)
    predictor.set_image(arr)
    masks, scores, _ = predictor.predict(
        point_coords=np.array([[x, y]]),
        point_labels=np.array([1]),
        multimask_output=True,
    )
    best = int(np.argmax(scores))
    mask = masks[best]
    overlay = arr.copy()
    overlay[mask] = (overlay[mask] * 0.35 + np.array([220, 40, 40]) * 0.65).astype("uint8")

    stem = Path(args.image).stem
    mask_path = out / f"{stem}_mask.png"
    overlay_path = out / f"{stem}_overlay.png"
    Image.fromarray((mask * 255).astype("uint8")).save(mask_path)
    Image.fromarray(overlay).save(overlay_path)
    receipt = {
        "ok": True,
        "image": str(Path(args.image).resolve()),
        "point": [x, y],
        "score": float(scores[best]),
        "area": int(mask.sum()),
        "seconds": round(time.time() - t0, 2),
        "mask": str(mask_path.resolve()),
        "overlay": str(overlay_path.resolve()),
    }
    (out / f"{stem}.sam-receipt.json").write_text(
        json.dumps(receipt, indent=2, ensure_ascii=False), encoding="utf-8"
    )
    print(json.dumps(receipt, ensure_ascii=False))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
