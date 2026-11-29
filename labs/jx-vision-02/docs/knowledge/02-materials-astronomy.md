# 02 光学材质与天文

## 1. 介电 Fresnel

两种介质界面（\(n_1,n_2\)），非偏振反射率：

\[
r_s=\frac{n_1\cos\theta_i-n_2\cos\theta_t}{n_1\cos\theta_i+n_2\cos\theta_t},\quad
r_p=\frac{n_1\cos\theta_t-n_2\cos\theta_i}{n_1\cos\theta_t+n_2\cos\theta_i},\quad
R=\frac{r_s^2+r_p^2}{2}.
\]

- 适用：光滑界面、可见光、无吸收；\(n_2\) 可为复数（金属）但公式要换成复折射率。
- 近似：Schlick \(R=R_0+(1-R_0)(1-\cos\theta)^5\) 在掠射角误差可达数个百分点；九霄的水面/玻璃建议用精确式，布料/皮肤可用 Schlick。
- 成本：每像素几次三角/幂运算；可预积分成 1D LUT（\(\cos\theta\)）。
- 艺术：Fresnel 是“水感/玻璃感”的第一来源；没有它，再好的反射也像塑料。

## 2. 微表面 BRDF

Cook-Torrance：

\[
f_r=\frac{D(h)\,F(\theta_i,\theta_o)\,G}{4\cos\theta_i\cos\theta_o},
\]

- \(D\)：GGX 法线分布 \(D(h)=\alpha^2/(\pi((n\cdot h)^2(\alpha^2-1)+1)^2)\)，\(\alpha=r^2\)。
- \(F\)：Fresnel（可 Schlick）。
- \(G\)：几何遮挡项；实时常用 Smith/height-correlated。
- 能量守恒：单次散射 GGX 在高粗糙度下会损失能量，需补偿或多重散射项；九霄的“湿石/玉”可用“GGX + 少量 Lambert”混合。

**折射**：粗糙表面折射用 Walter et al. 2007 的 microfacet 折射模型；实时简化为“屏幕空间折射 + 粗糙度模糊 + Fresnel 混合”。色散用 Cauchy：

\[
n(\lambda)=A+\frac{B}{\lambda^2}+\frac{C}{\lambda^4},
\]

每通道采样 3 个 λ，得到 RGB 色散；成本 ×3，建议只给主角法器/水晶。

**次表面散射**：Jensen 2001 偶极子近似：

\[
L_d(x_o,\omega_o)=\frac{1}{4\pi}\left[\frac{e^{-\sigma_{tr}' d}}{...}\right]
\]

实时用“厚度图 + 预积分 diffusion profile + 屏幕空间模糊”近似；玉、叶、耳廓、指尖可用。真实 BSSRDF 需要体积路径追踪，R2 不做。

## 3. 液态玻璃与沉浸光感

Apple Liquid Glass 是**设计语言**，不是物理模型：高透射 + 边缘折射 + 背景模糊 + 高光/阴影 + 轻微色散。技术拆解：

- 透射：`transmission` + IOR 1.5 + 薄壁；背景通过屏幕空间折射采样。
- 模糊：mip 链/高斯近似，模糊半径随厚度变化。
- 边缘：Fresnel 增强 + 法线扰动；厚度用 SDF/距离场。
- 高光：环境探针 + 矩形光；不是物理正确，但视觉成立。
- 性能：全屏模糊 + 折射采样是带宽大户；移动端降级为“半透明 + 边缘高光”。

九霄的“沉浸光感”可定义为：**低对比背景 + 大面积柔光 + 少量高光**，用 ACES/AgX 压高光，不要靠 Bloom 堆叠。

## 4. 天文

`packages/world` 现状：太阳位置用低精度公式：

\[
\lambda=\frac{2\pi(d-80)}{365.2422},\quad
\delta=\asin(\sin\varepsilon\sin\lambda),\quad
H=\text{地方平太阳时角},
\]

\[
\sin h=\sin\phi\sin\delta+\cos\phi\cos\delta\cos H.
\]

- 缺：时差方程（EoT）、大气折射（地平线附近 ~0.5°）、月球轨道倾角（5.1°）与中心差（evection/variation）。
- 月相：平朔望月简化 \(k=(1-\cos(\text{elong}))/2\)，未含月球轨道倾角，因此“月相角”与真实日期可能差半天到一天。
- 恒星：需要赤经/赤纬 + 春分点 + 岁差；`stars` 目前是占位/简化，不足以做“真实星空”。
- 季节：北半球节气可用太阳黄经每 15° 定义；虚构世界可用“双星/三星”但必须重算年长度与节气。

**历法设计规则（虚构层）**：
1. 先定“年长度”与“朔望月”是否可公度；不可公度就必须有闰。
2. 闰规则要写进 Canon（谁观测、谁宣布、误差如何累积）。
3. 节气/月相/潮汐的耦合要标注“设定”，不要复用现实公式冒充。
4. `packages/world` 的 `calendar` 应把“设定参数”与“天文计算”分开，避免把虚构历法写成物理。

## 5. 选型

| 技术 | 层 | 成本 | R2 建议 |
|---|---|---|---|
| 精确 Fresnel | L1 | 低 | 水面/玻璃默认 |
| GGX + Smith | L1/L2 | 中 | 主力 BRDF |
| 粗糙折射 | L2 | 中高 | 仅主角水体/法器 |
| Cauchy 色散 | L1 | ×3 | 水晶/棱镜 |
| 偶极子 SSS | L2 | 高 | 玉/叶用近似 |
| 液态玻璃 | L3 | 中 | UI/法器外壳，不做物理宣称 |
| 低精度太阳 | L2 | 极低 | 现有 `world` 可继续，但标注误差 |
| 真实星空 | L1 | 中 | R3 再做，需赤道坐标与岁差 |
