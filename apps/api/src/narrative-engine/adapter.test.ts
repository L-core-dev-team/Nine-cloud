import { describe, expect, it } from 'vitest';
import { createL4RoleAdapter, type L4RoleInput } from './adapter.js';
import { absentViolationOutput, baseScene, baseWorld, validOutput } from './fixtures.js';

function input(withNarrative = true): L4RoleInput {
  return {
    role: 'story',
    receipt: {} as never,
    candidates: {},
    context: { npcMemories: [] },
    maxOutputTokens: 700,
    ...(withNarrative ? { narrative: { world: baseWorld(['a-ling']), scene: baseScene() } } : {}),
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
});
