export interface AuthorizedMemoryEvent {
  id: number;
  afterLocationId: string | null;
  entry: { kind: string; body: unknown };
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

/** Experimental projection over events already authorized by the host. It never reads raw prose or storage. */
export function hasCommittedResourceLoss(event: AuthorizedMemoryEvent): boolean {
  if (event.entry.kind !== 'journal_entry' || !isRecord(event.entry.body)) return false;
  const receipt = event.entry.body.receipt;
  if (!isRecord(receipt) || !isRecord(receipt.decision) || !Array.isArray(receipt.decision.events)) return false;
  return receipt.decision.events.some(item => isRecord(item) && typeof item.type === 'string' && (item.type.startsWith('resource.lost') || item.type.startsWith('resource.consumed')));
}

export function recentMemoryProjection(events: readonly AuthorizedMemoryEvent[], locationId: string): AuthorizedMemoryEvent[] {
  return events.filter(event => event.afterLocationId === locationId).sort((a, b) => b.id - a.id).slice(0, 6).reverse();
}

/**
 * Candidate only: keep the current six-event window and pin at most four older,
 * structured resource-loss events. R1 must own the equivalent storage query.
 */
export function literaryMemoryProjection(events: readonly AuthorizedMemoryEvent[], locationId: string): AuthorizedMemoryEvent[] {
  const recent = recentMemoryProjection(events, locationId);
  const recentIds = new Set(recent.map(event => event.id));
  const pinned = events
    .filter(event => event.afterLocationId === locationId && !recentIds.has(event.id) && hasCommittedResourceLoss(event))
    .sort((a, b) => b.id - a.id)
    .slice(0, 4);
  return [...pinned, ...recent].sort((a, b) => a.id - b.id);
}
