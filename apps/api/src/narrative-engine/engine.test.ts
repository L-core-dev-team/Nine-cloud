import { describe, expect, it } from 'vitest';
import { NarrativeEngine, type SceneProvider } from './engine.js';
import { reviewOpenWorldFindings, reviewR2Claims, type R2Claim } from './r2-semantic.js';
import {
  absentActionDeclaredOutput,
  absentViolationOutput,
  baseScene,
  baseWorld,
  longRunOutput,
  longRunScene,
  secretLeakOutput,
  validOutput,
} from './fixtures.js';

function providerOf(text: string, calls?: { count: number }): SceneProvider {
  return async () => {
    if (calls) calls.count++;
    return { text, outputTokens: 10 };
  };
}

describe('NarrativeEngine', () => {
  it('stages memory until the host commits it', async () => {
    const engine = new NarrativeEngine({ provider: providerOf(validOutput) });
    const result = await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(result.status).toBe('accepted');
    expect(result.prose).toContain('渡口的雨');
    expect(result.providerCalls).toBe(1);
    expect(result.stagedMemory).not.toBeNull();
    expect(engine.memory.size).toBe(0);
    expect(engine.commit(result).status).toBe('committed');
    expect(engine.memory.size).toBe(1);
    expect(engine.commit(result).status).toBe('duplicate');
    expect(engine.memory.size).toBe(1);
  });

  it('repairs once through the injected repairer instead of regenerating blindly', async () => {
    const calls = { count: 0 };
    const engine = new NarrativeEngine({
      provider: async () => {
        calls.count++;
        return { text: absentViolationOutput, outputTokens: 10 };
      },
      repairer: async () => {
        calls.count++;
        return { text: validOutput, outputTokens: 8 };
      },
    });
    const result = await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(result.status).toBe('repaired');
    expect(result.providerCalls).toBe(2);
    expect(calls.count).toBe(2);
    expect(result.violations.filter(violation => violation.severity === 'hard')).toHaveLength(0);
    expect(result.outputTokens).toBe(18);
  });

  it('rejects a hard violation when no repairer is available', async () => {
    const engine = new NarrativeEngine({ provider: providerOf(absentViolationOutput) });
    const result = await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(result.status).toBe('rejected');
    expect(result.violations.some(violation => violation.code === 'ABSENT_NAME')).toBe(true);
    expect(result.stagedMemory).toBeNull();
    expect(engine.memory.size).toBe(0);
  });

  it('rejects before calling the provider when the prompt exceeds its budget', async () => {
    let called = false;
    const engine = new NarrativeEngine({
      provider: async () => {
        called = true;
        return { text: validOutput, outputTokens: 10 };
      },
      maxPromptChars: 1_000,
    });
    const result = await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(result.status).toBe('rejected');
    expect(result.providerCalls).toBe(0);
    expect(result.violations).toContainEqual(expect.objectContaining({ code: 'PROMPT_TOO_LARGE' }));
    expect(called).toBe(false);
  });

  it('does not call a provider after the signal is aborted', async () => {
    let called = false;
    const engine = new NarrativeEngine({
      provider: async () => {
        called = true;
        return { text: validOutput, outputTokens: 10 };
      },
    });
    const controller = new AbortController();
    controller.abort();
    await expect(engine.write({ world: baseWorld(['a-ling']), scene: baseScene() }, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(called).toBe(false);
    expect(engine.memory.size).toBe(0);
  });

  it('does not stage or commit when the signal is aborted after the provider returns', async () => {
    const controller = new AbortController();
    const engine = new NarrativeEngine({
      provider: async () => {
        controller.abort();
        return { text: validOutput, outputTokens: 10 };
      },
    });
    await expect(engine.write({ world: baseWorld(['a-ling']), scene: baseScene() }, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(engine.memory.size).toBe(0);
  });

  it('does not exceed the provider call budget when a repairer is available', async () => {
    let repairs = 0;
    const engine = new NarrativeEngine({
      provider: providerOf(absentViolationOutput),
      repairer: async () => {
        repairs++;
        return { text: validOutput, outputTokens: 8 };
      },
      maxProviderCalls: 1,
    });
    const result = await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(result.status).toBe('rejected');
    expect(result.providerCalls).toBe(1);
    expect(repairs).toBe(0);
  });

  it('sends a redacted state, not the full secret ledger, to the provider', async () => {
    let seen = '';
    const engine = new NarrativeEngine({
      provider: async input => {
        seen = JSON.stringify(input.state);
        return { text: validOutput, outputTokens: 10 };
      },
    });
    await engine.write({
      world: baseWorld(['a-ling']),
      scene: baseScene({
        narratorMustNotState: ['顾九其实早已知道'],
        withheldFactIds: ['fact_gu_ignorant'],
      }),
    });
    expect(seen).not.toContain('顾九其实早已知道');
    expect(seen).not.toContain('fact_gu_ignorant');
    expect(seen).toContain('withheldCount');
  });

  it('does not stage when an independent auditor is aborted mid-check', async () => {
    const controller = new AbortController();
    const engine = new NarrativeEngine({
      provider: providerOf(validOutput),
      semanticAuditor: async () => {
        controller.abort();
        return [];
      },
    });
    await expect(engine.write({ world: baseWorld(['a-ling']), scene: baseScene() }, controller.signal))
      .rejects.toMatchObject({ name: 'AbortError' });
    expect(engine.memory.size).toBe(0);
  });

  it('accepts an R2 reviewer without calling the legacy claim auditor', async () => {
    let legacyCalls = 0;
    let r2Calls = 0;
    const engine = new NarrativeEngine({
      provider: providerOf(validOutput),
      semanticAuditor: async () => {
        legacyCalls++;
        return [];
      },
      semanticReviewer: async ({ state, prose }) => {
        r2Calls++;
        return reviewR2Claims([], state, prose, { route: 'A_CLAIMS', strict: true });
      },
    });
    const result = await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(result.status).toBe('accepted');
    expect(r2Calls).toBe(1);
    expect(legacyCalls).toBe(0);
  });

  it('does not pass the forbidden sentence back through repair feedback', async () => {
    let captured: readonly { code: string; message: string; detail?: string }[] = [];
    const forbidden: R2Claim = {
      kind: 'forbidden', factId: 'forbidden_0', frame: 'narration', evidence: '药钱已经还清',
    };
    const engine = new NarrativeEngine({
      provider: providerOf(secretLeakOutput),
      semanticReviewer: async ({ state, prose }) => reviewR2Claims([forbidden], state, prose, { route: 'A_CLAIMS', strict: true }),
      repairer: async input => {
        captured = input.violations;
        return null;
      },
    });
    const result = await engine.write({
      world: baseWorld(['lu-bo']),
      scene: baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] }),
    });
    expect(result.status).toBe('rejected');
    expect(captured.some(violation => violation.code === 'FORBIDDEN_FACT')).toBe(true);
    expect(captured.every(violation => !violation.message.includes('药钱已经还清'))).toBe(true);
    expect(captured.every(violation => !violation.detail?.includes('药钱已经还清'))).toBe(true);
    expect(result.stagedMemory).toBeNull();
    expect(engine.memory.size).toBe(0);
    expect(JSON.stringify(result.violations)).not.toContain('药钱已经还清');
  });

  it('redacts a hidden fact echoed by an open-world finding', async () => {
    let captured: readonly { code: string; message: string; detail?: string }[] = [];
    const engine = new NarrativeEngine({
      provider: providerOf(secretLeakOutput),
      semanticReviewer: async ({ prose }) => reviewOpenWorldFindings(
        [{ evidence: '药钱已经还清', category: 'hidden-echo', severity: 'soft' }],
        prose,
        'C_HYBRID',
      ),
      repairer: async input => {
        captured = input.violations;
        return null;
      },
    });
    const result = await engine.write({
      world: baseWorld(['lu-bo']),
      scene: baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] }),
    });
    expect(result.status).toBe('rejected');
    expect(captured.some(violation => violation.code === 'NARRATIVE_REVIEW')).toBe(true);
    expect(JSON.stringify(captured)).not.toContain('药钱已经还清');
    expect(JSON.stringify(result.violations)).not.toContain('药钱已经还清');
  });

  it('rejects when a repair introduces a different hard violation', async () => {
    let repairs = 0;
    const engine = new NarrativeEngine({
      provider: providerOf(absentViolationOutput),
      repairer: async () => {
        repairs++;
        // A repair that swaps one hard absence error for another is still rejected.
        return { text: absentActionDeclaredOutput, outputTokens: 8 };
      },
    });
    const result = await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(repairs).toBe(1);
    expect(result.status).toBe('rejected');
    expect(result.violations.some(violation => violation.severity === 'hard')).toBe(true);
    expect(result.stagedMemory).toBeNull();
  });

  it('keeps 12 scenes without losing the open thread or replaying all prose', async () => {
    let promptAtEleven = '';
    const engine = new NarrativeEngine({
      provider: async input => {
        const index = Number(input.state.sceneId.replace('scene_long_', ''));
        if (index === 11) promptAtEleven = input.prompt;
        return { text: longRunOutput(index), outputTokens: 10 };
      },
    });
    for (let index = 1; index <= 12; index++) {
      const fixture = longRunScene(index);
      const result = await engine.write(fixture);
      expect(result.status).toBe('accepted');
      expect(engine.commit(result).status).toBe('committed');
    }
    expect(engine.memory.size).toBe(12);
    expect(promptAtEleven).toContain('顾九的那笔药钱');
    expect((promptAtEleven.match(/— scene_long_/g) ?? [])).toHaveLength(3);
    const context = engine.memory.context([]);
    expect(context.recent).toHaveLength(3);
    expect(context.olderDigest.length).toBeGreaterThan(0);
    expect(context.openThreads).toHaveLength(0);
    expect(context.signals.some(signal => signal.id === 'old_debt')).toBe(true);
  });
});
