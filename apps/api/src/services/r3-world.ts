import { R3_RULE_VERSION, SOCIAL_MEMORY_VERSION, socialHash, socialVisibility } from './r3-world-social.js';
import { createHash } from 'node:crypto';
import { isDeepStrictEqual } from 'node:util';
import { canonicalJson } from '@jiuxiao/domain';
import { createP1SaveMemoryPolicy, assertP1SaveMemoryPolicy } from './p1-memory-policy.js';
import type { DomainEvent, MemoryMode, SaveEnvelope, SaveEnvelopeV2, SaveEnvelopeV3 } from '@jiuxiao/contracts';
import { PROLOGUE_V11_RULE_VERSION } from '@jiuxiao/content/prologue-v11';

export { R3_RULE_VERSION };
export const usesReviewCanon = (version: string) => version === R3_RULE_VERSION || version === PROLOGUE_V11_RULE_VERSION;

// Committed game minutes alone advance the ferryman's working day. The
// existing presence fact can permanently remove him, even during working hours.
export function ferrymanActivity(minute: unknown): string | null {
  if (typeof minute !== 'number' || !Number.isSafeInteger(minute) || minute < 0) return null;
  const clock = minute % 1440;
  if (clock >= 300 && clock < 660) return '岑九把篙探入水中，试着今日的水势。';
  const day = Math.floor(minute / 1440);
  const lastLight = 1110 + 30 * Math.sin(2 * Math.PI * day / 365.2422);
  if (clock >= 780 && clock < lastLight) return '岑九低头补缆，湿绳在膝上一圈圈盘起。';
  return null;
}

export function onDuty(save: SaveEnvelope, id: string) {
  return save.ruleVersion !== R3_RULE_VERSION || id !== 'npc_cenjiu' || ferrymanActivity(save.state.facts.gameMinute) !== null;
}

export function parserStand(save: SaveEnvelope): SaveEnvelope {
  const ids = save.state.facts.npcPresence;
  if (!Array.isArray(ids) || onDuty(save, 'npc_cenjiu')) return save;
  return { ...save, state: { ...save.state, facts: { ...save.state.facts, npcPresence: ids.filter(id => id !== 'npc_cenjiu') } } };
}

// The NPC remembers hearing the warning. Its truth and the player's remote
// activities do not follow from that conversation.
const exchange = {
  obstacle_rockslide: '你问过落石挡道的事。',
  player_warning: '你来劝我，叫我莫往望气台去。',
} as const;
export function testimony(topic: unknown): string | null {
  return typeof topic === 'string' && Object.hasOwn(exchange, topic) ? exchange[topic as keyof typeof exchange] : null;
}

export const R3_MEMORY_VERSION = 'r3-valley-memory-v1';
const sightPolicy = {
  version:'r3-valley-visibility-v1', participant:['talk.occurred'],
  witness:['move.arrived','combat.resolved'], place:'loc_luhuadu', npc:'npc_cenjiu',
  sight:[360,1050], presence:'working-before-and-after-event', disclosure:['summary'], names:false,
} as const;
const sightHash = ('sha256:'+createHash('sha256').update(canonicalJson(sightPolicy)).digest('hex')) as `sha256:${string}`;
export function r3Policy(mode:MemoryMode, legacy = false) {
  if (!legacy) return {...createP1SaveMemoryPolicy(mode,0,SOCIAL_MEMORY_VERSION),visibilityPolicyVersion:socialVisibility.version,visibilityPolicyHash:socialHash};
  return {...createP1SaveMemoryPolicy(mode,0,R3_MEMORY_VERSION), visibilityPolicyVersion:sightPolicy.version,visibilityPolicyHash:sightHash};
}
export function assertWorldMemory(save:SaveEnvelopeV2|SaveEnvelopeV3) {
  if(save.ruleVersion!==R3_RULE_VERSION)return assertP1SaveMemoryPolicy(save);
  if(save.schemaVersion!==3 || ![R3_MEMORY_VERSION,SOCIAL_MEMORY_VERSION].includes(save.memoryPolicyVersion) || !isDeepStrictEqual(save.memoryPolicy,r3Policy(save.memoryMode,save.memoryPolicyVersion===R3_MEMORY_VERSION)))
    throw Error('R3_MEMORY_POLICY_MISMATCH');
  return save.memoryMode;
}
const sightLines = {arrival:'你曾从外路走到渡边。', clearing:'我见过你在渡口驱散鸦群。'} as const;
export function sightLine(kind:unknown) {
  return typeof kind==='string' && Object.hasOwn(sightLines,kind) ? sightLines[kind as keyof typeof sightLines] : null;
}
export function atFerryInSight(event:DomainEvent,save:SaveEnvelope) {
  const {gameMinute,npcPresence}=save.state.facts;
  if(typeof gameMinute!=='number' || !Array.isArray(npcPresence) || !npcPresence.includes('npc_cenjiu')) return null;
  const kes=event.payload.kecCount;
  if(typeof kes!=='number' || !Number.isSafeInteger(kes) || kes<0) return null;
  const end=gameMinute+15*kes;
  if(!ferrymanActivity(gameMinute) || !ferrymanActivity(end) || gameMinute%1440<360 || end%1440>=1050) return null;
  if(event.type==='move.arrived' && event.payload.to==='loc_luhuadu' && event.payload.from!==event.payload.to) return 'arrival';
  if(save.state.locationId==='loc_luhuadu' && event.type==='combat.resolved' && (event.payload.outcome==='clear' || event.payload.outcome==='clear_wounded')) return 'clearing';
  return null;
}
