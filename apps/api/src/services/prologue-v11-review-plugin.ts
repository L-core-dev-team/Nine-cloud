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

import { ENVOY, WAIT_FOR_ENVOY, SOCIAL_MEMORY_VERSION, patrolModule,
  recordPatrol, reducePatrolClock, reportGrant, restorePatrol, socialVisibility, withoutPatrol } from './r3-world-social.js';
import { assertWorldMemory, atFerryInSight, onDuty, parserStand, R3_MEMORY_VERSION, sightLine, testimony, R3_RULE_VERSION } from './r3-world.js';

export function createPrologueV11ReviewPlugin(basePlugin: TurnPlugin, r3 = false, legacyR3 = false): TurnPlugin {
  if (process.env.NODE_ENV === 'production' || !basePlugin.rules ||
      basePlugin.reviewApproval?.scope !== P1_REVIEW_RULE_APPROVAL.scope ||
      basePlugin.rules.ruleVersion !== P1_REVIEW_RULE_APPROVAL.ruleVersion ||
      basePlugin.rules.canonVersion !== P1_REVIEW_RULE_APPROVAL.canonVersion ||
      basePlugin.rules.memoryPolicyVersion !== P1_REVIEW_RULE_APPROVAL.memoryPolicyVersion) {
    throw new Error('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
  }
  const social = r3 && !legacyR3;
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
    const line = sightLine(event.payload.ferrySight);
    const localSight = event.ruleVersion === R3_RULE_VERSION && line && (
      (event.type === 'move.arrived' && event.payload.ferrySight === 'arrival' && event.payload.to === 'loc_luhuadu') ||
      (event.type === 'combat.resolved' && event.payload.ferrySight === 'clearing' &&
        ['clear','clear_wounded'].includes(String(event.payload.outcome))));
    const policy = social ? socialVisibility.version : 'r3-valley-visibility-v1';
    const localGrants = localSight ? [{npcId:'npc_cenjiu',eventId:event.id,channel:'witnessed' as const,
      memoryClass:'historical-event' as const,authorizationPolicyVersion:policy,authorizedFields:['summary'],
      authorizedFacts:{summary:line},visibleSummary:line}] : grants.map(grant => {
      const summary = testimony(grant.authorizedFacts.topicTag);
      return summary ? {...grant,memoryClass:'historical-event' as const,authorizationPolicyVersion:policy,
        visibleSummary:summary,authorizedFields:['summary'],authorizedFacts:{summary}} : grant;
    });
    const report = social && event.ruleVersion === R3_RULE_VERSION ? reportGrant(event) : null;
    return report ? [...localGrants,report] : localGrants;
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
      if (social && intent.payload.text.trim() === WAIT_FOR_ENVOY) return decide(intent,save);
      const envoyText = social && intent.payload.text.trim().match(/^对分舵查渡人说[：:]\s*(.+)$/u);
      if (envoyText) return decide({...intent,kind:'talk',payload:{npcId:ENVOY,utterance:envoyText[1]!}},save);
      return nlu.resolveFreeText(intent, parserStand({...save,state:social ? withoutPatrol(save.state) : save.state}), parsed => decide(parsed, save));
    },
    actionSuggestions(save) {
      const choices = nlu.actionSuggestions(parserStand({...save,state:social ? withoutPatrol(save.state) : save.state}));
      if (save.state.facts.obstacleState !== 'cleared') return choices;
      return choices.filter(choice => {
        const [kind, target, method] = choice.id.split(':');
        return kind !== 'combat' && !(kind === 'observe' && obsoleteObservation(target, method));
      });
    },
    ...(narrativeFallback ? { narrativeFallback(receipt,context) {
      const event = social && receipt.decision.status === 'accepted' ? receipt.decision.events[0] : null;
      if (event?.type === 'r3.patrol.waited') return '你在此等候，到了分舵查渡人当值的时候。';
      if (event?.type === 'r3.patrol.asked' && typeof event.payload.reply === 'string') return event.payload.reply;
      return narrativeFallback(receipt,context);
    } } : {}),
    rules: {
      ruleVersion,
      canonVersion: PROLOGUE_V11_CANON_VERSION,
      memoryPolicyVersion: social ? SOCIAL_MEMORY_VERSION : r3 ? R3_MEMORY_VERSION : P1_REVIEW_RULE_APPROVAL.memoryPolicyVersion,
      grantsForEvent,
      policyForNpc,
      decide(intent, save) {
        if (save.schemaVersion !== 3) throw new Error('PROLOGUE_V11_ENVELOPE_REQUIRED');
        if (r3 && save.memoryPolicyVersion !== (social ? SOCIAL_MEMORY_VERSION : R3_MEMORY_VERSION))
          throw new Error('R3_MEMORY_POLICY_MISMATCH');
        assertWorldMemory(save);
        if (r3 && intent.kind === 'talk' && !onDuty(save, intent.payload.npcId)) {
          return { status: 'rejected', code: 'ENV_NPC_ABSENT', revision: save.revision, message: '岸边无人应声。' };
        }
        if (r3 && save.branchId !== intent.branchId) return {status:'rejected',code:'AUTH_UNAUTHORIZED_TARGET',revision:save.revision,message:'当前行动不属于这条分支。'};
        const state = omitCreationFingerprint(social ? withoutPatrol(save.state) : save.state);
        const facts = PrologueV1FactsSchema.safeParse(state.facts);
        const warded = intent.kind === 'combat' && intent.payload.targetId === wardedTargetId &&
          facts.success && facts.data.currentSublocationId === wardedSublocationId && facts.data.effectFlags.includes('effect_ward_water');
        const module = warded ? wardedModule : normalModule;
        const patrolAction = social && ((intent.kind === 'free_text' && intent.payload.text.trim() === WAIT_FOR_ENVOY) ||
          (intent.kind === 'talk' && intent.payload.npcId === ENVOY));
        const decision = evaluate(intent, patrolAction ? save : { ...save, state }, {
          occurredAt: new Date().toISOString(),
          eventIds: Array.from({ length: 32 }, (_, ordinal) => eventId(save.saveId, intent.idempotencyKey, ordinal)),
          module: patrolAction ? patrolModule(module) : module,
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
        if (r3 && decision.status === 'accepted') {
          let cursor = save.state;
          const events = decision.events.map(event => {
            const current = {...save,state:cursor};
            const ferrySight = atFerryInSight(event,current);
            const witnessed = ferrySight ? {...event,payload:{...event.payload,ferrySight}} : event;
            if (!social) return witnessed;
            const recorded = recordPatrol(witnessed,current);
            cursor = project(cursor,recorded);
            return recorded;
          });
          return {...decision,events};
        }
        return decision;
      },
      reduce:project,
    },
  };

  function project(state: WorldState,event: Parameters<typeof reduce>[1]) {
    const stripped = omitCreationFingerprint(social ? withoutPatrol(state) : state);
    const projected = social && (event.type === 'r3.patrol.waited' || event.type === 'r3.patrol.asked')
      ? reducePatrolClock(stripped,event) : reduce(stripped,event);
    const result = social ? restorePatrol(state,projected,event) : projected;
    const creationRequestHash = state.facts.creationRequestHash;
    return typeof creationRequestHash === 'string' ? {...result,facts:{...result.facts,creationRequestHash}} : result;
  }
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
