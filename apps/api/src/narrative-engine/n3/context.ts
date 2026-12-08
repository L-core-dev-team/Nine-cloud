import { FactBundleSchema, type FactBundle } from '../../../../../packages/contracts/dist/narrative-omega.js';
import { PROLOGUE_V1_CONTENT_PACK } from '@jiuxiao/content/p1-review-candidate';
import { hashData } from './settlement.js';
import type { SceneBrief } from './types.js';

const ferryWorker = PROLOGUE_V1_CONTENT_PACK.entries.find(row=>row.id==='npc_cenjiu');
const wageSource = ferryWorker && 'identity' in ferryWorker.content &&
  ferryWorker.content.identity==='芦花渡摆渡人，工钱按趟算，一天一趟。'
  ? {kind:'content' as const,entryId:ferryWorker.id,artifactHash:hashData(ferryWorker),fieldPath:'content.identity'} : null;

// This registry is populated only by reviewed content changes. No published model output enters it automatically.
export interface EditorialAnchor {
  actorId:string;ruleVersion:string;artifactHash:string;fieldPath:'content.identity';
  sourceHash:string;start:number;end:number;reviewRef:string;
}
const reviewedAnchors:readonly EditorialAnchor[]=[];
export function approvedVoiceAnchors(facts:readonly FactBundle[],ruleVersion:string,registry=reviewedAnchors) {
  const spans:{text:string;sourceRef:string;reviewRef:string}[]=[];
  let remaining=160;
  for (const anchor of registry) {
    if (anchor.ruleVersion!==ruleVersion || !anchor.reviewRef.trim() || !Number.isSafeInteger(anchor.start) ||
        !Number.isSafeInteger(anchor.end) || anchor.start<0 || anchor.end<=anchor.start || anchor.end-anchor.start>remaining) continue;
    const eligible=facts.some(f=>f.subjectIds.includes(anchor.actorId) && f.source.some(ref=>ref.kind==='content' &&
      ref.entryId===anchor.actorId && ref.fieldPath===anchor.fieldPath && ref.artifactHash===anchor.artifactHash));
    if (!eligible) continue;
    const entry=PROLOGUE_V1_CONTENT_PACK.entries.find(row=>row.id===anchor.actorId);
    if (!entry || hashData(entry)!==anchor.artifactHash || !('identity' in entry.content) ||
        typeof entry.content.identity!=='string') continue;
    const chars=Array.from(entry.content.identity);
    if (anchor.end>chars.length) continue;
    const text=chars.slice(anchor.start,anchor.end).join('');
    if (!text.trim() || hashData(text)!==anchor.sourceHash) continue;
    spans.push({text,sourceRef:anchor.artifactHash,reviewRef:anchor.reviewRef});
    remaining-=anchor.end-anchor.start;
  }
  return spans;
}

// Development clock vocabulary. A phase describes game time only, without a light or weather assertion.
const ferryMorning={start:5*60,end:9*60,label:'晨间'} as const;
export function gameClock(minute: number) {
  if (!Number.isSafeInteger(minute) || minute < 0) throw Error('INVALID_GAME_MINUTE');
  const dayMinute = minute % 1440;
  const localTime = [Math.floor(dayMinute / 60), dayMinute % 60].map(n => String(n).padStart(2,'0')).join(':');
  return {gameMinute:minute,localTime,...(dayMinute>=ferryMorning.start && dayMinute<ferryMorning.end ? {phase:ferryMorning.label} : {})};
}

export function compileFactBundles(brief: Pick<SceneBrief,'facts'|'binding'|'characters'|'setting'>): FactBundle[] {
  const {binding,facts} = brief;
  const current = {frame:'current' as const,eventMinute:facts.gameMinute,learnedMinute:facts.gameMinute,
    validFrom:facts.gameMinute,validUntil:null,dependsOn:[]};
  const eventSource = (eventId:string) => ({kind:'event' as const,eventId,receiptDigest:binding.receiptId,afterRevision:binding.afterRevision});
  const rows:FactBundle[] = facts.settlementTrace.filter(r => r.materiality !== 'silent' || facts.resources.some(resource => resource.settlementId === r.settlementId)).map(r => ({
    ...current,id:r.settlementId,subjectIds:[r.actorId ?? brief.setting.placeId,...r.targetIds],predicate:'action.result',
    qualifiers:[{kind:'place',placeId:brief.setting.placeId},...(r.outcome==='refused'?[{kind:'negation' as const,predicate:'request.accepted'}]:[])],
    value:{description:r.authorizedDescription,outcome:r.outcome,volition:r.volition},source:[eventSource(r.eventRef)],
  }));
  const currentEvent = facts.settlementTrace[0];
  if (currentEvent) rows.push({...current,id:'world.clock',subjectIds:[brief.setting.placeId],predicate:'world.clock',
    value:gameClock(facts.gameMinute),source:[eventSource(currentEvent.eventRef)]});
  for (const resource of facts.resources) {
    const settlement = facts.settlementTrace.find(r => r.settlementId === resource.settlementId);
    if (!settlement) throw Error('MISSING_RESOURCE_EVENT');
    rows.push({...current,id:resource.settlementId+':'+resource.resourceId,subjectIds:[resource.holderId],
      predicate:'resource.change',qualifiers:[{kind:'applies_to',subjectId:resource.holderId},{kind:'unit',text:resource.unit},
        {kind:'quantity',minimum:resource.delta,maximum:resource.delta}],value:{holderId:resource.holderId,resourceId:resource.resourceId,unit:resource.unit,
        before:resource.before,after:resource.after,delta:resource.delta},source:[eventSource(settlement.eventRef)],
      dependsOn:[settlement.settlementId]});
  }
  for (const person of brief.characters) {
    if (person.actorId !== 'npc_cenjiu') continue;
    if (!wageSource) throw Error('UNREGISTERED_COMPENSATION_TERMS');
    rows.push({...current,id:'cenjiu.compensation',subjectIds:[person.actorId],predicate:'work.compensation',
      qualifiers:[{kind:'frequency',count:1,per:'game_day'},{kind:'condition',text:'工钱按趟算'}],
      value:{unit:'trip',dailyTrips:1,condition:'按趟算'},source:[wageSource]});
  }
  return rows.map(row => FactBundleSchema.parse(row));
}

export function meaningClosure(rows: readonly FactBundle[], required: readonly string[]) {
  const byId = new Map(rows.map(row => [row.id,row]));
  if (byId.size !== rows.length) throw Error('DUPLICATE_FACT_ID');
  const ordered = new Map<string,FactBundle>();
  const path = new Set<string>();
  function visit(id:string) {
    if (ordered.has(id)) return;
    const row = byId.get(id);
    if (!row || path.has(id)) throw Error('INCOMPLETE_FACT_CLOSURE');
    path.add(id);
    row.dependsOn.forEach(visit);
    path.delete(id);
    ordered.set(id,row);
  }
  required.forEach(visit);
  return [...ordered.values()];
}

export function compileAuthorView(brief:SceneBrief) {
  const bundles = brief.factBundles;
  if (!bundles) throw Error('OMEGA_FACTS_UNAVAILABLE');
  const selected = meaningClosure(bundles,bundles.map(row=>row.id));
  const clock = gameClock(brief.setting.gameMinute);
  const grants=brief.knowledge.filter(view=>view.visibility==='shared' && view.summary);
  const obligations=brief.obligations.filter(row=>row.state==='OPEN' && (!row.placeId || row.placeId===brief.setting.placeId));
  const required={requiredFacts:selected.map(row=>row.id),grants:grants.map(view=>view.factId),
    obligations:obligations.map(row=>row.sourceRef),speechEvents:[...new Set((brief.speechEvidence??[]).flatMap(s=>
      s.source.kind==='event'?[s.source.eventId]:[]))]};
  const mandatory = {
    当前行动:brief.playerExpression??brief.actionSummary,当轮变化:selected.filter(row=>row.predicate==='action.result').map(row=>row.value),
    时间:clock.phase ? clock.localTime+'（'+clock.phase+'）' : clock.localTime,地点:brief.setting.placeLabel,当场所见:brief.visibleRuleEvent?.text,
    在场人物:brief.characters.map(row=>({姓名:row.name,身份:row.stableCharacterRefs,此刻的关切:row.currentGoalRefs})),
    规则变化:selected.filter(row=>row.predicate==='resource.change').map(row=>row.value),
    人物可用见闻:grants.map(view=>({
      人物:view.holderId,框架:view.usageFrame??view.mode,内容:view.summary,获知修订:view.knownAtRevision,来源事件:view.sourceRef,后续可见修订:view.supersededAtRevision,
    })),
    待履行:obligations.map(row=>row.label),
    本回合当面听到:(brief.speechEvidence??[]).filter(s=>s.kind==='committed').map(s=>({人物:s.speakerId,原话:s.text,框架:s.epistemicFrame})),
    可以采用的人物说法:(brief.speechEvidence??[]).filter(s=>s.kind==='eligible').map(s=>({人物:s.speakerId,可选说法:s.text})),
  };
  const optional:{kind:'K1'|'K3'|'expression'|'edited'|'cue';sourceRef:string;value:unknown}[]=[];
  for (const ep of brief.continuity) {
    if (ep.kind==='K1') optional.push({kind:'K1',sourceRef:ep.sourceRef,value:{玩家先前经历:ep.text,当时:gameClock(ep.gameMinute).localTime,游戏分钟:ep.gameMinute}});
    else if (ep.authorizedEcho) optional.push({kind:'K3',sourceRef:ep.sourceRef,value:{往日表达:ep.authorizedEcho.quote,说话人:ep.authorizedEcho.actor}});
  }
  if (brief.expression) optional.push({kind:'expression',sourceRef:brief.expression.publicationHash,value:{上回合发表的表达:brief.expression.text,用途:'仅延续笔调或意象'}});
  if (!brief.expression) for (const anchor of brief.voiceAnchors??[]) {
    optional.push({kind:'edited',sourceRef:anchor.sourceRef,value:{经内容编辑确认的表达材料:anchor.text}});
  }
  if (brief.direction?.craftCue) optional.push({kind:'cue',sourceRef:brief.binding.receiptId,value:{可取写法:brief.direction.craftCue}});
  return {mandatory,optional,required};
}

export function firstUnreadParagraph(text:string,readCodepoints:number,budget=160) {
  let end=0;
  for (const part of text.split(/((?:\r?\n){2,})/u)) {
    const length=Array.from(part).length;
    const start=end;
    end+=length;
    if (start>=readCodepoints && part.trim() && length<=budget) return part;
  }
  return undefined;
}
