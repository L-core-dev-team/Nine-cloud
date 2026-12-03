import { PlayerExperienceSchema, type PlayerExperience } from '@jiuxiao/contracts';
import type { TianguangFrame } from './tianguang/renderer';

export type GenesisOpportunity={id:string;actionId:string;kind:string;title:string;text:string};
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
    !Array.isArray(genesis.memories)||genesis.memories.length>12||genesis.nextBefore!==core.story.nextBefore)return invalid();
  const seen=new Set<string>();
  for(const row of genesis.opportunities){
    if(!object(row)||typeof row.id!=='string'||seen.has(row.id)||typeof row.title!=='string'||row.title.length>2_000)return invalid();
    const action=core.actions.find(action=>action.id===row.actionId);
    if(!action||row.text!==action.text||row.kind!==action.kind)return invalid();
    seen.add(row.id);
  }
  const memories=new Set<string>();
  for(const row of genesis.memories){
    if(!object(row)||typeof row.id!=='string'||memories.has(row.id)||typeof row.title!=='string'||row.title.length>2_000||
      (row.textPreview!==null&&(typeof row.textPreview!=='string'||Array.from(row.textPreview).length>80))||typeof row.textTruncated!=='boolean')return invalid();
    if(!core.story.items.some(item=>item.receipt.idempotencyKey===row.turnId&&item.receipt.resultingRevision===row.revision))return invalid();
    memories.add(row.id);
  }
  if(!object(visual)||typeof visual.eligible!=='boolean'||typeof visual.reason!=='string'||visual.reason.length>200)return invalid();
  if(visual.eligible){
    const spec=core.view.sceneSpec, frame=visual.frame;
    if(!spec||!object(frame)||typeof visual.token!=='string'||visual.token.length>8_000||!Array.isArray(visual.layers)||visual.layers.length>1||
      spec.stand.placeId!=='loc_wangqitai'||frame.placeId!==spec.stand.placeId||frame.camera!=='detail'||frame.cleared!==spec.clearance||
      frame.gameMinute!==spec.stand.gameMinute||frame.sublocationId!==spec.stand.sublocationId||
      !object(frame.sun)||!spec.light.sun||frame.sun.altitudeDeg!==spec.light.sun.altitudeDeg||frame.sun.azimuthDeg!==spec.light.sun.azimuthDeg||
      visual.plate!==`/tianguang/loc_wangqitai${spec.clearance?'-cleared':''}/detail`)return invalid();
    for(const layer of visual.layers){
      if(!object(layer)||spec.clearance||layer.src!=='/tianguang/loc_wangqitai/detail.flock.webp'||layer.kind!=='flock'||
        typeof layer.alt!=='string'||layer.alt.length>200||layer.brightness!==1)return invalid();
    }
  }
  return {...core,integrations:{genesis:genesis as unknown as GenesisProjection,visual:visual as unknown as VisualPlan}};
}

/** Revision is a world boundary, not a narrative cache key. Equal revisions
 * remain admissible for late publication; an older response cannot rewind it.
 * Invalidating an ownership epoch retires every request issued in that epoch. */
export function createExperienceCursor(){
  let epoch=0, highest=-1, identity='';
  return {
    begin(){return epoch;},
    invalidate(){epoch++;highest=-1;identity='';},
    accept(ticket:number,value:PlayerExperience){
      if(ticket!==epoch)return false;
      const nextIdentity=JSON.stringify(value.identity);
      if(identity&&identity!==nextIdentity)throw Error('EXPERIENCE_SCOPE_CHANGED');
      if(value.revision<highest)return false;
      identity=nextIdentity;highest=value.revision;return true;
    },
  };
}
