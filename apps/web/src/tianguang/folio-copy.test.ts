import { describe, expect, it } from 'vitest';
import { folioCopyKey, folioDocument, maxFolioCopyBytes, verifyFolioCopy } from './folio-copy';

const scope = { ownerId: 'owner-A', saveId: 'save-A', branchId: 'root' };
const first = { revision: 1, minute: 312, heading: '行至', text: '抵达渡口。' };
const second = { revision: 2, minute: 330, heading: '相逢', text: null };
const visible = [first, second];
const document = folioDocument(scope, 2, visible);
const verify = (copy: unknown) => verifyFolioCopy(JSON.stringify(copy), scope, 2, visible);

describe('owned, player-visible folio copies', () => {
  it('round-trips only the visible prefix at the exported revision', () => {
    expect(verify(document)).toEqual(document);
    const prior = folioDocument(scope, 1, [first]);
    expect(verify(prior)).toEqual(prior);
    expect(verify(folioDocument(scope, 0, [])).entries).toEqual([]);
  });

  it.each([
    {ownerId: 'owner-B'}, {saveId: 'other-save'}, {branchId: 'other-branch'},
    {visibility: 'npc'}, {throughRevision: 3}, {throughRevision: -1},
    {entries: [second]}, {entries: [second, first]}, {entries: [first, first]},
  ])('rejects a foreign scope, invisible revision or replaced order (%j)', patch => {
    expect(() => verify({...document, ...patch})).toThrow();
  });

  it.each([
    {text: '另一个人物的私密记忆'}, {minute: 317}, {heading: '未经历的行动'},
    {visibility: 'private'}, {revision: 2}, {text: null},
  ])('rechecks every row against the server projection (%j)', patch => {
    expect(() => verify({...document, entries: [{...first, ...patch}, second]})).toThrow();
  });

  it('keeps unverified old copies out of the current scope', () => {
    expect(() => verify({ format: 'jiuxiao-folio-v1', throughRevision: 2, entries: visible })).toThrow('UNSCOPED_COPY');
    expect(folioCopyKey(scope)).not.toBe(folioCopyKey({...scope, ownerId: 'owner-B'}));
    expect(folioCopyKey({...scope, saveId: 's.x', branchId: 'y'})).not.toBe(folioCopyKey({...scope, saveId: 's', branchId: 'x.y'}));
  });

  it('revalidates persisted files against the post-erasure archive before showing them', () => {
    const persisted = JSON.stringify(verify(document));
    const erased = [{...first, text: null}, second];
    expect(() => verifyFolioCopy(persisted, scope, 2, erased)).toThrow('ENTRY_NOT_VISIBLE');
    expect(verifyFolioCopy(JSON.stringify(folioDocument(scope, 2, erased)), scope, 2, erased).entries).toEqual(erased);
  });

  it('caps UTF-8 payload size and strips unknown envelope content before storage', () => {
    expect(() => verifyFolioCopy('卷'.repeat(Math.ceil(maxFolioCopyBytes / 3)), scope, 2, visible)).toThrow('COPY_TOO_LARGE');
    expect(verify({...document, privateNotes: 'discard'})).toEqual(document);
  });
});
