import { describe, expect, it } from 'vitest';
import { LiteraryMemory } from './memory.js';
import { buildLiteraryPrompt } from './prompt.js';
import { projectNarrativeState } from './project.js';
import { projectForNarrator } from './visibility.js';
import { baseScene, baseWorld } from './fixtures.js';
import { InMemoryNarrativeMemoryStore, scopeKey, type NarrativeScope } from './store.js';
import type { NarrativeMemoryEntry } from './types.js';

function entry(index: number, prose = `第${index}场正文，雨落在渡口。`, signals: NarrativeMemoryEntry['signals'] = []): NarrativeMemoryEntry {
  return {
    commitId: `turn-${index}@${index}`,
    sceneId: `scene-${index}`,
    turnId: `turn-${index}`,
    revision: index,
    prose,
    factLabels: [`fact-${index}`],
    threadIds: ['thread_debt'],
    signals,
  };
}

const oldDebt = {
  kind: 'foreshadow' as const,
  id: 'old_debt',
  label: '顾九那笔旧账还没有真正了结',
  sceneId: 'scene-1',
  status: 'open' as const,
  revision: 1,
};

describe('LiteraryMemory commit and long horizon', () => {
  it('commits idempotently and rejects a conflicting retry', () => {
    const memory = new LiteraryMemory();
    expect(memory.commit(entry(1)).status).toBe('committed');
    expect(memory.commit(entry(1)).status).toBe('duplicate');
    expect(memory.commit(entry(1, '改写的正文')).status).toBe('conflict');
    expect(memory.size).toBe(1);
  });

  it('keeps revision order when concurrent scenes commit out of order', () => {
    const memory = new LiteraryMemory();
    memory.commit(entry(2, '第二场。'));
    memory.commit(entry(1, '第一场。'));
    expect(memory.context([]).recent.map(row => row.sceneId)).toEqual(['scene-1', 'scene-2']);
    expect(memory.snapshot().entries.map(row => row.revision)).toEqual([1, 2]);
  });

  it('keeps an old open foreshadow after 80 scenes and a small prose window', () => {
    const memory = new LiteraryMemory({ maxEntries: 12 });
    for (let index = 1; index <= 80; index++) {
      memory.commit(entry(index, `第${index}场正文，雨落在渡口。`, index === 1 ? [oldDebt] : []));
    }
    expect(memory.size).toBe(12);
    const context = memory.context([]);
    expect(context.recent).toHaveLength(3);
    expect(context.signals.some(signal => signal.id === 'old_debt' && signal.status === 'open')).toBe(true);
    expect(context.signals[0]?.id).toBe('old_debt');
  });

  it('renders every open signal past a 64-signal horizon, not only the most recent 24', () => {
    const memory = new LiteraryMemory();
    for (let index = 0; index < 70; index++) {
      memory.commit(entry(index + 1, `第${index + 1}场。`, [{
        kind: 'foreshadow',
        id: `old_line_${index}`,
        label: `旧线${index}`,
        sceneId: `scene-${index + 1}`,
        status: 'open',
        revision: index + 1,
      }]));
    }
    const state = projectForNarrator(projectNarrativeState(baseWorld(['a-ling']), baseScene()));
    const prompt = buildLiteraryPrompt({ state, memory: memory.context([]) });
    expect(prompt).toContain('旧线0');
    expect(prompt).toContain('旧线69');
  });

  it('rolls back later prose and signals without deleting the old foreshadow', () => {
    const memory = new LiteraryMemory();
    memory.commit(entry(1, '第一场。', [oldDebt]));
    for (let index = 2; index <= 20; index++) memory.commit(entry(index));
    const removed = memory.rollbackTo(10);
    expect(removed).toBeGreaterThan(0);
    expect(memory.size).toBe(10);
    expect(memory.context([]).signals.some(signal => signal.id === 'old_debt')).toBe(true);
    expect(memory.snapshot().entries.every(row => row.revision <= 10)).toBe(true);
  });

  it('round-trips a snapshot for cross-process recovery', () => {
    const source = new LiteraryMemory();
    source.commit(entry(1, '第一场。', [oldDebt]));
    const snapshot = source.snapshot();
    const restored = new LiteraryMemory().restore(snapshot);
    expect(restored.size).toBe(1);
    expect(restored.context([]).signals[0]?.id).toBe('old_debt');
  });
});

describe('InMemoryNarrativeMemoryStore', () => {
  const base: NarrativeScope = {
    playerId: 'p1', worldId: 'w1', saveId: 's1', branchId: 'root', narrativeVersion: 'l4-v1',
  };

  it('isolates players, saves, branches and narrative versions', () => {
    const store = new InMemoryNarrativeMemoryStore();
    store.commit(base, entry(1));
    expect(store.load(base).size).toBe(1);
    expect(store.load({ ...base, playerId: 'p2' }).size).toBe(0);
    expect(store.load({ ...base, saveId: 's2' }).size).toBe(0);
    expect(store.load({ ...base, branchId: 'branch-b' }).size).toBe(0);
    expect(store.load({ ...base, narrativeVersion: 'l4-v2' }).size).toBe(0);
  });

  it('keeps a branch snapshot independent and validates scope identity', () => {
    const store = new InMemoryNarrativeMemoryStore();
    store.commit(base, entry(1, '主分支。', [oldDebt]));
    const branch = { ...base, branchId: 'branch-b' };
    store.restore(branch, store.snapshot(base));
    expect(store.load(branch).size).toBe(1);
    expect(store.load(base).size).toBe(1);
    expect(scopeKey(base)).not.toBe(scopeKey(branch));
    expect(() => scopeKey({ ...base, saveId: ' ' })).toThrow('L4_SCOPE_INVALID');
  });
});
