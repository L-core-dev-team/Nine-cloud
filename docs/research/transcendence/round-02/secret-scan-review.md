# R02 发布后凭据扫描复核

## 实际失败与固定对象

Draft [PR152](https://github.com/L-core-dev-team/Nine-cloud/pull/152) 第一轮 [CI46829883554](https://github.com/L-core-dev-team/Nine-cloud/actions/runs/46829883554) 在 `Secret scan` 门禁失败，后续步骤未执行。对象为发布 head `18e7b9348e82eea134b51a0d8ea05ec4fa705d43`，基线 `177d60f0584606e22e44ecfbef2099e322e373bf`。本地已有游戏验证不能覆盖此失败。

使用同 CI 固定的 gitleaks 8.30.1，下载官方 Linux x64 发布包并校验其固定 SHA-256 `551f6fc83ea457d62a0d98237cbad105af8d557003051f41f3e7ca7b3f2470eb`，在原配置下重扫同一提交范围，真实得到退出 1、37 个 `generic-api-key` 命中。仅保存脱敏日志和位置元数据，不重复记录命中值。

| 已发布证据文件 | 实际命中 | JSON 全部 UUIDv4 请求 ID 字段 |
| --- | ---: | ---: |
| final-browser.json | 17 | 18 |
| browser-first-dom-whitespace-fail.json | 3 | 4 |
| browser-intermediate-before-label-review.json | 17 | 18 |

三者均在本目录 `evidence/`。扫描命中数不同于字段总数，不能混用。

## 来源、用途及交叉复核

根任务逐条确认 37 个命中均为独占整行的 `idempotencyKey` UUIDv4。未参与本次扫描规则修改的 `/root/yingjie_audit` 另行只读核对发布提交的实际 blobs、行号及产生/消费代码；37/37 命中全部位于 `turns[].receipt.idempotencyKey`，没有候选摘要、令牌字段或同一行第二字段。该审查者参与过 R02 投影实现，因此此处称为独立于扫描修改的交叉复核，不冒称整轮独立验收。

发布对象中的来源与用途为：

- `apps/web/src/storage.ts` 的 `createIdempotencyKey()` 生成 UUIDv4；`CloudGame.tsx` 为实际行动调用它。
- `tests/e2e/transcendence-r02.mjs` 经真实 UI 发送行动后保存 HTTP 返回的 receipt，再将 `turns` 格式化为 JSON。
- `apps/api/src/routes/games.ts` 的行动与回执恢复入口均先验证 owner 及存档归属，再使用此键执行或查询。该字段用于请求去重、回执关联，不授予身份或存档权限。
- 三份报告来自本次拥有的临时 PostgreSQL 与测试账户，无真实用户或生产凭据。

因此将这 37 处判定为误报，有实际来源与认证路径证据。没有给不在 findings 中的 artifact hash 添加例外。

## 最小修正与真实正反控制

保留 `useDefault=true`。只在继承的 `generic-api-key` 单条规则下增加 allowlist：精确三个完整文件路径与整行唯一 `idempotencyKey` 小写 UUIDv4 表达式必须同时匹配 (`condition=AND`, `regexTarget=line`)。没有目录排除、全局 UUID stopword、提交排除或关闭其他规则，也没有改写已发布历史。

用修正配置对同一旧发布范围再次运行正式 `scripts/audit/secret-scan.mjs`，退出 0。新增正式 Node 测试在自有临时 Git 仓库中调用同一个真实扫描器，执行 8 个控制场景：

| 控制 | 预期／实际 |
| --- | --- |
| 三个精确文件各自的合法整行请求 UUID | 3/3 放行 |
| 同文件其他字段、非 UUID 值、其他路径、同一行额外字段、同文件 provider token | 5/5 阻断 |

最后一个控制只断言扫描退出失败，准确结论是 provider token 仍被阻断，不据此单独宣称某个特定上游 RuleID 命中。全部输出同时断言不会回显 fixture 值。原有真实扫描正反例也通过：合计 2 个 Node 测试通过，其中新增测试包含上述 8 个场景。

命令（`GITLEAKS_BIN` 指向已核对的 8.30.1）：

```sh
node scripts/audit/secret-scan.mjs --base 177d60f0584606e22e44ecfbef2099e322e373bf --head 18e7b9348e82eea134b51a0d8ea05ec4fa705d43
node --test scripts/audit/secret-scan.test.mjs
```

原始 [位置元数据](evidence/secret-scan-first-metadata.json)、[失败脱敏日志](evidence/secret-scan-first-redacted.log)、[原范围修正后日志](evidence/secret-scan-corrected-range.log)、[正反控制日志](evidence/secret-scan-boundary-tests.log) 均保存。此后提交只涉及扫描配置、其测试与证据文档，游戏运行时代码仍是既有已验证 code tree。

## 状态边界

上述是实际本地原范围扫描与控制结果；修正提交的最终 head/tree、重新 fetch 核验和远端 CI 结果记录在 PR152 的交付检查点。首轮远端失败仍保留。不得将本地通过、R01 CI success 或重新触发运行解释为本候选远端全部通过。
