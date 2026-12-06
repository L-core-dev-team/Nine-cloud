import type { DomainEvent, WorldState } from '@jiuxiao/contracts';
import { PrologueV1FactsSchema } from '@jiuxiao/contracts';
import { PROLOGUE_V13_RULE_VERSION } from '@jiuxiao/content/prologue-v13';
import type { AuthorizedRecallObservation, ObservationGrant, PrepareNpcMemoryTurnOptions } from '@jiuxiao/domain';
import { grantP1DirectNpcInteraction } from './p1-rule-semantic-functions.js';
import { R06_VISIBILITY_POLICY_VERSION } from './r06-memory-policy.js';

export type R06FerryWitness = {
  schemaVersion: 1; locationId: 'loc_luhuadu'; ferryState: 'aground' | 'clear';
  observedAtMinute: number; atRevision: number;
};

/** A shared, visible scene fact in this interaction; never a remote combat report. */
export function readR06FerryWitness(event: DomainEvent): R06FerryWitness | undefined {
  if (event.ruleVersion !== PROLOGUE_V13_RULE_VERSION || event.source !== 'RULES' || event.branchId !== 'root'
    || event.type !== 'talk.occurred' || event.payload.npcId !== 'npc_cenjiu'
    || event.payload.topicTag !== 'obstacle_rockslide' || event.afterRevision !== event.beforeRevision + 1) return;
  const value = event.payload.ferryWitness;
  if (!value || typeof value !== 'object' || Array.isArray(value)) return;
  const row = value as Record<string, unknown>;
  if (Object.keys(row).length !== 5 || row.schemaVersion !== 1 || row.locationId !== 'loc_luhuadu'
    || (row.ferryState !== 'aground' && row.ferryState !== 'clear') || row.atRevision !== event.afterRevision
    || !Number.isSafeInteger(row.observedAtMinute) || (row.observedAtMinute as number) < 0) return;
  return { schemaVersion: 1, locationId: 'loc_luhuadu', ferryState: row.ferryState as 'aground' | 'clear',
    observedAtMinute: row.observedAtMinute as number, atRevision: event.afterRevision };
}

export function assertR06FerryWitness(state: WorldState, projected: WorldState, event: DomainEvent): void {
  const expected = event.type === 'talk.occurred' && event.payload.npcId === 'npc_cenjiu'
    && event.payload.topicTag === 'obstacle_rockslide';
  if (!expected) {
    if (event.payload.ferryWitness !== undefined) throw Error('R06_FERRY_WITNESS_INVALID');
    return;
  }
  const { creationRequestHash: _hash, ...raw } = state.facts;
  const facts = PrologueV1FactsSchema.parse(raw), witness = readR06FerryWitness(event);
  if (!witness || state.locationId !== 'loc_luhuadu' || !facts.npcPresence.includes('npc_cenjiu')
    || witness.ferryState !== facts.ferryState || witness.observedAtMinute !== projected.facts.gameMinute) {
    throw Error('R06_FERRY_WITNESS_INVALID');
  }
}

export function r06GrantsForEvent(event: DomainEvent): readonly ObservationGrant[] {
  if (event.ruleVersion !== PROLOGUE_V13_RULE_VERSION || event.source !== 'RULES' || event.branchId !== 'root') return [];
  const ordinary = grantP1DirectNpcInteraction(event, new Set(['npc_cenjiu', 'npc_shuiyuya']));
  const witness = readR06FerryWitness(event);
  if (!witness) {
    if (event.payload.ferryWitness !== undefined || (event.type === 'talk.occurred'
      && event.payload.npcId === 'npc_cenjiu' && event.payload.topicTag === 'obstacle_rockslide')) throw Error('R06_FERRY_WITNESS_INVALID');
    return ordinary.map(grant => ({ ...grant, authorizationPolicyVersion: R06_VISIBILITY_POLICY_VERSION,
      memoryClass: 'historical-event' as const }));
  }
  const summary = witness.ferryState === 'clear'
    ? '岑九在芦花渡与你交谈时，看见渡船已不再搁浅。'
    : '岑九在芦花渡与你交谈时，看见渡船仍搁在浅处。';
  return [{ npcId: 'npc_cenjiu', eventId: event.id, channel: 'witnessed', memoryClass: 'current-state',
    authorizationPolicyVersion: R06_VISIBILITY_POLICY_VERSION,
    authorizedFields: ['summary', 'topicTag', 'outcome', 'ferryWitness'],
    authorizedFacts: { summary, topicTag: event.payload.topicTag, outcome: event.payload.outcome, ferryWitness: witness },
    visibleSummary: summary }];
}

export function r06SupersessionsForEvent(event: DomainEvent, previous: readonly AuthorizedRecallObservation[]):
  ReturnType<NonNullable<PrepareNpcMemoryTurnOptions['supersessionsForEvent']>> {
  if (!readR06FerryWitness(event)) return [];
  return previous.filter(row => row.npcId === 'npc_cenjiu' && row.memoryClass === 'current-state'
    && row.authorizationPolicyVersion === R06_VISIBILITY_POLICY_VERSION
    && row.authorizedFacts.topicTag === 'obstacle_rockslide' && row.authorizedFacts.ferryWitness !== undefined)
    .map(row => ({ npcId: row.npcId, observationGrantId: row.grantId,
      kind: 'premise-revised' as const, reason: '在同地交谈中取得了较新的渡口见证；原记录仍作为当时所见保留。',
      policyVersion: R06_VISIBILITY_POLICY_VERSION }));
}
