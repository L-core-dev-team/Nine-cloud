import { createHash } from 'node:crypto';
import { PrologueV1FactsSchema, type WorldState } from '@jiuxiao/contracts';
import { PROLOGUE_V1, PROLOGUE_V1_ERROR_MESSAGES } from '@jiuxiao/content';
import {
  PROLOGUE_V11_CANON_VERSION, PROLOGUE_V11_CONTENT_PACK, PROLOGUE_V11_RULEBOOK, PROLOGUE_V11_RULE_VERSION,
} from '@jiuxiao/content/prologue-v11';
import { createPrologueV1EventReducer, createPrologueV1RuleModule, evaluate } from '@jiuxiao/domain';
import { PROLOGUE_V1_ACTION_TEMPLATES } from '@jiuxiao/domain/nlu/prologue-v1-fixtures';
import { createP1NluRuntime } from './p1-nlu-runtime.js';
import { P1_REVIEW_RULE_APPROVAL } from './p1-review-rule-approval.js';
import type { TurnPlugin } from './turn-runtime.js';

import { assertWorldMemory, atFerryInSight, onDuty, parserStand, R3_MEMORY_VERSION, sightLine, testimony, R3_RULE_VERSION } from './r3-world.js';

export function createPrologueV11ReviewPlugin(basePlugin: TurnPlugin, r3 = false): TurnPlugin {
  if (process.env.NODE_ENV === 'production' || !basePlugin.rules ||
      basePlugin.reviewApproval?.scope !== P1_REVIEW_RULE_APPROVAL.scope ||
      basePlugin.rules.ruleVersion !== P1_REVIEW_RULE_APPROVAL.ruleVersion ||
      basePlugin.rules.canonVersion !== P1_REVIEW_RULE_APPROVAL.canonVersion ||
      basePlugin.rules.memoryPolicyVersion !== P1_REVIEW_RULE_APPROVAL.memoryPolicyVersion) {
    throw new Error('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
  }
  const ruleVersion = r3 ? R3_RULE_VERSION : PROLOGUE_V11_RULE_VERSION;
  const normalDependencies = {
    mechanics: PROLOGUE_V1,
    messages: PROLOGUE_V1_ERROR_MESSAGES,
    rulebook: { ...PROLOGUE_V11_RULEBOOK, ruleVersion },
  };
  const normalModule = createPrologueV1RuleModule(normalDependencies);
  const reduce = createPrologueV1EventReducer(normalDependencies);
  const wardedTargetId = 'npc_shuiyuya';
  const wardedSublocationId = 'subloc_reef_ledge';
  // The same immutable engine still decides reachability, costs and injuries.
  // Extending the prepared area when the flag is active needs no synthetic inventory or event rewrites.
  const wardedModule = createPrologueV1RuleModule({
    ...normalDependencies,
    rulebook: {
      ...normalDependencies.rulebook,
      combatTargets: PROLOGUE_V11_RULEBOOK.combatTargets.map(target => target.targetId === wardedTargetId
        ? { ...target, workSiteSublocationId: wardedSublocationId }
        : target),
    },
  });

  const { grantsForEvent: originalGrants, policyForNpc: basePolicy, initialState, narrativeFallback } = basePlugin;
  const policyForNpc: TurnPlugin['policyForNpc'] = (npc,save) => {
    if (!r3) return basePolicy(npc,save);
    if (!save || save.schemaVersion!==3) throw Error('R3_ENVELOPE_REQUIRED');
    return assertWorldMemory(save)==='continue'?'continue-v1':'forgetting-v1';
  };
  const grantsForEvent: TurnPlugin['grantsForEvent'] = event => {
    const grants = originalGrants(event);
    if (!r3) return grants;
    const line=sightLine(event.payload.ferrySight);
    if(event.ruleVersion===R3_RULE_VERSION && line) return [{npcId:'npc_cenjiu',eventId:event.id,channel:'witnessed',
      memoryClass:'historical-event',authorizationPolicyVersion:'r3-valley-visibility-v1',
      authorizedFields:['summary'], authorizedFacts:{summary:line}, visibleSummary:line}];
    return grants.map(grant => {
      const summary = testimony(grant.authorizedFacts.topicTag);
      return summary ? { ...grant, memoryClass: 'historical-event' as const,
        authorizationPolicyVersion: 'r3-valley-visibility-v1', visibleSummary: summary,
        authorizedFields: ['summary'], authorizedFacts: { summary } } : grant;
    });
  };
  const nlu = createP1NluRuntime({
    rulebook: {
      ...PROLOGUE_V11_RULEBOOK,
      // The reef is a child of Wangqitai, while the crow is registered at the ferry.
      // Give the parser the alternate reachable location without adding an NPC or an action.
      combatTargets: PROLOGUE_V11_RULEBOOK.combatTargets.flatMap(target => target.targetId === wardedTargetId
        ? [target, { ...target, locationId: 'loc_wangqitai', accessibleFromSublocationIds: [wardedSublocationId] }]
        : [target]),
    },
    contentPack: PROLOGUE_V11_CONTENT_PACK,
    templates: PROLOGUE_V1_ACTION_TEMPLATES,
  });
  return {
    initialState,
    grantsForEvent,
    policyForNpc,
    resolveFreeText(intent, save, decide) {
      return nlu.resolveFreeText(intent, parserStand(save), parsed => decide(parsed, save));
    },
    actionSuggestions(save) {
      const choices = nlu.actionSuggestions(parserStand(save));
      if (save.state.facts.obstacleState !== 'cleared') return choices;
      return choices.filter(choice => {
        const [kind, target, method] = choice.id.split(':');
        return kind !== 'combat' && !(kind === 'observe' && obsoleteObservation(target, method));
      });
    },
    ...(narrativeFallback ? { narrativeFallback } : {}),
    rules: {
      ruleVersion,
      canonVersion: PROLOGUE_V11_CANON_VERSION,
      memoryPolicyVersion: r3 ? R3_MEMORY_VERSION : P1_REVIEW_RULE_APPROVAL.memoryPolicyVersion,
      grantsForEvent,
      policyForNpc,
      decide(intent, save) {
        if (save.schemaVersion !== 3) throw new Error('PROLOGUE_V11_ENVELOPE_REQUIRED');
        assertWorldMemory(save);
        if (r3 && intent.kind === 'talk' && !onDuty(save, intent.payload.npcId)) {
          return { status: 'rejected', code: 'ENV_NPC_ABSENT', revision: save.revision, message: '岸边无人应声。' };
        }
        const state = omitCreationFingerprint(save.state);
        const facts = PrologueV1FactsSchema.safeParse(state.facts);
        const warded = intent.kind === 'combat' && intent.payload.targetId === wardedTargetId &&
          facts.success && facts.data.currentSublocationId === wardedSublocationId && facts.data.effectFlags.includes('effect_ward_water');
        const module = warded ? wardedModule : normalModule;
        const decision = evaluate(intent, { ...save, state }, {
          occurredAt: new Date().toISOString(),
          eventIds: Array.from({ length: 32 }, (_, ordinal) => eventId(save.saveId, intent.idempotencyKey, ordinal)),
          module,
        });
        if (decision.status === 'accepted' && facts.success && facts.data.obstacleState === 'cleared') {
          const oldObservation = intent.kind === 'observe' && obsoleteObservation(intent.payload.targetId, intent.payload.method);
          const oldRequestForHelp = decision.events.some(event =>
            event.type === 'talk.occurred' && event.payload.topicTag === 'obstacle_rockslide');
          if (oldObservation || oldRequestForHelp) {
            return { status: 'rejected', code: 'ENV_TARGET_ALREADY_RESOLVED', revision: save.revision,
              message: '渡槽已经疏通。' };
          }
        }
        if(r3 && decision.status==='accepted') return {...decision,events:decision.events.map(event=>{
          const ferrySight=atFerryInSight(event,save);
          return ferrySight?{...event,payload:{...event.payload,ferrySight}}:event;
        })};
        return decision;
      },
      reduce(state, event) {
        const projected = reduce(omitCreationFingerprint(state), event);
        const creationRequestHash = state.facts.creationRequestHash;
        return typeof creationRequestHash === 'string'
          ? { ...projected, facts: { ...projected.facts, creationRequestHash } }
          : projected;
      },
    },
  };
}

function obsoleteObservation(target: string | undefined, method: string | undefined) {
  return target === 'obstacle_rockslide' || (target === 'obj_ferry' && method === 'scan');
}

function omitCreationFingerprint(state: WorldState): WorldState {
  const { creationRequestHash: _creationRequestHash, ...facts } = state.facts;
  return { ...state, facts };
}

function eventId(saveId: string, request: string, ordinal: number): string {
  const hex = createHash('sha256').update(saveId).update('\0').update(request).update('\0').update(String(ordinal)).digest('hex');
  const variant = ((Number.parseInt(hex[16]!, 16) & 3) | 8).toString(16);
  return [hex.slice(0, 8), hex.slice(8, 12), '8' + hex.slice(13, 16),
    variant + hex.slice(17, 20), hex.slice(20, 32)].join('-');
}
