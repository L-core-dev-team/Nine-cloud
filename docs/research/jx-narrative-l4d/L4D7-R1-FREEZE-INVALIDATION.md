# L4d.7-R1 旧冻结失效与重新批准说明

## 1. 失效对象

以下文件保留为历史证据，**不得用于 L4d.7-R1 新代码的正式实验**：

- 旧 L4d.6 正式冻结：
  `D:\jx-l4d-private\freeze\L4D6-FREEZE-FORMAL-24.json`
  SHA-256 `9781e5e5128e919f63257d8288621c9b93044d88b71626fd7164e6314bc28595`
- 旧 L4d.6 候选：
  `D:\jx-narrative-l4d-run-input-20261130\L4D6-FREEZE-CANDIDATE.json`
  SHA-256 `4be1488a8978fb615398d5c2e6571544b23982aff9aa135bc107d9ce05197a41`
- 旧批准记录、旧 dry-run、旧 transport/adapter 记录同样只作历史。

## 2. 失效原因

1. L4d.7-R1 修改了 Auditor 投影、Claim Prompt、确定性比较器和传输规范化，旧冻结的 `code.runnerSourceSha256` 与 `promptTemplateSha256` 不再匹配新提交。
2. 旧冻结没有 `auditorBinding` 字段；新 gate 要求 projection schema、prompt template、comparator contract、effective transport config 和 validation report SHA 全部绑定。旧文件会触发 `AUDITOR_BINDING_REQUIRED`。
3. 旧正式冻结所依据的第一轮 V-dev 结果是失败（TP0/FP1/FN7），不能作为新审查器已通过验证的证据。
4. 旧候选的 `status`/批准记录不能跨代码提交复用；任何新的正式冻结必须在新的干净提交上重新生成。

## 3. 重新批准顺序

1. 实现者已完成 L4d.7-R1 代码修复提交、推送和 CI（代码修复提交 `07de6a38f4ed6ceda1a8168d8136a8031334881e`，CI run `46673428431` success）；最终候选锚定包含状态更新的最终提交，具体 SHA 见私有交接。
2. 独立 Operator 在同一干净提交上执行第二轮 V-dev（最多一次，¥3.5 上限），生成 validation report；报告失败或 coverage 不完整即停止。
3. 若 V-dev 达到原有门槛，独立 Operator 执行 V-final 一次性验证（¥3.5 上限），生成最终 validation report SHA。
4. Operator 生成新的正式冻结候选，填入 `auditorBinding.validationReportSha256`，保持 `CANDIDATE_NOT_APPROVED`。
5. 负责人刘佑林审阅候选文件、SHA、验证报告和费用账本，明确批准后才可把状态改为 `FROZEN_BEFORE_LIVE` 并填写批准人/时间。
6. 只有批准后的新冻结才可跑正式 gate；旧冻结、旧候选、旧 dry-run 不得复用。

## 4. 不得做的事

- 不得把旧 `FROZEN_BEFORE_LIVE` 状态复制到新候选；
- 不得用 fixture 报告替代 V-dev 报告；
- 不得删除第一轮 V-dev 费用或重置共享账本；
- 不得为提高指标扩大未授权的秘密披露；
- 不得合并 main、修改 Canon/生产配置、触碰 `Nine-cloud-Yingjie` 或 UI 线 R2-A++；
- 不得删除 #129 的 `NOT_ADOPTED` 历史证据。
