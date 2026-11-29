"""X14 摄影与交互：薄透镜景深、超焦距、阻尼跟随。

纯 CPU，输出两张曲线图与一张曝光/景深表。
"""
import json
import sys
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
sys.path.insert(0, str(ROOT))
from jxlab.image import line_plot  # noqa: E402
from jxlab.camera import coc_diameter, hyperfocal_m  # noqa: E402

OUT = Path(__file__).parent / "out"
OUT.mkdir(exist_ok=True)
c = 0.03  # 全画幅弥散圆 0.03 mm


def main():
    # 1) CoC vs 背景距离：35/50/85 mm，f/1.4，对焦 3 m
    s1 = 3.0
    s2 = np.linspace(3.2, 30, 200)
    series = []
    cols = [(30, 90, 170), (200, 110, 40), (60, 150, 90)]
    for f, col in zip([35, 50, 85], cols):
        coc = coc_diameter(f, 1.4, s1, s2, c)
        series.append((f"{f}mm f/1.4", s2, coc, col))
    line_plot(OUT / "coc.png", series, "背景距离 (m)", "弥散圆直径 (mm)",
              "全画幅 CoC：对焦 3 m，光圈 f/1.4", ylim=(0, 3.4))

    # 2) 阻尼跟随：二阶系统阶跃响应
    t = np.linspace(0, 1.2, 400)
    series = []
    for zeta, col in [(0.35, (200, 80, 60)), (0.7, (220, 160, 40)), (1.0, (50, 120, 190))]:
        w = 2 * np.pi * 4.0
        # 解析阶跃响应
        if zeta < 1:
            wd = w * np.sqrt(1 - zeta ** 2)
            x = 1 - np.exp(-zeta * w * t) * (np.cos(wd * t) + zeta / np.sqrt(1 - zeta ** 2) * np.sin(wd * t))
        else:
            x = 1 - np.exp(-w * t) * (1 + w * t)
        series.append((f"ζ={zeta}", t, x, col))
    line_plot(OUT / "damping.png", series, "时间 (s)", "归一化位置",
              "相机跟随的阻尼阶跃响应（ω=4 Hz）", ylim=(0.0, 1.5),
              hlines=[(1.0, "目标")])

    # 3) 超焦距表
    rows = []
    for f in [24, 35, 50, 85]:
        for N in [1.4, 2.8, 5.6, 11]:
            H = hyperfocal_m(f, N, c)
            rows.append({"f_mm": f, "N": N, "H_m": round(H, 2),
                         "near_m": round(H * 0.7, 2)})
    (OUT / "hyperfocal.json").write_text(json.dumps(rows, indent=2), encoding="utf8")

    # 4) 曝光 EV 表（ISO100，EV=log2(N²/t)）
    ev = []
    for N in [1.4, 2.8, 5.6, 11]:
        for shutter in [1/1000, 1/250, 1/60, 1/15]:
            ev.append({"N": N, "t": round(shutter, 5), "EV100": round(float(np.log2(N ** 2 / shutter)), 1)})

    def settle(x):
        idx = np.where(np.abs(x - 1) > 0.02)[0]
        return float(t[idx[-1] + 1]) if len(idx) and idx[-1] + 1 < len(t) else float(t[0])

    metrics = {
        "coc_at_10m_85mm_f14_mm": round(float(coc_diameter(85, 1.4, 3.0, 10.0, c)), 3),
        "hyperfocal_35mm_f28_m": round(hyperfocal_m(35, 2.8, c), 2),
        "hyperfocal_85mm_f14_m": round(hyperfocal_m(85, 1.4, c), 2),
        "settle_time_s": {"zeta_0.35": round(settle(series[0][2]), 3),
                          "zeta_0.7": round(settle(series[1][2]), 3),
                          "zeta_1.0": round(settle(series[2][2]), 3)},
        "ev_table": ev,
    }
    (OUT / "metrics.json").write_text(json.dumps(metrics, indent=2, ensure_ascii=False), encoding="utf8")

    report = [
        "# X14 摄影与交互实验报告", "",
        "## 1. 薄透镜景深", "",
        "- 模型：CoC = A·f·(s₂-s₁) / (s₂·(s₁-f))，A=f/N；全画幅 c=0.03 mm。",
        f"- 85 mm f/1.4 对焦 3 m、背景 10 m 时 CoC={metrics['coc_at_10m_85mm_f14_mm']} mm，明显大于 0.03 mm，背景会糊。",
        f"- 超焦距：35 mm f/2.8 为 {metrics['hyperfocal_35mm_f28_m']} m；85 mm f/1.4 为 {metrics['hyperfocal_85mm_f14_m']} m。",
        "- 结论：九霄的过肩镜头用 35–50 mm、f/2.8–4 更稳；85 mm 适合特写与“神识”压缩感。",
        "",
        "## 2. 阻尼跟随", "",
        "- 二阶系统 x''+2ζωx'+ω²x=ω²·target；ζ=0.35 有过冲，ζ=1.0 临界阻尼无过冲但更慢。",
        "- 结论：相机跟随用 ζ≈0.7、ω≈4–6 Hz；过场用 ζ=1.0 消除回弹；手持抖动另加 Perlin 噪声。",
        "",
        "## 3. 曝光", "",
        "- EV100=log₂(N²/t)；表在 `hyperfocal.json` 与 metrics。",
        "- 结论：R2 用 EV100 + 固定快门/ISO 表做“摄影模式”，不要自动曝光乱跳；HDR 用 ±2EV 三曝光。",
        "",
        "## 4. 局限", "",
        "- 薄透镜不含像差、衍射、暗角；CoC 是几何近似。",
        "- 阻尼是线性二阶，不含人体/手持的非线性；只能作为基础手感。",
        "- 推荐：R2 先做“焦距/光圈/对焦”三参数 + 曝光表；景深用屏幕空间 CoC，不要全屏物理镜头。",
    ]
    (OUT / "report.md").write_text("\n".join(report), encoding="utf8")
    print(json.dumps(metrics, indent=2, ensure_ascii=False))


if __name__ == "__main__":
    main()
