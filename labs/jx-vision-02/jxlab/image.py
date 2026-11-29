"""图像输出与拼版（PIL，无 matplotlib 依赖）。"""
from __future__ import annotations
import numpy as np
from PIL import Image, ImageDraw


def save_png(path: str, rgb_display: np.ndarray) -> None:
    arr = np.asarray(rgb_display)
    if arr.dtype == np.uint8:
        Image.fromarray(arr).save(path)
        return
    arr = (np.clip(arr, 0, 1) * 255).round().astype(np.uint8)
    Image.fromarray(arr).save(path)


def label(img: Image.Image, text: str, xy=(6, 4), fill=(255, 255, 255)) -> Image.Image:
    d = ImageDraw.Draw(img)
    # 描边提高可读性
    for dx, dy in [(-1, 0), (1, 0), (0, -1), (0, 1)]:
        d.text((xy[0] + dx, xy[1] + dy), text, fill=(0, 0, 0))
    d.text(xy, text, fill=fill)
    return img


def montage(images: list[Image.Image], cols: int, pad: int = 4,
            bg=(20, 20, 24)) -> Image.Image:
    w = max(i.width for i in images)
    h = max(i.height for i in images)
    rows = int(np.ceil(len(images) / cols))
    out = Image.new("RGB", (cols * w + (cols + 1) * pad, rows * h + (rows + 1) * pad), bg)
    for k, im in enumerate(images):
        r, c = divmod(k, cols)
        out.paste(im, (pad + c * (w + pad), pad + r * (h + pad)))
    return out


def colormap(x: np.ndarray, name: str = "water") -> np.ndarray:
    """无 matplotlib 的简易色图，x 归一化到 [0,1]。"""
    x = np.clip(np.asarray(x, dtype=float), 0, 1)
    stops = {
        "water": [(0.02, 0.05, 0.18), (0.05, 0.25, 0.55), (0.10, 0.60, 0.80),
                  (0.85, 0.95, 0.75), (1.0, 0.98, 0.85)],
        "heat": [(0.02, 0.02, 0.10), (0.35, 0.05, 0.35), (0.75, 0.15, 0.15),
                 (1.0, 0.55, 0.05), (1.0, 0.95, 0.70)],
        "earth": [(0.12, 0.10, 0.08), (0.35, 0.28, 0.20), (0.60, 0.48, 0.32),
                  (0.80, 0.70, 0.50), (0.96, 0.94, 0.88)],
    }[name]
    stops = np.array(stops)
    pos = np.linspace(0, 1, len(stops))
    out = np.empty(x.shape + (3,))
    for c in range(3):
        out[..., c] = np.interp(x, pos, stops[:, c])
    return out


def line_plot(path: str, series: list[tuple[str, np.ndarray, np.ndarray, tuple]],
              xlabel: str, ylabel: str, title: str = "",
              size=(760, 460), xlim=None, ylim=None, hlines=()) -> None:
    """极简折线图：series = [(label, x, y, color), ...]。"""
    W, H = size
    img = Image.new("RGB", (W, H), (250, 249, 246))
    d = ImageDraw.Draw(img)
    font = None
    try:
        from PIL import ImageFont
        font = ImageFont.truetype("C:/Windows/Fonts/msyh.ttc", 12)
    except Exception:
        font = None
    def txt(xy, s, fill=(90, 90, 90)):
        d.text(xy, s, fill=fill, font=font)
    L, R, T, B = 70, 24, 40 if title else 24, 52
    d.rectangle([L, T, W - R, H - B], outline=(120, 120, 120))
    allx = np.concatenate([s[1] for s in series])
    ally = np.concatenate([s[2] for s in series])
    x0, x1 = xlim or (float(np.min(allx)), float(np.max(allx)))
    y0, y1 = ylim or (float(np.min(ally)), float(np.max(ally)))
    if y1 == y0:
        y1 = y0 + 1
    pad = (y1 - y0) * 0.06
    y0 -= pad; y1 += pad

    def px(x):
        return L + (x - x0) / (x1 - x0) * (W - L - R)

    def py(y):
        return H - B - (y - y0) / (y1 - y0) * (H - T - B)

    for k in range(6):
        yy = y0 + (y1 - y0) * k / 5
        d.line([L, py(yy), W - R, py(yy)], fill=(225, 225, 220))
        txt((6, py(yy) - 6), f"{yy:.2f}")
    for k in range(5):
        xx = x0 + (x1 - x0) * k / 4
        d.line([px(xx), T, px(xx), H - B], fill=(235, 235, 230))
        txt((px(xx) - 14, H - B + 6), f"{xx:.1f}" if (x1 - x0) < 10 else f"{xx:.0f}")
    for yy, lab in hlines:
        d.line([L, py(yy), W - R, py(yy)], fill=(120, 120, 120), width=1)
        txt((W - R - 100, py(yy) - 14), lab, (80, 80, 80))
    for i, (lab, x, y, col) in enumerate(series):
        pts = [(px(a), py(b)) for a, b in zip(x, y)]
        d.line(pts, fill=col, width=2)
        d.rectangle([L + 8, T + 6 + i * 18, L + 18, T + 13 + i * 18], fill=col)
        txt((L + 22, T + 2 + i * 18), lab, (40, 40, 40))
    txt((W // 2 - len(title) * 4, 7), title, (20, 20, 20))
    txt((W // 2 - len(xlabel) * 4, H - 20), xlabel, (60, 60, 60))
    txt((4, H // 2 - 30), ylabel, (60, 60, 60))
    img.save(path)
