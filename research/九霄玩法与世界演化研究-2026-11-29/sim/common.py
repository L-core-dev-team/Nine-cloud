"""九霄玩法研究 · 公共工具。

所有实验共享：
- 固定随机种子；
- 结果目录 / 图表目录；
- CSV/JSON 写出；
- matplotlib 中文字体与统一风格。
"""
from __future__ import annotations

import json
from pathlib import Path

import matplotlib
matplotlib.use("Agg")
import matplotlib.pyplot as plt
import pandas as pd

ROOT = Path(__file__).resolve().parent
RESULTS = ROOT / "results"
FIGURES = ROOT.parent / "figures"
RESULTS.mkdir(parents=True, exist_ok=True)
FIGURES.mkdir(parents=True, exist_ok=True)

SEED = 20261129

# 中文字体：Windows 优先 Microsoft YaHei，其次 SimHei；找不到时回退 DejaVu Sans。
plt.rcParams["font.sans-serif"] = ["Microsoft YaHei", "SimHei", "Noto Sans CJK SC", "DejaVu Sans"]
plt.rcParams["axes.unicode_minus"] = False
plt.rcParams["figure.dpi"] = 140
plt.rcParams["savefig.dpi"] = 180
plt.rcParams["figure.facecolor"] = "white"
plt.rcParams["axes.grid"] = True
plt.rcParams["grid.alpha"] = 0.25
plt.rcParams["grid.linestyle"] = ":"


def save_df(df: pd.DataFrame, name: str) -> Path:
    path = RESULTS / f"{name}.csv"
    df.to_csv(path, index=False, encoding="utf-8-sig")
    return path


def save_json(obj: dict, name: str) -> Path:
    path = RESULTS / f"{name}.json"
    path.write_text(json.dumps(obj, ensure_ascii=False, indent=2), encoding="utf-8")
    return path


def save_fig(fig, name: str) -> Path:
    path = FIGURES / f"{name}.png"
    fig.savefig(path, bbox_inches="tight", facecolor="white")
    plt.close(fig)
    return path


def describe(df: pd.DataFrame) -> str:
    """给报告用的简短统计。"""
    return df.describe(include="all").to_string()
