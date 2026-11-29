import { describe, expect, it } from 'vitest';
import {
  selectSignalsForRecall,
  stepOffstage,
  type OffstageAgenda,
} from './literary-director.js';
import type { MemorySignal } from './types.js';

function signal(overrides: Partial<MemorySignal> & { id: string }): MemorySignal {
  return {
    kind: 'fact',
    label: overrides.label ?? overrides.id,
    sceneId: 'scene-1',
    ...overrides,
  };
}

describe('selectSignalsForRecall', () => {
  const signals: MemorySignal[] = [
    signal({ id: 'sig_oillamp', kind: 'debt', label: '黑水渡灯油账', ownerNpcId: 'shen', status: 'open' }),
    signal({ id: 'sig_flower', kind: 'foreshadow', label: '坟头半块桂花糕', status: 'open' }),
    signal({ id: 'sig_mother', kind: 'fact', label: '顾照棠的承诺', visibility: 'hidden' }),
    signal({ id: 'sig_war', kind: 'event', label: '猎魂祭战报', status: 'closed' }),
    signal({ id: 'sig_ledger', kind: 'promise', label: '名册照着清点人数', ownerNpcId: 'shen', status: 'open' }),
    signal({ id: 'sig_shoe', kind: 'foreshadow', label: '鞋样子第四十二双', status: 'open' }),
  ];

  it('never recalls hidden signals and keeps every signal exactly once', () => {
    const decision = selectSignalsForRecall(signals, { budget: 10 });

    expect(decision.recalled.map((entry) => entry.id)).not.toContain('sig_mother');
    const ids = [
      ...decision.recalled.map((entry) => entry.id),
      ...decision.deferred.map((entry) => entry.signal.id),
    ].sort();
    expect(ids).toEqual(signals.map((entry) => entry.id).sort());
    expect(new Set(ids).size).toBe(signals.length);

    const hidden = decision.deferred.find((entry) => entry.signal.id === 'sig_mother');
    expect(hidden?.reason).toBe('hidden');
    const closed = decision.deferred.find((entry) => entry.signal.id === 'sig_war');
    expect(closed?.reason).toBe('closed');
  });

  it('ranks owner-present and aged open lines above bare background lines', () => {
    const decision = selectSignalsForRecall(signals, {
      presentNpcIds: ['shen'],
      ageInScenes: { sig_oillamp: 12 },
      budget: 2,
    });

    expect(decision.recalled.map((entry) => entry.id)).toEqual(['sig_oillamp', 'sig_ledger']);
    expect(decision.scores.sig_oillamp).toBeGreaterThan(decision.scores.sig_ledger);
  });

  it('respects the budget and defers the rest with a budget reason', () => {
    const decision = selectSignalsForRecall(signals, { budget: 1 });

    expect(decision.recalled).toHaveLength(1);
    const budgeted = decision.deferred.filter((entry) => entry.reason === 'budget');
    expect(budgeted).toHaveLength(3);
  });

  it('boosts signals matching the scene task keywords, capped', () => {
    const decision = selectSignalsForRecall(signals, {
      taskKeywords: ['灯油', '账'],
      budget: 1,
    });

    expect(decision.recalled[0]?.id).toBe('sig_oillamp');
    expect(decision.scores.sig_oillamp).toBeLessThanOrEqual(4 + 2 + 6);
  });

  it('is deterministic regardless of input order', () => {
    const reversed = [...signals].reverse();
    const a = selectSignalsForRecall(signals, { budget: 3 });
    const b = selectSignalsForRecall(reversed, { budget: 3 });

    expect(a.recalled.map((entry) => entry.id)).toEqual(b.recalled.map((entry) => entry.id));
  });
});

describe('stepOffstage', () => {
  const agendas: OffstageAgenda[] = [
    { id: 'a_salt', npcId: 'gu', goal: '抢在井死前洗盐渠', startMinute: 0, endMinute: 100, status: 'pending' },
    { id: 'a_fee', npcId: 'gu', goal: '给女儿攒束脩', startMinute: 50, endMinute: 200, dependsOn: ['a_salt'], status: 'pending' },
    { id: 'a_letter', npcId: 'shen', goal: '写一封不寄的信', startMinute: 80, endMinute: null, dependsOn: ['a_fee'], status: 'pending' },
    { id: 'a_failed', npcId: 'shen', goal: '讨回旧债', startMinute: 0, endMinute: 60, status: 'failed' },
    { id: 'a_after', npcId: 'shen', goal: '替亡友上坟', startMinute: 0, endMinute: 90, dependsOn: ['a_failed'], status: 'pending' },
  ];

  it('starts agendas inside their window and emits start events', () => {
    const step = stepOffstage(agendas, 50);

    expect(step.agendas.find((agenda) => agenda.id === 'a_salt')?.status).toBe('active');
    expect(step.events.map((event) => event.agendaId)).toContain('a_salt');
  });

  it('completes agendas whose window has closed and keeps open-ended lines active', () => {
    const step = stepOffstage(agendas, 250);

    expect(step.agendas.find((agenda) => agenda.id === 'a_salt')?.status).toBe('done');
    expect(step.agendas.find((agenda) => agenda.id === 'a_fee')?.status).toBe('done');
    expect(step.agendas.find((agenda) => agenda.id === 'a_letter')?.status).toBe('active');
  });

  it('blocks dependents of a failed agenda instead of starting them', () => {
    const step = stepOffstage(agendas, 50);

    expect(step.agendas.find((agenda) => agenda.id === 'a_after')?.status).toBe('failed');
    expect(step.events.some((event) => event.agendaId === 'a_after' && event.kind === 'blocked')).toBe(true);
  });

  it('caps emitted events while still applying state changes', () => {
    const step = stepOffstage(agendas, 250, 1);

    expect(step.events).toHaveLength(1);
    expect(step.events[0]?.kind).toBe('done');
    expect(step.agendas.find((agenda) => agenda.id === 'a_letter')?.status).toBe('active');
  });
});
