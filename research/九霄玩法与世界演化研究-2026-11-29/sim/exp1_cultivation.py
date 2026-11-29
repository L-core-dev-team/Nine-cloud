"""E1 · 应天功：线性刷经验 vs 场-滤波器调谐。

问题：如果修炼只是“每刻 +800”，玩家会找到一条最优路线并重复。
如果修炼是“经脉滤波器与天时/地脉的共振”，是否会出现：
1. 没有单一最优；
2. 调谐策略长期反超线性策略；
3. 天时/地点/功法的选择产生可读的策略多样性。
"""
from __future__ import annotations

import math
from dataclasses import dataclass

import numpy as np
import pandas as pd

from common import SEED, save_df, save_fig, save_json
import matplotlib.pyplot as plt

DAYS = 30
KEC_PER_DAY = 96
STEPS = DAYS * KEC_PER_DAY
BASE_GAIN = 800.0


@dataclass(frozen=True)
class Place:
    key: str
    name: str
    phi_base: float
    day_amp: float
    moon_amp: float
    noise: float


PLACES = [
    Place("A", "望气台", 1.00, 0.35, 0.05, 0.05),
    Place("B", "潮汐洞天", 0.90, 0.10, 0.55, 0.06),
    Place("C", "折桂坪", 0.80, 0.18, 0.18, 0.10),
]

TECHNIQUES = ["日", "月", "宽带"]


def phi_at(place: Place, step: int, rng: np.random.Generator) -> float:
    day = step / KEC_PER_DAY
    phase_day = 2 * math.pi * (day % 1.0 - 0.25)  # 日峰值约在一天 25% 处
    phase_moon = 2 * math.pi * (day / 29.53 - 0.5)  # 望日附近为峰
    value = (
        place.phi_base
        + place.day_amp * max(0.0, math.cos(phase_day))
        + place.moon_amp * max(0.0, math.cos(phase_moon))
        + rng.normal(0, place.noise)
    )
    return max(0.05, value)


def response(technique: str, step: int) -> float:
    day = step / KEC_PER_DAY
    phase_day = 2 * math.pi * (day % 1.0 - 0.25)
    phase_moon = 2 * math.pi * (day / 29.53 - 0.5)
    if technique == "日":
        # 窄峰、高增益：只有日峰附近强
        return 1.0 + 1.25 * max(0.0, math.cos(phase_day)) ** 3
    if technique == "月":
        # 宽峰、中高增益：望日前后强
        return 1.0 + 1.55 * max(0.0, math.cos(phase_moon)) ** 2
    # 宽带：稳定、低增益、低疲劳
    return 1.12


def match(place: Place, technique: str, step: int, rng: np.random.Generator) -> float:
    return phi_at(place, step, rng) * response(technique, step)


def fatigue_factor(fatigue: float) -> float:
    return 1.0 / (1.0 + 0.70 * max(0.0, fatigue))


def run_strategy(strategy: str, seed_offset: int = 0, fixed_choice: tuple[str, str] | None = None) -> tuple[pd.DataFrame, pd.DataFrame, dict]:
    rng = np.random.default_rng(SEED + seed_offset)
    # 每条“地点×功法”路线有独立疲劳
    fatigue = {f"{p.key}-{t}": 0.0 for p in PLACES for t in TECHNIQUES}
    familiarity = {f"{p.key}-{t}": 0.35 for p in PLACES for t in TECHNIQUES}
    cumulative = 0.0
    daily_rows = []
    choice_rows = []
    current = ("A", "日")
    switch_cooldown = 0
    entropy_counts = {f"{p.key}-{t}": 0 for p in PLACES for t in TECHNIQUES}
    fixed_choice = fixed_choice or ("A", "日")

    for step in range(STEPS):
        day = step // KEC_PER_DAY + 1
        hour = (step % KEC_PER_DAY) // 4  # 每 4 刻一个决策格

        # 恢复：所有路线每刻自然恢复一点；疲劳有上限
        for key in fatigue:
            fatigue[key] = min(1.2, max(0.0, fatigue[key] - 0.006))

        if strategy == "linear":
            place_key, tech = "A", "日"
        elif strategy == "random":
            if step % 16 == 0 and step > 0:
                p = rng.choice(PLACES)
                t = rng.choice(TECHNIQUES)
                if (p.key, t) != current:
                    current = (p.key, t)
                    switch_cooldown = 1
            if switch_cooldown > 0:
                switch_cooldown -= 1
                daily_rows.append((day, strategy, cumulative, 0.0, np.mean(list(fatigue.values())), 0.0))
                continue
            place_key, tech = current
        elif strategy == "fixed_best":
            place_key, tech = fixed_choice  # 由离线网格搜索确定，见 best_fixed()
        elif strategy == "tuned":
            if switch_cooldown > 0:
                switch_cooldown -= 1
                # 切换中：不修炼，只恢复
                daily_rows.append((day, strategy, cumulative, 0.0, np.mean(list(fatigue.values())), 0.0))
                continue
            # 每 8 刻重新评估：选择“匹配度 × 疲劳因子”最高的组合；
            # 只有明显更好（15% 以上）才切换，避免抖动。
            if step % 8 == 0:
                best = None
                for p in PLACES:
                    for t in TECHNIQUES:
                        m = match(p, t, step, rng)
                        f = fatigue[f"{p.key}-{t}"]
                        score = m * fatigue_factor(f)
                        if best is None or score > best[0]:
                            best = (score, p.key, t, m)
                assert best is not None
                score, place_key, tech, m = best
                current_score = None
                for p in PLACES:
                    if p.key == current[0]:
                        current_score = match(p, current[1], step, rng) * fatigue_factor(fatigue[f"{current[0]}-{current[1]}"])
                        break
                # 如果最佳也很低，去 C 宽带“休息式修炼”
                if score < 0.85:
                    place_key, tech = "C", "宽带"
                if (place_key, tech) != current and (current_score is None or score > current_score * 1.15):
                    current = (place_key, tech)
                    switch_cooldown = 1
                    # 切换成本：本刻不修炼
                    daily_rows.append((day, strategy, cumulative, 0.0, np.mean(list(fatigue.values())), 0.0))
                    continue
                place_key, tech = current
            else:
                place_key, tech = current
        else:
            raise ValueError(strategy)

        key = f"{place_key}-{tech}"
        p = next(p for p in PLACES if p.key == place_key)
        m = match(p, tech, step, rng)
        f = fatigue[key]
        fam = familiarity[key]
        gain = BASE_GAIN * m * fatigue_factor(f) * fam
        cumulative += gain
        fatigue[key] = min(1.2, fatigue[key] + 0.014)
        familiarity[key] = min(1.0, familiarity[key] + 0.004)
        entropy_counts[key] += 1
        daily_rows.append((day, strategy, cumulative, m * fatigue_factor(f), np.mean(list(fatigue.values())), 0.0))
        choice_rows.append((day, hour, place_key, tech, m, f))

    daily = pd.DataFrame(daily_rows, columns=["day", "strategy", "cumulative", "efficiency", "mean_fatigue", "unused"])
    daily = daily.groupby(["day", "strategy"], as_index=False).agg(
        cumulative=("cumulative", "max"),
        efficiency=("efficiency", "mean"),
        mean_fatigue=("mean_fatigue", "mean"),
    )
    choices = pd.DataFrame(choice_rows, columns=["day", "hour", "place", "technique", "match", "fatigue"])
    counts = np.array(list(entropy_counts.values()), dtype=float)
    probs = counts / counts.sum()
    entropy = float(-(probs * np.log(probs + 1e-12)).sum())
    if entropy < 1e-9:
        entropy = 0.0
    summary = {
        "strategy": strategy,
        "final_cumulative": float(daily["cumulative"].max()),
        "mean_efficiency": float(daily["efficiency"].mean()),
        "mean_familiarity": float(np.mean(list(familiarity.values()))),
        "entropy": entropy,
        "used_combinations": int((counts > 0).sum()),
    }
    return daily, choices, summary


def best_fixed() -> tuple[str, str, float]:
    """离线枚举固定“地点×功法”的平均匹配度，找最优固定策略。"""
    rng = np.random.default_rng(SEED + 999)
    rows = []
    for p in PLACES:
        for t in TECHNIQUES:
            vals = [match(p, t, step, rng) for step in range(0, STEPS, 4)]
            rows.append((p.key, t, float(np.mean(vals))))
    rows.sort(key=lambda x: x[2], reverse=True)
    return rows[0][0], rows[0][1], rows[0][2]


def main() -> None:
    fixed_place, fixed_tech, fixed_mean = best_fixed()
    # 用真正的最优固定组合跑 fixed_best
    global PLACES
    strategies = ["linear", "fixed_best", "random", "tuned"]
    all_daily = []
    all_choices = []
    summaries = []
    for i, s in enumerate(strategies):
        daily, choices, summary = run_strategy(
            s, seed_offset=i, fixed_choice=(fixed_place, fixed_tech) if s == "fixed_best" else None
        )
        summary["fixed_choice"] = f"{fixed_place}-{fixed_tech}" if s == "fixed_best" else None
        all_daily.append(daily)
        all_choices.append(choices.assign(strategy=s))
        summaries.append(summary)

    daily = pd.concat(all_daily, ignore_index=True)
    choices = pd.concat(all_choices, ignore_index=True)
    save_df(daily, "exp1_daily")
    save_df(choices, "exp1_choices")

    # 反超日：tuned 累计超过 linear 的第一天
    pivot = daily.pivot(index="day", columns="strategy", values="cumulative")
    overtake = None
    for day in pivot.index:
        if pivot.loc[day, "tuned"] > pivot.loc[day, "linear"]:
            overtake = int(day)
            break

    summary = {
        "fixed_best_choice": f"{fixed_place}-{fixed_tech}",
        "fixed_best_mean_match": fixed_mean,
        "overtake_day": overtake,
        "strategies": summaries,
        "note": "数值为候选参数，不是平衡定案。",
    }
    save_json(summary, "exp1_summary")

    # 图 1：累计修为曲线
    fig, ax = plt.subplots(figsize=(8.6, 4.8))
    labels = {"linear": "线性：望气台·日功", "fixed_best": "最优固定组合", "random": "随机轮换", "tuned": "调谐：读势轮换"}
    for s in strategies:
        sub = daily[daily["strategy"] == s]
        ax.plot(sub["day"], sub["cumulative"] / 1e6, label=labels[s], linewidth=2)
    if overtake:
        ax.axvline(overtake, color="gray", linestyle="--", linewidth=1)
        ax.text(overtake + 0.3, ax.get_ylim()[1] * 0.92, f"第 {overtake} 天反超", fontsize=9)
    ax.set_xlabel("游戏日")
    ax.set_ylabel("累计修为（百万）")
    ax.set_title("E1 · 调谐策略在长期反超线性刷法")
    ax.legend(fontsize=8)
    save_fig(fig, "e1_cumulative")

    # 图 2：tuned 的地点/功法选择热图（按天×小时）
    tuned = choices[choices["strategy"] == "tuned"].copy()
    combo = tuned["place"] + "-" + tuned["technique"]
    combo_ids = {c: i for i, c in enumerate(sorted(combo.unique()))}
    tuned["combo_id"] = combo.map(combo_ids)
    grid = tuned.pivot_table(index="hour", columns="day", values="combo_id", aggfunc="first")
    fig, ax = plt.subplots(figsize=(10, 3.8))
    im = ax.imshow(grid.fillna(-1), aspect="auto", cmap="viridis", interpolation="nearest")
    ax.set_xlabel("游戏日")
    ax.set_ylabel("一天内时段（每格 4 刻）")
    ax.set_title("E1 · 调谐策略的地点/功法选择：没有一条固定路线")
    cbar = fig.colorbar(im, ax=ax, ticks=list(combo_ids.values()))
    cbar.ax.set_yticklabels(list(combo_ids.keys()), fontsize=7)
    save_fig(fig, "e1_choice_heatmap")

    # 图 3：平均效率柱状图
    fig, ax = plt.subplots(figsize=(6.8, 4.2))
    vals = [next(x for x in summaries if x["strategy"] == s)["mean_efficiency"] for s in strategies]
    ax.bar([labels[s] for s in strategies], vals, color=["#8c8c8c", "#6b8e23", "#b08d57", "#2e5e8c"])
    ax.set_ylabel("平均效率（相对基线）")
    ax.set_title("E1 · 平均效率：调谐 > 最优固定 > 线性")
    ax.tick_params(axis="x", labelrotation=15, labelsize=8)
    save_fig(fig, "e1_efficiency")

    print("E1 summary:", summary)


FIXED_CHOICE = ("A", "日")


if __name__ == "__main__":
    main()


