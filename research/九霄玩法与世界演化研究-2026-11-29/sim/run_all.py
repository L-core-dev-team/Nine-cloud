"""一键运行五个玩法模拟，并写出汇总。"""
from __future__ import annotations

import json
from pathlib import Path

from common import RESULTS
import exp1_cultivation
import exp2_breakthrough
import exp3_sect
import exp4_map
import exp5_tribulation


def main() -> None:
    print("=" * 60)
    print("E1 应天功")
    exp1_cultivation.main()
    print("=" * 60)
    print("E2 破境相变")
    exp2_breakthrough.main()
    print("=" * 60)
    print("E3 山门账")
    exp3_sect.main()
    print("=" * 60)
    print("E4 知图")
    exp4_map.main()
    print("=" * 60)
    print("E5 因果劫")
    exp5_tribulation.main()

    # 汇总关键数字，方便报告引用
    summary = {}
    for name in ["exp1_summary", "exp2_meta", "exp3_meta", "exp4_meta", "exp5_meta"]:
        path = RESULTS / f"{name}.json"
        if path.exists():
            summary[name] = json.loads(path.read_text(encoding="utf-8"))
    (RESULTS / "all_summary.json").write_text(
        json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
    )
    print("=" * 60)
    print("全部完成。结果在 sim/results，图在 figures。")


if __name__ == "__main__":
    main()
