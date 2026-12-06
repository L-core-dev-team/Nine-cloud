/**
 * Qwen-execution 设计原型：共享费用账本 v2（仅合成验证用，不触碰真实账本）。
 * 继承 l4d-spend-ledger v1 的有效不变量（预留先于发送、原子写、锁、上限、breach），
 * 新增：
 *  - phase 作用域的未知费用隔离（实验只被自己阶段的未知门控，全局上限仍计全部负债）；
 *  - resolveUnknown：证据绑定 + 负责人签批的未知费用对账出口（三种裁定，append-only 审计哈希链）；
 *  - liability()：负债 = 已结 + 在途预留（未知已保守计入已结），供全局/供应商预算门。
 * 本文件是设计原型，不是对正式工程的修改。
 */
import { createHash, randomUUID } from 'node:crypto';
import { open, readFile, rename, writeFile, stat, unlink, mkdir } from 'node:fs/promises';
import { dirname } from 'node:path';

const SCHEMA = 'jx-spend-ledger-v2-proto';
const sha = b => createHash('sha256').update(b).digest('hex');
const hex = /^[a-f0-9]{64}$/u;
const finite = x => Number.isFinite(x) && x >= 0;

async function withLock(path, action) {
  const lock = path + '.lock';
  let handle = null;
  for (let attempt = 0; attempt < 240; attempt += 1) {
    try { handle = await open(lock, 'wx'); break; }
    catch (error) {
      if (error.code !== 'EEXIST') throw error;
      const info = await stat(lock).catch(() => null);
      if (info && Date.now() - info.mtimeMs > 120_000) { await unlink(lock).catch(() => {}); continue; }
      await new Promise(r => setTimeout(r, 25));
    }
  }
  if (!handle) throw new Error('LEDGER_LOCK_TIMEOUT');
  try { return await action(); }
  finally { await handle.close().catch(() => {}); await unlink(lock).catch(() => {}); }
}

async function readState(path) {
  const state = JSON.parse(await readFile(path, 'utf8'));
  if (state.schemaVersion !== SCHEMA || state.currency !== 'CNY') throw new Error('LEDGER_SCHEMA_INVALID');
  return state;
}

async function writeState(path, state) {
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  for (let attempt = 0; ; attempt += 1) {
    try { await rename(temp, path); return; }
    catch (error) {
      if (!['EPERM', 'EACCES', 'EBUSY'].includes(error.code) || attempt >= 100) {
        await unlink(temp).catch(() => {}); throw error;
      }
      await new Promise(r => setTimeout(r, 20));
    }
  }
}

function emptyUsage() { return { spentCny: 0, reservedCny: 0, calls: 0, unknownCny: 0, unknownCalls: 0 }; }

function recordBreaches(state, providerName, phase) {
  const cap = state.caps.providers[providerName];
  const provider = state.providers[providerName];
  const at = new Date().toISOString();
  if (cap && provider.spentCny > cap.maxCny + 1e-9)
    state.breaches.push({ at, provider: providerName, kind: 'PROVIDER', capCny: cap.maxCny, actualCny: provider.spentCny, phase });
  if (state.caps.totalCny !== null && state.total.spentCny > state.caps.totalCny + 1e-9)
    state.breaches.push({ at, provider: providerName, kind: 'TOTAL', capCny: state.caps.totalCny, actualCny: state.total.spentCny, phase });
}

/** append-only 审计：每条含前条哈希，形成防篡改链。 */
function audit(state, op, detail) {
  const prevHash = state.audit.length ? state.audit.at(-1).hash : '0'.repeat(64);
  const entry = { seq: state.audit.length + 1, at: new Date().toISOString(), op, ...detail, prevHash };
  entry.hash = sha(JSON.stringify(entry));
  state.audit.push(entry);
}

export async function initLedger(path, { caps, openingProviderSpendCny = {} }) {
  await mkdir(dirname(path), { recursive: true });
  const providers = {};
  for (const name of Object.keys(caps.providers).sort()) providers[name] = emptyUsage();
  const total = emptyUsage();
  for (const [name, value] of Object.entries(openingProviderSpendCny)) {
    if (!providers[name] || !finite(value)) throw new Error('LEDGER_OPENING_INVALID:' + name);
    providers[name].spentCny = value; total.spentCny += value;
  }
  const state = {
    schemaVersion: SCHEMA, currency: 'CNY', createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
    caps: { totalCny: caps.totalCny ?? null, providers: caps.providers },
    providers, total, reservations: {}, unknowns: {}, breaches: [], audit: [],
  };
  audit(state, 'INIT', { caps: state.caps });
  await writeState(path, state);
  return state;
}

export async function openLedger(path) {
  const state = await readState(path);
  if (Object.keys(state.reservations).length) throw new Error('LEDGER_OPEN_RESERVATIONS');
  if (state.breaches.length) throw new Error('LEDGER_BREACH_PRESENT');
  const api = {
    path,
    snapshot: () => readState(path),
    /** 负债 = 已结（含保守计入的未知）+ 在途预留。 */
    liability: async (provider = null) => {
      const s = await readState(path);
      const scope = provider ? s.providers[provider] : s.total;
      return scope.spentCny + scope.reservedCny;
    },
    /** 本阶段未裁定的未知费用（实验门控只看自己阶段；全局上限仍计全部）。 */
    phaseUnknown: async phase => {
      const s = await readState(path);
      const rows = Object.values(s.unknowns).filter(u => u.phase === phase && !u.resolved);
      return { calls: rows.length, cny: rows.reduce((a, u) => a + u.worstCny, 0) };
    },
    reserve: input => withLock(path, async () => {
      const s = await readState(path);
      if (s.breaches.length) throw new Error('LEDGER_BREACH_PRESENT');
      const provider = s.providers[input.provider];
      if (!provider) throw new Error('LEDGER_PROVIDER_UNCONFIGURED:' + input.provider);
      if (!finite(input.estimateCny)) throw new Error('LEDGER_ESTIMATE_INVALID');
      const cap = s.caps.providers[input.provider];
      if (provider.spentCny + provider.reservedCny + input.estimateCny > cap.maxCny + 1e-9)
        throw new Error('LEDGER_PROVIDER_BUDGET_STOP:' + input.provider);
      if (s.caps.totalCny !== null && s.total.spentCny + s.total.reservedCny + input.estimateCny > s.caps.totalCny + 1e-9)
        throw new Error('LEDGER_TOTAL_BUDGET_STOP');
      const id = randomUUID();
      s.reservations[id] = { id, provider: input.provider, estimateCny: input.estimateCny, phase: input.phase, cellId: input.cellId ?? null, attempt: input.attempt ?? 1, at: new Date().toISOString() };
      provider.reservedCny += input.estimateCny; provider.calls += 1;
      s.total.reservedCny += input.estimateCny; s.total.calls += 1;
      audit(s, 'RESERVE', { id, provider: input.provider, estimateCny: input.estimateCny, phase: input.phase, cellId: input.cellId ?? null });
      s.updatedAt = new Date().toISOString();
      await writeState(path, s);
      return { id };
    }),
    /** costCny=null → 保守按预留额计入已结并登记 phase 作用域未知隔离条目。 */
    settle: input => withLock(path, async () => {
      const s = await readState(path);
      const reservation = s.reservations[input.id];
      if (!reservation) throw new Error('LEDGER_RESERVATION_MISSING:' + input.id);
      const provider = s.providers[reservation.provider];
      delete s.reservations[input.id];
      s.total.reservedCny = Math.max(0, s.total.reservedCny - reservation.estimateCny);
      provider.reservedCny = Math.max(0, provider.reservedCny - reservation.estimateCny);
      if (input.costCny === null || !finite(input.costCny)) {
        provider.spentCny += reservation.estimateCny; provider.unknownCny += reservation.estimateCny; provider.unknownCalls += 1;
        s.total.spentCny += reservation.estimateCny; s.total.unknownCny += reservation.estimateCny; s.total.unknownCalls += 1;
        const entryId = randomUUID();
        s.unknowns[entryId] = { id: entryId, provider: reservation.provider, phase: reservation.phase, cellId: reservation.cellId, worstCny: reservation.estimateCny, reservationId: reservation.id, at: new Date().toISOString(), resolved: false };
        audit(s, 'SETTLE_UNKNOWN', { id: input.id, entryId, provider: reservation.provider, phase: reservation.phase, worstCny: reservation.estimateCny });
      } else {
        provider.spentCny += input.costCny; s.total.spentCny += input.costCny;
        audit(s, 'SETTLE_KNOWN', { id: input.id, provider: reservation.provider, phase: reservation.phase, costCny: input.costCny });
      }
      recordBreaches(s, reservation.provider, reservation.phase);
      s.updatedAt = new Date().toISOString();
      await writeState(path, s);
    }),
    /**
     * 未知费用的唯一出口：证据绑定 + 授权裁定的对账。绝不静默删除。
     * resolution:
     *  PROVEN_NOT_BILLED  有供应商侧证据证明未计费 → 已结回退预留额（负债下降）；
     *  ACTUAL_COST        有供应商侧实际金额 → 已结调整为实际值（可升可降，超限记 breach）；
     *  ACCEPTED_AS_SPENT  负责人签批按预留额永久认列 → 未知转已知，负债不变（无需 API 权限，永远可用）。
     */
    resolveUnknown: input => withLock(path, async () => {
      const s = await readState(path);
      const entry = s.unknowns[input.entryId];
      if (!entry || entry.resolved) throw new Error('LEDGER_UNKNOWN_ENTRY_INVALID');
      if (!['PROVEN_NOT_BILLED', 'ACTUAL_COST', 'ACCEPTED_AS_SPENT'].includes(input.resolution)) throw new Error('LEDGER_RESOLUTION_INVALID');
      if (!input.evidence || !hex.test(input.evidence.sha256 ?? '') || !input.evidence.kind || !input.evidence.reference) throw new Error('LEDGER_EVIDENCE_REQUIRED');
      if (!input.authorizedBy || (input.requireSignature && !input.ownerSignature)) throw new Error('LEDGER_AUTHORIZATION_REQUIRED');
      const provider = s.providers[entry.provider];
      let delta = 0;
      if (input.resolution === 'PROVEN_NOT_BILLED') delta = -entry.worstCny;
      else if (input.resolution === 'ACTUAL_COST') {
        if (!finite(input.actualCny)) throw new Error('LEDGER_ACTUAL_COST_INVALID');
        delta = input.actualCny - entry.worstCny;
      }
      provider.spentCny += delta; s.total.spentCny += delta;
      provider.unknownCny -= entry.worstCny; provider.unknownCalls -= 1;
      s.total.unknownCny -= entry.worstCny; s.total.unknownCalls -= 1;
      entry.resolved = true; entry.resolution = input.resolution; entry.actualCny = input.resolution === 'ACTUAL_COST' ? input.actualCny : (input.resolution === 'PROVEN_NOT_BILLED' ? 0 : entry.worstCny);
      entry.evidence = input.evidence; entry.authorizedBy = input.authorizedBy; entry.resolvedAt = new Date().toISOString();
      audit(s, 'RESOLVE_UNKNOWN', { entryId: entry.id, provider: entry.provider, phase: entry.phase, resolution: input.resolution, deltaCny: delta, evidenceSha256: input.evidence.sha256, authorizedBy: input.authorizedBy });
      recordBreaches(s, entry.provider, entry.phase);
      s.updatedAt = new Date().toISOString();
      await writeState(path, s);
    }),
    /** 崩溃遗留的开放预留 → 保守转未知（继承 v1 reconcile 语义），绝不释放预算。 */
    reconcileOpenReservations: () => withLock(path, async () => {
      const s = await readState(path);
      const entries = Object.values(s.reservations);
      for (const reservation of entries) {
        const provider = s.providers[reservation.provider];
        delete s.reservations[reservation.id];
        s.total.reservedCny = Math.max(0, s.total.reservedCny - reservation.estimateCny);
        provider.reservedCny = Math.max(0, provider.reservedCny - reservation.estimateCny);
        provider.spentCny += reservation.estimateCny; provider.unknownCny += reservation.estimateCny; provider.unknownCalls += 1;
        s.total.spentCny += reservation.estimateCny; s.total.unknownCny += reservation.estimateCny; s.total.unknownCalls += 1;
        const entryId = randomUUID();
        s.unknowns[entryId] = { id: entryId, provider: reservation.provider, phase: reservation.phase, cellId: reservation.cellId, worstCny: reservation.estimateCny, reservationId: reservation.id, at: new Date().toISOString(), resolved: false };
        audit(s, 'RECONCILE_TO_UNKNOWN', { reservationId: reservation.id, entryId, phase: reservation.phase });
      }
      s.updatedAt = new Date().toISOString();
      await writeState(path, s);
      return entries.length;
    }),
    verifyAuditChain: async () => {
      const s = await readState(path);
      let prev = '0'.repeat(64);
      for (const entry of s.audit) {
        const { hash, ...rest } = entry;
        if (rest.prevHash !== prev || sha(JSON.stringify(rest)) !== hash) return false;
        prev = hash;
      }
      return true;
    },
  };
  return api;
}