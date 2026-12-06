import { createHash } from 'node:crypto';
import { ActionIntentSchema, PrologueV1FactsSchema, StateDeltaSchema, TurnReceiptV2Schema, type DomainEvent, type PrologueV1Facts, type WorldState } from '@jiuxiao/contracts';
import { PROLOGUE_V1, PROLOGUE_V1_ERROR_MESSAGES } from '@jiuxiao/content';
import {
  PROLOGUE_V12_OBSERVATION_CONDITIONS, PROLOGUE_V12_OBSERVATION_TEXT,
} from '@jiuxiao/content/prologue-v12';
import { PROLOGUE_V13_CANON_VERSION, PROLOGUE_V13_RULEBOOK, PROLOGUE_V13_RULE_VERSION } from '@jiuxiao/content/prologue-v13';
import { createPrologueV1EventReducer, createPrologueV1RuleModule, evaluate, isDaylight,
  type PrologueV1Rulebook, type VersionedRuleModule } from '@jiuxiao/domain';
import { assertR06SaveMemoryPolicy, createR06SaveMemoryPolicy, R06_MEMORY_POLICY_VERSION } from './r06-memory-policy.js';
import { assertR06FerryWitness, readR06FerryWitness, r06GrantsForEvent, r06SupersessionsForEvent } from './r06-ferry-witness.js';
import { assertNarrativeMemoryEvidenceScope, assertNarrativeObservationEvidence, formatTemporalMemoryObservation, AUTHORIZED_TEMPORAL_MEMORY_VERSION } from '@jiuxiao/domain';
import { createPrologueV11ReviewPlugin } from './prologue-v11-review-plugin.js';
import type { PrologueV12ObservationCondition } from './prologue-v12-observation.js';
import { readPrologueV13Observation } from './prologue-v13-observation.js';
import { matchesTranscendenceR06Identity, type TurnPlugin } from './turn-runtime.js';

const dependencies = {
  mechanics: PROLOGUE_V1,
  messages: PROLOGUE_V1_ERROR_MESSAGES,
  rulebook: PROLOGUE_V13_RULEBOOK,
};
const normalModule = createPrologueV1RuleModule(dependencies);
const reduce = createPrologueV1EventReducer(dependencies);
const wardedModule = createPrologueV1RuleModule({
  ...dependencies,
  rulebook: { ...PROLOGUE_V13_RULEBOOK,
    combatTargets: PROLOGUE_V13_RULEBOOK.combatTargets.map(target => target.targetId === 'npc_shuiyuya'
      ? { ...target, workSiteSublocationId: 'subloc_reef_ledge' } : target),
  },
});

// Old clues remain historical knowledge. Only a new scan's discovery binding
// changes when its subject is already clear. Study clues and costs are retained.
function withoutBlockedScan(targetId: string): PrologueV1Rulebook {
  return { ...PROLOGUE_V13_RULEBOOK,
    observations: PROLOGUE_V13_RULEBOOK.observations.map(target => {
      if (target.targetId !== targetId) return target;
      const { scanClueId: _scan, ...rest } = target as PrologueV1Rulebook['observations'][number];
      return rest;
    }),
  };
}
const ferryClearModule = createPrologueV1RuleModule({ ...dependencies, rulebook: withoutBlockedScan('obj_ferry') });
const rockslideClearModule = createPrologueV1RuleModule({ ...dependencies, rulebook: withoutBlockedScan('obstacle_rockslide') });

// A subject name must remain valid before and after it is cleared. These exact
// observation commands supplement the frozen parser's historical names only.
const rockslideObservationAliases = [
  { id: 'observe:obstacle_rockslide:scan', method: 'scan', prefix: '观察', text: '观察渡槽落石' },
  { id: 'observe:obstacle_rockslide:study', method: 'study', prefix: '细察', text: '细察渡槽落石' },
] as const;

const module: VersionedRuleModule = {
  ruleVersion: PROLOGUE_V13_RULE_VERSION,
  canonVersion: PROLOGUE_V13_CANON_VERSION,
  decide(intent, save, context) {
    const facts = PrologueV1FactsSchema.parse(save.state.facts);
    const condition = intent.kind === 'observe' ? conditionAt(intent.payload.targetId, facts) : undefined;
    const warded = intent.kind === 'combat' && intent.payload.targetId === 'npc_shuiyuya'
      && facts.currentSublocationId === 'subloc_reef_ledge' && facts.effectFlags.includes('effect_ward_water');
    const selected = warded ? wardedModule
      : condition === 'ferry_clear' ? ferryClearModule
        : condition === 'rockslide_cleared' ? rockslideClearModule : normalModule;
    // The old engine's talk projection eventually exceeds its event payload budget.
    // This NEW rule keeps only the latest 256 entries; immutable events and the
    // authorized outbox retain full history. No old save/receipt is rewritten.
    const bounded = intent.kind === 'talk' && facts.npcInteractionLog.length >= 256
      ? { ...save, state: { ...save.state, facts: { ...facts, npcInteractionLog: facts.npcInteractionLog.slice(-255) } } }
      : save;
    let decision = selected.decide(intent, bounded, context);
    if (bounded !== save && decision.status === 'accepted') {
      // The inner engine decided on a bounded projection, but the immutable
      // delta must compare against the real authoritative before-state.
      decision = { ...decision, events: decision.events.map(event => {
        const delta = StateDeltaSchema.parse(event.payload.stateDelta);
        return { ...event, payload: { ...event.payload, stateDelta: { ...delta,
          factChanges: delta.factChanges.map(change => change.key === 'npcInteractionLog'
            ? { ...change, before: { present: true, value: facts.npcInteractionLog } } : change) } } };
      }) };
    }
    if (decision.status === 'accepted') decision = { ...decision, events: decision.events.map(event =>
      event.type === 'talk.occurred' && event.payload.npcId === 'npc_cenjiu' && event.payload.topicTag === 'obstacle_rockslide'
        ? { ...event, payload: { ...event.payload, ferryWitness: { schemaVersion: 1, locationId: 'loc_luhuadu',
          ferryState: facts.ferryState, observedAtMinute: facts.gameMinute + PROLOGUE_V1.GAME_MINUTES_PER_KEC,
          atRevision: event.afterRevision } } } : event) };
    if (decision.status !== 'accepted' || !condition) return decision;
    // This module owns a new rule version. The witness is part of its decision
    // before evaluate/prepareTurn validate, hash, persist or replay any event.
    return { ...decision, events: decision.events.map(event => event.type === 'observe.result'
      && event.payload.result !== 'blocked'
      ? { ...event, payload: { ...event.payload,
        observation: { schemaVersion: 1, atRevision: event.afterRevision, condition } } }
      : event) };
  },
};

/** Explicit test/development candidate, with no production or author-approval claim. */
export function createPrologueV13ReviewPlugin(basePlugin: TurnPlugin): TurnPlugin {
  const environment = process.env.NODE_ENV ?? '';
  if (!['test', 'development'].includes(environment)
    || (basePlugin.engineeringIdentity !== undefined && !matchesTranscendenceR06Identity(basePlugin.engineeringIdentity))
    || (environment === 'development' && !matchesTranscendenceR06Identity(basePlugin.engineeringIdentity))) {
    throw new Error('PROLOGUE_V13_REQUIRES_REVIEW_RUNTIME');
  }
  const inherited = createPrologueV11ReviewPlugin(basePlugin);
  const fallback = inherited.narrativeFallback;
  const resolveFreeText = inherited.resolveFreeText;
  const actionSuggestions = inherited.actionSuggestions;
  if (!fallback || !resolveFreeText || !actionSuggestions) throw new Error('PROLOGUE_V13_REQUIRES_REVIEW_RUNTIME');
  return {
    ...inherited,
    createMemoryPolicy: createR06SaveMemoryPolicy,
    grantsForEvent: r06GrantsForEvent,
    policyForNpc(_npcId, save) {
      if (!save) throw Error('R06_MEMORY_POLICY_MISMATCH');
      return assertR06SaveMemoryPolicy(save) === 'forgetting' ? 'forgetting-v1' : 'continue-v1';
    },
    resolveFreeText(intent, save, decide) {
      const text = intent.payload.text.normalize('NFKC').trim().replace(/[。！!？?，,；;]+$/u, '').trim();
      const alias = rockslideObservationAliases.find(row => text.startsWith(row.prefix)
        && text.slice(row.prefix.length).trim() === '渡槽落石');
      if (alias && intent.payload.text.length <= 4000 && intent.expectedRevision === save.revision
        && intent.clarificationOf !== intent.idempotencyKey
        && actionSuggestions(save).some(row => row.kind === 'observe' && row.id === alias.id)) {
        // Keep the request itself unchanged: prepareTurn fingerprints the original
        // free text, while the rule engine receives the same structured action.
        return decide(ActionIntentSchema.parse({ ...intent, kind: 'observe',
          payload: { targetId: 'obstacle_rockslide', method: alias.method } }), save);
      }
      return resolveFreeText(intent, save, decide);
    },
    actionSuggestions(save) {
      return actionSuggestions(save).map(row => {
        const alias = row.kind === 'observe' && rockslideObservationAliases.find(candidate => candidate.id === row.id);
        return alias ? { ...row, label: alias.text, text: alias.text } : row;
      });
    },
    rules: {
      ruleVersion: PROLOGUE_V13_RULE_VERSION,
      canonVersion: PROLOGUE_V13_CANON_VERSION,
      memoryPolicyVersion: R06_MEMORY_POLICY_VERSION,
      grantsForEvent: r06GrantsForEvent,
      supersessionsForEvent: r06SupersessionsForEvent,
      narrativeMemorySemantics: AUTHORIZED_TEMPORAL_MEMORY_VERSION,
      assertMemoryPolicy: assertR06SaveMemoryPolicy,
      policyForNpc(_npcId, save) {
        if (!save) throw Error('R06_MEMORY_POLICY_MISMATCH');
        return assertR06SaveMemoryPolicy(save) === 'forgetting' ? 'forgetting-v1' : 'continue-v1';
      },
      decide(intent, save) {
        if (save.schemaVersion !== 3) throw new Error('PROLOGUE_V13_ENVELOPE_REQUIRED');
        assertR06SaveMemoryPolicy(save);
        return evaluate(intent, { ...save, state: omitCreationFingerprint(save.state) }, {
          occurredAt: new Date().toISOString(),
          eventIds: Array.from({ length: 32 }, (_, ordinal) => eventId(save.saveId, intent.idempotencyKey, ordinal)),
          module,
        });
      },
      reduce(state, event) {
        const gameplay = omitCreationFingerprint(state);
        assertObservationWitness(gameplay, event);
        const projected = reduce(gameplay, event);
        assertR06FerryWitness(gameplay, projected, event);
        const creationRequestHash = state.facts.creationRequestHash;
        return typeof creationRequestHash === 'string'
          ? { ...projected, facts: { ...projected.facts, creationRequestHash } } : projected;
      },
    },
    narrativeFallback(raw, context) {
      const receipt = TurnReceiptV2Schema.parse(raw);
      if (receipt.decision.status !== 'accepted'
        || receipt.decision.events.some(event => event.ruleVersion !== PROLOGUE_V13_RULE_VERSION)) {
        throw new Error('PROLOGUE_V13_RECEIPT_REQUIRED');
      }
      const interaction = receipt.decision.events.find(event => readR06FerryWitness(event));
      if (interaction) {
        const witness = readR06FerryWitness(interaction)!;
        if (witness.observedAtMinute !== receipt.clockMinute) throw Error('R06_FERRY_WITNESS_INVALID');
        const present = witness.ferryState === 'clear'
          ? '岑九望了望岸边：这次见到的船，已不再搁浅。'
          : '岑九指向浅水里的船：这次见到的船，仍搁在浅处。';
        if (context.memoryEvidence !== undefined) {
          assertNarrativeMemoryEvidenceScope(context.memoryEvidence, receipt);
          for (const memory of context.npcMemories) for (const row of memory.observations) {
            assertNarrativeObservationEvidence(row.evidence, context.memoryEvidence, memory.npcId);
          }
        } else if (context.npcMemories.length) throw Error('INVALID_NARRATIVE_MEMORY_EVIDENCE');
        const memories = context.memoryEvidence
          ? context.npcMemories.filter(memory => memory.npcId === 'npc_cenjiu').flatMap(memory => memory.observations)
            .filter(row => row.evidence && row.evidence.eventRevision < receipt.resultingRevision)
            .sort((a, b) => b.evidence!.eventRevision - a.evidence!.eventRevision).slice(0, 2)
          : [];
        return [present, ...memories.map(row => formatTemporalMemoryObservation({ summary: row.summary, evidence: row.evidence! }))].join('\n');
      }
      const events = receipt.decision.events.filter(event => event.type === 'observe.result');
      if (events.length === 0) return fallback(receipt, context);
      // The version's observe action emits one event; do not reinterpret an
      // unrelated or malformed event batch as a current visual observation.
      if (events.length !== 1 || receipt.decision.events.length !== 1) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
      const event = events[0]!;
      const target = PROLOGUE_V13_RULEBOOK.observations.find(row => row.targetId === event.payload.targetId);
      if (!target || !['scan', 'study'].includes(String(event.payload.method))) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
      const witness = readPrologueV13Observation(event);
      assertDiscoveryBinding(event.payload, target, witness?.condition);
      if (event.payload.result === 'blocked') {
        if (event.payload.observation !== undefined || !('blocked' in target)
          || event.payload.blockedReason !== target.blocked.reason) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
        return '光线不足，这次没能辨清眼前的细节。';
      }
      if ((target.targetId === 'obj_ferry' || target.targetId === 'obstacle_rockslide') && !witness) {
        throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
      }
      const lines: string[] = witness ? [PROLOGUE_V12_OBSERVATION_TEXT[witness.condition]] : [];
      if (event.payload.result === 'found') lines.push(fallback(receipt, context));
      else if (event.payload.result === 'none') lines.push('这次没有发现新的线索。');
      else throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
      return lines.join('\n');
    },
  };
}

function conditionAt(targetId: unknown, facts: PrologueV1Facts): PrologueV12ObservationCondition | undefined {
  return (Object.entries(PROLOGUE_V12_OBSERVATION_CONDITIONS) as
    [PrologueV12ObservationCondition, typeof PROLOGUE_V12_OBSERVATION_CONDITIONS[PrologueV12ObservationCondition]][])
    .find(([, definition]) => definition.targetId === targetId && facts[definition.field] === definition.value)?.[0];
}

function assertObservationWitness(state: WorldState, event: DomainEvent): void {
  if (event.type !== 'observe.result') return;
  const facts = PrologueV1FactsSchema.parse(state.facts);
  const target = (PROLOGUE_V13_RULEBOOK.observations as PrologueV1Rulebook['observations'])
    .find(row => row.targetId === event.payload.targetId);
  if (!target || target.locationId !== state.locationId || (target.sublocationIds
    && !target.sublocationIds.includes(facts.currentSublocationId ?? ''))
    || !['scan', 'study'].includes(String(event.payload.method))) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
  const dark = !isDaylight(facts.gameMinute, {
    dayStartGameMinute: PROLOGUE_V1.SAVE_START_GAME_MINUTE, dayKecCount: PROLOGUE_V1.DAY_KEC_COUNT,
    gameMinutesPerKec: PROLOGUE_V1.GAME_MINUTES_PER_KEC, duskStartKec: PROLOGUE_V1.DUSK_START_KEC,
  });
  const expected = conditionAt(target.targetId, facts);
  assertDiscoveryBinding(event.payload, target, expected);
  const blocked = target.blocked && (target.blocked.when === 'always' || dark);
  if (blocked) {
    if (event.payload.result !== 'blocked' || event.payload.blockedReason !== target.blocked!.reason
      || event.payload.observation !== undefined) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
    return;
  }
  if (event.payload.result === 'blocked') throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
  if (expected) {
    if (readPrologueV13Observation(event)?.condition !== expected) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
  } else if (event.payload.observation !== undefined) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
}

/** All targets, including stable gear without a condition stamp, own their clue binding. */
function assertDiscoveryBinding(payload: DomainEvent['payload'], target: PrologueV1Rulebook['observations'][number],
  condition: PrologueV12ObservationCondition | undefined): void {
  const { method, result, clueId, clueLevel, blockedReason, observation } = payload;
  if (method !== 'scan' && method !== 'study') throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
  const hasCondition = Object.values(PROLOGUE_V12_OBSERVATION_CONDITIONS).some(row => row.targetId === target.targetId);
  if (!hasCondition && observation !== undefined) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
  if (result === 'blocked') {
    if (!target.blocked || blockedReason !== target.blocked.reason || clueId !== undefined
      || clueLevel !== undefined || observation !== undefined) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
    return;
  }
  if (blockedReason !== undefined) throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
  const expiredScan = condition === 'ferry_clear' || condition === 'rockslide_cleared';
  const expectedClue = method === 'study' ? target.studyClueId : expiredScan ? undefined : target.scanClueId;
  if (result === 'found') {
    if (!expectedClue || clueId !== expectedClue || clueLevel !== (method === 'scan' ? 1 : 2)) {
      throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
    }
  } else if (result !== 'none' || clueId !== undefined || clueLevel !== undefined) {
    throw new Error('PROLOGUE_V13_OBSERVATION_INVALID');
  }
}

function omitCreationFingerprint(state: WorldState): WorldState {
  const { creationRequestHash: _creationRequestHash, ...facts } = state.facts;
  return { ...state, facts };
}

function eventId(saveId: string, request: string, ordinal: number): string {
  const hex = createHash('sha256').update(saveId).update('\0').update(request).update('\0').update(String(ordinal)).digest('hex');
  const variant = ((Number.parseInt(hex[16]!, 16) & 3) | 8).toString(16);
  return [hex.slice(0, 8), hex.slice(8, 12), '8' + hex.slice(13, 16), variant + hex.slice(17, 20), hex.slice(20, 32)].join('-');
}
