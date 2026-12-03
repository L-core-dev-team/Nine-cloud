import { hashData } from './settlement.js';
import type { NarrativePresentationPort, ResourceSettlement, VisualSceneIntent } from './types.js';

export interface CurrencyTransfer {
  id: string;
  sequence: number;
  payer: string;
  payee: string;
  amountMinor: number;
}

/** Adapter for a future committed currency transfer batch. Produces a projection only. */
export function projectTransfers(currency: string, unit: string, before: ReadonlyMap<string, number>,
  after: ReadonlyMap<string, number>, transfers: readonly CurrencyTransfer[]): ResourceSettlement[] {
  const ids = new Set<string>();
  const balances = new Map(before);
  const result: ResourceSettlement[] = [];
  const value = (n: number | undefined): n is number => Number.isSafeInteger(n) && n! >= 0;
  if (!currency || !unit || !transfers.length || before.size !== after.size ||
      [...before].some(([key, n]) => !key || !value(n) || !value(after.get(key)))) throw Error('TRANSFER_SNAPSHOT_INVALID');

  const ordered = [...transfers].sort((a, b) => a.sequence - b.sequence);
  // The transfer authority supplies the application order, independently of transport order.
  for (const [index, move] of ordered.entries()) {
    const debit = balances.get(move.payer);
    const credit = balances.get(move.payee);
    if (!move.id || move.sequence !== index || ids.has(move.id) || move.payer === move.payee || !value(debit) || !value(credit) ||
        !value(move.amountMinor) || move.amountMinor === 0 || debit < move.amountMinor || !value(credit + move.amountMinor))
      throw Error('TRANSFER_AUTHORITY_INVALID');
    ids.add(move.id);
    for (const [holderId, initial, delta] of [[move.payer, debit, -move.amountMinor], [move.payee, credit, move.amountMinor]] as const) {
      const updated = initial + delta;
      balances.set(holderId, updated);
      result.push({ settlementId: move.id, holderId, resourceId: currency, dimension: 'currency', unit,
        before: initial, delta, after: updated });
    }
  }
  if ([...balances].some(([actor, amount]) => after.get(actor) !== amount)) throw Error('TRANSFER_BALANCE_DIVERGED');
  return result;
}

export interface AuthorizedLetterClaim {
  speakerId: string;
  text: string;
  modality: 'witnessed' | 'reported' | 'believed' | 'unknown';
  readers: readonly string[];
}

/** Even the sender's witnessed testimony is allocated to reported speech, not rule facts. */
export function projectLetterFor(reader: string, claims: readonly AuthorizedLetterClaim[]) {
  return claims.filter(claim => claim.readers.includes(reader)).map(({ speakerId, text, modality }) => ({
    speakerId, text, modality, frame: 'character_statement' as const,
  }));
}

/** Consumers must re-read the currently authorized view after completing external work. */
export function acceptsVisualCallback(current: NarrativePresentationPort | null, reserved: VisualSceneIntent): boolean {
  if (!current?.isCurrent || !current.visual?.scope || !current.scope || !reserved.scope ||
      current.state === 'CANCELLED' || current.state === 'STALE' || current.state === 'WITHHELD') return false;
  return current.binding.afterRevision === reserved.validThroughRevision &&
    hashData(current.scope) === hashData(reserved.scope) &&
    hashData(current.binding) === hashData(reserved.binding) && hashData(current.visual) === hashData(reserved);
}
