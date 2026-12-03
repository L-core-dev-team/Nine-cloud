export type FolioLeaf = { revision: number; minute: number | null; heading: string; text: string | null };
export type FolioScope = { ownerId: string; saveId: string; branchId: string };
export const maxFolioCopyBytes = 4 * 1024 * 1024;

export function folioDocument(scope: FolioScope, throughRevision: number, entries: FolioLeaf[]) {
  return { format: 'jiuxiao-folio-v2', visibility: 'player', ownerId: scope.ownerId, saveId: scope.saveId,
    branchId: scope.branchId, throughRevision, entries } as const;
}

export function folioCopyKey(scope: FolioScope) {
  return 'jiuxiao.r3.folio.copy.v2:' + JSON.stringify([scope.ownerId, scope.saveId, scope.branchId]);
}

// Files and localStorage both cross the trust boundary. Only the owned, player-facing
// story endpoint can establish which text belongs in this save and branch.
export function verifyFolioCopy(raw: string, scope: FolioScope, revision: number, visible: FolioLeaf[]) {
  if (new Blob([raw]).size > maxFolioCopyBytes) throw Error('COPY_TOO_LARGE');
  const data = JSON.parse(raw);
  if (data?.format === 'jiuxiao-folio-v1') throw Error('UNSCOPED_COPY');
  if (data?.format !== 'jiuxiao-folio-v2' || data.visibility !== 'player' ||
      data.ownerId !== scope.ownerId || data.saveId !== scope.saveId || data.branchId !== scope.branchId ||
      !Number.isSafeInteger(data.throughRevision) || data.throughRevision < 0 || data.throughRevision > revision ||
      !Array.isArray(data.entries)) throw Error('INVALID_FOLIO');
  const entries = visible.filter(leaf => leaf.revision <= data.throughRevision);
  if (data.entries.length !== entries.length) throw Error('INVALID_ENTRIES');
  for (const [index, leaf] of entries.entries()) {
    const imported = data.entries[index];
    if (!imported || Object.keys(imported).length !== 4 || imported.revision !== leaf.revision ||
        imported.minute !== leaf.minute || imported.heading !== leaf.heading || imported.text !== leaf.text) {
      throw Error('ENTRY_NOT_VISIBLE');
    }
  }
  return folioDocument(scope, data.throughRevision, entries);
}
