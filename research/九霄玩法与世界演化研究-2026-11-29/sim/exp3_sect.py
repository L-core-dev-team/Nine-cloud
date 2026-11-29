"""E3 · 山门账：四种宗门治理规则下的公共品博弈。

问题：
1. 宗门如果只是“贡献点商店”，弟子会搭便车，宗门衰败。
2. 不同治理规则（宗主制/长老会/共和制/市场制）是否有不同的产出/合作/不平等/存续行为？
3. 是否存在单一最优治理？如果没有，宗门的“政治玩法”才成立。
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from common import SEED, save_df, save_fig, save_json
import matplotlib.pyplot as plt

N_MEMBERS = 30
ROUNDS = 120
ENDOWMENT = 10.0
MULTIPLIER = 1.6
RULES = ["宗主制", "长老会", "共和制", "市场制"]


@dataclass
class Member:
    strategy: str  # cooperator / free_rider / conditional
    payoff: float = 0.0
    last_contribution: float = 0.0
    alive: bool = True
    tenure: int = 0


def initial_members() -> list[Member]:
    members = []
    for i in range(N_MEMBERS):
        if i < 10:
            members.append(Member("cooperator"))
        elif i < 20:
            members.append(Member("free_rider"))
        else:
            members.append(Member("conditional"))
    return members


def contribution(m: Member, rule: str, last_avg: float, rng: np.random.Generator) -> float:
    if rule == "宗主制":
        # 强制贡献，抽租高，但执行强
        return 5.0
    if rule == "长老会":
        return 4.0
    if rule == "共和制":
        # 自愿 + 声誉压力：条件合作者看平均贡献
        if m.strategy == "cooperator":
            return 6.0
        if m.strategy == "free_rider":
            return float(max(0.0, rng.normal(0.5, 0.4)))
        return 5.0 if last_avg >= 3.5 else 0.0
    if rule == "市场制":
        if m.strategy == "cooperator":
            return 6.0
        if m.strategy == "free_rider":
            return 0.0
        return 5.0 if last_avg >= 4.0 else 1.0
    raise ValueError(rule)


def gini(values: np.ndarray) -> float:
    values = np.sort(np.maximum(values, 0))
    n = len(values)
    if n == 0 or values.sum() == 0:
        return 0.0
    index = np.arange(1, n + 1)
    return float((2 * np.sum(index * values) / (n * values.sum())) - (n + 1) / n)


def run_rule(rule: str) -> tuple[pd.DataFrame, dict]:
    rng = np.random.default_rng(SEED + RULES.index(rule) * 100)
    members = initial_members()
    rows = []
    last_avg = 4.0
    collapsed = False

    for t in range(1, ROUNDS + 1):
        alive = [m for m in members if m.alive]
        if len(alive) < 5:
            collapsed = True
            rows.append((t, rule, 0.0, 0.0, 0.0, len(alive), True))
            break

        raw = [contribution(m, rule, last_avg, rng) for m in alive]

        # 市场制：贡献点交易（高贡献者卖点，低贡献者买点）
        purchase_cost = np.zeros(len(alive))
        sold_income = np.zeros(len(alive))
        if rule == "市场制":
            target = 4.0
            price = 1.2
            for i, g in enumerate(raw):
                if g > target:
                    sold_income[i] = (g - target) * price
                elif g < target:
                    purchase_cost[i] = (target - g) * price
            raw = [target] * len(alive)

        total_contrib = float(np.sum(raw))
        pool = MULTIPLIER * total_contrib

        # 抽租
        if rule == "宗主制":
            rent_rate = 0.20
        elif rule == "长老会":
            rent_rate = 0.10
        elif rule == "共和制":
            rent_rate = 0.05
        else:
            rent_rate = 0.0
        rent = rent_rate * pool
        distributable = pool - rent
        share = distributable / len(alive)

        payoffs = []
        for i, m in enumerate(alive):
            private = ENDOWMENT - raw[i]
            reputation = 0.0
            if rule == "共和制":
                # 声誉：高贡献者获得社会回报，搭便车者受压力
                if raw[i] >= 5.0:
                    reputation = 2.0
                elif raw[i] <= 1.5:
                    reputation = -2.0
                    if rng.random() < 0.3:
                        reputation -= 2.5  # 被举报/公开羞辱
            payoff = share + private + reputation + sold_income[i] - purchase_cost[i]
            m.payoff = payoff
            m.last_contribution = raw[i]
            payoffs.append(payoff)

        # 策略更新：每 5 回合，低收益者模仿高收益策略
        if t % 5 == 0:
            best_strategy = max(
                ["cooperator", "free_rider", "conditional"],
                key=lambda s: np.mean([m.payoff for m in alive if m.strategy == s] or [-1e9]),
            )
            for m in alive:
                if m.payoff < np.mean(payoffs) - 0.5 and rng.random() < 0.25:
                    m.strategy = best_strategy
                # 共和制的社会压力：搭便车者在合作率低时被拉回条件合作
                if rule == "共和制" and m.strategy == "free_rider" and rng.random() < 0.15:
                    m.strategy = "conditional"

        # 叛逃：连续低收益/高不平等时，少数弟子离开
        if t % 10 == 0 and gini(np.array(payoffs)) > 0.25:
            for m in alive:
                if m.payoff < np.mean(payoffs) - 1.0 and rng.random() < 0.15:
                    m.alive = False

        # 外部威胁：每 20 回合一次
        threat = 40.0 + 1.0 * t
        defense = 0.6 * pool + 0.4 * len(alive)
        if rule == "宗主制":
            defense *= 1.2
        elif rule == "市场制":
            defense *= 0.9
        if t % 20 == 0 and defense < threat:
            for m in alive:
                if rng.random() < 0.12:
                    m.alive = False

        alive = [m for m in members if m.alive]
        avg_payoff = float(np.mean(payoffs)) if payoffs else 0.0
        cooperation = float(np.mean([1.0 if g >= 4.0 else 0.0 for g in raw])) if raw else 0.0
        rows.append((
            t,
            rule,
            pool,
            avg_payoff,
            cooperation,
            len(alive),
            gini(np.array(payoffs)) if payoffs else 0.0,
            collapsed,
        ))
        last_avg = float(np.mean(raw)) if raw else 0.0

    df = pd.DataFrame(rows, columns=["round", "rule", "pool", "avg_payoff", "cooperation", "members", "gini", "collapsed"])
    summary = {
        "rule": rule,
        "final_pool": float(df["pool"].iloc[-1]),
        "avg_payoff": float(df["avg_payoff"].mean()),
        "cooperation": float(df["cooperation"].mean()),
        "gini": float(df["gini"].mean()),
        "final_members": int(df["members"].iloc[-1]),
        "collapsed": bool(df["collapsed"].iloc[-1]),
    }
    return df, summary


def main() -> None:
    frames = []
    summaries = []
    for r in RULES:
        df, s = run_rule(r)
        frames.append(df)
        summaries.append(s)

    df = pd.concat(frames, ignore_index=True)
    save_df(df, "exp3_sect")
    sdf = pd.DataFrame(summaries)
    save_df(sdf, "exp3_summary")
    save_json(
        {
            "n_members": N_MEMBERS,
            "rounds": ROUNDS,
            "multiplier": MULTIPLIER,
            "summary": summaries,
            "note": "数值为候选参数，不是平衡定案。",
        },
        "exp3_meta",
    )

    # 图 1：公共池
    fig, ax = plt.subplots(figsize=(8.6, 4.6))
    for r in RULES:
        sub = df[df["rule"] == r]
        ax.plot(sub["round"], sub["pool"], label=r, linewidth=2)
    ax.set_xlabel("回合（旬）")
    ax.set_ylabel("公共池")
    ax.set_title("E3 · 四种治理规则的公共品产出")
    ax.legend(fontsize=8)
    save_fig(fig, "e3_pool")

    # 图 2：合作率 / 基尼 / 成员数
    fig, axes = plt.subplots(1, 3, figsize=(11.5, 3.8))
    axes[0].bar(sdf["rule"], sdf["cooperation"], color="#2e5e8c")
    axes[0].set_title("平均合作率")
    axes[1].bar(sdf["rule"], sdf["gini"], color="#b08d57")
    axes[1].set_title("平均基尼系数")
    axes[2].bar(sdf["rule"], sdf["final_members"], color="#6b8e23")
    axes[2].set_title("最终弟子数")
    for ax in axes:
        ax.tick_params(axis="x", labelrotation=20, labelsize=8)
    save_fig(fig, "e3_compare")

    # 图 3：合作率随回合变化
    fig, ax = plt.subplots(figsize=(8.2, 4.2))
    for r in RULES:
        sub = df[df["rule"] == r]
        ax.plot(sub["round"], sub["cooperation"], label=r, linewidth=2)
    ax.set_xlabel("回合（旬）")
    ax.set_ylabel("合作率")
    ax.set_title("E3 · 合作率的演化")
    ax.legend(fontsize=8)
    save_fig(fig, "e3_cooperation")

    print(sdf.to_string(index=False))


if __name__ == "__main__":
    main()
