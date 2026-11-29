#!/usr/bin/env python3
"""qwen-run.py — Qwen-Image 2512 受控 T2I 运行器（ComfyUI 0.46 API）

节点对应官方 `image_qwen_Image_2512.json` 子图：
  UNETLoader(qwen_image_2512_fp8_e4m3fn) -> ModelSamplingAuraFlow(shift=3.1)
  CLIPLoader(qwen_2.5_vl_7b_fp8_scaled, qwen_image) -> CLIPTextEncode(pos/neg)
  EmptySD3LatentImage -> KSampler(steps=50, cfg=4, euler, simple)
  -> VAEDecode(qwen_image_vae) -> SaveImage

环境变量：
  JX_COMFY_URL_046       默认 http://127.0.0.1:8189
  JX_COMFY_RAW_OUT_046   ComfyUI --output-directory（必填）
"""
from __future__ import annotations

import argparse
import json
import os
import shutil
import subprocess
import sys
import threading
import time
import urllib.error
import urllib.request
import uuid
from pathlib import Path

COMFY = (os.environ.get("JX_COMFY_URL_046") or os.environ.get("JX_COMFY_URL")
         or "http://127.0.0.1:8189").rstrip("/")
RAW_OUT = os.environ.get("JX_COMFY_RAW_OUT_046") or os.environ.get("JX_COMFY_RAW_OUT", "")
UNET = os.environ.get("JX_QWEN_UNET", "qwen_image_2512_fp8_e4m3fn.safetensors")
CLIP = os.environ.get("JX_QWEN_CLIP", "qwen_2.5_vl_7b_fp8_scaled.safetensors")
VAE = os.environ.get("JX_QWEN_VAE", "qwen_image_vae.safetensors")


def gpu_used_mib() -> int | None:
    try:
        out = subprocess.run(
            ["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=5,
        )
        return int(out.stdout.strip().splitlines()[0]) if out.returncode == 0 else None
    except Exception:
        return None


def gpu_total_mib() -> int | None:
    try:
        out = subprocess.run(
            ["nvidia-smi", "--query-gpu=memory.total", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=5,
        )
        return int(out.stdout.strip().splitlines()[0]) if out.returncode == 0 else None
    except Exception:
        return None


class VramWatch(threading.Thread):
    def __init__(self, interval: float = 0.4):
        super().__init__(daemon=True)
        self.interval = interval
        self.peak = 0
        self._stop_event = threading.Event()

    def run(self) -> None:
        while not self._stop_event.is_set():
            used = gpu_used_mib()
            if used is not None:
                self.peak = max(self.peak, used)
            self._stop_event.wait(self.interval)

    def stop(self) -> None:
        self._stop_event.set()
        self.join(timeout=2.0)


def api(path: str, payload: dict | None = None, timeout: float = 30.0):
    data = json.dumps(payload).encode() if payload is not None else None
    req = urllib.request.Request(COMFY + path, data=data,
                                 headers={"Content-Type": "application/json"})
    try:
        with urllib.request.urlopen(req, timeout=timeout) as resp:
            return json.loads(resp.read().decode())
    except urllib.error.HTTPError as exc:
        body = ""
        try:
            body = exc.read().decode("utf-8", "replace")[:2000]
        except Exception:
            pass
        raise RuntimeError(f"HTTP {exc.code} {path}: {body}") from exc
    except urllib.error.URLError as exc:
        raise RuntimeError(f"无法连接 ComfyUI {COMFY}（{exc.reason}）") from exc


def queue_graph(graph: dict) -> str:
    res = api("/prompt", {"prompt": graph, "client_id": str(uuid.uuid4())})
    if res.get("node_errors"):
        raise RuntimeError("工作流节点错误: " + json.dumps(res["node_errors"], ensure_ascii=False)[:3000])
    if not res.get("prompt_id"):
        raise RuntimeError("服务端未返回 prompt_id: " + json.dumps(res, ensure_ascii=False)[:500])
    return res["prompt_id"]


def wait_for(prompt_id: str, timeout: float) -> dict:
    t0 = time.time()
    last = "unknown"
    while time.time() - t0 < timeout:
        hist = api(f"/history/{prompt_id}")
        if prompt_id in hist:
            entry = hist[prompt_id]
            status = entry.get("status", {})
            last = status.get("status_str", last)
            if last == "error":
                raise RuntimeError("ComfyUI 执行错误: " + json.dumps(status, ensure_ascii=False)[:3000])
            if status.get("completed"):
                if not entry.get("outputs"):
                    raise RuntimeError("工作流报告完成但没有任何输出节点结果")
                return entry
        time.sleep(0.5)
    raise RuntimeError(f"工作流 {prompt_id} 超时（{timeout}s，最后状态={last}）")


def collect(entry: dict, out_dir: Path, prefix: str) -> list[dict]:
    out_dir.mkdir(parents=True, exist_ok=True)
    saved = []
    for node_out in entry.get("outputs", {}).values():
        for img in node_out.get("images", []):
            name = os.path.basename(img.get("filename", ""))
            if not name:
                raise RuntimeError("输出节点返回了空文件名")
            src = Path(RAW_OUT) / (img.get("subfolder", "") or "") / name
            if not src.is_file():
                raise RuntimeError(f"未在 ComfyUI 输出目录找到 {src}")
            dst = out_dir / f"{prefix}_{name}"
            if dst.exists():
                stem, suffix = dst.stem, dst.suffix
                for i in range(1, 1000):
                    cand = dst.with_name(f"{stem}-{i:03d}{suffix}")
                    if not cand.exists():
                        dst = cand
                        break
            shutil.copy2(src, dst)
            if dst.stat().st_size < 64:
                raise RuntimeError(f"输出文件过小: {dst}")
            try:
                from PIL import Image
                with Image.open(dst) as im:
                    im.verify()
                with Image.open(dst) as im:
                    if im.width < 8 or im.height < 8:
                        raise RuntimeError(f"输出图像尺寸异常: {im.width}x{im.height}")
                    size = im.size
            except Exception as exc:
                raise RuntimeError(f"输出图片无法解码: {dst} :: {exc}") from exc
            saved.append({"path": str(dst), "bytes": dst.stat().st_size, "size": size})
    if not saved:
        raise RuntimeError("没有任何图片被回收")
    return saved


def graph(prompt: str, negative: str, width: int, height: int, seed: int,
          steps: int, cfg: float) -> dict:
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": UNET, "weight_dtype": "default"}},
        "2": {"class_type": "ModelSamplingAuraFlow", "inputs": {"model": ["1", 0], "shift": 3.1}},
        "3": {"class_type": "CLIPLoader",
              "inputs": {"clip_name": CLIP, "type": "qwen_image", "device": "default"}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["3", 0]}},
        "5": {"class_type": "CLIPTextEncode", "inputs": {"text": negative, "clip": ["3", 0]}},
        "6": {"class_type": "EmptySD3LatentImage",
              "inputs": {"width": width, "height": height, "batch_size": 1}},
        "7": {"class_type": "KSampler",
              "inputs": {"model": ["2", 0], "positive": ["4", 0], "negative": ["5", 0],
                         "latent_image": ["6", 0], "seed": seed, "steps": steps,
                         "cfg": cfg, "sampler_name": "euler", "scheduler": "simple",
                         "denoise": 1.0}},
        "8": {"class_type": "VAELoader", "inputs": {"vae_name": VAE}},
        "9": {"class_type": "VAEDecode", "inputs": {"samples": ["7", 0], "vae": ["8", 0]}},
        "10": {"class_type": "SaveImage",
               "inputs": {"images": ["9", 0], "filename_prefix": "jx_qwen2512"}},
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--negative", default="低分辨率，低画质，肢体畸形，手指畸形，画面过饱和，蜡像感，"
                                           "人脸无细节，过度光滑，画面具有AI感。构图混乱。文字模糊，扭曲")
    ap.add_argument("--width", type=int, default=1024)
    ap.add_argument("--height", type=int, default=1024)
    ap.add_argument("--seed", type=int, default=20261128)
    ap.add_argument("--steps", type=int, default=50)
    ap.add_argument("--cfg", type=float, default=4.0)
    ap.add_argument("--timeout", type=float, default=1800.0)
    ap.add_argument("--out", required=True)
    args = ap.parse_args()
    if not RAW_OUT:
        raise SystemExit("必须设置 JX_COMFY_RAW_OUT_046（ComfyUI 的 --output-directory）")

    run_id = time.strftime("%Y%m%dT%H%M%S") + "-" + uuid.uuid4().hex[:8]
    out_dir = Path(args.out).resolve()
    receipt_path = out_dir / f"qwen2512.{run_id}.receipt.json"
    receipt = {"run_id": run_id, "mode": "qwen2512-t2i", "prompt": args.prompt,
               "negative": args.negative, "seed": args.seed, "steps": args.steps,
               "cfg": args.cfg, "resolution": [args.width, args.height], "ok": False}
    baseline = gpu_used_mib()
    watch = VramWatch()
    watch.start()
    t0 = time.time()
    error = None
    try:
        prompt_id = queue_graph(graph(args.prompt, args.negative, args.width, args.height,
                                      args.seed, args.steps, args.cfg))
        receipt["prompt_id"] = prompt_id
        entry = wait_for(prompt_id, args.timeout)
        receipt["files"] = collect(entry, out_dir, f"qwen2512_{run_id}")
        receipt["ok"] = True
    except Exception as exc:
        error = exc
    finally:
        watch.stop()
    receipt.update({
        "seconds": round(time.time() - t0, 2),
        "device_baseline_mib": baseline,
        "device_peak_mib": watch.peak,
        "device_total_mib": gpu_total_mib(),
        "task_delta_peak_mib": (watch.peak - baseline) if baseline is not None and watch.peak else None,
    })
    if error is not None:
        receipt.update({"ok": False, "error": f"{type(error).__name__}: {error}"})
    receipt_path.parent.mkdir(parents=True, exist_ok=True)
    receipt_path.write_text(json.dumps(receipt, indent=2, ensure_ascii=False), encoding="utf-8")
    print(json.dumps(receipt, ensure_ascii=False))
    return 0 if error is None else 2


if __name__ == "__main__":
    sys.exit(main())
