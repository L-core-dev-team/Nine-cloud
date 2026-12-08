import type { DomainEvent, SaveEnvelope, TurnReceipt } from '@jiuxiao/contracts';
import type { NarrativeArtifact, NarrativeTurnBinding } from './types.js';
import { PROLOGUE_V1_CONTENT_PACK, PROLOGUE_V1_RULEBOOK_CANDIDATE as book } from '@jiuxiao/content/p1-review-candidate';
import { approvedLabel, approvedPlayerActions } from '../../services/approved-player-actions.js';
import { buildP1NarrativeHints } from '../../services/p1-narrative-hints.js';
import { compileSettlement, exactClue, hashData, resourceLabel, sceneKind } from './settlement.js';
import {
  policyVersion, promptBudget, visibilityVersion,
  type CharacterSituation, type DraftProtocol, type Episode, type FunctionKind, type KnowledgeView, type NarrativePolicy,
  type Obligation, type RenderAnchor, type SceneBrief, type SceneDirection, type StoryOpportunity,
} from './types.js';

import {isOmegaProfile} from '../../services/omega-profile.js';
import {ferryContent} from '../../../../../packages/contracts/dist/narrative-dynamics.js';
import { SpeechEvidenceSchema, type SpeechEvidence } from '../../../../../packages/contracts/dist/narrative-omega.js';
import { approvedVoiceAnchors, compileFactBundles } from './context.js';

const pack = new Map<string, Readonly<Record<string, unknown>>>(PROLOGUE_V1_CONTENT_PACK.entries.map(entry => [entry.id, entry.content]));

export type TurnInput = { before: SaveEnvelope; after: SaveEnvelope; receipt: TurnReceipt; requested: boolean; playerExpression?: string; structuredAction?: string; watch?: import('./watch-rule.js').WatchObservation };
export type SceneHistory = { episodes: readonly Episode[]; knowledge: readonly KnowledgeView[]; obligations: readonly Obligation[] };
export const emptyHistory: SceneHistory = Object.freeze({ episodes: [], knowledge: [], obligations: [] });

export function bindTurn(input: TurnInput, deletionEpoch: number, policy: NarrativePolicy, protocol: DraftProtocol): NarrativeTurnBinding {
  const { before, after, receipt } = input;
  return {
    schemaVersion: 1, saveId: after.saveId, branchId: after.schemaVersion === 3 ? after.branchId : 'root',
    turnId: receipt.idempotencyKey, receiptId: hashData(receipt), beforeRevision: before.revision,
    afterRevision: after.revision, rulesVersion: after.ruleVersion,
    canonVersion: after.schemaVersion === 3 ? after.canonArtifactHash : after.canonVersion,
    visibilityVersion, narrativePolicyVersion: policyVersion(policy, protocol), deletionEpoch,
  };
}

const priorities: readonly FunctionKind[] = ['crisis', 'transaction', 'discovery', 'reward', 'relation', 'cultivation', 'travel', 'recollection', 'still'];
const axes: Record<FunctionKind, readonly string[]> = {
  crisis: ['紧迫', '身体承受的代价'], transaction: ['日常生计'], discovery: ['未知', '具体物象'],
  relation: ['人物各自的关切'], cultivation: ['身体现象'], travel: ['空间与距离'],
  reward: ['结果的余波'], recollection: ['过往的回声'], still: [],
};

export function directScene(input: Pick<SceneBrief, 'setting' | 'facts' | 'characters' | 'continuity' | 'turnFunctions'>, hardened = false): SceneDirection {
  // Typed scene context never outranks an actual crisis or replaces a settlement.
  const values = new Set(input.turnFunctions);
  if (input.setting.kind === 'battle') values.add('crisis');
  const primaryFunctions = priorities.filter(kind => values.has(kind) && (kind !== 'still' || values.size === 1));
  const main = primaryFunctions[0] ?? 'still';
  const aestheticAxes = [...axes[main]];
  const secondary = primaryFunctions.find(kind => kind !== main && axes[kind].length);
  if (hardened && secondary && aestheticAxes.length < 2) aestheticAxes.push(axes[secondary][0]!);
  if (aestheticAxes.length < 2 && input.continuity.some(ep => ep.kind === 'K3' && !ep.authorizedEcho) && main !== 'recollection') aestheticAxes.push('过往的回声');
  const declined = input.facts.settlementTrace.some(row => row.outcome === 'refused');
  const completed = input.facts.settlementTrace.some(row => row.outcome === 'completed' && row.materiality === 'essential');
  const craft = declined ? '留意拒绝之后两人还各自在做什么。'
    : main === 'crisis' ? '让危险和可行的动作在空间里站得住。'
    : main === 'reward' && completed ? '看所得之物怎样改变眼下的处境。'
    : main === 'discovery' ? '从看得到的细处靠近尚未明白的事情。'
    : main === 'relation' && input.characters.some(row => row.tensionRefs.length) ? '让两个人眼下各有牵挂。'
    : main === 'cultivation' ? '给身体感受到的变化留下时间。' : undefined;
  return {
    ...(hardened && craft ? { craftCue: craft } : {}),
    primaryFunctions, focusSettlementIds: input.facts.settlementTrace.filter(row => row.materiality === 'essential').map(row => row.settlementId),
    characterTensions: [...new Set(input.characters.flatMap(row => row.tensionRefs))],
    aestheticAxes: aestheticAxes.slice(0, 2), pacing: main === 'still' ? 'brief' : main === 'crisis' ? 'scene' : 'adaptive',
    continuityMotifRefs: input.continuity.filter(ep => ep.kind === 'K3').map(ep => ep.sourceRef),
    reasons: ['typed:' + input.setting.kind, ...primaryFunctions.map(kind => 'function:' + kind)],
  };
}

function selectContinuity(history: SceneHistory, binding: NarrativeTurnBinding, setting: SceneBrief['setting'],
  actors: readonly string[], functions: readonly FunctionKind[], enhanced: boolean, factLimit = 6): Episode[] {
  const eligible = history.episodes.filter(ep => ep.revision < binding.afterRevision && ep.gameMinute <= setting.gameMinute);
  const count = (ep: Episode) => 4 * Number(ep.placeId === setting.placeId)
    + 5 * Number(ep.actorIds.some(id => actors.includes(id)))
    + 3 * Number(functions.includes(ep.subject));
  const sorted = eligible.sort((a, b) =>
    (enhanced ? count(b) - count(a) : 0) || b.revision - a.revision || a.sourceRef.localeCompare(b.sourceRef));
  const seen = new Set<string>();
  const limits = { K1: factLimit, K3: 3 };
  return sorted.filter(ep => {
    const key = ep.kind + ':' + (binding.narrativePolicyVersion.endsWith('/plain-text-v2') ? ep.sourceRef : ep.text.trim());
    if (seen.has(key) || limits[ep.kind] <= 0) return false;
    limits[ep.kind]--;
    seen.add(key);
    return true;
  }).sort((a, b) => a.revision - b.revision);
}

function talkLines(event: DomainEvent, hints: ReturnType<typeof buildP1NarrativeHints>): string[] {
  if (event.payload.npcId !== 'npc_cenjiu') return [];
  const { topicTag, outcome } = event.payload;
  const lines = hints.npcUtterances?.filter(row => row.npcId === event.payload.npcId).map(row => row.line) ?? [];
  const options = pack.get('text_dialogue_topics')?.lines;
  if (Array.isArray(options)) {
    for (const line of options as { topicLabel?: string; utterance?: string }[]) {
      if (typeof topicTag === 'string' && /^[a-z_]+$/.test(topicTag) &&
          line.topicLabel?.includes("topicTag='" + topicTag + "'") && typeof line.utterance === 'string') lines.push(line.utterance);
    }
  }
  if (topicTag === 'player_warning') lines.push('我没上去过。');
  if (outcome === 'idle') {
    const replies = pack.get('text_smalltalk_fallbacks')?.replies;
    if (Array.isArray(replies)) {
      const reply = (replies as { questionType?: string; utterance?: string }[]).find(line => line.questionType === '纯闲聊');
      if (typeof reply?.utterance === 'string') lines.push(reply.utterance);
    }
  }
  return [...new Set(lines)];
}

export function compileScene(input: TurnInput, history: SceneHistory, policy: NarrativePolicy, deletionEpoch: number, protocol: DraftProtocol = 'json-prose-v1'): SceneBrief {
  const { before, after } = input;
  const projected = compileSettlement(input.receipt, before, after);
  const { receipt, newFacts, functions } = projected;
  if (receipt.decision.status !== 'accepted') throw Error('N3_ACCEPTED_REQUIRED');
  const binding = bindTurn({ ...input, receipt }, deletionEpoch, policy, protocol);
  const actors: string[] = [];
  for (const npc of book.npcs) {
    if (npc.topics.length && npc.locationId === after.state.locationId && newFacts.npcPresence.includes(npc.npcId)) actors.push(npc.npcId);
  }
  const activeTargets = book.combatTargets.filter(target => target.locationId === after.state.locationId
    && newFacts.npcPresence.includes(target.targetId) && newFacts.obstacleState !== 'cleared'
    && target.accessibleFromSublocationIds.some(id => id === newFacts.currentSublocationId));
  const setting: SceneBrief['setting'] = {
    placeId: after.state.locationId,
    placeLabel: approvedLabel(newFacts.currentSublocationId ?? after.state.locationId) ?? '当前场景',
    kind: receipt.decision.events.some(event => event.type === 'combat.resolved') || activeTargets.length ? 'battle' : sceneKind(after.state.locationId),
    gameMinute: receipt.clockMinute,
    visibleAnchors: [approvedLabel(after.state.locationId), newFacts.currentSublocationId ? approvedLabel(newFacts.currentSublocationId) : null]
      .filter((v): v is string => v !== null),
  };

  const hints = buildP1NarrativeHints(receipt, after);
  const anchors: RenderAnchor[] = [];
  const accountFeedback: string[] = [];
  for (const resource of projected.resources) {
    const label = resourceLabel(resource);
    const text = label + '由' + resource.before + resource.unit + '变为' + resource.after + resource.unit;
    accountFeedback.push(text + '。');
    if (policy.hardened || resource.dimension !== 'item_stack') continue;
    anchors.push({ ref: 'f' + (anchors.length + 1), settlementId: resource.settlementId,
      factRef: resource.settlementId + ':' + resource.resourceId,
      form: 'resourceBalancePhrase', renderedText: text, required: true, allowedFrame: 'narration' });
  }
  for (const event of receipt.decision.events) {
    if (event.type !== 'talk.occurred' || typeof event.payload.npcId !== 'string' ||
        !actors.includes(event.payload.npcId)) continue;
    const speakerId = event.payload.npcId;
    for (const line of talkLines(event, hints)) {
      anchors.push({ ref: 'q' + (anchors.length + 1), settlementId: event.id + ':0', factRef: event.id + ':dialogue',
        form: 'quotedUtterance', renderedText: policy.hardened ? '“' + line + '”' : (approvedLabel(speakerId) ?? '对方') + '说：“' + line + '”',
        required: !policy.hardened, allowedFrame: 'authorized_utterance', speakerId });
    }
  }

  const speechEvidence: SpeechEvidence[] = [];
  if (protocol === 'plain-text-v2') {
    for (const event of receipt.decision.events) {
      const p = event.payload;
      const source = {kind:'event' as const,eventId:event.id,receiptDigest:binding.receiptId,afterRevision:binding.afterRevision};
      if (event.type === 'omega.ferry.speech' && p.playerWitness === true) {
        if (!Array.isArray(p.audience) || !p.audience.includes(after.state.playerId) ||
            p.minute!==receipt.clockMinute) throw Error('OMEGA_SPEECH_WITNESS_DRIFT');
        speechEvidence.push(SpeechEvidenceSchema.parse({kind:'committed',source,speakerId:p.speaker,text:p.utterance,
          utteredAtMinute:receipt.clockMinute,audienceIds:[after.state.playerId],
          epistemicFrame:p.choice==='accept'?'promised':'asserted',delivery:'critical_exact'}));
      } else if (event.type === 'talk.occurred') {
        for (const anchor of anchors.filter(a=>a.settlementId===event.id+':0' && a.allowedFrame==='authorized_utterance')) {
          speechEvidence.push(SpeechEvidenceSchema.parse({kind:'eligible',source,speakerId:anchor.speakerId,
            text:anchor.renderedText,allowedAudienceIds:[after.state.playerId],epistemicFrame:'asserted',delivery:'ordinary'}));
        }
      }
    }
  }
  const speaking = receipt.decision.events.some(event => event.type === 'talk.occurred' && event.payload.npcId === actors[0]);
  const sharedEpisodes = new Map(history.episodes.filter(ep => ep.kind === 'K1' && ep.revision < binding.afterRevision &&
    ep.gameMinute <= setting.gameMinute).map(ep => [ep.sourceRef, ep.text]));
  const knowledge = history.knowledge.filter(view => actors.includes(view.holderId)
    && view.knownAtRevision <= binding.afterRevision && view.validFrom <= setting.gameMinute
    && (view.validUntil === null || view.validUntil > setting.gameMinute)).map(view => {
      const shared = sharedEpisodes.get(view.sourceRef);
      return protocol !== 'plain-text-v2' && speaking && actors.length === 1 && view.mode === 'knows' && shared
        ? { ...view, visibility: 'shared' as const, summary: shared } : view;
    });
  const obligations = [...history.obligations];
  if (protocol==='plain-text-v2' && isOmegaProfile(after)) {
    for (const event of receipt.decision.events) {
      const payload=event.payload;
      if (payload.playerWitness!==true) continue;
      const id='omega.ferry.promise';
      const index=obligations.findIndex(row=>row.id===id);
      if (event.type==='omega.ferry.speech' && payload.choice==='accept' && index===-1) {
        obligations.push({kind:'K2',id,sourceRef:event.id,state:'OPEN',actorIds:[ferryContent.ferryman,after.state.playerId],
          placeId:ferryContent.place,label:'岑九当面对玩家答应留绳到下一趟船。'});
        continue;
      }
      const prior=obligations[index];
      if (!prior || prior.state!=='OPEN') continue;
      const waived=event.type==='omega.ferry.speech' && payload.choice==='waive';
      const allocation=event.type==='omega.ferry.allocation' && payload.actor===ferryContent.ferryman;
      if (waived || allocation) {
        obligations[index]={...prior,resolutionRef:event.id,
          state:waived || payload.outcome==='relinquished'?'INVALIDATED':'RESOLVED',
          label:waived?'玩家当面免去了留绳之约。':payload.outcome==='awarded'?'玩家见到岑九领到了缆绳。':'玩家见到岑九未能领到缆绳。'};
      }
    }
  }
  const quest = book.quest.questId;
  const completion = receipt.decision.events.find(event => event.type === 'quest.completed');
  const fallbackRef = completion?.id ?? binding.receiptId;
  if (newFacts.questState.status === 'completed') {
    const existing = obligations.findIndex(row => row.id === quest);
    const obligation: Obligation = {
      kind: 'K2', id: quest, sourceRef: obligations[existing]?.sourceRef ?? fallbackRef,
      state: newFacts.questState.rewardClaimed ? 'RESOLVED' : 'OPEN', actorIds: [after.state.playerId],
      placeId: null, label: '通渡奖励尚待领取',
    };
    if (existing < 0) obligations.push(obligation);
    else obligations[existing] = obligation;
  }
  const claimable=obligations.filter(row=>row.state==='OPEN' && row.id===quest);
  // The hardened author view can suggest only a currently claimable reward. The game action menu is independent.
  const needsActions=policy.opportunities && (!policy.hardened || claimable.length>0);
  const actions=needsActions ? approvedPlayerActions(isOmegaProfile(after) ? after : {...after,state:{...after.state,facts:newFacts}}) : [];
  const opportunities: StoryOpportunity[] = [];
  if (policy.hardened && policy.opportunities) {
    for (const debt of claimable) {
      const claim = actions.find(action => action.kind === 'quest');
      if (claim) opportunities.push({ id: debt.id, sourceRefs: [debt.sourceRef], preconditionsRef: 'p1-quest-reward',
        eligibleActorIds: debt.actorIds, earliestGameMinute: setting.gameMinute, expiryGameMinute: null,
        consequenceCommandRef: claim.id, dramaticFunction: 'reward', revealPolicyRef: visibilityVersion, label: debt.label });
    }
  } else if (policy.opportunities) {
    for (const action of actions) {
      const isTalk = action.kind === 'talk';
      const isReward = action.kind === 'quest';
      if (!isTalk && !isReward && action.kind !== 'combat' && action.kind !== 'acquire_item') continue;
      opportunities.push({ id: action.id, sourceRefs: isReward ? [obligations.find(row => row.id === quest)?.sourceRef ?? fallbackRef] : [binding.receiptId],
        preconditionsRef: 'p1-approved-player-actions-v1', eligibleActorIds: [after.state.playerId],
        earliestGameMinute: setting.gameMinute, expiryGameMinute: null, consequenceCommandRef: action.id,
        dramaticFunction: isTalk ? 'relation' : isReward ? 'reward' : action.kind === 'combat' ? 'crisis' : 'transaction',
        revealPolicyRef: visibilityVersion, label: action.label });
    }
  }
  const characters: CharacterSituation[] = [];
  if (policy.characters && actors.includes('npc_cenjiu')) {
    const recent = newFacts.npcInteractionLog.filter(event => event.npcId === 'npc_cenjiu').at(-1);
    const uncleared = newFacts.obstacleState === 'blocked';
    characters.push({
      actorId: 'npc_cenjiu', name: '岑九', stableCharacterRefs: protocol === 'plain-text-v2' ? [String(pack.get('npc_cenjiu')!.identity)] : ['芦花渡摆渡人，工钱按趟算。'],
      currentGoalRefs: uncleared ? ['过渡的生计受阻'] : ['维持渡口的日常生计'],
      tensionRefs: uncleared ? ['渡口堵着，摆渡工钱随趟数停了下来。'] : [],
      relationshipRefs: recent ? [policy.hardened && recent.outcome === 'refuse' ? '此前的交谈以拒绝告终。' : '曾有过交谈。'] : [],
      knowledgeRefs: knowledge.filter(view => view.holderId === 'npc_cenjiu').map(view => view.factId),
      availableActionRefs: [], commitments: [], voiceCue: '短句，不用敬语，不主动催。',
    });
  }

  const keeperSeen = protocol==='plain-text-v2' && receipt.decision.events.some(event=>
    event.type==='omega.ferry.allocation' && event.payload.playerWitness===true && event.payload.actor===ferryContent.keeper);
  if (keeperSeen && policy.characters) characters.push({
    actorId:ferryContent.keeper,name:'管缆人',stableCharacterRefs:['渡口管缆人'],currentGoalRefs:['参加本次备用缆绳分配'],
    tensionRefs:[],relationshipRefs:[],knowledgeRefs:[],availableActionRefs:[],commitments:[],voiceCue:'',
  });
  const bell = input.watch && policy.hardened ? '渡口的值渡记时人按时鸣铃。' : undefined;
  const feedback = [...(bell ? [bell] : []), ...projected.settlements.map(row => row.authorizedDescription).filter(Boolean), ...accountFeedback,
    ...(hints.playerConditionLines ?? []), ...(protocol === 'plain-text-v2' ? [] : anchors.filter(anchor => anchor.allowedFrame === 'authorized_utterance').map(anchor => anchor.renderedText))];
  const absent = projected.settlements.some(row => row.kind === 'UNMAPPED');
  const repeated = functions.every(kind => kind === 'still') && !anchors.length &&
    projected.resources.every(row => row.dimension === 'stamina' && row.delta <= 0) &&
    receipt.decision.events.every(event => before.state.locationId === after.state.locationId &&
      projected.oldFacts.observationLog.some(row => row.targetId === event.payload.targetId && row.method === event.payload.method));
  const disposition = absent ? 'withhold' : !input.requested || repeated ? 'none' : 'generate';
  const facts = { settlementTrace: projected.settlements, resources: projected.resources, gameMinute: setting.gameMinute,
    location: { before: before.state.locationId, after: after.state.locationId } };
  const visibleActors = policy.hardened ? [...new Set([...actors, ...(keeperSeen?[ferryContent.keeper]:[]), ...activeTargets.map(target => target.targetId)])] : actors;
  const relevant = policy.hardened ? history.episodes.filter(ep => {
    if (ep.kind === 'K3') return false; // Older excerpts have no authority or verified speaker binding.
    return ep.placeId === setting.placeId || ep.actorIds.some(actor => visibleActors.includes(actor)) ||
      obligations.some(debt => debt.state === 'OPEN' && debt.sourceRef === ep.sourceRef);
  }) : history.episodes;
  const baseHistory = policy.hardened ? selectContinuity({ ...history, episodes: relevant }, binding, setting,
    visibleActors, functions, false, 2) : [];
  const continuity = selectContinuity({ ...history, episodes: relevant }, binding, setting, visibleActors, functions,
    policy.enhancedRecall, policy.hardened ? 3 : 6);
  if (policy.hardened && policy.enhancedRecall) {
    const echo = history.episodes.filter(ep => ep.kind === 'K3' && ep.authorizedEcho &&
      ep.revision + 1 < binding.afterRevision && ep.gameMinute <= setting.gameMinute &&
      actors.includes(ep.authorizedEcho.actor) && projected.settlements.some(change =>
        change.targetIds.includes(ep.authorizedEcho!.actor) && change.materiality === 'essential' && change.outcome !== 'unknown'))
      .sort((a,b) => b.revision - a.revision)[0];
    if (echo) continuity.push({ ...echo, text: echo.authorizedEcho!.quote });
  }
  const scope = { worldId: 'world_jiuxiao', sceneId: setting.placeId, narrativeTaskId: binding.turnId };
  const visual = { schemaVersion: 1 as const, integration: 'NOT_INTEGRATED' as const, binding, scope,
    placeId: setting.placeId, visibleActorIds: [...actors, ...(keeperSeen?[ferryContent.keeper]:[]), ...activeTargets.map(target => target.targetId)],
    visibleAnchors: bell ? [...setting.visibleAnchors,bell] : setting.visibleAnchors, actionResults: projected.settlements.filter(row => row.kind !== "UNMAPPED" && row.materiality !== "silent").map(row => row.kind + ":" + row.outcome),
    gameMinute: setting.gameMinute, validThroughRevision: binding.afterRevision };
  const bundles=protocol==='plain-text-v2' ? compileFactBundles({facts,binding,characters,setting}) : undefined;
  const voiceAnchors=bundles && policy.enhancedRecall ? approvedVoiceAnchors(bundles,binding.rulesVersion) : [];
  return {
    ...(bundles ? { ...(voiceAnchors.length ? {voiceAnchors} : {}), ...(input.structuredAction ? {actionSummary:input.structuredAction} : {}), speechEvidence, factBundles: bundles } : {}),
    binding, viewpoint: 'player', setting, facts, characters, visibleActorIds: visibleActors, knowledge,
    ...(policy.hardened ? { baseHistory } : {}),
    ...(bell && input.watch ? { visibleRuleEvent: { text: bell, sourceRef: input.watch.sourceRef } } : {}),
    ...(policy.hardened && input.playerExpression ? { playerExpression: input.playerExpression } : {}),
    obligations, opportunities, continuity, anchors, direction: policy.director && (protocol !== 'plain-text-v2' || (functions.includes('cultivation') || projected.settlements.some(row=>row.outcome==='refused') || speechEvidence.some(row=>row.kind==='committed'))) ? directScene({
      setting, facts, characters, continuity, turnFunctions: functions,
    }, policy.hardened) : null,
    promptBudget, feedback, disposition, visual, turnFunctions: functions,
    diagnostics: absent ? [{ code: 'UNMAPPED_EVENT', severity: 'hard' }] : [],
  };
}

export function episodesFrom(brief: SceneBrief, artifact?: NarrativeArtifact): Episode[] {
  const shared = { placeId: brief.setting.placeId, revision: brief.binding.afterRevision,
    gameMinute: brief.setting.gameMinute, actorIds: brief.visibleActorIds };
  if (artifact && (brief.factBundles || brief.binding.narrativePolicyVersion.startsWith('n3-h-'))) {
    // Record that an expression was delivered. Never feed the writer's invention into later factual memory.
    if (artifact.deliveryKind !== 'LITERARY' || !artifact.renderedHash) return [];
    const quote = brief.anchors.find(row => row.allowedFrame === 'authorized_utterance' && row.speakerId &&
      artifact.renderEvidence.some(render => render.anchorRef === row.ref));
    return [{ ...shared, ...(quote?.speakerId ? { authorizedEcho: { actor: quote.speakerId, quote: quote.renderedText } } : {}),
      kind: 'K3', sourceRef: artifact.renderedHash,
      subject: brief.turnFunctions[0] ?? 'still', text: '' }];
  }
  if (artifact?.deliveryKind === 'LITERARY' && artifact.renderedProse) return [{
    ...shared, kind: 'K3', sourceRef: artifact.receiptTraceRef,
    subject: brief.direction?.primaryFunctions[0] ?? brief.turnFunctions[0] ?? 'still',
    text: Array.from(artifact.renderedProse).slice(0, 260).join(''),
  }];
  return brief.facts.settlementTrace.flatMap((row, index): Episode[] => {
    const subject = brief.turnFunctions[index];
    if (row.kind === 'UNMAPPED' || row.materiality !== 'essential' || !subject || subject === 'still') return [];
    return [{ ...shared, kind: 'K1', sourceRef: row.eventRef, subject, text: row.authorizedDescription }];
  });
}

/** Shared data for the player viewpoint. Holder-only observations remain substantive records on the server. */
export function sharedKnowledge(brief: SceneBrief): string[] {
  return brief.knowledge.filter(view => view.visibility === 'shared').map(view => {
    const name = approvedLabel(view.holderId);
    return name ? [name, view.mode, view.summary].join('／') : '';
  }).filter(Boolean);
}
