import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  initSpendLedger,
  openSpendLedger,
  readSpendLedgerState,
  reconcileSpendLedgerFile,
  type L4dSpendCaps,
} from './l4d-spend-ledger.js';

const caps: L4dSpendCaps = {
  currency: 'CNY',
  totalCny: 10,
  totalUnlimited: false,
  providers: {
    openai: { maxCny: 5, unlimited: false },
    deepseek: { maxCny: null, unlimited: true },
    google: { maxCny: 5, unlimited: false },
  },
};

async function tempPath(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'jx-l4d-ledger-'));
  return join(dir, 'spend.json');
}

describe('L4d cross-journal spend ledger', () => {
  it('persists spend across instances and refuses a later over-cap reservation', async () => {
    const path = await tempPath();
    try {
      await initSpendLedger({ path, caps, openingProviderSpendCny: { openai: 0.1 } });
      const first = await openSpendLedger(path, caps);
      const reservation = await first.reserve({ provider: 'openai', estimateCny: 1, phase: 'pilot' });
      await first.settle({ id: reservation.id, costCny: 0.5 });

      const second = await openSpendLedger(path, caps);
      await expect(second.reserve({ provider: 'openai', estimateCny: 4.5, phase: 'formal' }))
        .rejects.toThrow('L4D_SPEND_LEDGER_PROVIDER_BUDGET_STOP:openai');

      const state = await readSpendLedgerState(path);
      expect(state.providers.openai?.spentCny).toBeCloseTo(0.6, 12);
      expect(state.providers.openai?.calls).toBe(1);
      expect(state.total.spentCny).toBeCloseTo(0.6, 12);
    } finally {
      await rm(join(path, '..'), { recursive: true, force: true });
    }
  });

  it('keeps an unknown result as spent at its reserved upper bound', async () => {
    const path = await tempPath();
    try {
      await initSpendLedger({ path, caps });
      const ledger = await openSpendLedger(path, caps);
      const reservation = await ledger.reserve({ provider: 'google', estimateCny: 0.25, phase: 'audit' });
      await ledger.settle({ id: reservation.id, costCny: null });
      const state = await readSpendLedgerState(path);
      expect(state.providers.google?.spentCny).toBe(0.25);
      expect(state.providers.google?.unknownCny).toBe(0.25);
      expect(state.providers.google?.unknownCalls).toBe(1);
      expect(state.providers.google?.reservedCny).toBe(0);
    } finally {
      await rm(join(path, '..'), { recursive: true, force: true });
    }
  });

  it('does not reset a provider cap between generation and same-provider audit roles', async () => {
    const path = await tempPath();
    const sharedCaps: L4dSpendCaps = {
      currency: 'CNY',
      totalCny: 5,
      totalUnlimited: false,
      providers: { deepseek: { maxCny: 1, unlimited: false } },
    };
    try {
      await initSpendLedger({ path, caps: sharedCaps });
      const generation = await openSpendLedger(path, sharedCaps);
      const first = await generation.reserve({ provider: 'deepseek', estimateCny: 0.9, phase: 'generation' });
      await generation.settle({ id: first.id, costCny: 0.9 });

      const audit = await openSpendLedger(path, sharedCaps);
      await expect(audit.reserve({ provider: 'deepseek', estimateCny: 0.2, phase: 'runtime-semantic-audit' }))
        .rejects.toThrow('L4D_SPEND_LEDGER_PROVIDER_BUDGET_STOP:deepseek');
      const state = await readSpendLedgerState(path);
      expect(state.providers.deepseek?.spentCny).toBeCloseTo(0.9, 12);
      expect(state.providers.deepseek?.calls).toBe(1);
    } finally {
      await rm(join(path, '..'), { recursive: true, force: true });
    }
  });

  it('does not let one provider consume another provider budget', async () => {
    const path = await tempPath();
    try {
      await initSpendLedger({ path, caps });
      const ledger = await openSpendLedger(path, caps);
      const openai = await ledger.reserve({ provider: 'openai', estimateCny: 4.9, phase: 'generation' });
      const google = await ledger.reserve({ provider: 'google', estimateCny: 4.9, phase: 'audit' });
      await expect(ledger.reserve({ provider: 'openai', estimateCny: 0.2, phase: 'generation' }))
        .rejects.toThrow('L4D_SPEND_LEDGER_PROVIDER_BUDGET_STOP:openai');
      await ledger.settle({ id: openai.id, costCny: 4.9 });
      await ledger.settle({ id: google.id, costCny: 4.9 });
      const state = await readSpendLedgerState(path);
      expect(state.providers.openai?.spentCny).toBe(4.9);
      expect(state.providers.google?.spentCny).toBe(4.9);
    } finally {
      await rm(join(path, '..'), { recursive: true, force: true });
    }
  });

  it('blocks a resumed batch while a crashed reservation is open, then reconciles it conservatively', async () => {
    const path = await tempPath();
    try {
      await initSpendLedger({ path, caps });
      const ledger = await openSpendLedger(path, caps);
      await ledger.reserve({ provider: 'deepseek', estimateCny: 0.7, phase: 'generation' });
      await expect(openSpendLedger(path, caps)).rejects.toThrow('L4D_SPEND_LEDGER_OPEN_RESERVATIONS:1');
      expect(await reconcileSpendLedgerFile(path)).toBe(1);
      const resumed = await openSpendLedger(path, caps);
      const state = await resumed.snapshot();
      expect(state.providers.deepseek?.spentCny).toBe(0.7);
      expect(state.providers.deepseek?.unknownCny).toBe(0.7);
    } finally {
      await rm(join(path, '..'), { recursive: true, force: true });
    }
  });

  it('records an external over-cap charge, then blocks the next run', async () => {
    const path = await tempPath();
    try {
      await initSpendLedger({ path, caps });
      const ledger = await openSpendLedger(path, caps);
      await expect(ledger.recordExternal({ provider: 'openai', costCny: 5.5, note: 'external probe overrun' }))
        .rejects.toThrow('L4D_SPEND_LEDGER_EXTERNAL_CAP_EXCEEDED_RECORDED:openai');
      const state = await readSpendLedgerState(path);
      expect(state.providers.openai?.spentCny).toBe(5.5);
      expect(state.breaches).toHaveLength(1);
      expect(state.breaches[0]?.kind).toBe('PROVIDER');
      await expect(openSpendLedger(path, caps)).rejects.toThrow('L4D_SPEND_LEDGER_BREACH_PRESENT:1');
    } finally {
      await rm(join(path, '..'), { recursive: true, force: true });
    }
  });

  it('records an actual settlement overrun and stops further reservations', async () => {
    const path = await tempPath();
    try {
      await initSpendLedger({ path, caps });
      const ledger = await openSpendLedger(path, caps);
      const reservation = await ledger.reserve({ provider: 'openai', estimateCny: 1, phase: 'formal' });
      await ledger.settle({ id: reservation.id, costCny: 6 });
      const state = await readSpendLedgerState(path);
      expect(state.providers.openai?.spentCny).toBe(6);
      expect(state.breaches).toHaveLength(1);
      await expect(ledger.reserve({ provider: 'openai', estimateCny: 0.1, phase: 'formal' }))
        .rejects.toThrow('L4D_SPEND_LEDGER_BREACH_PRESENT:1');
      await expect(openSpendLedger(path, caps)).rejects.toThrow('L4D_SPEND_LEDGER_BREACH_PRESENT:1');
    } finally {
      await rm(join(path, '..'), { recursive: true, force: true });
    }
  });

  it('rejects a ledger whose frozen caps have drifted', async () => {
    const path = await tempPath();
    try {
      await initSpendLedger({ path, caps });
      await expect(openSpendLedger(path, { ...caps, providers: { ...caps.providers, openai: { maxCny: 6, unlimited: false } } }))
        .rejects.toThrow('L4D_SPEND_LEDGER_CAPS_MISMATCH');
    } finally {
      await rm(join(path, '..'), { recursive: true, force: true });
    }
  });
});
