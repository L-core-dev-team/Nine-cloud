import { describe, expect, it } from 'vitest';
import { literaryMemoryProjection, recentMemoryProjection, type AuthorizedMemoryEvent } from './continuity.js';

function event(id: number, type = 'world.observed', locationId = 'muddy_ford'): AuthorizedMemoryEvent {
  return {
    id,
    npcId: 'npc_ferryman',
    afterLocationId: locationId,
    entry: { kind: 'journal_entry', body: { receipt: { decision: { status: 'accepted', events: [{ id: `event-${id}`, type, payload: type.startsWith('resource.') ? { itemId: 'dry_food', quantity: -2 } : {} }] } } } },
    access: 'npc_direct',
    source: 'fixture',
  } as unknown as AuthorizedMemoryEvent;
}

// 唯一反例：只保留最近窗口会丢掉旧代价；无差别固定所有旧事件则会让反向用例和地点隔离失效。
describe('twelve-scene deterministic continuity candidate', () => {
  it('keeps scene-two resource loss visible at scene ten without restoring anything', () => {
    const events = Array.from({ length: 12 }, (_, index) => event(index + 1, index === 1 ? 'resource.consumed' : 'world.observed'));
    const baselineAtTen = recentMemoryProjection(events.slice(0, 10), 'muddy_ford');
    const candidateAtTen = literaryMemoryProjection(events.slice(0, 10), 'muddy_ford');
    expect(baselineAtTen.map(item => item.id)).toEqual([5, 6, 7, 8, 9, 10]);
    expect(baselineAtTen).not.toContainEqual(expect.objectContaining({ id: 2 }));
    expect(candidateAtTen.map(item => item.id)).toEqual([2, 5, 6, 7, 8, 9, 10]);
    expect(JSON.stringify(candidateAtTen)).toContain('"quantity":-2');
    expect(JSON.stringify(candidateAtTen)).not.toContain('"quantity":2');
  });

  it('does not invent the same consequence when scene two had no loss', () => {
    const events = Array.from({ length: 12 }, (_, index) => event(index + 1));
    const candidateAtTen = literaryMemoryProjection(events.slice(0, 10), 'muddy_ford');
    expect(candidateAtTen).toEqual(recentMemoryProjection(events.slice(0, 10), 'muddy_ford'));
    expect(candidateAtTen.map(item => item.id)).not.toContain(2);
    expect(JSON.stringify(candidateAtTen)).not.toContain('resource.consumed');
  });

  it('bounds pinned history and never crosses location or observation source', () => {
    const events = [2, 3, 4, 5, 6].map(id => event(id, 'resource.consumed'));
    for (let id = 7; id <= 12; id++) events.push(event(id));
    events.push(event(13, 'resource.consumed', 'other_place'));
    const projected = literaryMemoryProjection(events, 'muddy_ford');
    expect(projected.filter(item => item.id < 7)).toHaveLength(4);
    expect(projected).toHaveLength(10);
    expect(projected.every(item => item.afterLocationId === 'muddy_ford')).toBe(true);
    expect(projected.every(item => item.access === 'npc_direct' && item.source === 'fixture')).toBe(true);
  });
});
