# 03 水体与地形

## 1. Gerstner 波

参数化表面：

\[
P(x_0,y_0)=p_0+\sum_i Q_i A_i \mathbf d_i\cos\theta_i
+\left(0,0,\sum_i A_i\sin\theta_i\right),
\quad \theta_i=k_i\mathbf d_i\cdot p_0-\omega_i t+\phi_i.
\]

- 深水色散 \(\omega^2=gk\)；\(Q_i\) 控制水平位移（choppiness）。
- 法线由切向量叉积解析求得；Jacobian：

\[
J=\left(1-\sum Q_iA_ik_id_{ix}^2\sin\theta_i\right)
\left(1-\sum Q_iA_ik_id_{iy}^2\sin\theta_i\right)
-\left(\sum Q_iA_ik_id_{ix}d_{iy}\sin\theta_i\right)^2.
\]

- **J>0 是硬约束**；J<0 表示表面自交/法线翻转。实验中 choppy=0.3、12 波时 J_min=0.488，无折叠；choppy 过大即折叠。
- 成本：12 波、256²，CPU 毫秒级；GPU 顶点/片元可实时代价极低。
- 艺术：河流、渡槽、近岸涌浪；方向性明确，比 FFT 更“可导演”。

## 2. FFT 海面

Phillips 谱：

\[
P_h(\mathbf k)=A\frac{\exp(-1/(kL)^2)}{k^4}|\mathbf k\cdot\mathbf w|^2
\exp(-k^2l^2),
\]

\[
h(\mathbf x,t)=\sum_{\mathbf k}\left[h_0(\mathbf k)e^{i\omega t}+h_0^*(-\mathbf k)e^{-i\omega t}\right]e^{i\mathbf k\cdot\mathbf x}.
\]

- 256²、40 m 域、RMS 0.35 m，单帧 FFT + 谱微分 **12–13 ms**（CPU NumPy）。
- 线性深水波，浅水/破碎需补非线性；近景细节仍需 Gerstner/法线贴图。
- 艺术：开阔海、远景观感；九霄的“海战/渡海”可用 3 级联。

## 3. 河道回水（渡槽淤浅）

矩形断面 Manning：

\[
Q=\frac{1}{n}A R^{2/3}S^{1/2},\quad A=by,\ R=\frac{by}{b+2y}.
\]

渐变流方程（x 向下游）：

\[
\frac{dy}{dx}=\frac{S_0-S_f}{1-Fr^2},\quad
S_f=\left(\frac{nQ}{AR^{2/3}}\right)^2,\quad
Fr^2=\frac{Q^2b}{gA^3}.
\]

从下游控制断面向上游积分时符号取反。实验：Q=18 m³/s、b=7 m、n=0.03、S0=0.0012，正常水深 1.93 m，下游控制 2.2 m（M1 壅水）；淤浅 b=5.2 m、n=0.038 时，1 km 处水深从 1.98 m 抬到 2.85 m，**壅水 +0.87 m**。

- 这是 1D 近似，不含弯道二次流、泥沙输移、溃坝；但足够做“淤浅→上游水位上升→渡槽被淹”的叙事链。
- 成本：CPU 毫秒级；可做成编辑器工具，不进实时渲染。

## 4. 焦散

几何光学：太阳光在波面折射，落到河床。用 Snell + Fresnel 透射，按曲面面积压缩加权 splat：

\[
w=T_f(\theta_i)\frac{\cos\theta_i}{\cos\theta_t}.
\]

实验：10 m 域、1.5 m 深、256² 采样，焦散 max/mean≈5.9，p99≈3.6，>2 倍面积 12%，<0.5 倍面积 31%。亮纹来自波面曲率聚焦。

- 不含衍射、气泡、泥沙吸收；真实河床焦散还会被水面多次反射调制。
- R2 建议：离线烘 512² 焦散序列（按流速平移/旋转），运行时投影到河床；不要每帧算折射。

## 5. 地形

- **fBm**：多倍频噪声，振幅按 \(2^{-H}\) 衰减；本实验 4 octave + 宽高山体 + ridged 脊线。
- **雨滴侵蚀**（Beyer 2016 简化）：液滴按坡度加速，携带容量 \(C=\max(-\Delta h,\epsilon)\,speed\,water\,k\)；沉积/侵蚀用 brush 半径 2。120k 滴、30 步、256²，Numba **1.25 s**，平均 |ΔH| 0.725 m、p99 4.06 m。
- **D8 汇流**：优先洪泛填洼 + 最陡下降 + 按高程降序累积；0.25 s。河网密度 10.8 km/km²，最大 Strahler 3（阈值 200 格）。
- **植被适生度**：坡度、海拔、离河湿度三因子相乘，适生区 55.4%。
- 已知伪影：D8 产生直线段；填洼抬高真实洼地；雨滴侵蚀无岩性分层。

## 6. 选型

| 技术 | 用途 | 成本 | 建议 |
|---|---|---|---|
| Gerstner 4–8 波 | 河流/渡槽 | 极低 | R2 默认 |
| FFT 3 级联 | 开阔海 | 中 | R3 |
| 1D 回水 | 叙事/编辑器 | 毫秒 | 工具链 |
| 焦散烘焙 | 河床光斑 | 离线 | R2 |
| fBm + 侵蚀 | 地形底稿 | 秒级 | 离线烘 512² |
| D8 + Strahler | 河网/生态 | 秒级 | 离线 |
| 植被适生度 | 分布先验 | 秒级 | R2 密度图 |
