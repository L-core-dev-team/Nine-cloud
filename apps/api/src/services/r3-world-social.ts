import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { StateDeltaSchema, type DomainEvent, type SaveEnvelope, type WorldState } from '@jiuxiao/contracts';
import { applyStateDelta, AUTHORIZED_RECALL_DECAY, bindRuleEvents, canonicalJson, observationAccessibility,
  type ObservationGrant, type VersionedRuleModule } from '@jiuxiao/domain';
import { PROLOGUE_V11_CONTENT_PACK } from '@jiuxiao/content/prologue-v11';
import { retellAtMeeting, type Knowledge } from '@jiuxiao/world/rumor';

export const R3_RULE_VERSION = 'prologue-v1.1-r3-world';
export const ENVOY = 'npc_ferry_envoy';
export const ENVOY_LABEL = '分舵查渡人';
export const WAIT_FOR_ENVOY = '等候查渡人';
export const SOCIAL_MEMORY_VERSION = 'r3-valley-memory-v2';
const FERRYMAN = 'npc_cenjiu';
const patrol = [
  { place: 'loc_luhuadu', start: 300, end: 480, activity: '分舵查渡人在码头核对渡次。' },
  { place: 'loc_wangqitai', start: 510, end: 660, activity: '分舵查渡人登上望气台，沿石阶察看水道。' },
  { place: 'loc_zheguiping', start: 720, end: 900, activity: '分舵查渡人在折桂坪停下，把走过的路记进渡册。' },
] as const;
const reports = {
  rockslide: '听岑九说，你在渡口向他问过落石的事。我没听见你们当时怎么说。',
  clearing: '岑九说，他在渡口亲眼见过你驱散鸦群。我是后来听他说的。',
} as const;
const ferrymanEntry = PROLOGUE_V11_CONTENT_PACK.entries.find(row => row.id === FERRYMAN && row.kind === 'npc');
const content = ferrymanEntry?.content as {canKnow?: readonly string[]; cannotKnow?: readonly string[]} | undefined;
const topicLabels = {rockslide:'渡口落石',clearing:'灰羽鸦占了石堆'} as const;
const allowedSources = (Object.keys(topicLabels) as (keyof typeof topicLabels)[]).filter(id =>
  content?.canKnow?.includes(topicLabels[id]) && !content.cannotKnow?.includes(topicLabels[id]));
export const socialVisibility = {
  version: 'r3-valley-visibility-v2', patrol, reports, allowedSources, wait: 'next-local-shift-start', start: 'dawn-after-quest-completed',
  localWitness: ['arrival','clearing'], participant: ['obstacle_rockslide','player_warning'],
  meeting: {location:'loc_luhuadu', minute:300, chance:.55, retention:.8, maxPerDay:1},
  prohibited: ['name','player-origin','combat-strength','southern-white','private-utterance'],
} as const;

type ReportFact = keyof typeof reports;
type Origin = { fact: ReportFact; sourceEvent: string; learnedAt: number; observationIndex: number };
type Society = { firstDawn: number | null; seen: number; origins: Origin[]; delivered: ReportFact[] };
const emptySociety = (): Society => ({ firstDawn: null, seen: 0, origins: [], delivered: [] });
const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const natural = (v: unknown): v is number => typeof v === 'number' && Number.isSafeInteger(v) && v >= 0;
const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(v);
const factId = (v: unknown): v is ReportFact => typeof v === 'string' && Object.hasOwn(reports,v);
function society(state: WorldState): Society {
  const raw = state.facts.r3Patrol;
  if (raw === undefined) return emptySociety();
  if (!isRecord(raw) || (raw.firstDawn !== null && !natural(raw.firstDawn)) || !natural(raw.seen) ||
      !Array.isArray(raw.origins) || raw.origins.length > 2 || !Array.isArray(raw.delivered) || raw.delivered.length > 2 ||
      !raw.delivered.every(factId) || !raw.origins.every(o => isRecord(o) && factId(o.fact) && uuid(o.sourceEvent) &&
        natural(o.learnedAt) && natural(o.observationIndex))) throw Error('INVALID_PATROL_PROJECTION');
  return structuredClone(raw) as Society;
}
export function hasPatrol(save: SaveEnvelope) {
  return save.schemaVersion === 3 && save.ruleVersion === R3_RULE_VERSION && save.memoryPolicyVersion === SOCIAL_MEMORY_VERSION && save.branchId === 'root';
}
function shift(state: WorldState) {
  const now = state.facts.gameMinute;
  const { firstDawn } = society(state);
  if (!natural(now) || firstDawn === null || now < firstDawn) return undefined;
  return patrol.find(p => p.place === state.locationId && p.start <= now % 1440 && now % 1440 < p.end);
}
export function envoyActivity(save: SaveEnvelope) {
  return hasPatrol(save) && !save.state.facts.currentSublocationId ? shift(save.state)?.activity ?? null : null;
}
function nextShift(state: WorldState) {
  if (state.facts.currentSublocationId) return null;
  const slot = patrol.find(p => p.place === state.locationId);
  const { firstDawn } = society(state);
  const now = state.facts.gameMinute;
  if (!slot || !natural(now) || firstDawn === null) return null;
  const today = Math.floor(now / 1440) * 1440 + slot.start;
  return Math.max(firstDawn - 300 + slot.start, today > now ? today : today + 1440);
}
export function socialActions(save: SaveEnvelope) {
  if (!hasPatrol(save)) return [];
  const actions = [];
  if (envoyActivity(save)) actions.push({id:'talk:'+ENVOY+':patrol', kind:'talk', label:'问查渡人今日行程',text:'对分舵查渡人说：今日往哪里走'});
  const next = nextShift(save.state);
  if (next !== null) actions.push({id:'wait:envoy',kind:'wait',label:'等候查渡人（'+(next-Number(save.state.facts.gameMinute))/15+'刻）',text:WAIT_FOR_ENVOY});
  return actions;
}
export function withoutPatrol(state: WorldState): WorldState {
  if (!Object.hasOwn(state.facts,'r3Patrol')) return state;
  const { r3Patrol: _, ...facts } = state.facts;
  return { ...state, facts };
}

export function patrolModule(base: VersionedRuleModule): VersionedRuleModule {
  return {...base, decide(intent,save,context) {
    const wait = intent.kind === 'free_text' && intent.payload.text.trim() === WAIT_FOR_ENVOY;
    const ask = intent.kind === 'talk' && intent.payload.npcId === ENVOY;
    if (!wait && !ask) return base.decide(intent,save,context);
    const start = save.state.facts.gameMinute;
    const end = wait ? nextShift(save.state) : (natural(start) && envoyActivity(save) ? start + 15 : null);
    if (!natural(start) || end === null || !hasPatrol(save)) return {status:'rejected',code:'ENV_NPC_ABSENT',
      revision:save.revision,message:'此处还没有约定的查渡行程。'};
    const stateDelta = {timeChange:end-start,locationChange:null,factChanges:[
      {key:'gameMinute',before:{present:true,value:start},after:{present:true,value:end}},
    ]};
    const type = wait ? 'r3.patrol.waited' : 'r3.patrol.asked';
    const knownQuestion = intent.kind === 'talk' && intent.payload.utterance.trim() === '今日往哪里走';
    const drafts = [{type,payload:{kecCount:(end-start)/15,stateDelta,
      ...(ask ? {npcId:ENVOY,reply:knownQuestion ? '清早在渡口对渡次，往望气台看水道，午后到折桂坪记路。' : '你要问旧事，说说是哪一桩。'} : {})}}];
    return {status:'accepted',outcome:'success',events:bindRuleEvents(drafts,intent,save,context),nextRevision:save.revision+1};
  }};
}
export function reducePatrolClock(state: WorldState,event: DomainEvent) {
  return applyStateDelta(state,StateDeltaSchema.parse(event.payload.stateDelta));
}

function reportAtDawn(snapshot: Society, event: DomainEvent, start: number, end: number, save: SaveEnvelope) {
  const {firstDawn} = snapshot;
  if (firstDawn === null || !Array.isArray(save.state.facts.npcPresence) || !save.state.facts.npcPresence.includes(FERRYMAN)) return;
  const dawn = Math.max(firstDawn,Math.floor((start-300)/1440+1)*1440+300);
  if (dawn > end) return;
  const origin = snapshot.origins.find(o => o.learnedAt <= dawn && !snapshot.delivered.includes(o.fact) &&
    (save.schemaVersion !== 3 || save.memoryMode !== 'forgetting' ||
      observationAccessibility(dawn-o.learnedAt, snapshot.seen-o.observationIndex) >= AUTHORIZED_RECALL_DECAY.accessibilityFloor));
  if (!origin) return;
  const memory: Knowledge = {...origin, via:'witnessed',confidence:1,belief:'supported'};
  const speaker = {id:FERRYMAN,place:'loc_luhuadu',canKnow:allowedSources,cannotKnow:socialVisibility.prohibited,memories:[memory]};
  const listener = {...speaker,id:ENVOY,memories:[]};
  const report = retellAtMeeting(event.saveId,dawn,speaker,listener,origin.fact);
  if (report) return {fact:origin.fact,sourceEventId:origin.sourceEvent,learnedAt:dawn,confidence:report.confidence};
}

// The bounded projection drives future meetings. Frozen grants remain in the
// journal and use the normal recall/forgetting policy independently of the patrol.
export function recordPatrol(event: DomainEvent, save: SaveEnvelope) {
  const snapshot = society(save.state);
  const updated = structuredClone(snapshot);
  const start = save.state.facts.gameMinute;
  if (!natural(start)) throw Error('INVALID_PATROL_CLOCK');
  const delta = StateDeltaSchema.parse(event.payload.stateDelta);
  const end = start+delta.timeChange;
  const report = reportAtDawn(updated,event,start,end,save);
  if (report) updated.delivered.push(report.fact);
  if (event.type === 'quest.completed' && updated.firstDawn === null)
    updated.firstDawn = (Math.floor((end-300)/1440)+1)*1440+300;
  const ferryTalk = event.type === 'talk.occurred' && event.payload.npcId === FERRYMAN;
  if (ferryTalk || event.payload.ferrySight) updated.seen++;
  const topic = ferryTalk && event.payload.topicTag === 'obstacle_rockslide' ? 'rockslide' :
    event.payload.ferrySight === 'clearing' ? 'clearing' : null;
  if (topic && allowedSources.includes(topic) && !updated.origins.some(o => o.fact === topic))
    updated.origins.push({fact:topic,sourceEvent:event.id,learnedAt:end,observationIndex:updated.seen});
  if (isDeepStrictEqual(updated,snapshot)) return event;
  return {...event,payload:{...event.payload,r3PatrolAfter:updated,...(report ? {r3Report:report} : {})}};
}
export function restorePatrol(before: WorldState,projected: WorldState,event: DomainEvent) {
  const social = event.payload.r3PatrolAfter ?? before.facts.r3Patrol;
  return social === undefined ? projected : {...projected,facts:{...projected.facts,r3Patrol:social}};
}
export function reportGrant(event: DomainEvent): ObservationGrant | null {
  const r = event.payload.r3Report;
  if (event.source !== 'RULES' || !isRecord(r) || !factId(r.fact) || !uuid(r.sourceEventId) || !natural(r.learnedAt) || r.confidence !== .8) return null;
  const summary = reports[r.fact];
  const authorizedFacts = {summary,basis:'reported',sourceEventId:r.sourceEventId,sourceNpcId:FERRYMAN,confidence:.8,learnedAt:r.learnedAt};
  return {npcId:ENVOY,eventId:event.id,channel:'reported',memoryClass:'historical-event',authorizationPolicyVersion:socialVisibility.version,
    authorizedFields:Object.keys(authorizedFacts),authorizedFacts,visibleSummary:summary};
}
export const socialHash = ('sha256:'+createHash('sha256').update(canonicalJson(socialVisibility)).digest('hex')) as `sha256:${string}`;
