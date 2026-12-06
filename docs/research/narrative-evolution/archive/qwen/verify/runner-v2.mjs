/**
 * Qwen-execution 设计原型：实验运行器 v2（仅合成验证用，无网络、无凭据、不触碰真实账本/日志）。
 * 相对 G1 dispatch.mjs 的实质改动：
 *  1. 停止原因三级分类：GLOBAL（全实验）/ DOMAIN（单供应商故障域）/ CELL（格内数据失败，继续）。
 *  2. 结构化传输结果：失败必须带 phase + errorClass，禁止裸 catch 吞错误；意外 throw 保守归 UNCERTAIN 且保留信息。
 *  3. 未知费用 = phase 作用域隔离 + 预算负债，按策略选择 继续/停域/停全局；对账出口见 ledger-v2.resolveUnknown。
 *  4. 供应商故障域：ACTIVE / SUSPENDED / CIRCUIT_OPEN；一个供应商的事故不再杀死其他供应商的格。
 *  5. 配对块调度：pair 顺序与臂内顺序均由承诺盐随机化，中断时最大化完整配对（对抗中断偏差）。
 *  6. 启动健康检查注入位（免费非生成探针），失败只阻止对应域启动，不消耗一次性票据。
 *  7. 日志 append-only + fsync，durable 顺序与 v1 一致（response → settle → done）；claim 一次性；
 *     恢复检查区分七种崩溃窗口，不确定请求永不重发。
 * 本文件是设计原型，不是对正式工程的修改。
 */
import { createHash, createHmac } from 'node:crypto';
import { mkdir, open, readFile } from 'node:fs/promises';
import { join } from 'node:path';

const digest = b => createHash('sha256').update(b).digest('hex');
const hmac = (salt, text) => createHmac('sha256', Buffer.from(salt, 'hex')).update(text).digest('hex');

export const policyV2 = Object.freeze({
  version: 'G2_LOCAL_CONTROL_V2_PROTO',
  maxCalls: 32, capCny: 1, maxInFlightPerProvider: 1, maxRetries: 0, maxReplacementCalls: 0,
  /** QUARANTINE_AND_CONTINUE_UNDER_CAP | STOP_DOMAIN | STOP_GLOBAL */
  unknownPolicy: 'QUARANTINE_AND_CONTINUE_UNDER_CAP',
  domainCircuitThreshold: 2,
  preSendRelease: true,
  schedule: 'PAIR_BLOCK',
  globalStopTriggers: ['APPROVAL_EXPIRED', 'TOTAL_LIABILITY_CAP', 'LEDGER_BREACH', 'OPENING_DRIFT', 'CLAIM_CONFLICT', 'JOURNAL_FAILURE', 'BINDING_DRIFT', 'UNKNOWN_GLOBAL_POLICY'],
  domainStopTriggers: ['TRANSPORT_UNCERTAIN', 'USAGE_ANOMALY', 'SERVED_MODEL_DRIFT', 'PROVIDER_AUTH_OR_BALANCE', 'PROVIDER_REJECTED_FROZEN_BODY', 'CIRCUIT_OPEN', 'PROVIDER_CAP'],
});

/** 可证明未发出（请求字节未完整写出且无响应头）的错误类；其余一律保守 UNCERTAIN。 */
export const PROVABLY_PRE_SEND = new Set(['ENOTFOUND', 'EAI_AGAIN', 'ECONNREFUSED', 'EHOSTUNREACH', 'ENETUNREACH', 'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT', 'ERR_TLS_CERT_ALTNAME_INVALID']);
export function classifyUnexpectedThrow(error) {
  const code = error?.code ?? error?.cause?.code ?? null;
  return { kind: 'FAILURE', phase: 'unknown', errorClass: code && PROVABLY_PRE_SEND.has(code) ? 'PROVABLY_PRE_SEND' : 'UNCERTAIN', code: code ?? 'UNCLASSIFIED', message: String(error?.message ?? error).slice(0, 200) };
}

const prefix = i => String(i).padStart(2, '0');
async function durable(path, value) {
  const file = await open(path, 'wx', 0o600);
  try { await file.writeFile(JSON.stringify(value, null, 2) + '\n'); await file.sync(); } finally { await file.close(); }
}
const optional = async path => { try { return JSON.parse(await readFile(path, 'utf8')); } catch (e) { if (e.code === 'ENOENT') return null; throw e; } };

/** 配对块调度：16 对（case×model），对顺序与臂内顺序均由承诺盐决定。 */
export function pairBlockSchedule(cells, salt) {
  const pairs = new Map();
  for (const cell of cells) {
    const key = cell.taskId + '|' + cell.model;
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push(cell);
  }
  const ordered = [...pairs.entries()].sort((a, b) => hmac(salt, 'pair|' + a[0]).localeCompare(hmac(salt, 'pair|' + b[0])));
  return ordered.flatMap(([, pair]) => pair.sort((a, b) => hmac(salt, 'arm|' + a.id).localeCompare(hmac(salt, 'arm|' + b.id))));
}
/** G1 原调度（盐化哈希全排序），仅用于中断偏差对照。 */
export function hashOrderSchedule(cells, salt) {
  return [...cells].sort((a, b) => hmac(salt, a.id).localeCompare(hmac(salt, b.id)));
}

/**
 * transport 注入契约（结构化，永不裸抛）：
 *  {kind:'RESPONSE', http, raw, truncated?}
 *  {kind:'FAILURE', phase:'dns'|'tcp'|'tls'|'send'|'headers'|'body'|'timeout', errorClass:'PROVABLY_PRE_SEND'|'UNCERTAIN', code, message}
 * meter 注入：(cell, parsed) => {costCny:number|null, withinBound:boolean}
 * validate 注入：(cell, parsed) => 'LITERARY' | 协议失败码（确定性交付校验，对应 parseDraft/renderDraft）
 * identity 注入：(cell, parsed) => boolean（servedModel/service_tier 核对）
 */
export async function runExperiment({
  runId, experimentId, packet, ledger, ledgerOpeningSha, manifestSha, cells, ticket, policy = policyV2,
  salt, transport, meter, validate, identity, healthProbes = null, testFault = null, priorCommitment = null,
}) {
  if (cells.length !== ticket.approvedMaxCalls || new Set(cells.map(c => c.id)).size !== cells.length) throw Error('G2_CELL_GATE');
  if (Date.parse(ticket.expiresAt) <= Date.now()) throw Error('G2_APPROVAL_EXPIRED');
  if (digest(await readFile(ledger.path)) !== ledgerOpeningSha) throw Error('G2_LEDGER_OPENING_DRIFT');
  const claim = ledger.path + '.' + experimentId + '.claim';
  await durable(claim, { experimentId, manifestSha, runId, startedAt: new Date().toISOString() }); // wx：一次性，重入 EEXIST
  const journal = join(packet, 'journal-' + runId);
  await mkdir(journal, { recursive: true });
  const schedule = policy.schedule === 'PAIR_BLOCK' ? pairBlockSchedule(cells, salt) : hashOrderSchedule(cells, salt);
  const scheduleCommitment = digest(JSON.stringify(schedule.map(c => c.id)));

  const domains = {};
  for (const cell of cells) if (!domains[cell.provider]) domains[cell.provider] = { status: 'ACTIVE', reason: null, consecutiveUncertain: 0, skipped: 0 };

  // 启动健康检查（免费非生成探针，注入）：失败只阻止对应域，不消耗票据格。
  const launchHealth = {};
  if (healthProbes) for (const provider of Object.keys(domains)) {
    const probe = await healthProbes(provider);
    launchHealth[provider] = probe;
    if (!probe.ok) { domains[provider].status = 'SUSPENDED'; domains[provider].reason = 'LAUNCH_HEALTH_FAILED:' + probe.code; }
  }

  const rows = new Map();
  let stop = null;
  const file = (index, suffix) => join(journal, prefix(index) + '.' + suffix + '.json');
  const indexOf = new Map(schedule.map((c, i) => [c.id, i]));
  const notRun = cell => ({ id: cell.id, state: 'NOT_RUN', outcome: null, costCny: null, costState: null });

  try {
    for (const cell of schedule) {
      const index = indexOf.get(cell.id);
      const domain = domains[cell.provider];
      if (stop) { rows.set(cell.id, notRun(cell)); continue; }
      if (domain.status !== 'ACTIVE') {
        domain.skipped += 1;
        rows.set(cell.id, { id: cell.id, state: 'SKIPPED_DOMAIN', outcome: null, costCny: null, costState: null, domainReason: domain.reason });
        await durable(file(index, 'done'), { id: cell.id, state: 'SKIPPED_DOMAIN', reason: domain.reason });
        continue;
      }
      // ---- GLOBAL 门 ----
      if (Date.parse(ticket.expiresAt) <= Date.now()) { stop = 'APPROVAL_EXPIRED'; rows.set(cell.id, notRun(cell)); continue; }
      const snapshot = await ledger.snapshot();
      if (snapshot.breaches.length) { stop = 'LEDGER_BREACH'; rows.set(cell.id, notRun(cell)); continue; }
      const liability = snapshot.total.spentCny + snapshot.total.reservedCny;
      if (liability + cell.worstCny > ticket.approvedMaxSpendCny + 1e-9) { stop = 'TOTAL_LIABILITY_CAP'; rows.set(cell.id, notRun(cell)); continue; }
      if (policy.unknownPolicy === 'STOP_GLOBAL') {
        const own = await ledger.phaseUnknown(experimentId);
        if (own.calls > 0) { stop = 'UNKNOWN_GLOBAL_POLICY'; rows.set(cell.id, notRun(cell)); continue; }
      }
      // ---- DOMAIN 门 ----
      const providerCap = snapshot.caps.providers[cell.provider];
      const providerLiability = snapshot.providers[cell.provider].spentCny + snapshot.providers[cell.provider].reservedCny;
      if (providerCap && providerLiability + cell.worstCny > providerCap.maxCny + 1e-9) {
        domain.status = 'SUSPENDED'; domain.reason = 'PROVIDER_CAP'; domain.skipped += 1;
        rows.set(cell.id, { id: cell.id, state: 'SKIPPED_DOMAIN', outcome: null, costCny: null, costState: null, domainReason: domain.reason });
        await durable(file(index, 'done'), { id: cell.id, state: 'SKIPPED_DOMAIN', reason: domain.reason });
        continue;
      }
      // ---- 预留先于发送（继承 v1 不变量）----
      await durable(file(index, 'dispatch'), { id: cell.id, attempt: 1, requestSha256: cell.bodySha256, maxCny: cell.worstCny });
      const reservation = await ledger.reserve({ provider: cell.provider, estimateCny: cell.worstCny, phase: experimentId, cellId: cell.id, attempt: 1 });
      await durable(file(index, 'reservation'), { id: reservation.id, cell: cell.id });
      if (testFault) await testFault({ phase: 'after-reserve-before-response', index, cellId: cell.id });
      const started = performance.now();
      let outcome;
      try { outcome = await transport(cell); }
      catch (error) { outcome = classifyUnexpectedThrow(error); } // 意外 throw 保守归 UNCERTAIN，且保留错误信息
      const durationMs = Math.round(performance.now() - started);

      // ---- 分类：计算 row 与结算额，统一 durable 出口 ----
      let row, settleAmount;
      const suspend = reason => { domain.status = 'SUSPENDED'; domain.reason = reason; };
      const circuit = () => { domain.consecutiveUncertain += 1; if (domain.consecutiveUncertain >= policy.domainCircuitThreshold && domain.status === 'ACTIVE') { domain.status = 'CIRCUIT_OPEN'; domain.reason = 'CIRCUIT_OPEN'; } };
      const quarantinePolicy = () => {
        if (policy.unknownPolicy === 'STOP_GLOBAL') stop = 'TRANSPORT_UNCERTAIN';
        else if (policy.unknownPolicy === 'STOP_DOMAIN') suspend('TRANSPORT_UNCERTAIN');
      };
      if (outcome.kind === 'FAILURE') {
        if (outcome.errorClass === 'PROVABLY_PRE_SEND' && policy.preSendRelease) {
          settleAmount = 0; // 可证明未发出：零费用已知，证据=错误类+阶段
          row = { id: cell.id, state: 'NOT_SENT_RELEASED', outcome: 'TRANSPORT_PRE_SEND', costCny: 0, costState: 'RELEASED', transport: outcome, durationMs };
          circuit();
        } else {
          settleAmount = null; // 保守未知隔离
          row = { id: cell.id, state: 'QUARANTINED', outcome: 'TRANSPORT_UNCERTAIN', costCny: null, costState: 'UNKNOWN', transport: outcome, durationMs };
          circuit(); quarantinePolicy();
        }
      } else {
        let parsed = null;
        try { parsed = JSON.parse(outcome.raw); } catch { /* 保持 null */ }
        const usage = meter(cell, parsed);
        if (outcome.http !== 200) {
          const definitive = [400, 401, 402, 422].includes(outcome.http);
          if (definitive && usage.costCny === null) {
            settleAmount = 0; // 确定性拒绝（推理前拒绝）：零费用已知，证据=httpStatus
            row = { id: cell.id, state: 'FINALIZED', outcome: 'HTTP_REJECTED', costCny: 0, costState: 'KNOWN', http: outcome.http, durationMs };
            suspend(outcome.http === 401 || outcome.http === 402 ? 'PROVIDER_AUTH_OR_BALANCE' : 'PROVIDER_REJECTED_FROZEN_BODY');
          } else if (outcome.http === 429 && usage.costCny !== null) {
            settleAmount = usage.costCny;
            row = { id: cell.id, state: 'FINALIZED', outcome: 'HTTP_429_METERED', costCny: usage.costCny, costState: 'KNOWN', http: 429, durationMs };
            circuit();
          } else {
            settleAmount = null; // 429 无用量 / 5xx：可能已计费 → 未知隔离
            row = { id: cell.id, state: 'QUARANTINED', outcome: 'HTTP_' + outcome.http, costCny: null, costState: 'UNKNOWN', http: outcome.http, durationMs };
            circuit(); quarantinePolicy();
          }
        } else if (outcome.truncated || parsed === null) {
          settleAmount = usage.costCny;
          row = { id: cell.id, state: usage.costCny === null ? 'QUARANTINED' : 'FINALIZED', outcome: outcome.truncated ? 'RESPONSE_LIMIT_UNKNOWN' : 'RESPONSE_FORMAT_UNKNOWN', costCny: usage.costCny, costState: usage.costCny === null ? 'UNKNOWN' : 'KNOWN', durationMs };
          if (usage.costCny === null) { circuit(); if (policy.unknownPolicy === 'STOP_DOMAIN') suspend('USAGE_ANOMALY'); }
        } else if (!identity(cell, parsed)) {
          settleAmount = usage.costCny;
          row = { id: cell.id, state: usage.costCny === null ? 'QUARANTINED' : 'FINALIZED', outcome: 'SERVED_MODEL_MISMATCH', costCny: usage.costCny, costState: usage.costCny === null ? 'UNKNOWN' : 'KNOWN', durationMs };
          suspend('SERVED_MODEL_DRIFT');
        } else if (usage.costCny === null) {
          settleAmount = null;
          row = { id: cell.id, state: 'QUARANTINED', outcome: 'USAGE_UNVERIFIED', costCny: null, costState: 'UNKNOWN', durationMs };
          suspend('USAGE_ANOMALY');
          if (policy.unknownPolicy === 'STOP_GLOBAL') stop = 'USAGE_UNVERIFIED';
        } else if (!usage.withinBound || usage.costCny > cell.worstCny + 1e-12) {
          settleAmount = usage.costCny;
          row = { id: cell.id, state: 'FINALIZED', outcome: 'USAGE_OUTSIDE_SIGNED_BOUND', costCny: usage.costCny, costState: 'KNOWN', durationMs };
          suspend('USAGE_ANOMALY'); // 预算证明对该模型失效 → 域级 escalation
        } else {
          settleAmount = usage.costCny;
          const result = validate(cell, parsed); // 确定性交付校验：协议失败是数据，不是停止
          row = { id: cell.id, state: 'FINALIZED', outcome: result, costCny: usage.costCny, costState: 'KNOWN', durationMs };
          domain.consecutiveUncertain = 0;
        }
      }
      // ---- 统一 durable 出口：response → (fault) → settle → done（与 v1 persistCell 顺序一致）----
      await durable(file(index, 'response'), row);
      if (testFault) await testFault({ phase: 'response-durable-before-settle', index, cellId: cell.id });
      await ledger.settle({ id: reservation.id, costCny: settleAmount });
      await durable(file(index, 'done'), { id: cell.id, state: row.state, outcome: row.outcome });
      rows.set(cell.id, row);
    }
  } catch (error) {
    stop = 'JOURNAL_FAILURE';
    rows.set('journalError', { message: String(error?.message ?? error).slice(0, 200) });
  }

  const ordered = schedule.map(c => rows.get(c.id) ?? notRun(c));
  const finalSnapshot = await ledger.snapshot();
  const summary = {
    experimentId, runId, manifestSha, scheduleCommitment, policyVersion: policy.version,
    planned: cells.length,
    attempted: ordered.filter(r => ['FINALIZED', 'QUARANTINED', 'NOT_SENT_RELEASED'].includes(r.state)).length,
    finalized: ordered.filter(r => r.state === 'FINALIZED').length,
    quarantined: ordered.filter(r => r.state === 'QUARANTINED').length,
    skippedDomain: ordered.filter(r => r.state === 'SKIPPED_DOMAIN').length,
    notRun: ordered.filter(r => r.state === 'NOT_RUN').length,
    stop, domains, launchHealth,
    liabilityCny: finalSnapshot.total.spentCny + finalSnapshot.total.reservedCny,
    phaseUnknown: await ledger.phaseUnknown(experimentId),
    cells: ordered.map(r => ({ id: r.id, state: r.state, outcome: r.outcome, costState: r.costState })),
  };
  await durable(join(journal, 'run-summary.json'), summary);
  const summarySha = digest(await readFile(join(journal, 'run-summary.json')));
  const commitment = digest(JSON.stringify({ summarySha, priorCommitment: priorCommitment ?? null, runId }));
  await durable(join(journal, 'staging-commitment.json'), { summarySha, priorCommitment: priorCommitment ?? null, commitment, sealedAt: new Date().toISOString() });
  const completePairs = countCompletePairs(schedule, rows);
  return { status: stop ? 'STOPPED' : (summary.skippedDomain || summary.quarantined ? 'PARTIAL_CAPTURED' : 'CAPTURED'), ...summary, completePairs, commitment };
}

export function countCompletePairs(schedule, rows) {
  const pairs = new Map();
  for (const cell of schedule) {
    const key = cell.taskId + '|' + cell.model;
    if (!pairs.has(key)) pairs.set(key, []);
    pairs.get(key).push(rows.get(cell.id));
  }
  let n = 0;
  for (const pair of pairs.values()) if (pair.length === 2 && pair.every(r => r && r.state === 'FINALIZED' && r.outcome === 'LITERARY')) n += 1;
  return n;
}

/** 中断后只读恢复检查：七种崩溃窗口 + 账本交叉核对。绝不派发。 */
export async function inspectRun({ packet, runId, ledger, experimentId, cells }) {
  const journal = join(packet, 'journal-' + runId);
  const state = await ledger.snapshot();
  const report = [];
  for (const [index, cell] of cells.entries()) {
    const [dispatch, reservation, response, done] = await Promise.all(['dispatch', 'reservation', 'response', 'done'].map(s => optional(join(journal, prefix(index) + '.' + s + '.json'))));
    const owned = Object.values(state.reservations).find(r => r.phase === experimentId && r.cellId === cell.id);
    const unknown = Object.values(state.unknowns).find(u => u.phase === experimentId && u.cellId === cell.id && !u.resolved);
    let status, allowedAction;
    if (done && done.state === 'SKIPPED_DOMAIN') { status = 'SKIPPED_DOMAIN'; allowedAction = 'NEW_TICKET_ONLY'; }
    else if (done) { status = 'FINALIZED'; allowedAction = 'NONE'; }
    else if (response && owned) { status = 'RESPONSE_RECOVERABLE'; allowedAction = 'SETTLE_ONLY_UNDER_NEW_TICKET'; }
    else if (response && unknown) { status = 'QUARANTINED'; allowedAction = 'RESOLVE_UNKNOWN_WITH_EVIDENCE'; }
    else if (response) { status = 'SETTLED_NOT_FINALIZED'; allowedAction = 'FINISH_JOURNAL_ONLY'; }
    else if (owned) { status = 'POSSIBLY_DISPATCHED'; allowedAction = 'RECONCILE_TO_UNKNOWN_THEN_RESOLVE'; }
    else if (unknown) { status = 'QUARANTINED'; allowedAction = 'RESOLVE_UNKNOWN_WITH_EVIDENCE'; }
    else if (dispatch) { status = 'PRE_RESERVATION'; allowedAction = 'RELEASE_UNDER_NEW_TICKET'; }
    else { status = 'NOT_STARTED'; allowedAction = 'DISPATCH_UNDER_NEW_TICKET'; }
    report.push({ id: cell.id, status, allowedAction, openReservation: owned?.id ?? null, unknownEntry: unknown?.id ?? null, recoverableChargeCny: response?.costCny ?? null });
  }
  return report;
}