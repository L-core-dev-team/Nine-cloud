# 模拟实验运行说明

五个实验对应报告 `06-模拟实验与结果.md`：

| 脚本 | 实验 | 主要输出 |
|---|---|---|
| `exp1_cultivation.py` | E1 应天功 | `results/exp1_daily.csv`、`exp1_summary.json`、`figures/e1_*.png` |
| `exp2_breakthrough.py` | E2 破境 | `results/exp2_players.csv`、`exp2_summary.csv`、`exp2_meta.json` |
| `exp3_sect.py` | E3 山门账 | `results/exp3_sect.csv`、`exp3_summary.csv`、`exp3_meta.json` |
| `exp4_map.py` | E4 知图 | `results/exp4_*.csv/json` |
| `exp5_tribulation.py` | E5 因果劫 | `results/exp5_summary.csv`、`exp5_meta.json` |

## 运行

```bash
cd sim
python -m pip install -r requirements.txt
python run_all.py
```

固定随机种子 `20261129`。所有参数在各脚本顶部；修改后重跑即可。

## 说明

- `results/exp2_history.csv`、`results/exp5_paths.csv`、`results/exp1_choices.csv` 是逐路径/逐刻的大文件，未提交；运行脚本会重新生成。
- 图表输出到 `../figures/`。
- 这些是玩具模型，不是平衡定案；参数用于说明行为差异，不是游戏数值。
