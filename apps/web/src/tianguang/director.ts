import type { SceneSpec } from '@jiuxiao/scene';
import type { TurnReceipt } from '@jiuxiao/contracts';

export type Camera = SceneSpec['cameraFamilies'][number]['id'];
export type Mode = 'you' | 'du' | 'tan' | 'dou' | 'guan';
export type KnownFact = { id: string; label: string; excerpts: string[] };
export type View = { spec: SceneSpec; place: string; npcs: {id:string;label:string}[]; facts: KnownFact[]; speakers?: {id:string;label:string}[]; r3?: boolean; activity?: string | null };
export type Citation = {factId:string;quoteSpan?:{narrationId:string;start:number;end:number}|undefined};

export function sceneEnabled() {
  if (!import.meta.env.JIUXIAO_R2_CANDIDATE) return false;
  const query = new URLSearchParams(location.search).get('scene.tianguang');
  if (query === '0' || query === '1') return query === '1';
  try {
    const saved = localStorage.getItem('scene.tianguang');
    if (saved !== null) return saved === 'on' || saved === '1';
  } catch { /* Preferences may be unavailable in a private browsing context. */ }
  return import.meta.env.VITE_JX_TIANGUANG === '1';
}

function record(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}
function named(value: unknown): value is {id:string;label:string} {
  return record(value) && typeof value.id === 'string' && typeof value.label === 'string';
}

export function readView(body: Record<string,unknown>, revision: number, branch: string, placeId: string): View | null {
  const s = body.sceneSpec;
  if (body.revision !== revision || body.branchId !== branch || !named(body.place) || body.place.id !== placeId ||
    !record(s) || s.schemaVersion !== 0 || !record(s.stand) || s.stand.revision !== revision || s.stand.branchId !== branch ||
    s.stand.placeId !== placeId || !Number.isSafeInteger(s.stand.gameMinute) || !record(s.time) || typeof s.time.clock !== 'string' ||
    !record(s.light) || !record(s.fallback) || typeof s.fallback.altText !== 'string' || !Array.isArray(s.anchors) ||
    !s.anchors.every(a => record(a) && typeof a.label === 'string' && (a.kind === 'ambient' || (a.kind === 'fact' && typeof a.factId === 'string' && typeof a.objectId === 'string'))) ||
    !Array.isArray(s.visibleObjects) || !s.visibleObjects.every(named) || !Array.isArray(s.cameraFamilies) ||
    !s.cameraFamilies.length || !s.cameraFamilies.every(c=>record(c) && ['wide','approach','interaction','detail'].includes(String(c.id))) ||
    !Array.isArray(body.knownFacts) || !Array.isArray(body.presentNpcs)) return null;
  const excerpts = record(body.factExcerpts) ? body.factExcerpts : {};
  const facts = body.knownFacts.filter(named).map(f => {
    const parts = excerpts[f.id];
    return {...f, excerpts: Array.isArray(parts) ? parts.filter((s):s is string=>typeof s==='string' && s.length>1) : []};
  });
  const r3 = import.meta.env.VITE_JX_R3_WORLD === '1' && body.r3World === true;
  const npcs = body.presentNpcs.filter(named);
  const speakers = r3 && Array.isArray(body.talkableNpcs)
    ? npcs.filter(npc => (body.talkableNpcs as unknown[]).some(value => value === npc.id || (named(value) && value.id === npc.id)))
    : npcs.filter(npc => npc.id === 'npc_cenjiu');
  return {r3, speakers, activity:r3 && typeof body.activity === 'string' ? body.activity : null, spec:s as unknown as SceneSpec, place:body.place.label, npcs, facts};
}

export function direct(receipt: TurnReceipt | null, hasCompany:boolean): {mode:Mode;camera:Camera;duration:number} {
  const still = {mode:'you',camera:'approach',duration:0} as const;
  if (receipt?.decision.status !== 'accepted') return still;
  const event = receipt.decision.events[0];
  if (!event || event.payload.blockedReason === 'too_dark' || event.type === 'move.blocked') return still;
  switch(event.type) {
    case 'combat.resolved': return {mode:'dou', camera:'interaction',duration:750};
    case 'talk.occurred': return hasCompany ? {mode:'tan', camera:'interaction', duration:500} : still;
    case 'observe.result': return {mode:'you', camera:event.payload.method==='study'?'detail':'wide', duration:1000};
    case 'move.arrived':
    case 'move.bypassed': return {mode:'you',camera:'approach',duration:1200};
    default: return still;
  }
}

export type QuotedPart = {text:string; citation?:Citation};
export function quoteParts(text: string, id: string, facts: KnownFact[], offset=0): QuotedPart[] {
  const matches = facts.flatMap(f => f.excerpts.flatMap(phrase => {
    const start=text.indexOf(phrase);
    return start<0?[]:[{factId:f.id,start,end:start+phrase.length}];
  })).sort((a,b)=>a.start-b.start || b.end-a.end);
  const parts: QuotedPart[]=[]; let last=0, count=0;
  for (const match of matches) {
    if (match.start<last || count===2) continue;
    if (last<match.start) parts.push({text:text.slice(last,match.start)});
    parts.push({text:text.slice(match.start,match.end), citation:{factId:match.factId,quoteSpan:{
      narrationId:id,start:offset+match.start,end:offset+match.end,
    }}});
    count++; last=match.end;
  }
  if (last<text.length) parts.push({text:text.slice(last)});
  return parts;
}
