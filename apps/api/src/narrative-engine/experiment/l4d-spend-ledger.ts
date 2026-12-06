/**
 * Cross-journal, cross-process provider spend ledger for L4d.
 *
 * The journal ledger covers one experiment batch. This ledger is the
 * authorisation envelope shared by pilot, formal, auditor validation and any
 * resumed process. A call reserves its worst-case estimate before transport;
 * the reservation becomes spent cost or an explicit unknown charge after the
 * response. A crashed process leaves its reservation in place, so a later
 * process cannot silently regain that budget.
 */
import { randomUUID } from 'node:crypto';
import { open, mkdir, readFile, rename, stat, unlink, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';

export type L4dSpendProviderCap = {
  maxCny: number | null;
  unlimited: boolean;
};

export type L4dSpendCaps = {
  currency: 'CNY';
  totalCny: number | null;
  totalUnlimited: boolean;
  providers: Record<string, L4dSpendProviderCap>;
};

export type L4dSpendProviderState = {
  spentCny: number;
  reservedCny: number;
  calls: number;
  unknownCny: number;
  unknownCalls: number;
};

export type L4dSpendReservationState = {
  id: string;
  provider: string;
  estimateCny: number;
  phase: string;
  at: string;
  cellRef?: string;
};

export type L4dSpendBreach = {
  at: string;
  provider: string;
  kind: 'PROVIDER' | 'TOTAL';
  capCny: number;
  actualCny: number;
  phase: string;
};

export type L4dSpendLedgerState = {
  schemaVersion: 'jx-narrative-l4d-spend-ledger-v1';
  currency: 'CNY';
  createdAt: string;
  updatedAt: string;
  caps: L4dSpendCaps;
  providers: Record<string, L4dSpendProviderState>;
  total: L4dSpendProviderState;
  reservations: Record<string, L4dSpendReservationState>;
  breaches: L4dSpendBreach[];
  settledAttempts?: Record<string, { provider: string; estimateCny: number; costCny: number | null; phase: string; cellRef?: string }>;
};

export type L4dSpendLedger = {
  readonly path: string;
  readonly caps: L4dSpendCaps;
  reserve(input: { provider: string; estimateCny: number; phase: string; attemptId?: string; cellRef?: string; guard?: (state: L4dSpendLedgerState) => void }): Promise<{ id: string }>;
  settle(input: { id: string; costCny: number | null }): Promise<void>;
  recordExternal(input: { provider: string; costCny: number; calls?: number; note?: string }): Promise<void>;
  snapshot(): Promise<L4dSpendLedgerState>;
  reconcileOpenReservations(): Promise<number>;
};

const SCHEMA = 'jx-narrative-l4d-spend-ledger-v1' as const;
const LOCK_RETRY_MS = 25;
const LOCK_RETRIES = 240;
const LOCK_STALE_MS = 120_000;

export function normaliseSpendCaps(caps: L4dSpendCaps): L4dSpendCaps {
  const providerNames = Object.keys(caps.providers).sort();
  const providers: Record<string, L4dSpendProviderCap> = {};
  for (const name of providerNames) {
    const entry = caps.providers[name]!;
    if (!entry.unlimited && (entry.maxCny === null || !Number.isFinite(entry.maxCny) || entry.maxCny <= 0)) {
      throw new Error(`L4D_SPEND_LEDGER_PROVIDER_CAP_INVALID:${name}`);
    }
    if (entry.unlimited && entry.maxCny !== null) {
      throw new Error(`L4D_SPEND_LEDGER_PROVIDER_CAP_INVALID:${name}`);
    }
    providers[name] = { maxCny: entry.maxCny, unlimited: entry.unlimited };
  }
  if (caps.totalUnlimited && caps.totalCny !== null) throw new Error('L4D_SPEND_LEDGER_TOTAL_CAP_INVALID');
  if (!caps.totalUnlimited && (caps.totalCny === null || !Number.isFinite(caps.totalCny) || caps.totalCny <= 0)) {
    throw new Error('L4D_SPEND_LEDGER_TOTAL_CAP_INVALID');
  }
  return { currency: 'CNY', totalCny: caps.totalCny, totalUnlimited: caps.totalUnlimited, providers };
}

export async function initSpendLedger(input: {
  path: string;
  caps: L4dSpendCaps;
  openingProviderSpendCny?: Readonly<Record<string, number>>;
}): Promise<L4dSpendLedgerState> {
  const caps = normaliseSpendCaps(input.caps);
  const path = input.path;
  const existing = await readState(path).catch(error => {
    if (isMissing(error)) return null;
    throw error;
  });
  if (existing) {
    assertCaps(existing.caps, caps);
    return existing;
  }
  const now = new Date().toISOString();
  const providers: Record<string, L4dSpendProviderState> = {};
  for (const name of Object.keys(caps.providers)) {
    providers[name] = emptyUsage();
  }
  const total = emptyUsage();
  for (const [provider, value] of Object.entries(input.openingProviderSpendCny ?? {})) {
    if (!Number.isFinite(value) || value < 0) throw new Error(`L4D_SPEND_LEDGER_OPENING_INVALID:${provider}`);
    if (!providers[provider]) throw new Error(`L4D_SPEND_LEDGER_PROVIDER_UNCONFIGURED:${provider}`);
    providers[provider]!.spentCny = value;
    total.spentCny += value;
  }
  const state: L4dSpendLedgerState = {
    schemaVersion: SCHEMA,
    currency: 'CNY',
    createdAt: now,
    updatedAt: now,
    caps,
    providers,
    total,
    reservations: {},
    breaches: [],
  };
  await mkdir(dirname(path), { recursive: true });
  await writeState(path, state);
  return state;
}

export async function openSpendLedger(path: string, caps?: L4dSpendCaps): Promise<L4dSpendLedger> {
  const expected = caps ? normaliseSpendCaps(caps) : null;
  const state = await readState(path);
  if (expected) assertCaps(state.caps, expected);
  const openReservations = Object.keys(state.reservations).length;
  if (openReservations > 0) {
    throw new Error(`L4D_SPEND_LEDGER_OPEN_RESERVATIONS:${openReservations}`);
  }
  if (state.breaches.length > 0) {
    throw new Error(`L4D_SPEND_LEDGER_BREACH_PRESENT:${state.breaches.length}`);
  }
  return ledgerFor(path, state.caps);
}

export async function openForBoundSettlement(path: string) {
  const { caps } = await readState(path);
  return { settle: ledgerFor(path, caps).settle };
}

export async function withSpendSnapshot<T>(path: string, apply: (state: L4dSpendLedgerState) => Promise<T>): Promise<T> {
  return withLock(path, async () => apply(await readState(path)));
}

export async function readSpendLedgerState(path: string): Promise<L4dSpendLedgerState> {
  return readState(path);
}

export async function reconcileSpendLedgerFile(path: string): Promise<number> {
  return withLock(path, async () => {
    const state = await readState(path);
    const entries = Object.values(state.reservations);
    if (entries.some(entry => entry.cellRef)) throw Error('N3H_BOUND_SETTLEMENT_REQUIRED');
    for (const reservation of entries) {
      const provider = state.providers[reservation.provider]!;
      delete state.reservations[reservation.id];
      state.total.reservedCny = Math.max(0, state.total.reservedCny - reservation.estimateCny);
      provider.reservedCny = Math.max(0, provider.reservedCny - reservation.estimateCny);
      provider.spentCny += reservation.estimateCny;
      provider.unknownCny += reservation.estimateCny;
      provider.unknownCalls += 1;
      state.total.spentCny += reservation.estimateCny;
      state.total.unknownCny += reservation.estimateCny;
      state.total.unknownCalls += 1;
    }
    state.updatedAt = new Date().toISOString();
    await writeState(path, state);
    return entries.length;
  });
}

function ledgerFor(path: string, caps: L4dSpendCaps): L4dSpendLedger {
  return {
    path,
    caps,
    reserve: input => withLock(path, async () => {
      const state = await readState(path);
      if (state.breaches.length > 0) throw new Error(`L4D_SPEND_LEDGER_BREACH_PRESENT:${state.breaches.length}`);
      if (!state.providers[input.provider]) {
        throw new Error(`L4D_SPEND_LEDGER_PROVIDER_UNCONFIGURED:${input.provider}`);
      }
      if (!Number.isFinite(input.estimateCny) || input.estimateCny < 0) {
        throw new Error('L4D_SPEND_LEDGER_ESTIMATE_INVALID');
      }
      const providerCap = state.caps.providers[input.provider]!;
      const provider = state.providers[input.provider]!;
      if (!providerCap.unlimited && providerCap.maxCny !== null
        && provider.spentCny + provider.reservedCny + input.estimateCny > providerCap.maxCny) {
        throw new Error(`L4D_SPEND_LEDGER_PROVIDER_BUDGET_STOP:${input.provider}`);
      }
      if (!state.caps.totalUnlimited && state.caps.totalCny !== null
        && state.total.spentCny + state.total.reservedCny + input.estimateCny > state.caps.totalCny) {
        throw new Error('L4D_SPEND_LEDGER_TOTAL_BUDGET_STOP');
      }
      input.guard?.(state);
      const id = input.attemptId ?? randomUUID();
      if (input.attemptId && (!/^[0-9a-f-]{36}$/.test(id) || state.settledAttempts?.[id] || state.reservations[id]))
        throw Error('ATTEMPT_ALREADY_USED_OR_INVALID');
      if (input.cellRef && [...Object.values(state.reservations), ...Object.values(state.settledAttempts ?? {})]
        .some(entry => entry.phase === input.phase && entry.cellRef === input.cellRef)) throw Error('CELL_ALREADY_RESERVED');
      state.reservations[id] = {
        ...(input.cellRef ? { cellRef: input.cellRef } : {}),
        id,
        provider: input.provider,
        estimateCny: input.estimateCny,
        phase: input.phase,
        at: new Date().toISOString(),
      };
      provider.reservedCny += input.estimateCny;
      provider.calls += 1;
      state.total.reservedCny += input.estimateCny;
      state.total.calls += 1;
      state.updatedAt = new Date().toISOString();
      await writeState(path, state);
      return { id };
    }),
    settle: input => withLock(path, async () => {
      const state = await readState(path);
      const reservation = state.reservations[input.id];
      if (!reservation) {
        if (state.settledAttempts?.[input.id]?.costCny === input.costCny) return;
        throw new Error(`L4D_SPEND_LEDGER_RESERVATION_MISSING:${input.id}`);
      }
      if (reservation.phase.startsWith('N3H-')) {
        state.settledAttempts ??= {};
        state.settledAttempts[input.id] = { provider: reservation.provider, estimateCny: reservation.estimateCny,
          costCny: input.costCny, phase: reservation.phase, ...(reservation.cellRef ? { cellRef: reservation.cellRef } : {}) };
      }
      const provider = state.providers[reservation.provider]!;
      delete state.reservations[input.id];
      state.total.reservedCny = Math.max(0, state.total.reservedCny - reservation.estimateCny);
      provider.reservedCny = Math.max(0, provider.reservedCny - reservation.estimateCny);
      if (input.costCny === null || !Number.isFinite(input.costCny) || input.costCny < 0) {
        provider.spentCny += reservation.estimateCny;
        provider.unknownCny += reservation.estimateCny;
        provider.unknownCalls += 1;
        state.total.spentCny += reservation.estimateCny;
        state.total.unknownCny += reservation.estimateCny;
        state.total.unknownCalls += 1;
      } else {
        provider.spentCny += input.costCny;
        state.total.spentCny += input.costCny;
      }
      recordBreaches(state, reservation.provider, reservation.phase);
      state.updatedAt = new Date().toISOString();
      await writeState(path, state);
    }),
    recordExternal: input => withLock(path, async () => {
      const state = await readState(path);
      const provider = state.providers[input.provider];
      if (!provider) throw new Error(`L4D_SPEND_LEDGER_PROVIDER_UNCONFIGURED:${input.provider}`);
      if (!Number.isFinite(input.costCny) || input.costCny < 0) throw new Error('L4D_SPEND_LEDGER_EXTERNAL_COST_INVALID');
      const calls = input.calls ?? 1;
      if (!Number.isSafeInteger(calls) || calls < 0) throw new Error('L4D_SPEND_LEDGER_EXTERNAL_CALLS_INVALID');
      provider.spentCny += input.costCny;
      provider.calls += calls;
      state.total.spentCny += input.costCny;
      state.total.calls += calls;
      recordBreaches(state, input.provider, 'external');
      state.updatedAt = new Date().toISOString();
      await writeState(path, state);
      const breaches = state.breaches.filter(breach => breach.provider === input.provider && breach.phase === 'external');
      if (breaches.length > 0) {
        throw new Error(`L4D_SPEND_LEDGER_EXTERNAL_CAP_EXCEEDED_RECORDED:${input.provider}`);
      }
    }),
    snapshot: () => readState(path),
    reconcileOpenReservations: () => withLock(path, async () => {
      const state = await readState(path);
      const entries = Object.values(state.reservations);
      if (entries.some(entry => entry.cellRef)) throw Error('N3H_BOUND_SETTLEMENT_REQUIRED');
      for (const reservation of entries) {
        const provider = state.providers[reservation.provider]!;
        delete state.reservations[reservation.id];
        state.total.reservedCny = Math.max(0, state.total.reservedCny - reservation.estimateCny);
        provider.reservedCny = Math.max(0, provider.reservedCny - reservation.estimateCny);
        provider.spentCny += reservation.estimateCny;
        provider.unknownCny += reservation.estimateCny;
        provider.unknownCalls += 1;
        state.total.spentCny += reservation.estimateCny;
        state.total.unknownCny += reservation.estimateCny;
        state.total.unknownCalls += 1;
      }
      state.updatedAt = new Date().toISOString();
      await writeState(path, state);
      return entries.length;
    }),
  };
}

function emptyUsage(): L4dSpendProviderState {
  return { spentCny: 0, reservedCny: 0, calls: 0, unknownCny: 0, unknownCalls: 0 };
}

function recordBreaches(state: L4dSpendLedgerState, providerName: string, phase: string): void {
  const providerCap = state.caps.providers[providerName]!;
  const provider = state.providers[providerName]!;
  const at = new Date().toISOString();
  if (!providerCap.unlimited && providerCap.maxCny !== null && provider.spentCny > providerCap.maxCny) {
    state.breaches.push({
      at,
      provider: providerName,
      kind: 'PROVIDER',
      capCny: providerCap.maxCny,
      actualCny: provider.spentCny,
      phase,
    });
  }
  if (!state.caps.totalUnlimited && state.caps.totalCny !== null && state.total.spentCny > state.caps.totalCny) {
    state.breaches.push({
      at,
      provider: providerName,
      kind: 'TOTAL',
      capCny: state.caps.totalCny,
      actualCny: state.total.spentCny,
      phase,
    });
  }
}

function assertCaps(actual: L4dSpendCaps, expected: L4dSpendCaps): void {
  if (JSON.stringify(actual) !== JSON.stringify(expected)) {
    throw new Error('L4D_SPEND_LEDGER_CAPS_MISMATCH');
  }
}

async function readState(path: string): Promise<L4dSpendLedgerState> {
  const text = await readFile(path, 'utf8');
  const state = JSON.parse(text) as L4dSpendLedgerState;
  if (!state || state.schemaVersion !== SCHEMA || state.currency !== 'CNY') {
    throw new Error('L4D_SPEND_LEDGER_SCHEMA_INVALID');
  }
  if (!state.providers || !state.total || !state.reservations) throw new Error('L4D_SPEND_LEDGER_SCHEMA_INVALID');
  if (!Array.isArray(state.breaches)) state.breaches = [];
  return state;
}

async function writeState(path: string, state: L4dSpendLedgerState): Promise<void> {
  const temp = `${path}.${process.pid}.${Date.now()}.tmp`;
  await writeFile(temp, JSON.stringify(state, null, 2) + '\n', 'utf8');
  // On Windows a concurrent reader can briefly hold the destination open and
  // make rename fail with EPERM/EACCES/EBUSY. The write lock serialises writers,
  // but readers do not take that lock; retry the atomic replace instead of
  // turning a transient file-visibility race into a NOT_SENT call.
  for (let attempt = 0; ; attempt += 1) {
    try {
      await rename(temp, path);
      return;
    } catch (error) {
      if (!isTransientRenameError(error) || attempt >= 100) {
        await unlink(temp).catch(() => undefined);
        throw error;
      }
      await new Promise(resolve => setTimeout(resolve, 20));
    }
  }
}

function isTransientRenameError(error: unknown): boolean {
  return isNodeError(error) && (error.code === 'EPERM' || error.code === 'EACCES' || error.code === 'EBUSY');
}

async function withLock<T>(path: string, action: () => Promise<T>): Promise<T> {
  const lock = `${path}.lock`;
  let handle: Awaited<ReturnType<typeof open>> | null = null;
  for (let attempt = 0; attempt < LOCK_RETRIES; attempt += 1) {
    try {
      handle = await open(lock, 'wx');
      await handle.writeFile(JSON.stringify({ pid: process.pid, at: new Date().toISOString() }));
      break;
    } catch (error) {
      if (!isAlreadyExists(error)) throw error;
      const info = await stat(lock).catch(() => null);
      if (info && Date.now() - info.mtimeMs > LOCK_STALE_MS) {
        await unlink(lock).catch(() => undefined);
        continue;
      }
      await new Promise(resolve => setTimeout(resolve, LOCK_RETRY_MS));
    }
  }
  if (!handle) throw new Error('L4D_SPEND_LEDGER_LOCK_TIMEOUT');
  try {
    return await action();
  } finally {
    await handle.close().catch(() => undefined);
    await unlink(lock).catch(() => undefined);
  }
}

function isMissing(error: unknown): boolean {
  return isNodeError(error) && error.code === 'ENOENT';
}

function isAlreadyExists(error: unknown): boolean {
  return isNodeError(error) && error.code === 'EEXIST';
}

function isNodeError(error: unknown): error is NodeJS.ErrnoException {
  return Boolean(error && typeof error === 'object' && 'code' in error);
}
