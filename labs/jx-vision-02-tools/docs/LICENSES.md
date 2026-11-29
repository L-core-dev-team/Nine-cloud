# 许可证台账 · JX-VISION-02 动画工具

原则：

1. 只记录**实际安装**或**实际评估**过的工具，不把道听途说的许可写进台账。
2. 许可证以各包内 `LICENSE` / `package.json` 为准；本表是便于交接的摘要，不替代原文。
3. GPL 工具（FFmpeg、Blender、SuperCollider）只作为**独立可执行程序**使用，不链接进产品；其输出（MP4、EXR、PNG）不因工具许可而被 GPL 传染。
4. 本轮无付费订阅、无付费素材、无付费导出。

## 1. 实际安装的 npm 依赖

| 包 | 版本 | 许可 | 分发义务 / 备注 |
|---|---|---|---|
| three | 0.187.0 | MIT | 保留版权与许可声明 |
| tsl-textures | 3.0.5 | MIT | 保留声明；其生成图像可商用（上游明确） |
| gsap | 3.15.1 | GreenSock Standard License（“no charge”） | 免费商用；不得把 GSAP 本身作为竞争性动画产品转售；保留声明 |
| animejs | 4.5.0 | MIT | 保留声明 |
| @tweenjs/tween.js | 25.0.0 | MIT | 保留声明 |
| @dimforge/rapier3d-compat | 0.21.0 | Apache-2.0 | 保留 NOTICE/许可；修改文件需标注 |
| tone | 15.1.22 | MIT | 本轮未接入，仍随依赖安装 |
| node-web-audio-api | 2.3.0 | BSD-3-Clause | 保留版权与许可 |
| playwright-core | 1.63.0 | Apache-2.0 | 仅用于实验捕获；不随产品分发 |
| @theatre/core | 0.7.2 | Apache-2.0 | 本轮未接入；studio 为 AGPL-3.0，未安装 |
| culori | 4.0.2 | MIT | 本轮未接入 |

安装体积：`node_modules` 111.8 MiB（19 个包，含传递依赖）。

## 2. 作为独立工具使用

| 工具 | 版本 | 许可 | 使用方式 | 义务 |
|---|---|---|---|---|
| FFmpeg（gyan full build） | 8.1.1 | GPL（该构建） | 命令行编码、探测、解码校验、A/V 合流 | 若分发该二进制，需按 GPL 提供对应源码/构建信息；本轮只在本机使用 |
| Blender | 5.3.0 | GPL-2.0-or-later | 仅用其内置 Python 做 OCIO/EXR 核验 | 不分发 Blender 二进制；输出不受影响 |
| OpenColorIO | 2.5.0 | BSD-3-Clause | 随 Blender 内置，被调用 | 保留版权声明（若再分发） |
| OpenImageIO | 3.1.16 | Apache-2.0 | 随 Blender 内置，读写 EXR | 保留 NOTICE（若再分发） |
| OpenEXR | 3.x | BSD-3-Clause | EXR 容器 | 保留版权声明（若再分发） |
| Chromium（Playwright 1248） | 1248 | BSD-3-Clause 等 | 无头渲染 | 仅本机实验使用 |

## 3. 评估后未采用

| 工具 | 许可 | 未采用原因 |
|---|---|---|
| SuperCollider | GPL-3.0 | 会引入第二套音频栈；运行时目标是 Web Audio；GPL 运行时对产品分发不友好 |
| Ammo.js | zlib | 维护停滞、包装陈旧；Rapier 已覆盖且确定性更好 |
| Remotion | Remotion License（个人/≤3 人免费） | 许可本身可用；与现有 Playwright 逐帧管线重叠，安装成本约 200 MB |
| Motion Canvas | MIT | 时间轴 2D 专用，与现有 Canvas + FFmpeg 管线重叠 |
| Rive | runtime MIT / 编辑器订阅 | 无水印导出需付费，本轮无预算 |
| Theatre.js studio | AGPL-3.0 | 离线成片不需要运行时编辑器；AGPL 不适合作为产品依赖 |
| Blender MCP | MIT（社区版） | 有价值但本轮未验证，列入 R2 候选 |

## 4. 字体与素材

- 交互实验中的「言」「九霄卷宗」「神识初开」使用系统字体 **KaiTi**（Windows 自带），未打包、未再分发。其它机器缺字体会回退到 `serif`，字形会有差异；这是复现时的已知变量。
- 所有纹理、地形、噪声、声效均为程序化生成或种子噪声，不含第三方图片、音频采样。
- 产物中的中文文案为项目自写，不引用现有作品。

## 5. 结论

- 进入产品依赖的候选（Three.js、GSAP、Anime.js、Rapier、Tone.js、culori）均为 MIT/Apache-2.0/免费商用许可，可安全分发。
- GPL 工具保持在“外部工具”边界，不链接、不随包分发。
- 需要付费的 Rive 导出、Remotion 团队许可（>3 人）未触发；若 R2 团队扩大，需重新评估 Remotion。
