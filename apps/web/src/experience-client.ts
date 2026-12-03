import { PlayerExperienceSchema, type PlayerExperience } from '@jiuxiao/contracts';
import type { TianguangFrame } from './tianguang/renderer';

export type GenesisOpportunity={id:string;actionId:string;kind:string;title:string;text:string;intent?:PlayerExperience['actions'][number]['intent']};
export type GenesisMemory={id:string;revision:number;turnId:string;title:string;textPreview:string|null;textTruncated:boolean;textSource:string|null};
export type GenesisProjection={schemaVersion:1;providerVersion:string;identity:PlayerExperience['identity'];sourceRevision:number;
  opportunities:GenesisOpportunity[];memories:GenesisMemory[];nextBefore:number|null};
export type VisualPlan={schemaVersion:1;providerVersion:string;identity:PlayerExperience['identity'];sourceRevision:number;
  eligible:boolean;reason:string;token?:string;frame?:TianguangFrame;plate?:string;
  layers?:{src:string;kind:string;alt:string;brightness:number}[];caption?:string};
export type Experience=PlayerExperience&{integrations?:{genesis:GenesisProjection;visual:VisualPlan}};
const object=(value:unknown):value is Record<string,unknown>=>!!value&&typeof value==='object'&&!Array.isArray(value);
const keys=['saveId','branchId','ruleVersion','canonVersion','canonArtifactHash'] as const;
const invalid=()=>{throw Error('INVALID_EXPERIENCE_RESPONSE');};
function canonical(value:unknown):string|undefined {
  if(Array.isArray(value))return JSON.stringify(value.map(entry=>canonical(entry)));
  if(object(value))return JSON.stringify(Object.keys(value).sort().map(key=>[key,canonical(value[key])]));
  return JSON.stringify(value);
}

/** Validate the closed core and the actual cross-repository presentation scope.
 * Provider proposals can select only an action already present in this core. */
export function readExperience(value:unknown,saveId:string):Experience {
  if(!object(value))return invalid();
  const {integrations,...raw}=value;
  const core=PlayerExperienceSchema.parse(raw);
  if(core.identity.saveId!==saveId)return invalid();
  if(integrations===undefined)return core;
  if(!object(integrations)||Object.keys(integrations).some(key=>!['genesis','visual'].includes(key)))return invalid();
  const genesis=integrations.genesis, visual=integrations.visual;
  for(const [row,version] of [[genesis,'genesis-public-opportunities-r05-v1'],[visual,'yingjie-public-visual-r05-v1']] as const){
    if(!object(row)||row.schemaVersion!==1||row.providerVersion!==version||row.sourceRevision!==core.revision||
      !object(row.identity)||!keys.every(key=>(row.identity as Record<string,unknown>)[key]===core.identity[key]))return invalid();
  }
  if(!object(genesis)||!Array.isArray(genesis.opportunities)||genesis.opportunities.length>128||
    !Array.isArray(genesis.memories)||genesis.memories.length>12||genesis.nextBefore!==core.story.nextBefore||
    genesis.actorId!==core.game.save.state.playerId)return invalid();
  const seen=new Set<string>();
  for(const row of genesis.opportunities){
    if(!object(row)||typeof row.id!=='string'||seen.has(row.id)||typeof row.title!=='string'||row.title.length>2_000)return invalid();
    const action=core.actions.find(action=>action.id===row.actionId);
    if(!action||row.text!==action.text||row.kind!==action.kind||row.id!=='genesis:'+action.id||
      row.title!==Array.from(action.label).slice(0,80).join('')||row.optional!==true||row.promisesOutcome!==false||
      canonical(row.intent)!==canonical(action.intent))return invalid();
    seen.add(row.id);
  }
  const memories=new Set<string>();
  for(const row of genesis.memories){
    if(!object(row)||typeof row.id!=='string'||memories.has(row.id)||typeof row.title!=='string'||row.title.length>2_000||
      (row.textPreview!==null&&(typeof row.textPreview!=='string'||Array.from(row.textPreview).length>80))||typeof row.textTruncated!=='boolean')return invalid();
    const item=core.story.items.find(item=>item.receipt.idempotencyKey===row.turnId&&item.receipt.resultingRevision===row.revision);
    if(!item||item.receipt.decision.status!=='accepted'||row.id!==`memory:${saveId}:${row.turnId}`||
      row.textPreview!==(item.text===null?null:Array.from(item.text).slice(0,80).join(''))||
      row.textTruncated!==(item.text!==null&&Array.from(item.text).length>80)||row.textSource!==item.source)return invalid();
    const source=row.source, events=item.receipt.decision.events;
    if(!object(source)||source.kind!=='committed-public-receipt'||!object(source.identity)||
      !keys.every(key=>(source.identity as Record<string,unknown>)[key]===core.identity[key])||
      source.turnId!==row.turnId||source.revision!==row.revision||source.omittedEventCount!==Math.max(0,events.length-8)||
      canonical(source.events)!==canonical(events.slice(0,8).map(event=>({eventId:event.id,type:event.type,occurredAt:event.occurredAt}))))return invalid();
    memories.add(row.id);
  }
  if(!object(visual)||typeof visual.eligible!=='boolean'||typeof visual.reason!=='string'||visual.reason.length>200)return invalid();
  if(visual.eligible){
    if(core.identity.ruleVersion!=='prologue-v1.2-transcendence-r02-candidate'||
      core.identity.canonVersion!=='prologue-canon-v1.1-candidate'||
      core.identity.canonArtifactHash!=='sha256:04ace8867f5c52e70529a6c0f9a6eaaf647e8ab33dbcc095bd7c83e1f0b88395')return invalid();
    const spec=core.view.sceneSpec, frame=visual.frame;
    const facts=new Set(core.view.currentFacts.map(fact=>fact.id));
    const completed=core.view.quest.some(quest=>quest.id==='quest_first_clearance'&&quest.status==='completed');
    const blocked=facts.has('clue_rockslide')&&spec?.visibleObjects.some(item=>item.id==='obstacle_rockslide')&&
      spec?.anchors.some(anchor=>anchor.kind==='fact'&&anchor.factId==='clue_rockslide'&&anchor.objectId==='obstacle_rockslide');
    if(!spec||core.view.obstacleCleared!==completed||spec.clearance!==completed||
      (spec.clearance?(facts.has('clue_rockslide')||facts.has('clue_ferry_stuck')):!blocked))return invalid();
    if(!spec||!object(frame)||typeof visual.token!=='string'||visual.token.length>8_000||!Array.isArray(visual.layers)||visual.layers.length>1||
      spec.stand.placeId!=='loc_wangqitai'||frame.placeId!==spec.stand.placeId||frame.camera!=='detail'||frame.cleared!==spec.clearance||
      frame.gameMinute!==spec.stand.gameMinute||frame.sublocationId!==spec.stand.sublocationId||
      !object(frame.sun)||!spec.light.sun||frame.sun.altitudeDeg!==spec.light.sun.altitudeDeg||frame.sun.azimuthDeg!==spec.light.sun.azimuthDeg||
      visual.plate!==`/tianguang/loc_wangqitai${spec.clearance?'-cleared':''}/detail`||
      visual.layers.length!==(spec.clearance?0:1))return invalid();
    for(const layer of visual.layers){
      if(!object(layer)||spec.clearance||layer.src!=='/tianguang/loc_wangqitai/detail.flock.webp'||layer.kind!=='flock'||
        typeof layer.alt!=='string'||layer.alt.length>200||layer.brightness!==1)return invalid();
    }
  }
  // A provider's token is not an authorization signature or a trusted React
  // cache key. Derive the media lifecycle key from the validated public plan.
  const normalizedVisual={...visual,token:canonical({identity:core.identity,revision:core.revision,
    eligible:visual.eligible,frame:visual.frame,plate:visual.plate,layers:visual.layers})};
  return {...core,integrations:{genesis:genesis as unknown as GenesisProjection,visual:normalizedVisual as unknown as VisualPlan}};
}

/** Revision is a world boundary, not a narrative cache key. Equal revisions
 * remain admissible for late publication; an older response cannot rewind it.
 * Invalidating an ownership epoch retires every request issued in that epoch. */
export function createExperienceCursor(){
  let epoch=0, highest=-1, identity='';
  return {
    begin(){return epoch;},
    invalidate(){epoch++;highest=-1;identity='';},
    confirmRevision(revision:number){
      if(!Number.isSafeInteger(revision)||revision<0)throw Error('INVALID_CONFIRMED_REVISION');
      highest=Math.max(highest,revision);
    },
    minimumRevision(){return highest;},
    accept(ticket:number,value:PlayerExperience){
      if(ticket!==epoch)return false;
      const nextIdentity=JSON.stringify(value.identity);
      if(identity&&identity!==nextIdentity)throw Error('EXPERIENCE_SCOPE_CHANGED');
      if(value.revision<highest)return false;
      identity=nextIdentity;highest=value.revision;return true;
    },
  };
}
