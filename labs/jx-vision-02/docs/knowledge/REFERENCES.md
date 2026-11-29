# REFERENCES

只列本库实际使用/核对过的来源；链接以官方页面/DOI 为准，若未来失效请以标题/作者检索。

## 大气与色彩

1. S. Hillaire, *A Scalable and Production Ready Sky and Atmosphere Rendering Technique*, EGSR 2020 / Computer Graphics Forum. PDF: https://sebh.github.io/publications/egsr2020.pdf
2. Blender Manual, *Sky Texture*: https://docs.blender.org/manual/en/latest/render/shader_nodes/textures/sky.html
3. F. García Liñán, *Physically-Based Sky and Atmosphere Rendering in Real-Time* (master thesis / fgarlin.com).
4. J. Wyman, P. Sloan, P. Shirley, *Simple Analytic Approximations to the CIE XYZ Color Matching Functions*, JCGT 2(1), 2013: https://jcgt.org/published/0002/02/01/
5. G. Sharma, W. Wu, E. N. Dalal, *The CIEDE2000 Color-Difference Formula*, Color Research & Application, 2005: https://doi.org/10.1002/col.20070

## 材质

6. K. E. Torrance, E. M. Sparrow, *Theory for Off-Specular Reflection from Roughened Surfaces*, JOSA 1967.
7. B. Walter, S. Marschner, H. Li, K. Torrance, *Microfacet Models for Refraction through Rough Surfaces*, EGSR 2007.
8. H. W. Jensen, S. R. Marschner, M. Levoy, P. Hanrahan, *A Practical Model for Subsurface Light Transport*, SIGGRAPH 2001: https://graphics.stanford.edu/papers/bssrdf/
9. Apple Human Interface Guidelines, *Materials*: https://developer.apple.com/design/human-interface-guidelines/materials

## 天文

10. J. Meeus, *Astronomical Algorithms* (2nd ed.), Willmann-Bell.
11. NOAA Global Monitoring Laboratory, *Solar Calculator*: https://gml.noaa.gov/grad/solcalc/

## 水体

12. J. Tessendorf, *Simulating Ocean Water*, SIGGRAPH course notes: https://people.cs.clemson.edu/~jtessen/reports/papers_files/coursenotes2004.pdf
13. M. Finch, *Effective Water Simulation from Physical Models*, GPU Gems 1, Ch. 1: https://developer.nvidia.com/gpugems/gpugems/part-i-natural-effects/chapter-1-effective-water-simulation-physical-models

## 地形

14. X. Mei, P. Decaudin, C. Hu, *Fast Hydraulic Erosion Simulation and Visualization on GPU*, Pacific Graphics 2007.
15. P. Beyer, *Implementation of a Drop-Based Erosion Algorithm* (2016), GitHub `dandrino/terrain-erosion-3-ways`.

## 灵气与天劫

16. L. Niemeyer, L. Pietronero, H. J. Wiesmann, *Fractal Dimension of Dielectric Breakdown*, Phys. Rev. Lett. 52, 1033 (1984): https://doi.org/10.1103/PhysRevLett.52.1033
17. L. I. Sedov, *Similarity and Dimensional Methods in Mechanics*; G. I. Taylor, *The Formation of a Blast Wave by a Very Intense Explosion*, 1950.

## 实时渲染与 HPC

18. W3C, *WebGPU Specification*: https://www.w3.org/TR/webgpu/
19. W3C, *WGSL Specification*: https://www.w3.org/TR/WGSL/
20. three.js, *WebGPURenderer / TSL*: https://threejs.org/docs/#api/en/renderers/WebGPURenderer
21. Taichi docs: https://docs.taichi-lang.org/
22. Numba docs: https://numba.pydata.org/
23. Rust WASM book: https://rustwasm.github.io/docs/book/
24. Academy Color Encoding System: https://acescentral.com/
25. AgX (Sobotka): https://github.com/sobotka/AgX

## 说明

- 本库没有把 `shturl.cc` 跳转链接当最终引用；上表为官方页面/DOI。
- Blender 5.3 的具体 API 行为以本机脚本与官方 manual 为准，不以记忆为准。
