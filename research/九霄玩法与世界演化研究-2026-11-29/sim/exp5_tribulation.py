"""E5 · 因果劫：天劫是一生行为的审计。

问题：
1. 如果天劫是随机雷劈，玩家只能堆抗性/赌运气。
2. 如果天劫是因果向量的审计，杀伐/欺瞒/借势/守护/传道是否有不同的渡劫行为？
3. 还债/转嫁/借劫是否产生有意义的取舍，而不是单一最优？
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from common import SEED, save_df, save_fig, save_json
import matplotlib.pyplot as plt

N_PATHS = 2000
YEARS = 100
TRIBULATION_YEAR = 80
DIMS = ["杀伐", "欺瞒", "借势", "守护", "传道"]
NEGATIVE = ["杀伐", "欺瞒", "借势"]
POSITIVE = ["守护", "传道"]


@dataclass
class Life:
    strategy: str
    debt: dict = field(default_factory=lambda: {d: 0.0 for d in DIMS})
    prepare: float = 0.0
    transfer: float = 0.0
    sect_burden: float = 0.0
    alive: bool = True
    outcome: str = ""


def add_debt(life: Life, dim: str, amount: float) -> None:
    life.debt[dim] += max(0.0, amount)


def run_life(strategy: str, rng: np.random.Generator) -> Life:
    life = Life(strategy)
    for year in range(1, YEARS + 1):
        # 每年行为
        if strategy == "killer":
            add_debt(life, "杀伐", rng.normal(3.0, 0.5))
            add_debt(life, "借势", rng.normal(2.0, 0.4))
        elif strategy == "guardian":
            add_debt(life, "守护", rng.normal(3.0, 0.5))
            add_debt(life, "传道", rng.normal(2.0, 0.4))
            add_debt(life, "借势", rng.normal(0.3, 0.1))
        elif strategy == "balanced":
            for d in DIMS:
                add_debt(life, d, rng.normal(1.2, 0.25))
        elif strategy == "transfer":
            add_debt(life, "借势", rng.normal(3.0, 0.5))
            add_debt(life, "杀伐", rng.normal(1.0, 0.3))
            add_debt(life, "守护", rng.normal(1.0, 0.3))
            add_debt(life, "传道", rng.normal(1.0, 0.3))
            life.transfer = min(1.0, life.transfer + 0.01)
            life.sect_burden += rng.normal(1.2, 0.2)
        elif strategy == "borrower":
            add_debt(life, "借势", rng.normal(3.0, 0.5))
            add_debt(life, "杀伐", rng.normal(0.5, 0.2))
            life.prepare = min(1.0, life.prepare + 0.002)
        else:
            raise ValueError(strategy)

        # 每年可以拿出一点时间准备（影响渡劫准备度）
        if strategy in ("guardian", "balanced"):
            life.prepare = min(1.0, life.prepare + 0.008)
        elif strategy == "killer":
            life.prepare = min(1.0, life.prepare + 0.002)
        elif strategy == "transfer":
            life.prepare = min(1.0, life.prepare + 0.004)

    # 天劫
    neg = sum(life.debt[d] for d in NEGATIVE)
    pos = sum(life.debt[d] for d in POSITIVE)
    max_neg = max(life.debt[d] for d in NEGATIVE)
    T = 0.02 * neg + 0.05 * max_neg - 0.01 * pos
    # 转嫁：个人风险降低 30%，但宗门负担上升
    T_personal = T * (1 - 0.3 * life.transfer)
    p = 1 / (1 + math.exp(-(1.5 - 0.15 * T_personal + 0.3 * life.prepare)))
    ok = rng.random() < p
    if ok:
        life.outcome = "飞升"
    else:
        # 失败分支由因果分量决定
        if life.debt["杀伐"] > 150:
            life.outcome = "兵解"
        elif life.debt["欺瞒"] > 120:
            life.outcome = "转世"
        elif life.debt["借势"] > 180:
            life.outcome = "堕境"
        else:
            life.outcome = "化凡"
    return life


def main() -> None:
    rng = np.random.default_rng(SEED)
    strategies = ["killer", "guardian", "balanced", "borrower", "transfer"]
    rows = []
    for s in strategies:
        for i in range(N_PATHS):
            life = run_life(s, rng)
            rows.append({
                "strategy": s,
                "trial": i,
                "outcome": life.outcome,
                "success": life.outcome == "飞升",
                "prepare": life.prepare,
                "transfer": life.transfer,
                "sect_burden": life.sect_burden,
                "negative_debt": sum(life.debt[d] for d in NEGATIVE),
                "positive_debt": sum(life.debt[d] for d in POSITIVE),
                **{f"debt_{d}": life.debt[d] for d in DIMS},
            })

    df = pd.DataFrame(rows)
    save_df(df, "exp5_paths")

    summary = df.groupby("strategy").agg(
        success_rate=("success", "mean"),
        prepare=("prepare", "mean"),
        transfer=("transfer", "mean"),
        sect_burden=("sect_burden", "mean"),
        negative_debt=("negative_debt", "mean"),
        positive_debt=("positive_debt", "mean"),
    ).reset_index()
    save_df(summary, "exp5_summary")
    save_json(
        {
            "n_paths": N_PATHS,
            "years": YEARS,
            "tribulation_year": TRIBULATION_YEAR,
            "summary": summary.to_dict(orient="records"),
            "outcomes": df.groupby(["strategy", "outcome"]).size().reset_index(name="count").to_dict(orient="records"),
            "note": "数值为候选参数，不是平衡定案。",
        },
        "exp5_meta",
    )

    # 图 1：成功率
    fig, ax = plt.subplots(figsize=(7.2, 4.2))
    labels = {"killer": "纯杀伐", "guardian": "纯守护", "balanced": "平衡", "borrower": "纯借势", "transfer": "借势+转嫁"}
    ax.bar([labels[s] for s in strategies], [summary[summary["strategy"] == s]["success_rate"].iloc[0] for s in strategies],
           color=["#8c3b3b", "#6b8e23", "#2e5e8c", "#7b4f8a", "#b08d57"])
    ax.set_ylabel("渡劫成功率")
    ax.set_title("E5 · 因果劫：行为审计下的渡劫成功率")
    ax.tick_params(axis="x", labelrotation=15, labelsize=8)
    save_fig(fig, "e5_success")

    # 图 2：结局分布
    outcomes = ["飞升", "兵解", "转世", "堕境", "化凡"]
    colors = ["#2e5e8c", "#8c3b3b", "#b08d57", "#7b4f8a", "#6b8e23"]
    fig, ax = plt.subplots(figsize=(8.2, 4.6))
    bottom = np.zeros(len(strategies))
    for outcome, color in zip(outcomes, colors):
        vals = np.array([(df[df["strategy"] == s]["outcome"] == outcome).mean() for s in strategies])
        ax.bar([labels[s] for s in strategies], vals, bottom=bottom, label=outcome, color=color, alpha=0.85)
        bottom += vals
    ax.set_ylabel("结局比例")
    ax.set_title("E5 · 不同行为路径的结局分布")
    ax.legend(fontsize=8)
    ax.tick_params(axis="x", labelrotation=15, labelsize=8)
    save_fig(fig, "e5_outcomes")

    # 图 3：因果向量雷达图
    fig = plt.figure(figsize=(6.0, 5.2))
    ax = fig.add_subplot(111, polar=True)
    angles = np.linspace(0, 2 * np.pi, len(DIMS), endpoint=False).tolist()
    angles += angles[:1]
    for s in strategies:
        vals = [df[df["strategy"] == s][f"debt_{d}"].mean() for d in DIMS]
        vals += vals[:1]
        ax.plot(angles, vals, label=labels[s], linewidth=2)
        ax.fill(angles, vals, alpha=0.1)
    ax.set_xticks(angles[:-1])
    ax.set_xticklabels(DIMS, fontsize=8)
    ax.set_title("E5 · 因果向量：不同人生的“债谱”", pad=18)
    ax.legend(fontsize=7, loc="upper right", bbox_to_anchor=(1.25, 1.1))
    save_fig(fig, "e5_radar")

    print(summary.to_string(index=False))


if __name__ == "__main__":
    main()
