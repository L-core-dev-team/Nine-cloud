import { describe, expect, it } from 'vitest';
import { NarrativeLedger } from './ledger.js';
import { projectNarrativeState } from './project.js';
import { baseScene, baseWorld } from './fixtures.js';

describe('projectNarrativeState', () => {
  it('projects present cast and offstage characters from an authoritative R1 list', () => {
    const state = projectNarrativeState(baseWorld(['a-ling']), baseScene());
    expect(state.cast.map(character => character.id)).toEqual(['a-ling']);
    expect(state.offstage.map(character => character.id)).toEqual(['lu-bo', 'gu-jiu']);
    expect(state.unknown).toHaveLength(0);
    expect(state.cast[0]?.presence).toBe('present');
    expect(state.offstage.find(character => character.id === 'gu-jiu')?.knowledge[0]?.mode).toBe('does_not_know');
  });

  it('keeps an R1-present NPC even when the scene seed list omits them', () => {
    const state = projectNarrativeState(baseWorld(['a-ling', 'stranger']), baseScene());
    expect(state.cast.map(character => character.id)).toEqual(['a-ling', 'stranger']);
    expect(state.cast.find(character => character.id === 'stranger')?.presence).toBe('present');
  });

  it('does not turn an unavailable cast list into negative presence', () => {
    const world = baseWorld([], 1, 'unavailable');
    const state = projectNarrativeState(world, baseScene({ presence: {} }));
    expect(state.cast).toHaveLength(0);
    expect(state.offstage).toHaveLength(0);
    expect(state.unknown.map(character => character.presence)).toEqual(['unknown', 'unknown', 'unknown']);
  });

  it('keeps an omitted authority as partial even when an R1 array is present', () => {
    const world = { ...baseWorld(['a-ling']), presenceAuthority: undefined };
    const state = projectNarrativeState(world, baseScene());
    expect(state.cast.map(character => character.id)).toEqual(['a-ling']);
    expect(state.offstage).toHaveLength(0);
    expect(state.unknown.map(character => character.id)).toEqual(['lu-bo', 'gu-jiu']);
  });

  it('treats a complete empty list as an authoritative empty scene', () => {
    const state = projectNarrativeState(baseWorld([]), baseScene({ presence: {} }));
    expect(state.cast).toHaveLength(0);
    expect(state.unknown).toHaveLength(0);
    expect(state.offstage.every(character => character.presence === 'offstage')).toBe(true);
  });

  it('keeps positive presence from a partial R1 list and leaves the rest unknown', () => {
    const state = projectNarrativeState(baseWorld(['a-ling'], 1, 'unavailable'), baseScene());
    expect(state.cast.map(character => character.id)).toEqual(['a-ling']);
    expect(state.offstage).toHaveLength(0);
    expect(state.unknown.map(character => character.id)).toEqual(['lu-bo', 'gu-jiu']);
  });

  it('lets a ledger add knowledge without overriding R1 presence', () => {
    const ledger = new NarrativeLedger().know('gu-jiu', 'fact_debt_cleared', 'knows', '有人告诉他');
    const state = projectNarrativeState(baseWorld(['a-ling']), baseScene(), ledger);
    const gu = state.offstage.find(character => character.id === 'gu-jiu');
    expect(gu?.knowledge[0]?.mode).toBe('knows');
    expect(gu?.presence).toBe('offstage');
    expect(state.cast.map(character => character.id)).toEqual(['a-ling']);
  });

  it('refuses ledger promotion when R1 says the character is not present', () => {
    const ledger = new NarrativeLedger().setPresence('gu-jiu', 'present');
    expect(() => projectNarrativeState(baseWorld(['a-ling']), baseScene(), ledger)).toThrow('L4_STATE_INVALID');
  });

  it('refuses ledger promotion even when R1 provides no cast list', () => {
    const ledger = new NarrativeLedger().setPresence('gu-jiu', 'present');
    expect(() => projectNarrativeState(baseWorld([], 1, 'unavailable'), baseScene({ presence: {} }), ledger))
      .toThrow('L4_STATE_INVALID');
  });

  it('refuses a scene-level present that R1 does not back', () => {
    expect(() => projectNarrativeState(baseWorld(['a-ling']), baseScene({
      presence: { 'gu-jiu': 'present' },
    }))).toThrow('L4_STATE_INVALID');
  });

  it('rejects an unknown presence authority instead of silently treating it as unavailable', () => {
    const world = { ...baseWorld(['a-ling']), presenceAuthority: 'sometimes' as never };
    expect(() => projectNarrativeState(world, baseScene())).toThrow('L4_STATE_INVALID');
  });

  it('requires presentNpcs when presenceAuthority is complete', () => {
    const world = { ...baseWorld(['a-ling']), presentNpcs: undefined };
    expect(() => projectNarrativeState(world, baseScene())).toThrow('L4_STATE_INVALID');
  });

  it('rejects contradictory narrator allow and forbid lists', () => {
    expect(() => projectNarrativeState(baseWorld(['a-ling']), baseScene({
      narratorMayState: ['玩家的药钱已经还清'],
      narratorMustNotState: ['药钱已经还清'],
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
