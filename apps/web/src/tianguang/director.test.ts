import { describe, expect, it } from 'vitest';
import { quoteParts, readView, type ExpectedViewScope } from './director';

const scope = { saveId: 'game-a', ruleVersion: 'prologue-v1.2-transcendence-r02-candidate',
  canonVersion: 'prologue-canon-v1.1-candidate', canonArtifactHash: 'sha256:' + 'a'.repeat(64) };
const known = [{ id: 'clue_ferry_stuck', label: '渡槽淤浅' }, { id: 'clue_ferry_scrubbed', label: '船底芦籽' }];
function fixture() {
  return {
    ...scope, revision: 5, branchId: 'root', place: { id: 'loc_luhuadu', label: '芦花渡' },
    knownFacts: known, currentFacts: [known[1]!], presentNpcs: [],
    factExcerpts: { clue_ferry_stuck: ['渡槽淤了半尺，水发黄。'] },
    sceneSpec: { schemaVersion: 0, clearance: true,
      stand: { ...scope, revision: 5, branchId: 'root', placeId: 'loc_luhuadu', gameMinute: 360 },
      time: { clock: '06:00' }, light: {}, fallback: { altText: '芦花渡' },
      anchors: [{ kind: 'fact', factId: 'clue_ferry_scrubbed', objectId: 'obj_ferry', label: '船底芦籽' }],
      visibleObjects: [{ id: 'obj_ferry', label: '渡船' }], cameraFamilies: [{ id: 'wide' }],
    },
  };
}
const read = (body: Record<string, unknown>, expected: ExpectedViewScope = scope) => readView(body, 5, 'root', 'loc_luhuadu', expected);

describe('scoped current scene projection', () => {
  it('keeps historical facts and quotable prose while current facts exclude the retired obstruction', () => {
    const view = read(fixture());
    expect(view).not.toBeNull();
    expect(view!.facts.map(f => f.id)).toEqual(['clue_ferry_stuck', 'clue_ferry_scrubbed']);
    expect(view!.currentFacts.map(f => f.id)).toEqual(['clue_ferry_scrubbed']);
    const quote = quoteParts('当时：渡槽淤了半尺，水发黄。', '11111111-1111-4111-8111-111111111111', view!.facts);
    expect(quote.find(part => part.citation)?.citation?.factId).toBe('clue_ferry_stuck');
  });

  it.each(['saveId', 'ruleVersion', 'canonVersion', 'canonArtifactHash'] as const)(
    'rejects another %s even when revision, branch and place match', key => {
      const body = fixture();
      body[key] = 'different';
      body.sceneSpec.stand[key] = 'different';
      expect(read(body)).toBeNull();
    });

  it('also binds the inner scene to the expected scope', () => {
    const body = fixture();
    body.sceneSpec.stand.saveId = 'game-b';
    expect(read(body)).toBeNull();
  });

  it('fails closed on an old unscoped response but accepts an explicitly scoped legacy save', () => {
    const body = fixture() as Record<string, unknown>;
    delete body.saveId;
    expect(read(body)).toBeNull();
    const legacy = fixture();
    const legacyScope = { ...scope, canonArtifactHash: null };
    expect(read({ ...legacy, ...legacyScope,
      sceneSpec: { ...legacy.sceneSpec, stand: { ...legacy.sceneSpec.stand, ...legacyScope } } }, legacyScope)).not.toBeNull();
  });

  it('does not revive current anchors when current facts are missing or outside learned knowledge', () => {
    const body = fixture();
    expect(read({ ...body, currentFacts: undefined })).toBeNull();
    expect(read({ ...body, currentFacts: [{ id: 'clue_hidden', label: '未获知' }] })).toBeNull();
    expect(read({ ...body, sceneSpec: { ...body.sceneSpec,
      anchors: [{ kind: 'fact', factId: 'clue_ferry_stuck', objectId: 'obj_ferry', label: '已过时' }] } })).toBeNull();
  });

  it('accepts same-scope, same-revision presentation updates', () => {
    const first = read(fixture());
    const body = fixture();
    body.factExcerpts.clue_ferry_stuck.push('船吃水太深。');
    const later = read(body);
    expect(later).not.toBeNull();
    expect(later!.facts[0]!.excerpts).toHaveLength(first!.facts[0]!.excerpts.length + 1);
  });
});
