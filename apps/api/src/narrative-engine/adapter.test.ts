import { describe, expect, it } from 'vitest';
import { createL4RoleAdapter, type L4RoleInput } from './adapter.js';
import { absentViolationOutput, baseScene, baseWorld, validOutput } from './fixtures.js';
import { InMemoryNarrativeMemoryStore, type NarrativeScope } from './store.js';

const scope: NarrativeScope = {
  playerId: 'player-1',
  worldId: 'world-1',
  saveId: 'save-1',
  branchId: 'root',
  narrativeVersion: 'l4-v1',
};

function input(withNarrative = true, withScope = true): L4RoleInput {
  return {
    role: 'story',
    receipt: {} as never,
    candidates: {},
    context: { npcMemories: [] },
    maxOutputTokens: 700,
    ...(withNarrative ? {
      narrative: {
        world: baseWorld(['a-ling']),
        scene: baseScene(),
        ...(withScope ? { scope } : {}),
      } as never,
    } : {}),
  };
}

describe('createL4RoleAdapter', () => {
  it('is byte-for-byte the baseline path when disabled', async () => {
    let providerCalled = false;
    let seen = '';
    const original = input();
    const adapter = createL4RoleAdapter({
      enabled: false,
      baseline: async received => {
        seen = JSON.stringify(received);
        return { text: 'BASELINE', outputTokens: 1 };
      },
      provider: async () => {
        providerCalled = true;
        return { text: 'L4', outputTokens: 1 };
      },
    });
    const result = await adapter(original, new AbortController().signal);
    expect(result.text).toBe('BASELINE');
    expect(seen).toBe(JSON.stringify(original));
    expect(providerCalled).toBe(false);
  });

  it('runs the L4 path when enabled and context is present', async () => {
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => ({ text: 'BASELINE', outputTokens: 1 }),
      provider: async () => ({ text: validOutput, outputTokens: 10 }),
    });
    const result = await adapter(input(), new AbortController().signal);
    expect(result.text).toContain('渡口的雨');
    expect(result.outputTokens).toBe(10);
  });

  it('falls back to the baseline when L4 rejects the scene', async () => {
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => ({ text: 'SAFE SUMMARY', outputTokens: 2 }),
      provider: async () => ({ text: absentViolationOutput, outputTokens: 10 }),
    });
    const result = await adapter(input(), new AbortController().signal);
    expect(result.text).toBe('SAFE SUMMARY');
  });

  it('falls back when the host has not supplied an authorized projection', async () => {
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => ({ text: 'BASELINE', outputTokens: 1 }),
      provider: async () => ({ text: validOutput, outputTokens: 10 }),
    });
    const result = await adapter(input(false), new AbortController().signal);
    expect(result.text).toBe('BASELINE');
  });

  it('falls back when the scope is missing rather than sharing memory', async () => {
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => ({ text: 'BASELINE', outputTokens: 1 }),
      provider: async () => ({ text: validOutput, outputTokens: 10 }),
    });
    const result = await adapter(input(true, false), new AbortController().signal);
    expect(result.text).toBe('BASELINE');
  });

  it('does not start a baseline generation after an abort', async () => {
    let baselineCalled = false;
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => {
        baselineCalled = true;
        return { text: 'BASELINE', outputTokens: 1 };
      },
      provider: async () => ({ text: validOutput, outputTokens: 10 }),
    });
    const controller = new AbortController();
    controller.abort();
    await expect(adapter(input(), controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(baselineCalled).toBe(false);
  });

  it('calls a failing baseline once and propagates its error', async () => {
    let baselineCalls = 0;
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => {
        baselineCalls++;
        throw new Error('BASELINE_DOWN');
      },
      provider: async () => ({ text: absentViolationOutput, outputTokens: 10 }),
    });
    await expect(adapter(input(), new AbortController().signal)).rejects.toThrow('BASELINE_DOWN');
    expect(baselineCalls).toBe(1);
  });

  it('does not fall back when the host staging callback fails', async () => {
    let baselineCalled = false;
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => {
        baselineCalled = true;
        return { text: 'BASELINE', outputTokens: 1 };
      },
      provider: async () => ({ text: validOutput, outputTokens: 10 }),
      onAccepted: async () => {
        throw new Error('SAVE_FAILED');
      },
    });
    await expect(adapter(input(), new AbortController().signal)).rejects.toThrow('L4_STAGING_FAILED');
    expect(baselineCalled).toBe(false);
  });

  it('keeps telemetry failures out of the narrative outcome', async () => {
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => ({ text: 'BASELINE', outputTokens: 1 }),
      provider: async () => ({ text: validOutput, outputTokens: 10 }),
      onCall: () => {
        throw new Error('METRICS_DOWN');
      },
    });
    const result = await adapter(input(), new AbortController().signal);
    expect(result.text).toContain('渡口的雨');
  });

  it('counts actual output tokens even when they exceed the request budget', async () => {
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => ({ text: 'BASELINE', outputTokens: 1 }),
      provider: async () => ({ text: validOutput, outputTokens: 9_999 }),
    });
    const result = await adapter(input(), new AbortController().signal);
    expect(result.outputTokens).toBe(9_999);
  });

  it('counts L4 and baseline calls separately', async () => {
    const stats: Array<{ kind: string; status: string; providerCalls: number; baselineCalls: number; outputTokens: number | null }> = [];
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => ({ text: 'BASELINE', outputTokens: 2 }),
      provider: async () => ({ text: absentViolationOutput, outputTokens: 10 }),
      onCall: row => stats.push(row),
    });
    const result = await adapter(input(), new AbortController().signal);
    expect(result.text).toBe('BASELINE');
    expect(stats).toEqual([
      expect.objectContaining({ kind: 'l4', status: 'rejected', providerCalls: 1, baselineCalls: 0, outputTokens: 10 }),
      expect.objectContaining({ kind: 'baseline', status: 'fallback', providerCalls: 0, baselineCalls: 1, outputTokens: 2 }),
    ]);
  });

  it('routes separate scopes to separate stores', async () => {
    const store = new InMemoryNarrativeMemoryStore();
    const adapter = createL4RoleAdapter({
      enabled: true,
      baseline: async () => ({ text: 'BASELINE', outputTokens: 1 }),
      provider: async () => ({ text: validOutput, outputTokens: 10 }),
      memoryStore: store,
      onAccepted: ({ scope, entry }) => {
        store.commit(scope, entry);
      },
    });
    const first = input();
    first.narrative!.scope = { ...scope, playerId: 'p-a' };
    const second = input();
    second.narrative!.scope = { ...scope, playerId: 'p-b' };
    await adapter(first, new AbortController().signal);
    await adapter(second, new AbortController().signal);
    expect(store.load({ ...scope, playerId: 'p-a' }).size).toBe(1);
    expect(store.load({ ...scope, playerId: 'p-b' }).size).toBe(1);
  });
});
