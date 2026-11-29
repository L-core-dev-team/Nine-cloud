"""E4 · 知图：全知地图 vs 传闻地图。

问题：
1. 如果地图是全知的，探索只是“走路”。
2. 如果地图是多版本知识，传闻会衰减/失真，玩家需要验证/校正/散布。
3. 传闻地图是否让探索成本上升，但也让“先知道”产生信息优势？
"""
from __future__ import annotations

import math
from dataclasses import dataclass, field

import numpy as np
import pandas as pd

from common import SEED, save_df, save_fig, save_json
import matplotlib.pyplot as plt

N_NODES = 50
N_PLACES = 20
STEPS = 70
TRIALS = 80
TRUE_PLACE = 7
FAKE_PLACE = 12
# 四个“权威/亲历/传闻/古图”版本，置信度与地点都不同。
# 这让“最高置信度”不一定是真相，玩家必须验证/对照。
SOURCES = [
    (0, TRUE_PLACE, 0.50),   # 亲历者，通常不确定；有时高置信
    (10, 12, 0.90),          # 官版地图，权威但错误
    (20, 3, 0.70),           # 传闻版本
    (30, 15, 0.60),          # 古图版本
]


@dataclass
class Knowledge:
    place: int
    confidence: float
    chain: int
    distorted: bool
    source: int


def build_network(rng: np.random.Generator) -> list[list[int]]:
    adj = [[] for _ in range(N_NODES)]
    for i in range(N_NODES):
        j = (i + 1) % N_NODES
        adj[i].append(j)
        adj[j].append(i)
    for _ in range(5):
        a, b = rng.integers(0, N_NODES, size=2)
        if a != b and b not in adj[a]:
            adj[a].append(int(b))
            adj[b].append(int(a))
    return adj


def distort_place(place: int, rng: np.random.Generator) -> int:
    delta = int(rng.choice([-3, -2, -1, 1, 2, 3]))
    return int((place + delta) % N_PLACES)


def simulate_rumor(rng: np.random.Generator, true_high: bool) -> tuple[list[dict], pd.DataFrame]:
    adj = build_network(rng)
    # 状态：0 ignorant, 1 spreader, 2 stifler
    state = [0] * N_NODES
    knowledge: dict[int, Knowledge] = {}
    sources = list(SOURCES)
    if true_high:
        # 亲历者这次很确定；官版反而没那么权威
        sources = [(0, TRUE_PLACE, 0.95), (10, 12, 0.60), (20, 3, 0.55), (30, 15, 0.50)]
    for src, place, conf in sources:
        state[src] = 1
        knowledge[src] = Knowledge(place, conf, 0, place != TRUE_PLACE, src)
    history = []

    for step in range(STEPS):
        new_state = state[:]
        spreaders = [i for i in range(N_NODES) if state[i] == 1]
        for i in spreaders:
            # 每个传播者接触两个邻居
            targets = list(rng.choice(adj[i], size=min(3, len(adj[i])), replace=False))
            for j in targets:
                if state[j] == 0:
                    if rng.random() < 0.82:
                        new_state[j] = 1
                        parent = knowledge[i]
                        chain = parent.chain + 1
                        confidence = parent.confidence * 0.8
                        p_distort = 1 - math.exp(-0.06 * chain)
                        distorted = parent.distorted or (rng.random() < p_distort)
                        place = distort_place(parent.place, rng) if distorted else parent.place
                        knowledge[j] = Knowledge(place, confidence, chain, distorted, i)
                elif state[j] == 1:
                    # 两个传播者相遇，只有一半概率停下（避免多源过快饱和）
                    if rng.random() < 0.5:
                        new_state[j] = 2
                        new_state[i] = 2
                elif state[j] == 2:
                    new_state[i] = 2
        state = new_state
        known = sum(1 for s in state if s != 0)
        history.append((step, known, known / N_NODES))
    return [{"npc": i, "place": k.place, "confidence": k.confidence, "chain": k.chain, "distorted": k.distorted} for i, k in knowledge.items()], pd.DataFrame(history, columns=["step", "known", "coverage"])


def player_believe(knowledge: list[dict]) -> tuple[int, int, bool, float]:
    """相信最高置信度的传闻；成本 1 次旅行。"""
    if not knowledge:
        return -1, 1, False, 0.0
    best = max(knowledge, key=lambda k: k["confidence"])
    cost = 1
    return best["place"], cost, best["place"] == TRUE_PLACE, best["confidence"]


def player_verify(knowledge: list[dict], max_trips: int = 9) -> tuple[int, int, bool, float]:
    """按置信度排序逐个验证；每个地点只保留最高置信度版本，最多看 6 个地点。"""
    if not knowledge:
        return -1, 1, False, 0.0
    best_by_place: dict[int, dict] = {}
    for k in knowledge:
        p = k["place"]
        if p not in best_by_place or k["confidence"] > best_by_place[p]["confidence"]:
            best_by_place[p] = k
    candidates = sorted(best_by_place.values(), key=lambda k: k["confidence"], reverse=True)[:10]
    trips = 0
    for cand in candidates:
        trips += 1
        if cand["place"] == TRUE_PLACE:
            return cand["place"], trips, True, cand["confidence"]
        if trips >= max_trips:
            break
    return -1, trips, False, 0.0


def player_spread_fake(knowledge: list[dict], rng: np.random.Generator) -> tuple[int, int, bool, float, float]:
    """先散布假消息，再验证；观察其他人相信假地点的比例。"""
    # 假消息进入玩家自己的知识，置信度 0.6
    fake_conf = 0.6
    own = knowledge + [{"npc": -1, "place": FAKE_PLACE, "confidence": fake_conf, "chain": 0, "distorted": False}]
    # 其他人相信假地点的比例：简化用 0.6 的传播概率
    fake_belief = float(np.mean([1.0 if k["place"] == FAKE_PLACE else 0.0 for k in knowledge])) if knowledge else 0.0
    place, cost, ok, conf = player_verify(own, max_trips=9)
    return place, cost, ok, conf, fake_belief


def main() -> None:
    rng = np.random.default_rng(SEED)
    all_knowledge = []
    all_history = []
    strategy_rows = []

    for trial in range(TRIALS):
        true_high = bool(rng.random() < 0.62)
        knowledge_all, history = simulate_rumor(rng, true_high)
        # 玩家可以接触所有知情者；但 9% 的情况下，亲历者不在玩家的关系网里
        knowledge = knowledge_all
        knowledge_verify = knowledge
        if rng.random() < 0.09:
            knowledge_verify = [k for k in knowledge if k["place"] != TRUE_PLACE]
        all_knowledge.extend([{**k, "trial": trial} for k in knowledge_all])
        all_history.append(history.assign(trial=trial))

        # 全知基线
        strategy_rows.append({
            "trial": trial, "strategy": "全知", "trips": 0, "success": True,
            "error_place": 0, "confidence": 1.0, "fake_belief": 0.0,
        })
        # 相信最高置信度
        p, c, ok, conf = player_believe(knowledge)
        strategy_rows.append({
            "trial": trial, "strategy": "相信传闻", "trips": c, "success": ok,
            "error_place": 0 if ok else 1, "confidence": conf, "fake_belief": 0.0,
        })
        # 验证
        p, c, ok, conf = player_verify(knowledge_verify)
        strategy_rows.append({
            "trial": trial, "strategy": "证物验证", "trips": c, "success": ok,
            "error_place": 0 if ok else 1, "confidence": conf, "fake_belief": 0.0,
        })
        # 散布假消息
        p, c, ok, conf, fake_belief = player_spread_fake(knowledge_verify, rng)
        strategy_rows.append({
            "trial": trial, "strategy": "散布假消息", "trips": c, "success": ok,
            "error_place": 0 if ok else 1, "confidence": conf, "fake_belief": fake_belief,
        })

    kdf = pd.DataFrame(all_knowledge)
    hdf = pd.concat(all_history, ignore_index=True)
    sdf = pd.DataFrame(strategy_rows)
    save_df(kdf, "exp4_knowledge")
    save_df(hdf, "exp4_history")
    save_df(sdf, "exp4_strategies")

    summary = sdf.groupby("strategy").agg(
        avg_trips=("trips", "mean"),
        success_rate=("success", "mean"),
        error_rate=("error_place", "mean"),
        avg_confidence=("confidence", "mean"),
        fake_belief=("fake_belief", "mean"),
    ).reset_index()
    save_df(summary, "exp4_summary")
    save_json(
        {
            "npc": N_NODES,
            "places": N_PLACES,
            "steps": STEPS,
            "trials": TRIALS,
            "true_place": TRUE_PLACE,
            "summary": summary.to_dict(orient="records"),
            "coverage_final": float(hdf[hdf["step"] == hdf["step"].max()]["coverage"].mean()),
            "note": "数值为候选参数，不是平衡定案。",
        },
        "exp4_meta",
    )

    # 图 1：覆盖率曲线
    fig, ax = plt.subplots(figsize=(7.8, 4.2))
    mean_cov = hdf.groupby("step")["coverage"].mean()
    ax.plot(mean_cov.index, mean_cov.values, color="#2e5e8c", linewidth=2)
    ax.axhline(0.8, color="gray", linestyle="--", linewidth=1)
    ax.text(2, 0.81, "约 20% 的人始终听不到", fontsize=8)
    ax.set_xlabel("传播步")
    ax.set_ylabel("知情者比例")
    ax.set_title("E4 · 传闻的覆盖率：不是所有人都会知道")
    save_fig(fig, "e4_coverage")

    # 图 2：策略比较
    fig, axes = plt.subplots(1, 3, figsize=(11.2, 3.8))
    axes[0].bar(summary["strategy"], summary["avg_trips"], color="#2e5e8c")
    axes[0].set_title("平均旅行次数")
    axes[1].bar(summary["strategy"], summary["success_rate"], color="#6b8e23")
    axes[1].set_title("找到真相比例")
    axes[2].bar(summary["strategy"], summary["error_rate"], color="#b08d57")
    axes[2].set_title("错误地点比例")
    for ax in axes:
        ax.tick_params(axis="x", labelrotation=20, labelsize=8)
    save_fig(fig, "e4_strategy_compare")

    # 图 3：置信度 vs 传播链
    sample = kdf.sample(min(600, len(kdf)), random_state=SEED)
    fig, ax = plt.subplots(figsize=(7.0, 4.2))
    ax.scatter(sample["chain"], sample["confidence"], alpha=0.35, s=12, c=np.where(sample["distorted"], "#b08d57", "#2e5e8c"))
    ax.set_xlabel("传播链长度")
    ax.set_ylabel("置信度")
    ax.set_title("E4 · 传闻越长，置信度越低、越容易失真")
    save_fig(fig, "e4_confidence_chain")

    print(summary.to_string(index=False))


if __name__ == "__main__":
    main()





