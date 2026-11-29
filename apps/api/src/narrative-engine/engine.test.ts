import { describe, expect, it } from 'vitest';
import { NarrativeEngine, type SceneProvider } from './engine.js';
import {
  absentViolationOutput,
  baseScene,
  baseWorld,
  longRunOutput,
  longRunScene,
  validOutput,
} from './fixtures.js';

function providerOf(text: string, calls?: { count: number }): SceneProvider {
  return async () => {
    if (calls) calls.count++;
    return { text, outputTokens: 10 };
  };
}

describe('NarrativeEngine', () => {
  it('writes a clean scene and stores it in literary memory', async () => {
    const engine = new NarrativeEngine({ provider: providerOf(validOutput) });
    const result = await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(result.status).toBe('accepted');
    expect(result.prose).toContain('渡口的雨');
    expect(result.providerCalls).toBe(1);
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
    }
    expect(engine.memory.size).toBe(12);
    expect(promptAtEleven).toContain('顾九的那笔药钱');
    expect((promptAtEleven.match(/— scene_long_/g) ?? [])).toHaveLength(3);
    const context = engine.memory.context([]);
    expect(context.recent).toHaveLength(3);
    expect(context.olderDigest.length).toBeGreaterThan(0);
    expect(context.openThreads).toHaveLength(0);
  });
});
