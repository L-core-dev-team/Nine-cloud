import { describe, expect, it } from 'vitest';
import { InMemoryNarrativeMemoryStore, type NarrativeScope } from './store.js';
import { LiteraryMemory } from './memory.js';

function scope(overrides: Partial<NarrativeScope> = {}): NarrativeScope {
  return {
    playerId: 'player-1',
    worldId: 'world-1',
    saveId: 'save-1',
    branchId: 'branch-main',
    narrativeVersion: 'l4c3',
    ...overrides,
  };
}

function entry(revision: number, sceneId = `scene-${revision}`, prose = `第 ${revision} 场。`) {
  return {
    commitId: `c-${revision}`,
    sceneId,
    turnId: `t-${revision}`,
    revision,
    prose,
    factLabels: [],
    threadIds: [],
  };
}

describe('L4c.3 narrative transaction isolation', () => {
  it('isolates players, saves and branches', () => {
    const store = new InMemoryNarrativeMemoryStore();
    store.commit(scope(), entry(1));
    store.commit(scope({ saveId: 'save-2' }), entry(1, 'scene-other', '另一份存档。'));
    store.commit(scope({ branchId: 'branch-alt' }), entry(1, 'scene-branch', '另一条分支。'));
    expect(store.load(scope()).context().recent[0]?.prose).toBe('第 1 场。');
    expect(store.load(scope({ saveId: 'save-2' })).context().recent[0]?.prose).toBe('另一份存档。');
    expect(store.load(scope({ branchId: 'branch-alt' })).context().recent[0]?.prose).toBe('另一条分支。');
    expect(store.scopeCount).toBe(3);
  });

  it('rejects a second payload for the same turn/revision without overwriting prose', () => {
    const memory = new LiteraryMemory();
    expect(memory.commit(entry(1)).status).toBe('committed');
    const conflict = memory.commit({ ...entry(1), prose: '不该覆盖的版本。' });
    expect(conflict.status).toBe('conflict');
    expect(memory.context().recent[0]?.prose).toBe('第 1 场。');
  });

  it('sorts out-of-order concurrent completions by revision, not arrival order', () => {
    const memory = new LiteraryMemory();
    memory.commit(entry(2, 'scene-2', '第二场。'));
    memory.commit(entry(1, 'scene-1', '第一场。'));
    expect(memory.context().recent.map(row => row.sceneId)).toEqual(['scene-1', 'scene-2']);
  });

  it('rolls a branch back without deleting other scopes', () => {
    const store = new InMemoryNarrativeMemoryStore();
    store.commit(scope(), entry(1));
    store.commit(scope(), entry(2));
    store.commit(scope(), entry(3));
    store.commit(scope({ saveId: 'save-2' }), entry(3));
    const removed = store.rollback(scope(), 1);
    expect(removed).toBeGreaterThan(0);
    expect(store.load(scope()).context().recent.map(row => row.sceneId)).toEqual(['scene-1']);
    expect(store.load(scope({ saveId: 'save-2' })).context().recent).toHaveLength(1);
  });

  it('restores a snapshot exactly and keeps it independent of later writes', () => {
    const store = new InMemoryNarrativeMemoryStore();
    store.commit(scope(), entry(1));
    store.commit(scope(), entry(2));
    const snapshot = store.snapshot(scope());
    store.commit(scope(), entry(3));
    expect(store.load(scope()).context().recent).toHaveLength(3);
    store.restore(scope(), snapshot);
    expect(store.load(scope()).context().recent.map(row => row.sceneId)).toEqual(['scene-1', 'scene-2']);
  });

  it('does not mutate a staged entry when the caller mutates its input', () => {
    const memory = new LiteraryMemory();
    const raw = entry(1);
    memory.commit(raw);
    const before = memory.context().recent[0]?.prose;
    (raw as { prose: string }).prose = '外部改动';
    expect(memory.context().recent[0]?.prose).toBe(before);
  });
});
