#!/usr/bin/env python3
"""flux2-run.py — FLUX.2 Klein 4B 受控运行器（ComfyUI 0.46 API）

覆盖官方 Klein 4B distilled 图的真实执行路径：
  * t2i：UNET + qwen_3_4b + flux2-vae + Flux2Scheduler 4 步 + CFGGuider(1.0)
  * edit：单参考图 ImageScaleToTotalPixels(1MP) -> VAEEncode -> ReferenceLatent，
    输出尺寸跟随参考图；官方 4b distilled 编辑图。
每次运行有唯一 run_id，成功/失败均写 receipt，输出不覆盖历史。

环境变量：
  JX_COMFY_URL         默认 http://127.0.0.1:8189
  JX_COMFY_RAW_OUT     ComfyUI 的 --output-directory（必填，无默认）
  JX_FLUX_UNET         默认 flux-2-klein-4b-fp8.safetensors
  JX_FLUX_CLIP         默认 qwen_3_4b.safetensors
  JX_FLUX_VAE          默认 flux2-vae.safetensors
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
UNET = os.environ.get("JX_FLUX_UNET", "flux-2-klein-4b-fp8.safetensors")
CLIP = os.environ.get("JX_FLUX_CLIP", "qwen_3_4b.safetensors")
VAE = os.environ.get("JX_FLUX_VAE", "flux2-vae.safetensors")


def gpu_used_mib() -> int | None:
    try:
        out = subprocess.run(
            ["nvidia-smi", "--query-gpu=memory.used", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=5,
        )
        if out.returncode != 0:
            return None
        return int(out.stdout.strip().splitlines()[0])
    except Exception:
        return None


def gpu_total_mib() -> int | None:
    try:
        out = subprocess.run(
            ["nvidia-smi", "--query-gpu=memory.total", "--format=csv,noheader,nounits"],
            capture_output=True, text=True, timeout=5,
        )
        if out.returncode != 0:
            return None
        return int(out.stdout.strip().splitlines()[0])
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


def t2i_graph(prompt: str, width: int, height: int, seed: int, steps: int) -> dict:
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": UNET, "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": CLIP, "type": "flux2", "device": "default"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": VAE}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["2", 0]}},
        "5": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["4", 0]}},
        "6": {"class_type": "EmptyFlux2LatentImage",
              "inputs": {"width": width, "height": height, "batch_size": 1}},
        "7": {"class_type": "Flux2Scheduler",
              "inputs": {"steps": steps, "width": width, "height": height}},
        "8": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler"}},
        "9": {"class_type": "RandomNoise", "inputs": {"noise_seed": seed}},
        "10": {"class_type": "CFGGuider",
               "inputs": {"model": ["1", 0], "positive": ["4", 0], "negative": ["5", 0], "cfg": 1.0}},
        "11": {"class_type": "SamplerCustomAdvanced",
               "inputs": {"noise": ["9", 0], "guider": ["10", 0], "sampler": ["8", 0],
                          "sigmas": ["7", 0], "latent_image": ["6", 0]}},
        "12": {"class_type": "VAEDecode", "inputs": {"samples": ["11", 0], "vae": ["3", 0]}},
        "13": {"class_type": "SaveImage", "inputs": {"images": ["12", 0], "filename_prefix": "jx_flux2_t2i"}},
    }


def edit_graph(prompt: str, image_name: str, seed: int, steps: int) -> dict:
    return {
        "1": {"class_type": "UNETLoader", "inputs": {"unet_name": UNET, "weight_dtype": "default"}},
        "2": {"class_type": "CLIPLoader", "inputs": {"clip_name": CLIP, "type": "flux2", "device": "default"}},
        "3": {"class_type": "VAELoader", "inputs": {"vae_name": VAE}},
        "4": {"class_type": "CLIPTextEncode", "inputs": {"text": prompt, "clip": ["2", 0]}},
        "5": {"class_type": "ConditioningZeroOut", "inputs": {"conditioning": ["4", 0]}},
        "14": {"class_type": "LoadImage", "inputs": {"image": image_name}},
        "15": {"class_type": "ImageScaleToTotalPixels",
               "inputs": {"image": ["14", 0], "upscale_method": "nearest-exact",
                          "megapixels": 1.0, "resolution_steps": 1}},
        "16": {"class_type": "GetImageSize", "inputs": {"image": ["15", 0]}},
        "17": {"class_type": "VAEEncode", "inputs": {"pixels": ["15", 0], "vae": ["3", 0]}},
        "18": {"class_type": "ReferenceLatent",
               "inputs": {"conditioning": ["4", 0], "latent": ["17", 0]}},
        "19": {"class_type": "ReferenceLatent",
               "inputs": {"conditioning": ["5", 0], "latent": ["17", 0]}},
        "6": {"class_type": "EmptyFlux2LatentImage",
              "inputs": {"width": ["16", 0], "height": ["16", 1], "batch_size": 1}},
        "7": {"class_type": "Flux2Scheduler",
              "inputs": {"steps": steps, "width": ["16", 0], "height": ["16", 1]}},
        "8": {"class_type": "KSamplerSelect", "inputs": {"sampler_name": "euler"}},
        "9": {"class_type": "RandomNoise", "inputs": {"noise_seed": seed}},
        "10": {"class_type": "CFGGuider",
               "inputs": {"model": ["1", 0], "positive": ["18", 0], "negative": ["19", 0], "cfg": 1.0}},
        "11": {"class_type": "SamplerCustomAdvanced",
               "inputs": {"noise": ["9", 0], "guider": ["10", 0], "sampler": ["8", 0],
                          "sigmas": ["7", 0], "latent_image": ["6", 0]}},
        "12": {"class_type": "VAEDecode", "inputs": {"samples": ["11", 0], "vae": ["3", 0]}},
        "13": {"class_type": "SaveImage", "inputs": {"images": ["12", 0], "filename_prefix": "jx_flux2_edit"}},
    }


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["t2i", "edit"])
    ap.add_argument("--prompt", required=True)
    ap.add_argument("--image", default=None, help="edit 模式的输入图文件名（相对 ComfyUI input 目录）")
    ap.add_argument("--out", required=True)
    ap.add_argument("--seed", type=int, default=20261128)
    ap.add_argument("--steps", type=int, default=4)
    ap.add_argument("--width", type=int, default=1024)
    ap.add_argument("--height", type=int, default=1024)
    ap.add_argument("--timeout", type=float, default=900.0)
    args = ap.parse_args()
    if not RAW_OUT:
        raise SystemExit("必须设置 JX_COMFY_RAW_OUT（ComfyUI 的 --output-directory）")

    run_id = time.strftime("%Y%m%dT%H%M%S") + "-" + uuid.uuid4().hex[:8]
    out_dir = Path(args.out).resolve()
    receipt_path = out_dir / f"{args.mode}.{run_id}.receipt.json"
    receipt = {"run_id": run_id, "mode": args.mode, "prompt": args.prompt,
               "seed": args.seed, "steps": args.steps, "ok": False}
    baseline = gpu_used_mib()
    watch = VramWatch()
    watch.start()
    t0 = time.time()
    error = None
    try:
        if args.mode == "edit":
            if not args.image:
                raise RuntimeError("edit 模式必须给 --image")
            graph = edit_graph(args.prompt, args.image, args.seed, args.steps)
            receipt["image"] = args.image
        else:
            graph = t2i_graph(args.prompt, args.width, args.height, args.seed, args.steps)
            receipt["resolution"] = [args.width, args.height]
        prompt_id = queue_graph(graph)
        receipt["prompt_id"] = prompt_id
        entry = wait_for(prompt_id, args.timeout)
        files = collect(entry, out_dir, f"flux2_{args.mode}_{run_id}")
        receipt.update({"ok": True, "files": files})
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
