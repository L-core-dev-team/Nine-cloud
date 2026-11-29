"""E2 · 破境相变：固定成功率 vs 势垒调控。

问题：
1. 如果突破只是“修为满 + 随机成功率”，玩家最优策略是反复尝试/读档。
2. 如果突破是“势垒上的相变点选择”，等待天时/准备/护法是否有回报？
3. 失败是否产生新的可玩路径，而不是回到原点？
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import pandas as pd

from common import SEED, save_df, save_fig, save_json
import matplotlib.pyplot as plt

N_PLAYERS = 1200
YEARS = 100
REALMS = ["炼气", "筑基", "结丹", "元婴", "化神"]
CRITICAL = 10.0


@dataclass
class Player:
    realm: int = 0
    progress: float = 0.0
    damage: float = 0.0
    xinjing: float = 0.0
    causal: float = 0.0
    age: int = 0
    failures: int = 0
    attempts: int = 0
    new_path: bool = False
    alive: bool = True
    breakthrough_age: list | None = None

    def __post_init__(self):
        self.breakthrough_age = []


def astro_window(year: int, rng: np.random.Generator) -> float:
    """每 3 年一次大天时窗口；其余年份有小窗口。"""
    if year % 3 == 0:
        return 1.0
    return float(rng.uniform(0.0, 0.35))


def field_support(realm: int, prepared: bool, rng: np.random.Generator) -> float:
    base = 0.25 + 0.15 * realm
    if prepared:
        base += 0.25
    return min(1.0, float(base + rng.normal(0, 0.08)))


def guardian_support(prepared: bool, rng: np.random.Generator) -> float:
    if prepared:
        return float(rng.uniform(0.5, 1.0))
    return float(rng.uniform(0.0, 0.25))


def barrier(p: Player, astro: float, field: float, guard: float) -> float:
    return (
        6.0
        + 1.5 * p.realm
        + 1.0 * p.damage
        + 0.8 * p.xinjing
        + 0.5 * p.causal
        - 2.0 * astro
        - 1.5 * field
        - 1.0 * guard
    )


def success_prob(dv: float, noise: float = 4.0) -> float:
    return float(np.clip(math.exp(-max(0.0, dv) / noise), 0.01, 0.99))


def attempt(p: Player, rng: np.random.Generator, astro: float, field: float, guard: float) -> tuple[bool, str]:
    dv = barrier(p, astro, field, guard)
    prob = success_prob(dv)
    p.attempts += 1
    if rng.random() < prob:
        p.realm += 1
        p.progress = 0.0
        p.breakthrough_age.append(p.age)
        # 成功会部分修复伤势/心魔
        p.damage = max(0.0, p.damage - 0.4)
        p.xinjing = max(0.0, p.xinjing - 0.3)
        return True, "success"
    p.failures += 1
    # 失败分支
    r = rng.random()
    if r < 0.55:
        p.damage += 0.9 + 0.2 * p.realm
        p.progress = max(0.0, p.progress * 0.5)
        return False, "伤脉"
    if r < 0.85:
        p.xinjing += 0.7
        p.progress = max(0.0, p.progress * 0.6)
        return False, "心魔"
    p.damage += 0.4
    p.new_path = True
    p.progress = max(0.0, p.progress * 0.7)
    return False, "灵根偏移"


def run_player(strategy: str, rng: np.random.Generator) -> dict:
    p = Player()
    history = []
    while p.age < YEARS and p.realm < len(REALMS) - 1:
        p.age += 1
        # 每年修炼：基础增长；准备年增长减半
        prepared = False
        if strategy == "eager":
            p.progress += rng.normal(1.5, 0.2)
        elif strategy == "wait":
            p.progress += rng.normal(1.5, 0.2)
        elif strategy == "prepare":
            # 一半时间准备，一半修炼
            if p.progress >= CRITICAL * 0.7:
                prepared = True
                p.progress += rng.normal(0.7, 0.15)
            else:
                p.progress += rng.normal(1.5, 0.2)
        elif strategy == "adaptive":
            # 寿元不足/势垒低时尝试；否则准备
            if p.age > 70 or p.realm >= 2:
                prepared = p.progress < CRITICAL
                p.progress += rng.normal(0.8 if prepared else 1.5, 0.2)
            else:
                p.progress += rng.normal(1.5, 0.2)
        else:
            raise ValueError(strategy)

        if p.progress < CRITICAL:
            continue

        astro = astro_window(p.age, rng)
        field = field_support(p.realm, prepared, rng)
        guard = guardian_support(prepared, rng)

        if strategy == "eager":
            should_try = True
        elif strategy == "wait":
            should_try = astro >= 0.8
        elif strategy == "prepare":
            should_try = prepared or p.age > 80
        elif strategy == "adaptive":
            dv = barrier(p, astro, field, guard)
            should_try = dv < 9.0 or p.age > 85 or astro >= 0.9
        else:
            should_try = False

        if should_try:
            ok, branch = attempt(p, rng, astro, field, guard)
            history.append((p.age, p.realm, ok, branch, astro, field, guard))

    return {
        "strategy": strategy,
        "final_realm": p.realm,
        "final_realm_name": REALMS[min(p.realm, len(REALMS) - 1)],
        "attempts": p.attempts,
        "failures": p.failures,
        "damage": p.damage,
        "xinjing": p.xinjing,
        "new_path": bool(p.new_path and p.realm >= 2),
        "breakthrough_age": p.breakthrough_age,
        "history": history,
    }


def main() -> None:
    rng = np.random.default_rng(SEED)
    strategies = ["eager", "wait", "prepare", "adaptive"]
    rows = []
    histories = []
    for s in strategies:
        for i in range(N_PLAYERS):
            r = run_player(s, rng)
            rows.append({k: v for k, v in r.items() if k != "history" and k != "breakthrough_age"})
            for h in r["history"]:
                histories.append((s, i, *h))

    df = pd.DataFrame(rows)
    hist = pd.DataFrame(histories, columns=["strategy", "player", "age", "realm", "success", "branch", "astro", "field", "guard"])
    save_df(df, "exp2_players")
    save_df(hist, "exp2_history")

    agg = df.groupby("strategy").agg(
        mean_realm=("final_realm", "mean"),
        max_realm=("final_realm", "max"),
        attempts=("attempts", "mean"),
        failures=("failures", "mean"),
        new_path_rate=("new_path", "mean"),
        damage=("damage", "mean"),
        xinjing=("xinjing", "mean"),
    ).reset_index()
    save_df(agg, "exp2_summary")
    save_json(
        {
            "n_players": N_PLAYERS,
            "years": YEARS,
            "realm_order": REALMS,
            "summary": agg.to_dict(orient="records"),
            "primary_outcome": "每个策略的最终境界/尝试次数/失败后新路径比例",
            "note": "数值为候选参数，不是平衡定案。",
        },
        "exp2_meta",
    )

    # 图 1：最终境界分布
    fig, ax = plt.subplots(figsize=(8.2, 4.6))
    bottom = np.zeros(len(strategies))
    colors = ["#8c8c8c", "#6b8e23", "#b08d57", "#2e5e8c", "#7b4f8a"]
    for realm in range(len(REALMS)):
        vals = np.array([(df[df["strategy"] == s]["final_realm"] == realm).mean() for s in strategies])
        ax.bar(strategies, vals, bottom=bottom, label=REALMS[realm], color=colors[realm], alpha=0.85)
        bottom += vals
    ax.set_ylabel("玩家比例")
    ax.set_title("E2 · 不同突破策略的最终境界分布")
    ax.legend(fontsize=8, ncol=2)
    save_fig(fig, "e2_realm_distribution")

    # 图 2：平均尝试/失败/新路径
    fig, axes = plt.subplots(1, 3, figsize=(10.5, 3.8))
    axes[0].bar(agg["strategy"], agg["attempts"], color="#2e5e8c")
    axes[0].set_title("平均突破尝试次数")
    axes[1].bar(agg["strategy"], agg["failures"], color="#b08d57")
    axes[1].set_title("平均失败次数")
    axes[2].bar(agg["strategy"], agg["new_path_rate"], color="#6b8e23")
    axes[2].set_title("失败后进入新路径比例")
    for ax in axes:
        ax.tick_params(axis="x", labelrotation=15, labelsize=8)
    save_fig(fig, "e2_strategy_compare")

    # 图 3：势垒与成功率关系
    fig, ax = plt.subplots(figsize=(7.0, 4.2))
    xs = np.linspace(0, 25, 200)
    ys = [success_prob(x) for x in xs]
    ax.plot(xs, ys, color="#2e5e8c", linewidth=2)
    ax.axvline(9.0, color="gray", linestyle="--", linewidth=1)
    ax.text(9.2, 0.55, "示例决策阈值", fontsize=8)
    ax.set_xlabel("势垒 ΔV")
    ax.set_ylabel("成功率")
    ax.set_title("E2 · 势垒可被准备/天时/地脉降低")
    save_fig(fig, "e2_barrier_curve")

    print(agg.to_string(index=False))


if __name__ == "__main__":
    main()
