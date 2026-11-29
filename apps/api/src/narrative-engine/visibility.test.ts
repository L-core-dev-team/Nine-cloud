import { describe, expect, it } from 'vitest';
import { LiteraryMemory } from './memory.js';
import { buildLiteraryPrompt } from './prompt.js';
import { projectNarrativeState } from './project.js';
import { projectForNarrator } from './visibility.js';
import { baseScene, baseWorld } from './fixtures.js';

describe('narrator visibility projection', () => {
  it('removes hidden facts and forbidden labels before the provider sees state', () => {
    const state = projectNarrativeState(baseWorld(['a-ling']), baseScene({
      narratorMustNotState: ['顾九其实早已知道'],
      withheldFactIds: ['fact_gu_ignorant'],
    }));
    const projected = projectForNarrator(state);
    const serialized = JSON.stringify(projected);
    expect(serialized).not.toContain('fact_gu_ignorant');
    expect(serialized).not.toContain('顾九其实早已知道');
    expect(serialized).not.toContain('fact_debt_cleared=does_not_know');
    expect(projected.narrator.withheldCount).toBe(2);
    const prompt = buildLiteraryPrompt({ state: projected, memory: new LiteraryMemory().context([]) });
    expect(prompt).not.toContain('顾九其实早已知道');
    expect(prompt).toContain('叙事边界');
  });

  it('keeps a safe behavior hint while hiding its fact id', () => {
    const state = projectNarrativeState(baseWorld(['a-ling']), baseScene());
    const projected = projectForNarrator(state);
    const lu = projected.offstage.find(character => character.id === 'lu-bo');
    expect(lu?.knowledge[0]).toEqual(expect.objectContaining({ factId: 'private', hint: '他对药钱是否结清仍有疑虑' }));
    expect(JSON.stringify(projected)).not.toContain('fact_debt_cleared=suspects');
  });

  it('does not send a hidden memory signal to the provider', () => {
    const state = projectNarrativeState(baseWorld(['a-ling']), baseScene({
      memorySignals: [{
        kind: 'fact',
        id: 'hidden_signal',
        label: '顾九其实早已知道',
        sceneId: 'scene_pay_1',
        status: 'open',
        visibility: 'hidden',
      }],
    }));
    const projected = projectForNarrator(state);
    expect(JSON.stringify(projected)).not.toContain('顾九其实早已知道');
    expect(projected.memorySignals).toHaveLength(0);

    const memory = new LiteraryMemory();
    memory.commit({
      commitId: 'turn-1@1', sceneId: 'scene_pay_1', turnId: 'turn-1', revision: 1,
      prose: '第一场正文。', factLabels: [], threadIds: [],
      signals: [{ kind: 'fact', id: 'old_hidden', label: '顾九其实早已知道', sceneId: 'scene_pay_1', status: 'open', revision: 1, visibility: 'hidden' }],
    });
    const prompt = buildLiteraryPrompt({ state: projected, memory: memory.context([]) });
    expect(prompt).not.toContain('顾九其实早已知道');
  });

  it('does not send a character whose name is hidden from the narrator', () => {
    const state = projectNarrativeState(baseWorld(['a-ling']), baseScene({
      characters: [
        { id: 'a-ling', name: '阿绫' },
        { id: 'secret', name: '影卫', visibleToNarrator: false, knowledge: [{ factId: 'secret_fact', mode: 'knows', visibility: 'hidden' }] },
      ],
    }));
    const projected = projectForNarrator(state);
    expect(projected.narrator.hiddenCharacterCount).toBe(1);
    expect(JSON.stringify(projected)).not.toContain('影卫');
    expect(JSON.stringify(projected)).not.toContain('secret_fact');
  });
});
