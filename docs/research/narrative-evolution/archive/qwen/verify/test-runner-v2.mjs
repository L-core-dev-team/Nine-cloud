/**
 * Qwen-execution 合成验证套件：运行器 v2 + 账本 v2 设计原型。
 * 全部使用确定性合成供应商，无网络、无凭据、无真实账本/日志写入。
 * 运行：node --test test-runner-v2.mjs
 */
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { mkdtemp, mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { initLedger, openLedger } from './ledger-v2.mjs';
import { runExperiment, inspectRun, pairBlockSchedule, hashOrderSchedule, countCompletePairs, policyV2 } from './runner-v2.mjs';

const digest = b => createHash('sha256').update(b).digest('hex');
const here = fileURLToPath(new URL('.', import.meta.url));
const tmpRoot = join(here, 'tmp');
await mkdir(tmpRoot, { recursive: true });
const SALT = digest('qwen-execution-synthetic-salt');

function makeCells() {
  const cells = [];
  for (let i = 0; i < 8; i += 1) for (const model of ['M1', 'M2']) for (const arm of ['N3', 'N1-R']) {
    const id = `case${i}|${model}|${arm}`;
    cells.push({ id, taskId: `case${i}`, model, arm, provider: model === 'M1' ? 'openai' : 'deepseek', worstCny: model === 'M1' ? 0.01 : 0.033, bodySha256: digest(id) });
  }
  return cells;
}
const okRaw = (cell, extra = {}) => JSON.stringify(cell.model === 'M1'
  ? { model: 'gpt-6-luna', service_tier: 'default', status: 'completed', usage: { input_tokens: 400, output_tokens: 65, total_tokens: 465 }, proseOk: true, ...extra }
  : { model: 'deepseek-flash', choices: [{ finish_reason: 'stop' }], usage: { prompt_tokens: 400, completion_tokens: 65, total_tokens: 465 }, proseOk: true, ...extra });
const meter = (cell, parsed) => {
  const u = parsed?.usage;
  const i = u?.input_tokens ?? u?.prompt_tokens, o = u?.output_tokens ?? u?.completion_tokens;
  if (!Number.isSafeInteger(i) || !Number.isSafeInteger(o) || i < 1 || o < 0) return { costCny: null, withinBound: false };
  const rate = cell.model === 'M1' ? { input: 1.03125, output: 4.125 } : { input: 2.25, output: 9 };
  const cost = (i * rate.input + o * rate.output) / 1e6;
  return { costCny: cost, withinBound: cost <= cell.worstCny + 1e-12 };
};
const identity = (cell, parsed) => parsed?.model === (cell.model === 'M1' ? 'gpt-6-luna' : 'deepseek-flash') && (cell.model !== 'M1' || parsed?.service_tier === 'default');
const validate = (cell, parsed) => parsed?.proseOk === false ? 'SCHEMA_INVALID' : 'LITERARY';

function transportFactory(behaviorOf, calls = []) {
  return async cell => {
    calls.push(cell.id);
    const behavior = behaviorOf(cell);
    switch (behavior) {
      case 'uncertain': return { kind: 'FAILURE', phase: 'headers', errorClass: 'UNCERTAIN', code: 'ECONNRESET', message: 'synthetic reset after send' };
      case 'presend': return { kind: 'FAILURE', phase: 'dns', errorClass: 'PROVABLY_PRE_SEND', code: 'ENOTFOUND', message: 'synthetic dns failure' };
      case 'http402': return { kind: 'RESPONSE', http: 402, raw: JSON.stringify({ error: { code: 'insufficient_balance' } }) };
      case 'http503': return { kind: 'RESPONSE', http: 503, raw: JSON.stringify({ error: { code: 'overloaded' } }) };
      case 'http429metered': return { kind: 'RESPONSE', http: 429, raw: okRaw(cell) };
      case 'badusage': return { kind: 'RESPONSE', http: 200, raw: JSON.stringify(cell.model === 'M1' ? { model: 'gpt-6-luna', service_tier: 'default', proseOk: true } : { model: 'deepseek-flash', proseOk: true }) };
      case 'overbound': return { kind: 'RESPONSE', http: 200, raw: okRaw(cell, { usage: cell.model === 'M1' ? { input_tokens: 100000, output_tokens: 65, total_tokens: 100065 } : { prompt_tokens: 100000, completion_tokens: 65, total_tokens: 100065 } }) };
      case 'identity': return { kind: 'RESPONSE', http: 200, raw: okRaw(cell, { model: 'some-other-model' }) };
      case 'schema': return { kind: 'RESPONSE', http: 200, raw: okRaw(cell, { proseOk: false }) };
      case 'truncated': return { kind: 'RESPONSE', http: 200, raw: okRaw(cell), truncated: true };
      case 'throw': throw Object.assign(new Error('synthetic bare throw'), { code: 'ECONNRESET' });
      case 'throwpresend': throw Object.assign(new Error('synthetic dns throw'), { code: 'ENOTFOUND' });
      default: return { kind: 'RESPONSE', http: 200, raw: okRaw(cell) };
    }
  };
}

async function freshScene() {
  const dir = await mkdtemp(join(tmpRoot, 'scene-'));
  const ledgerPath = join(dir, 'ledger.json');
  await initLedger(ledgerPath, { caps: { totalCny: null, providers: { openai: { maxCny: 5 }, deepseek: { maxCny: 5 } } } });
  const ledger = await openLedger(ledgerPath);
  const openingSha = digest(await readFile(ledgerPath));
  return { dir, ledger, ledgerPath, openingSha, packet: dir };
}
const ticket = (cap = 1) => ({ approvedMaxCalls: 32, approvedMaxSpendCny: cap, expiresAt: new Date(Date.now() + 3600e3).toISOString() });
const baseRun = (scene, experimentId, overrides = {}) => runExperiment({
  runId: 'r1', experimentId, packet: scene.packet, ledger: scene.ledger, ledgerOpeningSha: scene.openingSha,
  manifestSha: digest('synthetic-manifest'), cells: makeCells(), ticket: ticket(), salt: SALT,
  transport: transportFactory(() => 'ok'), meter, validate, identity, ...overrides,
});
const m1Behavior = behavior => cell => cell.model === 'M1' ? behavior : 'ok';

test('T1 供应商故障域隔离：STOP_DOMAIN 下 M1 事故不影响 M2 全部 16 格', async () => {
  const scene = await freshScene();
  const calls = [];
  const result = await baseRun(scene, 'exp-T1', { policy: { ...policyV2, unknownPolicy: 'STOP_DOMAIN' }, transport: transportFactory(m1Behavior('uncertain'), calls) });
  assert.equal(result.stop, null);
  assert.equal(result.status, 'PARTIAL_CAPTURED');
  assert.equal(result.domains.openai.status, 'SUSPENDED');
  assert.equal(result.domains.openai.reason, 'TRANSPORT_UNCERTAIN');
  assert.equal(result.domains.deepseek.status, 'ACTIVE');
  assert.equal(result.finalized, 16);
  assert.equal(result.quarantined, 1);
  assert.equal(result.skippedDomain, 15);
  assert.equal(result.attempted, 17);
  assert.equal(result.completePairs, 8);
  assert.ok(result.cells.filter(c => c.id.includes('|M2|')).every(c => c.outcome === 'LITERARY'));
});

test('T2 隔离+继续+熔断：连续不确定达阈值后开路，未知按负债计入', async () => {
  const scene = await freshScene();
  const result = await baseRun(scene, 'exp-T2', { transport: transportFactory(m1Behavior('uncertain')) });
  assert.equal(result.stop, null);
  assert.equal(result.quarantined, 2);
  assert.equal(result.domains.openai.status, 'CIRCUIT_OPEN');
  assert.equal(result.skippedDomain, 14);
  assert.equal(result.finalized, 16);
  assert.equal(result.phaseUnknown.calls, 2);
  assert.ok(Math.abs(result.phaseUnknown.cny - 0.02) < 1e-9);
  const snap = await scene.ledger.snapshot();
  assert.equal(snap.total.unknownCalls, 2);
  assert.ok(Math.abs(snap.providers.openai.spentCny - 0.02) < 1e-9); // 未知保守计入已结
});

test('T3 STOP_GLOBAL 策略复现 G1 全局停止语义（政策选择而非架构必然）', async () => {
  const scene = await freshScene();
  const result = await baseRun(scene, 'exp-T3', { policy: { ...policyV2, unknownPolicy: 'STOP_GLOBAL' }, transport: transportFactory(m1Behavior('uncertain')) });
  assert.equal(result.status, 'STOPPED');
  assert.equal(result.stop, 'TRANSPORT_UNCERTAIN');
  assert.equal(result.quarantined, 1);
  assert.ok(result.notRun > 0);
  const schedule = pairBlockSchedule(makeCells(), SALT);
  const firstM1 = schedule.findIndex(c => c.model === 'M1');
  assert.ok(schedule.slice(firstM1 + 1).some(c => c.model === 'M2' && result.cells.find(r => r.id === c.id).state === 'NOT_RUN'));
});

test('T4 全局负债门：票据上限仍约束含未知在内的总负债', async () => {
  const scene = await freshScene();
  const tight = await baseRun(scene, 'exp-T4a', { ticket: ticket(0.005) });
  assert.equal(tight.stop, 'TOTAL_LIABILITY_CAP');
  assert.equal(tight.attempted, 0);
  const scene2 = await freshScene();
  const result = await baseRun(scene2, 'exp-T4b', { ticket: ticket(0.04), transport: transportFactory(m1Behavior('uncertain')) });
  assert.equal(result.stop, 'TOTAL_LIABILITY_CAP');
  assert.ok(result.liabilityCny <= 0.04 + 1e-9);
});

test('T5 不确定请求永不重发：每格至多一次传输，恢复检查不派发', async () => {
  const scene = await freshScene();
  const calls = [];
  const result = await baseRun(scene, 'exp-T5', { transport: transportFactory(m1Behavior('uncertain'), calls) });
  assert.equal(new Set(calls).size, calls.length);
  assert.equal(calls.length, result.attempted);
  const before = calls.length;
  const report = await inspectRun({ packet: scene.packet, runId: 'r1', ledger: scene.ledger, experimentId: 'exp-T5', cells: pairBlockSchedule(makeCells(), SALT) });
  assert.equal(calls.length, before);
  assert.ok(report.filter(r => r.status === 'QUARANTINED').every(r => r.allowedAction === 'RESOLVE_UNKNOWN_WITH_EVIDENCE'));
});

test('T6 崩溃窗口：response 已落盘未结算 → RESPONSE_RECOVERABLE，仅补结算，二次结算被拒', async () => {
  const scene = await freshScene();
  const result = await baseRun(scene, 'exp-T6', { testFault: ({ phase, index }) => { if (phase === 'response-durable-before-settle' && index === 2) throw new Error('synthetic crash'); } });
  assert.equal(result.stop, 'JOURNAL_FAILURE');
  const schedule = pairBlockSchedule(makeCells(), SALT);
  const report = await inspectRun({ packet: scene.packet, runId: 'r1', ledger: scene.ledger, experimentId: 'exp-T6', cells: schedule });
  assert.equal(report[2].status, 'RESPONSE_RECOVERABLE');
  assert.ok(report[2].openReservation);
  assert.ok(report[2].recoverableChargeCny > 0);
  assert.equal(report[0].status, 'FINALIZED');
  assert.equal(report[3].status, 'NOT_STARTED');
  await scene.ledger.settle({ id: report[2].openReservation, costCny: report[2].recoverableChargeCny });
  const after = await inspectRun({ packet: scene.packet, runId: 'r1', ledger: scene.ledger, experimentId: 'exp-T6', cells: schedule });
  assert.equal(after[2].status, 'SETTLED_NOT_FINALIZED');
  assert.equal(after[2].allowedAction, 'FINISH_JOURNAL_ONLY');
  await assert.rejects(scene.ledger.settle({ id: report[2].openReservation, costCny: 0 }), /LEDGER_RESERVATION_MISSING/);
});

test('T7 崩溃窗口：预留后响应前中断 → POSSIBLY_DISPATCHED，reconcile 转未知而非释放', async () => {
  const scene = await freshScene();
  const schedule = pairBlockSchedule(makeCells(), SALT);
  const result = await baseRun(scene, 'exp-T7', { testFault: ({ phase, index }) => { if (phase === 'after-reserve-before-response' && index === 2) throw new Error('synthetic crash'); } });
  assert.equal(result.stop, 'JOURNAL_FAILURE');
  const report = await inspectRun({ packet: scene.packet, runId: 'r1', ledger: scene.ledger, experimentId: 'exp-T7', cells: schedule });
  assert.equal(report[2].status, 'POSSIBLY_DISPATCHED');
  const reconciled = await scene.ledger.reconcileOpenReservations();
  assert.equal(reconciled, 1);
  const after = await inspectRun({ packet: scene.packet, runId: 'r1', ledger: scene.ledger, experimentId: 'exp-T7', cells: schedule });
  assert.equal(after[2].status, 'QUARANTINED');
  const snap = await scene.ledger.snapshot();
  assert.equal(snap.total.unknownCalls, 1);
  assert.equal(Object.keys(snap.reservations).length, 0);
});

test('T8 可证明未发出：零费用释放预留，不产生未知，熔断仍计数', async () => {
  const scene = await freshScene();
  const result = await baseRun(scene, 'exp-T8', { transport: transportFactory(m1Behavior('presend')) });
  assert.equal(result.stop, null);
  assert.equal(result.finalized, 16);
  assert.equal(result.domains.openai.status, 'CIRCUIT_OPEN');
  const snap = await scene.ledger.snapshot();
  assert.equal(snap.total.unknownCalls, 0);
  assert.equal(snap.providers.openai.spentCny, 0);
  assert.equal(snap.providers.openai.reservedCny, 0);
  assert.ok(result.cells.some(c => c.state === 'NOT_SENT_RELEASED'));
});

test('T9 确定性 4xx 拒绝：零费用已知，域级挂起（余额/鉴权），他域继续', async () => {
  const scene = await freshScene();
  const result = await baseRun(scene, 'exp-T9', { transport: transportFactory(m1Behavior('http402')) });
  assert.equal(result.stop, null);
  assert.equal(result.domains.openai.reason, 'PROVIDER_AUTH_OR_BALANCE');
  assert.equal(result.finalized, 17); // 16 M2 + 1 HTTP_REJECTED
  assert.equal(result.quarantined, 0);
  const snap = await scene.ledger.snapshot();
  assert.equal(snap.total.unknownCalls, 0);
  assert.equal(snap.providers.openai.spentCny, 0);
});

test('T10 5xx 可能已计费：未知隔离，绝不按零费用结算', async () => {
  const scene = await freshScene();
  const result = await baseRun(scene, 'exp-T10', { policy: { ...policyV2, unknownPolicy: 'STOP_DOMAIN' }, transport: transportFactory(m1Behavior('http503')) });
  assert.equal(result.quarantined, 1);
  assert.equal(result.cells.find(c => c.outcome === 'HTTP_503').costState, 'UNKNOWN');
  const snap = await scene.ledger.snapshot();
  assert.equal(snap.total.unknownCalls, 1);
  assert.ok(snap.providers.openai.spentCny >= 0.01 - 1e-9);
});

test('T11 用量异常：不可核验→隔离+域挂起；越界→已知结算+域挂起升级', async () => {
  const scene = await freshScene();
  const a = await baseRun(scene, 'exp-T11a', { transport: transportFactory(m1Behavior('badusage')) });
  assert.equal(a.quarantined, 1);
  assert.equal(a.domains.openai.reason, 'USAGE_ANOMALY');
  const scene2 = await freshScene();
  const b = await baseRun(scene2, 'exp-T11b', { transport: transportFactory(m1Behavior('overbound')) });
  assert.equal(b.domains.openai.reason, 'USAGE_ANOMALY');
  const row = b.cells.find(c => c.outcome === 'USAGE_OUTSIDE_SIGNED_BOUND');
  assert.equal(row.costState, 'KNOWN');
  assert.equal(b.finalized, 17);
});

test('T12 交付校验失败是数据不是停止：SCHEMA_INVALID 继续运行', async () => {
  const scene = await freshScene();
  const cells = makeCells();
  const target = cells.find(c => c.model === 'M2' && c.arm === 'N3').id;
  const result = await baseRun(scene, 'exp-T12', { transport: transportFactory(cell => cell.id === target ? 'schema' : 'ok') });
  assert.equal(result.status, 'CAPTURED');
  assert.equal(result.stop, null);
  assert.equal(result.finalized, 32);
  assert.equal(result.quarantined, 0);
  assert.equal(result.cells.find(c => c.id === target).outcome, 'SCHEMA_INVALID');
  assert.equal(result.completePairs, 15);
});

test('T13 未知对账三裁定：证据绑定、授权、审计链、不可重复裁定', async () => {
  const scene = await freshScene();
  await baseRun(scene, 'exp-T13', { transport: transportFactory(m1Behavior('uncertain')) });
  const snap = await scene.ledger.snapshot();
  const entries = Object.values(snap.unknowns).filter(u => !u.resolved);
  assert.equal(entries.length, 2);
  const spentBefore = snap.total.spentCny;
  const evidence = { kind: 'OWNER_ATTESTATION', reference: 'synthetic-attestation', sha256: digest('e1') };
  await assert.rejects(scene.ledger.resolveUnknown({ entryId: entries[0].id, resolution: 'ACCEPTED_AS_SPENT', evidence: null, authorizedBy: 'owner-sim' }), /LEDGER_EVIDENCE_REQUIRED/);
  await scene.ledger.resolveUnknown({ entryId: entries[0].id, resolution: 'ACCEPTED_AS_SPENT', evidence, authorizedBy: 'owner-sim' });
  let mid = await scene.ledger.snapshot();
  assert.equal(mid.total.unknownCalls, 1);
  assert.ok(Math.abs(mid.total.spentCny - spentBefore) < 1e-12); // 认列：负债不变
  await scene.ledger.resolveUnknown({ entryId: entries[1].id, resolution: 'PROVEN_NOT_BILLED', evidence: { ...evidence, sha256: digest('e2') }, authorizedBy: 'owner-sim' });
  const after = await scene.ledger.snapshot();
  assert.equal(after.total.unknownCalls, 0);
  assert.ok(Math.abs(after.total.spentCny - (spentBefore - 0.01)) < 1e-9); // 证明未计费：负债下降
  assert.ok(await scene.ledger.verifyAuditChain());
  await assert.rejects(scene.ledger.resolveUnknown({ entryId: entries[0].id, resolution: 'ACCEPTED_AS_SPENT', evidence, authorizedBy: 'owner-sim' }), /LEDGER_UNKNOWN_ENTRY_INVALID/);
  // ACTUAL_COST 路径
  const r = await scene.ledger.reserve({ provider: 'deepseek', estimateCny: 0.02, phase: 'exp-T13x', cellId: 'cx' });
  await scene.ledger.settle({ id: r.id, costCny: null });
  const snap2 = await scene.ledger.snapshot();
  const entry = Object.values(snap2.unknowns).find(u => u.phase === 'exp-T13x' && !u.resolved);
  await scene.ledger.resolveUnknown({ entryId: entry.id, resolution: 'ACTUAL_COST', actualCny: 0.005, evidence: { kind: 'PROVIDER_USAGE_EXPORT', reference: 'synthetic-export', sha256: digest('e3') }, authorizedBy: 'owner-sim' });
  const final = await scene.ledger.snapshot();
  assert.equal(final.total.unknownCalls, 0);
  assert.ok(Math.abs(final.providers.deepseek.spentCny - (snap2.providers.deepseek.spentCny - 0.015)) < 1e-9);
});

test('T14 阶段作用域解耦：实验A的未知不阻塞实验B（STOP_GLOBAL 只看本阶段），全局负债仍计A', async () => {
  const scene = await freshScene();
  await baseRun(scene, 'exp-A', { policy: { ...policyV2, unknownPolicy: 'STOP_DOMAIN' }, transport: transportFactory(m1Behavior('uncertain')) });
  const ledger2 = await openLedger(scene.ledgerPath);
  const opening2 = digest(await readFile(scene.ledgerPath));
  const sceneB = { ...scene, ledger: ledger2, openingSha: opening2 };
  const resultB = await baseRun(sceneB, 'exp-B', { policy: { ...policyV2, unknownPolicy: 'STOP_GLOBAL' }, runId: 'rB' });
  assert.equal(resultB.status, 'CAPTURED');
  assert.equal(resultB.stop, null);
  assert.equal(resultB.finalized, 32);
  const snap = await ledger2.snapshot();
  assert.equal(snap.total.unknownCalls, 1); // A 的未知仍在，未被静默清除
  assert.ok(await ledger2.verifyAuditChain());
});

test('T15 中断偏差：配对块调度前4格=2完整对，哈希全排序前4格<2完整对', async () => {
  const cells = makeCells();
  const pb = pairBlockSchedule(cells, SALT);
  const ho = hashOrderSchedule(cells, SALT);
  const rowsOf = schedule => new Map(schedule.slice(0, 4).map(c => [c.id, { id: c.id, state: 'FINALIZED', outcome: 'LITERARY' }]));
  assert.equal(countCompletePairs(pb, rowsOf(pb)), 2);
  assert.ok(countCompletePairs(ho, rowsOf(ho)) < 2);
  // 配对块内两臂相邻
  for (let i = 0; i < pb.length; i += 2) assert.equal(pb[i].taskId + '|' + pb[i].model, pb[i + 1].taskId + '|' + pb[i + 1].model);
});

test('T16 一次性与门禁：重入 EEXIST、33格拒绝、过期票据、开工漂移', async () => {
  const scene = await freshScene();
  await baseRun(scene, 'exp-T16');
  // 与 v1 离线演练一致：用更新后的开工哈希绕过漂移门，claim 的一次性才是重入守卫
  await assert.rejects(baseRun(scene, 'exp-T16', { runId: 'r2', ledgerOpeningSha: digest(await readFile(scene.ledgerPath)) }), /EEXIST/);
  await assert.rejects(baseRun(scene, 'exp-T16x', { cells: [...makeCells(), makeCells()[0]] }), /G2_CELL_GATE/);
  await assert.rejects(baseRun(scene, 'exp-T16y', { ticket: { ...ticket(), expiresAt: new Date(Date.now() - 1000).toISOString() } }), /G2_APPROVAL_EXPIRED/);
  await assert.rejects(baseRun(scene, 'exp-T16z', { ledgerOpeningSha: digest('wrong') }), /G2_LEDGER_OPENING_DRIFT/);
});

test('T17 审计哈希链防篡改', async () => {
  const scene = await freshScene();
  await baseRun(scene, 'exp-T17');
  assert.ok(await scene.ledger.verifyAuditChain());
  const state = JSON.parse(await readFile(scene.ledgerPath, 'utf8'));
  state.audit[1].op = 'TAMPERED';
  await writeFile(scene.ledgerPath, JSON.stringify(state, null, 2) + '\n');
  const ledger2 = await openLedger(scene.ledgerPath);
  assert.equal(await ledger2.verifyAuditChain(), false);
});

test('T18 启动健康检查：探针失败只阻止对应域，不消耗票据格', async () => {
  const scene = await freshScene();
  const calls = [];
  const result = await baseRun(scene, 'exp-T18', {
    transport: transportFactory(() => 'ok', calls),
    healthProbes: async provider => provider === 'openai' ? { ok: false, code: 'HTTP_503' } : { ok: true, code: 'HTTP_200' },
  });
  assert.equal(result.stop, null);
  assert.equal(result.domains.openai.status, 'SUSPENDED');
  assert.equal(result.domains.openai.reason, 'LAUNCH_HEALTH_FAILED:HTTP_503');
  assert.equal(result.skippedDomain, 16);
  assert.equal(result.attempted, 16);
  assert.ok(calls.every(id => id.includes('|M2|')));
  assert.equal(result.launchHealth.openai.ok, false);
});

test('T19 身份漂移：servedModel 不符→已知结算+域挂起', async () => {
  const scene = await freshScene();
  const result = await baseRun(scene, 'exp-T19', { transport: transportFactory(m1Behavior('identity')) });
  assert.equal(result.domains.openai.reason, 'SERVED_MODEL_DRIFT');
  const row = result.cells.find(c => c.outcome === 'SERVED_MODEL_MISMATCH');
  assert.equal(row.costState, 'KNOWN');
  assert.equal(result.finalized, 17);
});

test('T20 意外 throw 保守分类且保留错误信息（对照 G1 裸 catch 丢失诊断）', async () => {
  const scene = await freshScene();
  const a = await baseRun(scene, 'exp-T20a', { policy: { ...policyV2, unknownPolicy: 'STOP_DOMAIN' }, transport: transportFactory(m1Behavior('throw')) });
  const rowA = a.cells.find(c => c.state === 'QUARANTINED');
  assert.equal(rowA.outcome, 'TRANSPORT_UNCERTAIN');
  const journal = JSON.parse(await readFile(join(scene.packet, 'journal-r1', String(pairBlockSchedule(makeCells(), SALT).findIndex(c => c.id === rowA.id)).padStart(2, '0') + '.response.json'), 'utf8'));
  assert.equal(journal.transport.code, 'ECONNRESET');
  assert.equal(journal.transport.errorClass, 'UNCERTAIN');
  const scene2 = await freshScene();
  const b = await baseRun(scene2, 'exp-T20b', { transport: transportFactory(m1Behavior('throwpresend')) });
  assert.ok(b.cells.some(c => c.state === 'NOT_SENT_RELEASED'));
  const snap = await scene2.ledger.snapshot();
  assert.equal(snap.total.unknownCalls, 0);
});

test('T21 封存承诺链：第二次运行绑定前次承诺，日志文件不可覆盖', async () => {
  const scene = await freshScene();
  const a = await baseRun(scene, 'exp-T21a');
  const ledger2 = await openLedger(scene.ledgerPath);
  const sceneB = { ...scene, ledger: ledger2, openingSha: digest(await readFile(scene.ledgerPath)) };
  const b = await baseRun(sceneB, 'exp-T21b', { runId: 'rB', priorCommitment: a.commitment });
  const commitmentFile = JSON.parse(await readFile(join(scene.packet, 'journal-rB', 'staging-commitment.json'), 'utf8'));
  assert.equal(commitmentFile.priorCommitment, a.commitment);
  assert.equal(b.commitment, commitmentFile.commitment);
  await assert.rejects(writeFile(join(scene.packet, 'journal-r1', 'run-summary.json'), '{}', { flag: 'wx' }), /EEXIST/);
});

test('T22 429 带可核验用量：按已知结算并计熔断，不隔离', async () => {
  const scene = await freshScene();
  const result = await baseRun(scene, 'exp-T22', { transport: transportFactory(m1Behavior('http429metered')) });
  assert.equal(result.quarantined, 0);
  assert.equal(result.domains.openai.status, 'CIRCUIT_OPEN');
  const snap = await scene.ledger.snapshot();
  assert.equal(snap.total.unknownCalls, 0);
  assert.ok(snap.providers.openai.spentCny > 0);
});