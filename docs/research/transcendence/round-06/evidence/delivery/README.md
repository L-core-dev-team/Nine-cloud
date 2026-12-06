# R06 发布前完整范围证据

prepublication-scan.json 记录全部实现、测试、报告、原始证据及扫描校准均已提交时的完整 R05 base 到 346fe3799041999d4cf26b305228c229effb158f 扫描，gitleaks 8.30.1 实际退出 0、零命中。原始 stdout 与工具/配置摘要保留。

本文件和扫描记录本身在其后提交，因此不假称包含在该次自引用范围中。最终发布前再次扫描包括本记录的完整范围，确切 final local HEAD、远端 code snapshot/完整交付两对 tree equality、Draft PR 及 exact-head CI 以该分支 Draft PR 正文的实际交付观察保存。

本地 gate 执行点、远端 code snapshot 和最终报告 head 各自明确；不能将本次扫描、旧 CI 或正文组件测试当作生产部署或新 T1 host 正向准入。

## 两张 PNG 的原字节分片

主仓上传 clear-main.png 的大载荷调用两次长时间没有返回；第二次等待 171.5 秒后中断，既无成功也无错误结果。独立 GET 尚未找到其预期 blob。另一张同量级的独立客户端截图尚未发起完整上传。没有权限/审批拒绝，不推断未公开的 API 体积上限。

为完成交付，两张原图以最多 256 KiB 的原字节分片保存在 binary-parts/。binary-storage.json 保存原文件长度、SHA-256、Git blob SHA 和全部分片的顺序、长度与摘要。没有图像重新编码、像素修改、模型生成或证据删节；原始浏览器/独立 manifest 完全保留。旧完整文件仍可从本地 d5d91cb 历史和原 capture 找到。

在仓库根执行以下命令，输出目录必须是尚不存在的绝对路径：

~~~sh
node docs/research/transcendence/round-06/evidence/delivery/restore-binary-evidence.mjs /absolute/path/to/new-r06-evidence
~~~

脚本先核对所有分片及重建后的原 SHA-256/Git blob SHA，再写入该新目录下的原相对路径，不覆盖现存文件。由此取得两张完整原 PNG。先前 archive manifest 仍描述原逻辑文件；分片层是后续明确记录的存储适配，不能说旧 manifest 原本就记录了分片。
