
import { PrologueV1FactsSchema, StateDeltaSchema, type SaveEnvelope, type StateDelta, type TurnReceipt } from '@jiuxiao/contracts';
import { PROLOGUE_V1_CONTENT_PACK, PROLOGUE_V1_RULEBOOK_CANDIDATE as book } from '@jiuxiao/content/p1-review-candidate';
import { PROLOGUE_V11_RULE_VERSION, prologueV11ClueLabel } from '@jiuxiao/content/prologue-v11';
import { PROLOGUE_V12_RULE_VERSION } from '@jiuxiao/content/prologue-v12';
import { PROLOGUE_V13_RULE_VERSION } from '@jiuxiao/content/prologue-v13';
import type { PrologueV1Rulebook } from '@jiuxiao/domain';
import { approvedLabel } from './approved-player-actions.js';
import { readPrologueV12Observation } from './prologue-v12-observation.js';
import { readPrologueV13Observation } from './prologue-v13-observation.js';
import { readR06FerryWitness } from './r06-ferry-witness.js';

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

const memberOf = (values: readonly string[]) => (value: unknown): value is string =>
  typeof value === 'string' && values.includes(value);
const location = memberOf(book.locationIds);
const clue = memberOf(book.clueIds);
const sublocation = memberOf(book.sublocations.map(row => row.id));
const item = memberOf(book.itemIds);
const technique = memberOf([...book.cultivationTechniqueIds, ...book.combatTechniqueIds]);
const facts = PrologueV1FactsSchema.shape;
const publicInventory = facts.inventory.transform(entries => entries.filter(entry => item(entry.itemId)));

export function playerScene(state: SaveEnvelope['state']) {
  const inventory = publicInventory.safeParse(state.facts.inventory).data ?? [];
  return {
    location: location(state.locationId) ? approvedLabel(state.locationId) ?? '当前场景' : '当前场景',
    inventory: inventory.flatMap(entry => {
      const name = approvedLabel(entry.itemId);
      return name ? [{ name, quantity: entry.quantity }] : [];
    }),
  };
}

const stateFields = {
  ...PrologueV1FactsSchema.pick({
    gameMinute: true, stamina: true, spiritStamina: true,
    cultivationProgress: true, questState: true, idleCount: true,
  }).shape,
  currentSublocationId: facts.currentSublocationId.refine(id => id === null || sublocation(id)),
  inventory: publicInventory,
  clues: facts.clues.transform(ids => ids.filter(clue)),
  knownLocations: facts.knownLocations.transform(ids => ids.filter(location)),
  knownTechniques: facts.knownTechniques.transform(ids => ids.filter(technique)),
  injuryFlags: facts.injuryFlags.transform(ids => ids.filter(memberOf(book.injuryFlagIds))),
};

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

function currentObservation(save: SaveEnvelope, receipt: TurnReceipt | null | undefined) {
  if (![PROLOGUE_V12_RULE_VERSION, PROLOGUE_V13_RULE_VERSION].includes(save.ruleVersion) || save.schemaVersion !== 3 || !receipt ||
      receipt.saveId !== save.saveId || receipt.resultingRevision !== save.revision ||
      !('branchId' in receipt) || receipt.branchId !== save.branchId || receipt.rulesVersion !== save.ruleVersion ||
      receipt.decision.status !== 'accepted') return null;
  for (const event of receipt.decision.events) {
    if (!('branchId' in event) || event.saveId !== save.saveId || event.branchId !== save.branchId ||
        event.ruleVersion !== save.ruleVersion || event.afterRevision !== save.revision) continue;
    const observation = readPrologueV13Observation(event) ?? readPrologueV12Observation(event);
    if (observation) return { ...observation, eventId: event.id, turnId: receipt.idempotencyKey,
      targetId: event.payload.targetId as string, method: event.payload.method as 'scan' | 'study' };
  }
  return null;
}

export function worldView(save: SaveEnvelope, latestReceipt?: TurnReceipt | null) {
  const { locationId, facts } = save.state;
  const minute = stateFields.gameMinute.safeParse(facts.gameMinute);
  const knownPlaces = stateFields.knownLocations.safeParse(facts.knownLocations);
  const knownFacts = stateFields.clues.safeParse(facts.clues);
  const quest = stateFields.questState.safeParse(facts.questState);
  const activeSublocation = stateFields.currentSublocationId.safeParse(facts.currentSublocationId).data;
  const presence = PrologueV1FactsSchema.shape.npcPresence.safeParse(facts.npcPresence).data ?? [];
  const present = book.npcs.filter(npc => npc.locationId === locationId && presence.includes(npc.npcId));
  const candidate = save.ruleVersion === PROLOGUE_V12_RULE_VERSION || save.ruleVersion === PROLOGUE_V13_RULE_VERSION;
  const labels = (ids: readonly string[]) => ids.flatMap(id => {
    // Object identity must not assert that the passage is still obstructed.
    // This v1.2 name is state-independent; historical prose and aliases stay intact.
    const label = candidate && id === 'obstacle_rockslide' ? '渡槽落石' : approvedLabel(id);
    return label ? [{ id, label }] : [];
  });
  const learned = (knownFacts.data ?? []).flatMap(id => {
    const label = save.ruleVersion === PROLOGUE_V11_RULE_VERSION || candidate
      ? prologueV11ClueLabel(id)
      : legacyClueLabels.get(id);
    return label ? [{ id, label }] : [];
  });
  // In v1.2, the player's own completed quest is public evidence of clearance.
  // Private world changes alone must not retire knowledge or reveal a new plate.
  // Keep the prior presentation semantics for saves pinned to earlier rules.
  const publiclyCompleted = quest.data?.status === 'completed';
  const obstacleCleared = publiclyCompleted && (candidate || facts.obstacleState === 'cleared');
  const currentFacts = candidate && publiclyCompleted
    ? learned.filter(fact => fact.id !== 'clue_ferry_stuck' && fact.id !== 'clue_rockslide')
    : learned;
  return {
    schemaVersion: 1 as const,
    saveId: save.saveId,
    ruleVersion: save.ruleVersion,
    canonVersion: save.canonVersion,
    canonArtifactHash: save.schemaVersion === 3 ? save.canonArtifactHash : null,
    revision: save.revision,
    branchId: save.schemaVersion === 3 ? save.branchId : 'root',
    gameMinute: minute.data ?? null,
    place: { id: locationId, label: (location(locationId) && approvedLabel(locationId)) || '当前场景' },
    sublocationId: book.sublocations.find(row => row.locationId === locationId && row.id === activeSublocation)?.id ?? null,
    knownPlaces: labels([...new Set([locationId, ...(knownPlaces.data ?? [])])].filter(location)),
    knownFacts: learned,
    currentFacts,
    obstacleCleared,
    // This is a perception of this turn, not the most recent observation ever.
    // Later actions retain the immutable receipt but do not renew its witness.
    currentObservation: currentObservation(save, latestReceipt),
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

// A field name alone is insufficient. Qualify each value against its event's rules.
type ProjectValue = (value: unknown, event: ReceiptEvent) => unknown;
const choice = (values: readonly string[]): ProjectValue => value => memberOf(values)(value) ? value : undefined;
const count: ProjectValue = value => typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : undefined;
const childLocation: ProjectValue = value => value === null || sublocation(value) ? value : undefined;
const eventFields: Readonly<Record<string, Readonly<Record<string, ProjectValue>>>> = {
  'move.arrived': { from: choice(book.locationIds), to: choice(book.locationIds), destinationId: childLocation,
    fromSublocationId: childLocation, toSublocationId: childLocation, kecCount: count },
  'move.blocked': { reason: choice(['unexplored', 'rockslide']), kecCount: count },
  'move.bypassed': { from: choice(book.locationIds), to: choice(book.locationIds), via: choice(book.bypassRoutes.map(row => row.via)),
    routeId: choice(book.bypassRoutes.map(row => row.routeId)), kecCount: count, extraKecCount: count },
  'cultivate.attempted': { techniqueId: choice(book.cultivationTechniqueIds), kecCount: count, requestedKecCount: count,
    attemptedKecCount: count, result: choice(['fatigue', 'progress']) },
  'item.acquired': { itemId: choice(book.itemIds), source: choice(book.acquisitionSources.map(row => row.source)),
    sourceId: choice(book.acquisitionSources.map(row => row.sourceId)), quantity: count, kecCount: count },
  'item.consumed': { itemId: choice(book.itemIds), quantity: count, kecCount: count,
    effect: value => Array.isArray(value) ? value.filter(memberOf(book.effectFlagIds)) : undefined },
  'item.depleted': { itemId: choice(book.itemIds) },
  'talk.occurred': { npcId: choice(book.npcPresenceIds), outcome: choice(['on_topic', 'idle', 'refuse']), kecCount: count,
    topicTag: (value, event) => {
      const npc = book.npcs.find(row => row.npcId === event.payload.npcId);
      return npc && (value === 'unmatched' || npc.topics.some(topic => topic.topicTag === value)) ? value : undefined;
    } },
  'talk.topic_learned': { npcId: choice(book.npcPresenceIds), clueId: choice(book.clueIds) },
  'observe.result': { kecCount: count },
  'combat.resolved': { targetId: choice(book.combatTargets.map(row => row.targetId)),
    outcome: choice(['retreat', 'clear', 'clear_wounded']), ruleVersion: (value, event) => value === event.ruleVersion ? value : undefined, kecCount: count },
  'quest.completed': { questId: choice([book.quest.questId]) },
  'quest.reward_claimed': { questId: choice([book.quest.questId]), rewardItemId: choice([book.quest.rewardItemId]), quantity: count, kecCount: count },
};

function publicDelta(raw: unknown): StateDelta | null {
  const delta = StateDeltaSchema.safeParse(raw).data;
  if (!delta) return null;
  const changes = delta.factChanges.flatMap(change => {
    if (change.key !== 'observationLog' && !Object.hasOwn(stateFields, change.key)) return [];
    const projectSide = (side: typeof change.before) => {
      if (!side.present) return side;
      const value = change.key === 'observationLog'
        ? observationHistory(side.value)
        : stateFields[change.key as keyof typeof stateFields].safeParse(side.value).data;
      return value === undefined ? null : { present: true as const, value };
    };
    const before = projectSide(change.before);
    const after = projectSide(change.after);
    return before && after && JSON.stringify(before) !== JSON.stringify(after) ? [{ key: change.key, before, after }] : [];
  });
  const move = delta.locationChange;
  return { timeChange: delta.timeChange, locationChange: move && location(move.before) && location(move.after) ? move : null, factChanges: changes };
}

type Accepted = Extract<TurnReceipt['decision'], { status: 'accepted' }>;
type ReceiptEvent = Accepted['events'][number];

function projectEvents(events: readonly ReceiptEvent[]): ReceiptEvent[] {
  const projected = events.flatMap(event => {
    if (!Object.hasOwn(eventFields, event.type)) return [];
    let payload: Record<string, unknown> = {};
    for (const [key, project] of Object.entries(eventFields[event.type]!)) {
      const value = project(event.payload[key], event);
      if (value !== undefined) payload[key] = value;
    }
    if (event.type === 'observe.result') {
      const { targetId, method, result, clueId, clueLevel, blockedReason } = event.payload;
      const observation = publicObservation({ targetId, method, result, clueId, clueLevel, blockedReason });
      if (!observation) return [];
      payload = { ...payload, ...observation };
      const stamp = 'branchId' in event ? readPrologueV13Observation(event) ?? readPrologueV12Observation(event) : undefined;
      if (stamp) payload.observation = stamp;
    }
    if (event.type === 'talk.occurred' && 'branchId' in event) {
      const witness = readR06FerryWitness(event);
      if (witness) payload.ferryWitness = witness;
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
  const identity = {
    ...receipt,
    ...('rng' in receipt ? { rng: { seed: null, draws: 0 } } : {}),
    ...(receipt.evidenceFactIds ? { evidenceFactIds: receipt.evidenceFactIds.filter(clue) } : {}),
  };
  if (decision.status === 'accepted') {
    return { ...identity, decision: { ...decision, events: projectEvents(decision.events) } } as TurnReceipt;
  }
  if (decision.status === 'clarify' && 'candidates' in decision) {
    const candidates = decision.candidates.map(candidate => ({ ...candidate, slots: {} }));
    return { ...identity, decision: { ...decision, candidates } } as TurnReceipt;
  }
  return identity;
}

export function visibleTurn(raw: TurnReceipt) {
  const receipt = playerReceipt(raw);
  const visibleEvents = receipt.decision.status === 'accepted' ? receipt.decision.events : [];
  return {
    receipt,
    branchId: 'branchId' in receipt ? receipt.branchId : 'root',
    visibleEvents,
    visibleDelta: visibleEvents.flatMap(event => {
      const delta = publicDelta(event.payload.stateDelta);
      return delta ? [{ eventId: event.id, ...delta }] : [];
    }),
  };
}
