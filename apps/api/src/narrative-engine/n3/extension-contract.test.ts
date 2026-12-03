import { describe, expect, it } from 'vitest';
import { acceptsVisualCallback, projectLetterFor, projectTransfers } from './extension-contract.js';
import type { NarrativePresentationPort, NarrativeTurnBinding, VisualSceneIntent } from './types.js';

describe('future host contracts', () => {
  it('preserves batched trade identity, direction, arithmetic and stable projection', () => {
    const before = new Map([['A', 30], ['B', 16], ['C', 4]]);
    const after = new Map([['A', 23], ['B', 18], ['C', 9]]);
    const batch = [{ id: '1', sequence: 0, payer: 'A', payee: 'B', amountMinor: 7 },
      { id: '2', sequence: 1, payer: 'B', payee: 'C', amountMinor: 5 }];
    const projected = projectTransfers('cash', '文', before, after, batch);
    expect(projectTransfers('cash', '文', before, after, [...batch].reverse())).toEqual(projected);
    expect(projected.map(({ holderId, before, delta, after }) => [holderId, before, delta, after]))
      .toEqual([['A', 30, -7, 23], ['B', 16, 7, 23], ['B', 23, -5, 18], ['C', 4, 5, 9]]);
    const reversed = [{ ...batch[0]!, payer: 'B', payee: 'A' }, batch[1]!];
    expect(projectTransfers('cash', '文', before, new Map([['A', 37], ['B', 4], ['C', 9]]), reversed)[0])
      .toMatchObject({ holderId: 'B', delta: -7 });
    expect(() => projectTransfers('cash', '文', before, after, [batch[0]!, ...batch])).toThrow('TRANSFER_AUTHORITY_INVALID');
  });

  it('projects a letter only to its readers as character statements', () => {
    const claims = [{ speakerId: 'A', text: '听说船已经走了', modality: 'reported' as const, readers: ['B'] },
      { speakerId: 'C', text: '只有另一个人获准读取的内容', modality: 'witnessed' as const, readers: ['C'] }];
    expect(projectLetterFor('B', claims)).toEqual([{
      speakerId: 'A', text: '听说船已经走了', modality: 'reported', frame: 'character_statement',
    }]);
    expect(projectLetterFor('D', claims)).toEqual([]);
  });

  it('rejects a revision, save, branch, scope, cancellation or deletion mismatch on a callback', () => {
    const binding: NarrativeTurnBinding = { schemaVersion: 1, saveId: 'S', branchId: 'root', turnId: 'T', receiptId: 'R',
      beforeRevision: 2, afterRevision: 3, rulesVersion: 'p1', canonVersion: 'canon', visibilityVersion: 'v1',
      narrativePolicyVersion: 'n3', deletionEpoch: 0 };
    const scope = { worldId: 'W', sceneId: 'P', narrativeTaskId: binding.turnId };
    const visual: VisualSceneIntent = { schemaVersion: 1, integration: 'NOT_INTEGRATED', binding, scope, placeId: 'P',
      visibleActorIds: ['A'], visibleAnchors: [], actionResults: [], gameMinute: 10, validThroughRevision: 3 };
    const current: NarrativePresentationPort = { schemaVersion: 1, state: 'PUBLISHED', isCurrent: true,
      binding, scope, visual, factualFeedback: [], artifact: null };
    expect(acceptsVisualCallback(current, visual)).toBe(true);
    for (const changed of [{ branchId: 'fork' }, { saveId: 'other' }, { afterRevision: 4 }, { deletionEpoch: 1 }]) {
      expect(acceptsVisualCallback({ ...current, binding: { ...binding, ...changed } }, visual)).toBe(false);
    }
    expect(acceptsVisualCallback({ ...current, visual: { ...visual, visibleActorIds: [] } }, visual)).toBe(false);
    expect(acceptsVisualCallback({ ...current, isCurrent: false }, visual)).toBe(false);
    expect(acceptsVisualCallback({ ...current, scope: { ...scope, worldId: 'other-world' } }, visual)).toBe(false);
    expect(acceptsVisualCallback({ ...current, state: 'CANCELLED' }, visual)).toBe(false);
    expect(acceptsVisualCallback(null, visual)).toBe(false);
  });
});
