/**
 * Qwen-execution 合成最小复现：G1 运行器全局停止逻辑（dispatch.mjs v1 语义的忠实简化移植）。
 * 目的：证明「单供应商传输异常 → 整个 32 格实验停止」是 运行器全局 break + 签批政策未知门 的双重结果。
 * 全部合成传输，无网络、无凭据；不读取、不输出任何文学正文。
 * 格序、token 用量、预留额取自封存日志的结构化元数据（run-summary / dispatch / response 的 usage 字段）。
 * 运行：node repro-g1-stop.mjs
 */
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, open, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const digest = b => createHash('sha256').update(b).digest('hex');
const here = fileURLToPath(new URL('.', import.meta.url));
const tmpRoot = join(here, 'tmp');
await mkdir(tmpRoot, { recursive: true });

// ---- v1 迷你账本（l4d-spend-ledger 语义：settle(null) → 未知计入已结，全局 unknownCalls）----
function miniLedger() {
  const state = { total: { spentCny: 0, reservedCny: 0, calls: 0, unknownCny: 0, unknownCalls: 0 }, reservations: {}, breaches: [] };
  return {
    state,
    reserve({ provider, estimateCny, phase }) {
      const id = digest(phase + ':' + state.total.calls);
      state.reservations[id] = { id, provider, estimateCny, phase };
      state.total.reservedCny += estimateCny; state.total.calls += 1;
      return { id };
    },
    settle({ id, costCny }) {
      const r = state.reservations[id];
      if (!r) throw new Error('RESERVATION_MISSING');
      delete state.reservations[id];
      state.total.reservedCny -= r.estimateCny;
      if (costCny === null) {
        state.total.spentCny += r.estimateCny; state.total.unknownCny += r.estimateCny; state.total.unknownCalls += 1;
      } else state.total.spentCny += costCny;
    },
  };
}

// ---- 真实 G1 前缀格序与结构化计量元数据（来自封存 private-journal，不含正文）----
const realPrefix = [
  { id: 'daily|M2|N3', model: 'M2', worst: 0.032768, usage: { prompt_tokens: 840, completion_tokens: 217 }, validate: 'LITERARY' },
  { id: 'reward|M2|N3', model: 'M2', worst: 0.032768, usage: { prompt_tokens: 1306, completion_tokens: 271 }, validate: 'LITERARY' },
  { id: 'crisis|M2|N1-R', model: 'M2', worst: 0.032768, usage: { prompt_tokens: 959, completion_tokens: 254 }, validate: 'SCHEMA_INVALID' },
  { id: 'reward|M1|N1-R', model: 'M1', worst: 0.0097515, usage: null, validate: 'NOT_RUN' },
];
const remainingIds = ['history|M2|N1-R','daily|M1|N3','daily|M1|N1-R','relation|M2|N3','relation|M1|N1-R','crisis|M1|N1-R','daily|M2|N1-R','discovery|M2|N1-R','relation|M2|N1-R','history|M2|N3','discovery|M2|N3','cultivation|M2|N1-R','letter|M2|N3','letter|M1|N3','history|M1|N1-R','reward|M2|N1-R','history|M1|N3','reward|M1|N3','cultivation|M1|N1-R','discovery|M1|N3','crisis|M2|N3','crisis|M1|N3','cultivation|M1|N3','letter|M2|N1-R','letter|M1|N1-R','relation|M1|N3','discovery|M1|N1-R','cultivation|M2|N3'];
const cells = [...realPrefix, ...remainingIds.map(id => ({ id, model: id.split('|')[1], worst: id.split('|')[1] === 'M1' ? 0.0097515 : 0.032768, usage: null, validate: 'NOT_RUN' }))];
assert.equal(cells.length, 32);

// M2 结算计量（budget-policy-v1.mjs meterSettled：峰时 2/8 元每百万，缓存命中 0.04）
const meterM2 = u => (u.prompt_tokens * 2 + u.completion_tokens * 8) / 1e6;

// ---- v1 dispatchPlan 主循环的忠实简化移植 ----
async function reproG1({ breakOnStop, dir }) {
  const ledger = miniLedger();
  const journal = join(dir, 'journal');
  await mkdir(journal, { recursive: true });
  const durable = async (name, value) => {
    const f = await open(join(journal, name), 'wx');
    try { await f.writeFile(JSON.stringify(value) + '\n'); await f.sync(); } finally { await f.close(); }
  };
  const claim = join(dir, 'ledger.claim');
  const cf = await open(claim, 'wx'); // claim 一次性（wx），重入 EEXIST
  try { await cf.writeFile('{}\n'); await cf.sync(); } finally { await cf.close(); }
  let cost = 0, stop = null, attempted = 0;
  const outcomes = new Map();
  const transport = async cell => {
    if (cell.usage) return { http: 200, raw: JSON.stringify({ model: 'deepseek-flash', usage: cell.usage }) };
    throw new Error('synthetic transport failure（原 G1 的错误类被裸 catch 丢弃，此处不可知）');
  };
  for (const [index, cell] of cells.entries()) {
    // conditional 政策门（dispatch.mjs 56-61）：任何未结预留/未知/breach → 全局停止
    if (Object.keys(ledger.state.reservations).length || ledger.state.total.unknownCalls || ledger.state.breaches.length) {
      stop = 'SHARED_LEDGER_UNSETTLED_OR_UNKNOWN'; break;
    }
    if (cost + cell.worst > 1.5) { stop = 'BUDGET_STOP'; break; } // localStop
    await durable(String(index).padStart(2, '0') + '.dispatch.json', { id: cell.id, maxCny: cell.worst });
    const reservation = ledger.reserve({ provider: cell.model === 'M1' ? 'openai' : 'deepseek', estimateCny: cell.worst, phase: 'n3-g1:synthetic:' + index });
    attempted += 1;
    let row;
    try {
      const response = await transport(cell);
      const parsed = JSON.parse(response.raw);
      const charge = meterM2(parsed.usage);
      row = { id: cell.id, stop: null, estimatedChargeCny: charge, result: cell.validate };
    } catch {
      // dispatch.mjs 88-89：裸 catch，错误信息丢失，estimatedChargeCny=null
      row = { id: cell.id, stop: 'TRANSPORT_OR_RESPONSE_UNKNOWN', estimatedChargeCny: null, result: 'NOT_RUN' };
    }
    await durable(String(index).padStart(2, '0') + '.response.json', { id: row.id, stop: row.stop, estimatedChargeCny: row.estimatedChargeCny });
    ledger.settle({ id: reservation.id, costCny: row.estimatedChargeCny });
    await durable(String(index).padStart(2, '0') + '.done.json', { id: row.id, reason: row.stop, result: row.result });
    outcomes.set(cell.id, row);
    cost += row.estimatedChargeCny ?? cell.worst; // 保守累计
    if (row.stop && breakOnStop) { stop = row.stop; break; } // dispatch.mjs 112：任何 stop → 全局 break
    if (row.stop && !breakOnStop) { stop = row.stop; /* 不 break，下一格将撞上政策未知门 */ }
  }
  const completePairs = (() => {
    const pairs = new Map();
    for (const cell of cells) {
      const key = cell.id.split('|').slice(0, 2).join('|');
      if (!pairs.has(key)) pairs.set(key, []);
      pairs.get(key).push(outcomes.get(cell.id));
    }
    let n = 0;
    for (const pair of pairs.values()) if (pair.length === 2 && pair.every(r => r && r.result === 'LITERARY')) n += 1;
    return n;
  })();
  return { stop, attempted, settledCostCny: cost, unknownCalls: ledger.state.total.unknownCalls, completePairs, outcomes, ledger };
}

const dirA = await mkdtemp(join(tmpRoot, 'repro-break-'));
const a = await reproG1({ breakOnStop: true, dir: dirA });
assert.equal(a.attempted, 4);
assert.equal(a.stop, 'TRANSPORT_OR_RESPONSE_UNKNOWN');
assert.ok(Math.abs(a.settledCostCny - 0.0218975) < 1e-12); // 与封存 run-summary.settledCostCny 完全一致
assert.equal(a.unknownCalls, 1);
assert.equal(a.completePairs, 0); // 零完整配对 → 配对评分规程统计失效
assert.equal(a.outcomes.get('crisis|M2|N1-R').result, 'SCHEMA_INVALID');
assert.equal(a.outcomes.get('crisis|M2|N1-R').stop, null); // 交付校验失败不触发停止（正确分离）
// 重入拒绝（claim wx）
await assert.rejects(reproG1({ breakOnStop: true, dir: dirA }), /EEXIST/);

const dirB = await mkdtemp(join(tmpRoot, 'repro-nobreak-'));
const b = await reproG1({ breakOnStop: false, dir: dirB });
assert.equal(b.attempted, 4);
assert.equal(b.stop, 'SHARED_LEDGER_UNSETTLED_OR_UNKNOWN'); // 去掉 break 仍被签批政策未知门拦截

const report = {
  status: 'REPRO_CONFIRMED',
  withBreak: { attempted: a.attempted, stop: a.stop, settledCostCny: a.settledCostCny, unknownCalls: a.unknownCalls, completePairs: a.completePairs, notRun: 32 - a.attempted },
  withoutBreak: { attempted: b.attempted, stop: b.stop },
  conclusion: 'G1 停止 = 运行器全局 break（架构耦合） + 签批条件政策未知门（政策预期）双重决定；即使移除 break，政策仍会在第 5 格前拦截。交付校验失败（SCHEMA_INVALID）正确地未触发停止。',
  fidelity: '复现的 settledCostCny=0.0218975 与封存 run-summary 完全一致；格序与用量取自封存结构化元数据。',
};
await writeFile(join(here, 'repro-report.json'), JSON.stringify(report, null, 2) + '\n');
console.log(JSON.stringify(report, null, 2));