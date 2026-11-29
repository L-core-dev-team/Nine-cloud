
import { PrologueV1FactsSchema, StateDeltaSchema, type SaveEnvelope, type StateDelta, type TurnReceipt } from '@jiuxiao/contracts';
import { PROLOGUE_V1_CONTENT_PACK, PROLOGUE_V1_RULEBOOK_CANDIDATE as book } from '@jiuxiao/content/p1-review-candidate';
import { PROLOGUE_V11_RULE_VERSION, prologueV11ClueLabel } from '@jiuxiao/content/prologue-v11';
import type { PrologueV1Rulebook } from '@jiuxiao/domain';
import { approvedLabel } from './approved-player-actions.js';

const legacyClueLabels = new Map(PROLOGUE_V1_CONTENT_PACK.entries.flatMap(entry =>
  entry.kind === 'clue' ? [[entry.id, entry.content.observationLabel] as const] : []));
const observationSchema = PrologueV1FactsSchema.shape.observationLog.element;
const observationTargets: PrologueV1Rulebook['observations'] = book.observations;

function publicObservation(value: unknown) {
  const row = observationSchema.safeParse(value).data;
  if (!row) return;
  const target = observationTargets.find(item => item.targetId === row.targetId);
  if (!target) return;
  const { targetId, method, result } = row;
  const details = { targetId, method, result };
  if (result === 'found') {
    const expectedClue = method === 'scan' ? target.scanClueId : target.studyClueId;
    if (!expectedClue || row.clueId !== expectedClue) return;
    return { ...details, clueId: expectedClue, clueLevel: method === 'scan' ? 1 : 2 };
  }
  if (result === 'blocked' && target.blocked && row.blockedReason === target.blocked.reason) {
    return { ...details, blockedReason: target.blocked.reason };
  }
  return details;
}

const stateFields = PrologueV1FactsSchema.pick({
  gameMinute: true, currentSublocationId: true, stamina: true, spiritStamina: true,
  cultivationProgress: true, inventory: true, clues: true, injuryFlags: true,
  questState: true, knownLocations: true, knownTechniques: true, idleCount: true,
}).shape;

function observationHistory(value: unknown) {
  if (!Array.isArray(value) || value.length > 2048) return;
  return value.flatMap(row => publicObservation(row) ?? []);
}

/** Closed player-facing facts, independently validated to accept sparse historical saves. */
function publicFacts(source: SaveEnvelope['state']['facts']) {
  const facts: Record<string, unknown> = {};
  for (const [key, schema] of Object.entries(stateFields)) {
    if (!Object.hasOwn(source, key)) continue;
    const parsed = schema.safeParse(source[key]);
    if (parsed.success) facts[key] = parsed.data;
  }
  const observations = observationHistory(source.observationLog);
  if (observations) facts.observationLog = observations;
  return facts;
}

export function playerWorldState(state: SaveEnvelope['state']): SaveEnvelope['state'] {
  return {
    playerId: state.playerId,
    locationId: state.locationId,
    elapsedMinutes: state.elapsedMinutes,
    facts: publicFacts(state.facts),
  };
}

/** Preserve the legacy envelope for old clients while constraining its state projection. */
export function playerSave(save: SaveEnvelope): SaveEnvelope {
  return {
    ...save,
    state: playerWorldState(save.state),
  };
}

export function worldView(save: SaveEnvelope) {
  const { locationId, facts } = save.state;
  const minute = stateFields.gameMinute.safeParse(facts.gameMinute);
  const knownPlaces = stateFields.knownLocations.safeParse(facts.knownLocations);
  const knownFacts = stateFields.clues.safeParse(facts.clues);
  const quest = stateFields.questState.safeParse(facts.questState);
  const activeSublocation = stateFields.currentSublocationId.safeParse(facts.currentSublocationId).data;
  const presence = PrologueV1FactsSchema.shape.npcPresence.safeParse(facts.npcPresence).data ?? [];
  const present = book.npcs.filter(npc => npc.locationId === locationId && presence.includes(npc.npcId));
  const labels = (ids: readonly string[]) => ids.flatMap(id => {
    const label = approvedLabel(id);
    return label ? [{ id, label }] : [];
  });
  return {
    schemaVersion: 1 as const,
    revision: save.revision,
    branchId: save.schemaVersion === 3 ? save.branchId : 'root',
    gameMinute: minute.data ?? null,
    place: { id: locationId, label: approvedLabel(locationId) ?? '当前场景' },
    knownPlaces: labels([...new Set([locationId, ...(knownPlaces.data ?? [])])]),
    knownFacts: (knownFacts.data ?? []).flatMap(id => {
      const label = save.ruleVersion === PROLOGUE_V11_RULE_VERSION
        ? prologueV11ClueLabel(id)
        : legacyClueLabels.get(id);
      return label ? [{ id, label }] : [];
    }),
    presentNpcs: labels(present.map(npc => npc.npcId)),
    visibleObjects: labels(book.observations.filter(target =>
      target.locationId === locationId && (!('sublocationIds' in target) ||
        (target.sublocationIds as readonly string[]).includes(activeSublocation ?? '')))
      .map(target => target.targetId)),
    quest: quest.data?.status === 'completed'
      ? [{ id: book.quest.questId, status: quest.data.status, rewardClaimed: quest.data.rewardClaimed }]
      : [],
  };
}

export type WorldView = ReturnType<typeof worldView>;

// Use a closed set of event types and payload fields. Persisted events stay intact.
const eventFields: Readonly<Record<string, readonly string[]>> = {
  'move.arrived': ['from', 'to', 'destinationId', 'fromSublocationId', 'toSublocationId', 'kecCount'],
  'move.blocked': ['reason', 'kecCount'],
  'move.bypassed': ['from', 'to', 'via', 'routeId', 'kecCount', 'extraKecCount'],
  'cultivate.attempted': ['techniqueId', 'kecCount', 'requestedKecCount', 'attemptedKecCount', 'result'],
  'item.acquired': ['itemId', 'source', 'sourceId', 'quantity', 'kecCount'],
  'item.consumed': ['itemId', 'quantity', 'effect', 'kecCount'],
  'item.depleted': ['itemId'],
  'talk.occurred': ['npcId', 'topicTag', 'outcome', 'kecCount'],
  'talk.topic_learned': ['npcId', 'clueId'],
  'observe.result': ['targetId', 'method', 'result', 'clueId', 'clueLevel', 'blockedReason', 'kecCount'],
  'combat.resolved': ['targetId', 'outcome', 'ruleVersion', 'kecCount'],
  'quest.completed': ['questId'],
  'quest.reward_claimed': ['questId', 'rewardItemId', 'quantity', 'kecCount'],
};

function publicDelta(raw: unknown): StateDelta | null {
  const delta = StateDeltaSchema.safeParse(raw).data;
  if (!delta) return null;
  const changes = delta.factChanges.flatMap(change => {
    if (change.key === 'observationLog') {
      const redact = (side: typeof change.before) => {
        if (!side.present) return side;
        const value = observationHistory(side.value);
        return value ? { present: true as const, value } : null;
      };
      const before = redact(change.before);
      const after = redact(change.after);
      return before && after && JSON.stringify(before) !== JSON.stringify(after)
        ? [{ ...change, before, after }]
        : [];
    }
    if (!Object.hasOwn(stateFields, change.key)) return [];
    const sides = [change.before, change.after];
    const schema = stateFields[change.key as keyof typeof stateFields];
    if (sides.some(side => side.present && !schema.safeParse(side.value).success)) return [];
    return [change];
  });
  return { timeChange: delta.timeChange, locationChange: delta.locationChange, factChanges: changes };
}

type Accepted = Extract<TurnReceipt['decision'], { status: 'accepted' }>;
type ReceiptEvent = Accepted['events'][number];

function projectEvents(events: readonly ReceiptEvent[]): ReceiptEvent[] {
  const projected = events.flatMap(event => {
    if (!Object.hasOwn(eventFields, event.type)) return [];
    let payload: Record<string, unknown> = {};
    for (const key of eventFields[event.type]!) {
      const value = event.payload[key];
      if (value === null || typeof value === 'string' || typeof value === 'number' ||
        typeof value === 'boolean' || (key === 'effect' && Array.isArray(value) &&
          value.every(item => typeof item === 'string'))) payload[key] = value;
    }
    if (event.type === 'observe.result') {
      const { kecCount, ...observation } = payload;
      const visible = publicObservation(observation);
      if (!visible) return [];
      payload = { ...visible, ...(kecCount === undefined ? {} : { kecCount }) };
    }
    const delta = publicDelta(event.payload.stateDelta);
    if (delta) payload.stateDelta = delta;
    return [{ ...event, payload }];
  });
  if (projected.length > 0) return projected;
  return [{ ...events[0]!, type: 'turn.committed', payload: {} }];
}

export function playerReceipt(receipt: TurnReceipt): TurnReceipt {
  const { decision } = receipt;
  const identity = 'rng' in receipt ? { ...receipt, rng: { seed: null, draws: 0 } } : receipt;
  if (decision.status === 'accepted') {
    return { ...identity, decision: { ...decision, events: projectEvents(decision.events) } } as TurnReceipt;
  }
  if (decision.status === 'clarify' && 'candidates' in decision) {
    const candidates = decision.candidates.map(candidate => ({ ...candidate, slots: {} }));
    return { ...identity, decision: { ...decision, candidates } } as TurnReceipt;
  }
  return identity;
}

export function visibleTurn(receipt: TurnReceipt) {
  const visibleEvents = receipt.decision.status === 'accepted' ? receipt.decision.events : [];
  return {
    branchId: 'branchId' in receipt ? receipt.branchId : 'root',
    visibleEvents,
    visibleDelta: visibleEvents.flatMap(event => {
      const delta = publicDelta(event.payload.stateDelta);
      return delta ? [{ eventId: event.id, ...delta }] : [];
    }),
  };
}
