import { describe, expect, it } from 'vitest';
import { NarrativeLedger } from './ledger.js';
import { projectNarrativeState } from './project.js';
import { baseScene, baseWorld } from './fixtures.js';

describe('projectNarrativeState', () => {
  it('projects present cast and offstage characters from R1 presentNpcs', () => {
    const state = projectNarrativeState(baseWorld(['a-ling']), baseScene());
    expect(state.cast.map(character => character.id)).toEqual(['a-ling']);
    expect(state.offstage.map(character => character.id)).toEqual(['lu-bo', 'gu-jiu']);
    expect(state.cast[0]?.presence).toBe('present');
    expect(state.offstage.find(character => character.id === 'gu-jiu')?.knowledge[0]?.mode).toBe('does_not_know');
  });

  it('keeps an R1-present NPC even when the scene seed list omits them', () => {
    const state = projectNarrativeState(baseWorld(['a-ling', 'stranger']), baseScene());
    expect(state.cast.map(character => character.id)).toEqual(['a-ling', 'stranger']);
    expect(state.cast.find(character => character.id === 'stranger')?.presence).toBe('present');
  });

  it('does not turn a missing cast list into negative presence', () => {
    const world = { ...baseWorld([]), presentNpcs: [] };
    const state = projectNarrativeState(world, baseScene({ presence: {} }));
    expect(state.cast).toHaveLength(0);
    expect(state.offstage.every(character => character.presence === 'unknown')).toBe(true);
  });

  it('lets a ledger add knowledge without overriding R1 presence', () => {
    const ledger = new NarrativeLedger()
      .know('gu-jiu', 'fact_debt_cleared', 'knows', '有人告诉他')
      .setPresence('gu-jiu', 'present');
    const state = projectNarrativeState(baseWorld(['a-ling']), baseScene(), ledger);
    const gu = state.offstage.find(character => character.id === 'gu-jiu');
    expect(gu?.knowledge[0]?.mode).toBe('knows');
    expect(gu?.presence).toBe('offstage');
    expect(state.cast.map(character => character.id)).toEqual(['a-ling']);
  });

  it('uses ledger presence only when R1 provides no cast list', () => {
    const ledger = new NarrativeLedger().setPresence('gu-jiu', 'present');
    const state = projectNarrativeState(baseWorld([]), baseScene({ presence: {} }), ledger);
    expect(state.cast.map(character => character.id)).toEqual(['gu-jiu']);
  });

  it('refuses a scene-level present that R1 does not back', () => {
    expect(() => projectNarrativeState(baseWorld(['a-ling']), baseScene({
      presence: { 'gu-jiu': 'present' },
    }))).toThrow('L4_STATE_INVALID');
  });

  it('rejects a resource line that does not balance', () => {
    expect(() => projectNarrativeState(baseWorld(['a-ling']), baseScene({
      resources: [{ id: 'res_stone', label: '灵石', unit: '块', before: 3, delta: -1, after: 3 }],
    }))).toThrow('L4_STATE_INVALID');
  });

  it('is deterministic', () => {
    const a = projectNarrativeState(baseWorld(['a-ling']), baseScene());
    const b = projectNarrativeState(baseWorld(['a-ling']), baseScene());
    expect(a).toEqual(b);
  });
});
