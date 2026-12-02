import { describe, expect, it } from 'vitest';
import { LiteraryMemory } from './memory.js';
import { buildLiteraryPrompt } from './prompt.js';
import { projectNarrativeState } from './project.js';
import { projectForNarrator } from './visibility.js';
import { baseScene, baseWorld, PLAYER_INTENT } from './fixtures.js';

describe('buildLiteraryPrompt state ids', () => {
  it('shows the exact player intent id and resource id required by trace validation', () => {
    const state = projectForNarrator(projectNarrativeState(baseWorld(['a-ling']), baseScene()));
    const prompt = buildLiteraryPrompt({ state, memory: new LiteraryMemory().context([]) });
    expect(prompt).toContain(`[${PLAYER_INTENT}]`);
    expect(prompt).toContain('（res_stone）');
    expect(prompt).toContain('trace 中的 intentId 和资源 id 必须逐字使用');
    expect(prompt).toContain('playerAction.evidence 必须逐字复制正文中连续的一整句');
  });
});
