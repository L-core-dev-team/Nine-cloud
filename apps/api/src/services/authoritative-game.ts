import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { MemoryModeSchema, PlayerActionSuggestionSchema, SaveEnvelopeSchema, type PlayerActionSuggestion, type SaveEnvelope, type TurnReceipt } from '@jiuxiao/contracts';
import { canonicalJson } from '@jiuxiao/domain';
import type { prepareTurnRuntime } from './turn-runtime.js';
import {approvedPlayerActions} from './approved-player-actions.js';
import { playerScene } from './player-world-view.js';
import { createP1SaveMemoryPolicy } from './p1-memory-policy.js';
import { PROLOGUE_V1_CONTENT_PACK } from '@jiuxiao/content/p1-review-candidate';
import { validateCanonRuntime } from '@jiuxiao/content/worldbook';
import { PROLOGUE_V11_CANON_VERSION, PROLOGUE_V11_RULE_VERSION } from '@jiuxiao/content/prologue-v11';
import { PROLOGUE_V12_RULE_VERSION } from '@jiuxiao/content/prologue-v12';
import { PROLOGUE_V13_RULE_VERSION } from '@jiuxiao/content/prologue-v13';
import { P1_REVIEW_RULE_APPROVAL } from './p1-review-rule-approval.js';
import { isCharacterProfile, type CharacterProfile } from '../../../../packages/contracts/dist/character-profile.js';
import type { GameReadOptions, GameReadSnapshot, StoryReader } from './game-read-snapshot.js';
import { playerExperience } from './player-experience.js';
export type GameRepository={
 readSnapshotForOwner?(owner:string,id:string,options?:GameReadOptions):Promise<GameReadSnapshot|null>;
 latestReceiptForOwner?(owner:string,id:string):Promise<TurnReceipt|null>;
 getForOwner(owner:string,id:string):Promise<SaveEnvelope|null>;
 getProfileForOwner?(owner:string,id:string):Promise<CharacterProfile|null>;
 createForOwner(owner:string,save:SaveEnvelope,profile?:CharacterProfile):Promise<boolean>;
};

/** Hashes the exact source artifact bytes used to identify this save's Canon input. */
type GameRuntime = ReturnType<typeof prepareTurnRuntime>;
const v11Artifact = new URL('../../../../packages/content/src/canon-runtime-v1.1-candidate.json', import.meta.url);
let v11ArtifactHash: `sha256:${string}` | undefined;

function reviewCanonArtifactHash(): `sha256:${string}` {
 return v11ArtifactHash ??= `sha256:${createHash('sha256').update(readFileSync(v11Artifact)).digest('hex')}`;
}

export async function computeCanonRuntimeArtifactHash(canonVersion?:string): Promise<`sha256:${string}`> {
 if(canonVersion===PROLOGUE_V11_CANON_VERSION)return reviewCanonArtifactHash();
 const bytes = await readFile(new URL('../../../../packages/content/src/canon-runtime.json', import.meta.url));
 return `sha256:${createHash('sha256').update(bytes).digest('hex')}`;
}

export function selectGameRuntime(save:SaveEnvelope, preferred?:GameRuntime, compatibility:readonly GameRuntime[]=[]):GameRuntime|undefined {
 return [preferred,...compatibility].find(runtime=>{
  if(!runtime)return false;
  const rules=runtime.rules;
  if(rules.ruleVersion!==save.ruleVersion || rules.canonVersion!==save.canonVersion ||
     rules.memoryPolicyVersion!==save.memoryPolicyVersion)return false;
  if(!usesReviewCanon(rules.ruleVersion))return true;
  return save.schemaVersion===3 && save.canonArtifactHash===reviewCanonArtifactHash();
 });
}

/** Render an immutable receipt with its own rules, including old saves in a new host. */
export function selectReceiptRuntime(receipt:TurnReceipt, preferred?:GameRuntime, compatibility:readonly GameRuntime[]=[]):GameRuntime|undefined {
 const version='rulesVersion' in receipt ? receipt.rulesVersion
  : receipt.decision.status==='accepted' ? receipt.decision.events[0]?.ruleVersion : undefined;
 if(!version || (receipt.decision.status==='accepted' && receipt.decision.events.some(event=>event.ruleVersion!==version)))return undefined;
 const matching=[preferred,...compatibility].filter((runtime):runtime is GameRuntime=>!!runtime&&runtime.rules.ruleVersion===version);
 return matching.length===1 ? matching[0] : undefined;
}

function usesReviewCanon(ruleVersion:string):boolean {
 return ruleVersion===PROLOGUE_V11_RULE_VERSION || ruleVersion===PROLOGUE_V12_RULE_VERSION || ruleVersion===PROLOGUE_V13_RULE_VERSION;
}

export class AuthoritativeGameService {
 constructor(private readonly repository:GameRepository,private readonly runtime?:GameRuntime,private readonly compatibility:readonly GameRuntime[]=[]){}

 private async readSnapshot(ownerId:string,saveId:string):Promise<GameReadSnapshot|null> {
  if(this.repository.readSnapshotForOwner)return this.repository.readSnapshotForOwner(ownerId,saveId);
  // In-memory/legacy ports stay compatible. The public experience endpoint never
  // advertises atomic reads through this weaker, multi-call fallback.
  const stored=await this.repository.getForOwner(ownerId,saveId);
  if(!stored)return null;
  const latestReceipt=await this.repository.latestReceiptForOwner?.(ownerId,saveId)??null;
  const characterProfile=await this.repository.getProfileForOwner?.(ownerId,saveId)??null;
  return {save:stored,latestReceipt,characterProfile};
 }
 private readResult(snapshot:GameReadSnapshot|null) {
  if(!snapshot||snapshot.save.state.facts.archiveKind==='local-untrusted-v1')return {status:'not_found'} as const;
  const {save:stored,latestReceipt,characterProfile}=snapshot;
  const save=SaveEnvelopeSchema.parse(stored);
  if(latestReceipt && latestReceipt.resultingRevision>save.revision)throw new Error('GAME_CHANGED_DURING_READ');
  const useOpening = (save.ruleVersion===P1_REVIEW_RULE_APPROVAL.ruleVersion && save.canonVersion===P1_REVIEW_RULE_APPROVAL.canonVersion) ||
   (usesReviewCanon(save.ruleVersion) && !!selectGameRuntime(save,this.runtime,this.compatibility));
  const opening = useOpening
   ? (PROLOGUE_V1_CONTENT_PACK.entries.find(entry=>entry.id==='text_prologue_opening')?.content as Readonly<Record<string,unknown>>|undefined)?.paragraphs : undefined;
  return {status:'ready',save,...(characterProfile ? {characterProfile} : {}),latestReceipt,scene:playerScene(save.state),opening:Array.isArray(opening)?opening.filter((line):line is string=>typeof line==='string'):[]} as const;
 }
 async read(ownerId:string,saveId:string){
  return this.readResult(await this.readSnapshot(ownerId,saveId));
 }
 async readExperience(ownerId:string,saveId:string,story:StoryReader,before?:number) {
  if(!this.repository.readSnapshotForOwner||!story.readInSnapshot)return {status:'snapshot_unavailable'} as const;
  const snapshot=await this.repository.readSnapshotForOwner(ownerId,saveId,{
   storyReader:story.readInSnapshot.bind(story),...(before===undefined?{}:{before}),
  });
  const result=this.readResult(snapshot);
  if(result.status==='not_found'||!snapshot)return {status:'not_found'} as const;
  const actions=this.actionsForSave(result.save);
  if(actions.status==='rules_not_ready')return actions;
  return {status:'ready',experience:playerExperience(snapshot,actions.actions,result.opening)} as const;
 }
 async readStorySnapshot(ownerId:string,saveId:string,story:StoryReader,before?:number) {
  if(!this.repository.readSnapshotForOwner||!story.readInSnapshot)return {status:'snapshot_unavailable'} as const;
  const snapshot=await this.repository.readSnapshotForOwner(ownerId,saveId,{
   storyReader:story.readInSnapshot.bind(story),...(before===undefined?{}:{before}),
  });
  const result=this.readResult(snapshot);
  if(result.status==='not_found'||!snapshot)return {status:'not_found'} as const;
  if(!snapshot.story)throw Error('STORY_SNAPSHOT_REQUIRED');
  return {status:'ready',save:result.save,story:snapshot.story} as const;
 }
 async readReceiptSnapshot(ownerId:string,saveId:string,key:string) {
  if(!this.repository.readSnapshotForOwner)return {status:'snapshot_unavailable'} as const;
  const snapshot=await this.repository.readSnapshotForOwner(ownerId,saveId,{receiptKey:key});
  const result=this.readResult(snapshot);
  if(result.status==='not_found'||!snapshot)return {status:'not_found'} as const;
  return {status:'ready',save:result.save,receipt:snapshot.receipt??null} as const;
 }
 async readCandidateCanon(ownerId: string, saveId: string) {
  if (process.env.NODE_ENV === 'production') return null;
  const stored = await this.repository.getForOwner(ownerId, saveId);
  if (!stored || stored.state.facts.archiveKind === 'local-untrusted-v1') return null;
  const save = SaveEnvelopeSchema.parse(stored);
  if (save.schemaVersion !== 3 || !usesReviewCanon(save.ruleVersion) ||
      !selectGameRuntime(save, this.runtime, this.compatibility)) return null;
  const bytes = await readFile(v11Artifact);
  const actual = 'sha256:' + createHash('sha256').update(bytes).digest('hex');
  if (actual !== save.canonArtifactHash) throw new Error('CANON_ARTIFACT_MISMATCH');
  return { ...validateCanonRuntime(JSON.parse(bytes.toString('utf8'))), artifactHash: actual };
 }

 private actionsForSave(save:SaveEnvelope) {
  const selected=selectGameRuntime(save,this.runtime,this.compatibility);
  if(!selected?.actionSuggestions)return {status:'rules_not_ready'} as const;
  const additions=approvedPlayerActions(save);
  const supplied=selected.actionSuggestions(save);
  const actions=new Map<string,PlayerActionSuggestion>();
  for(const source of [...additions,...supplied.filter(action=>action.kind!=='talk'||!additions.some(item=>item.kind==='talk'))]) {
   const action=PlayerActionSuggestionSchema.parse(source);
   const prior=actions.get(action.id);
   if(prior&&canonicalJson(prior)!==canonicalJson(action))throw Error('CONFLICTING_ACTION_SUGGESTION');
   actions.set(action.id,action);
  }
  return {status:'ready',revision:save.revision,actions:[...actions.values()]} as const;
 }
 async actionSuggestions(ownerId:string,saveId:string){
  if(!this.runtime&&!this.compatibility.length)return {status:'rules_not_ready'} as const;
  const stored=await this.repository.getForOwner(ownerId,saveId);
  if(!stored)return {status:'not_found'} as const;
  const save=SaveEnvelopeSchema.parse(stored);
  if(save.state.facts.archiveKind==='local-untrusted-v1')return {status:'not_found'} as const;
  return this.actionsForSave(save);
 }
 async create(ownerId:string,key:string,choices:Record<string,unknown>){
  if(!this.runtime)return {status:'rules_not_ready'} as const;
  const { characterProfile, ...ruleChoices } = choices;
  if (characterProfile !== undefined && !isCharacterProfile(characterProfile)) return {status:'invalid_character_profile'} as const;
  if (characterProfile && !this.repository.getProfileForOwner) throw new Error('PROFILE_STORAGE_UNAVAILABLE');
  const modeInput=choices.memoryMode??'continue';
  const memoryMode=MemoryModeSchema.safeParse(modeInput);
  if(!memoryMode.success)return {status:'invalid_memory_mode'} as const;
  const hash=createHash('sha256').update(canonicalJson(choices)).digest('hex');
  const saveId='game-'+createHash('sha256').update(`${ownerId}\0${key}`).digest('hex');
  const existing=await this.repository.getForOwner(ownerId,saveId);
  const replay = async (save: SaveEnvelope | null) => {
    if (!save || save.state.facts.creationRequestHash !== hash) return {status:'conflict'} as const;
    const persisted = await this.repository.getProfileForOwner?.(ownerId,saveId);
    return {status:'created',save,...(persisted ? {characterProfile:persisted} : {}),duplicate:true} as const;
  };
  if(existing)return replay(existing);
  const canonArtifactHash=await computeCanonRuntimeArtifactHash(this.runtime.rules.canonVersion);
  const state=this.runtime.initialState({ownerId,saveId,choices:ruleChoices});
  if(state.facts.archiveKind==='local-untrusted-v1')throw new Error('INVALID_AUTHORITATIVE_INITIAL_STATE');
  const memoryPolicy=this.runtime.createMemoryPolicy?.(memoryMode.data)
    ??createP1SaveMemoryPolicy(memoryMode.data,0,this.runtime.rules.memoryPolicyVersion);
  const save=SaveEnvelopeSchema.parse({schemaVersion:3,saveId,revision:0,ruleVersion:this.runtime.rules.ruleVersion,canonVersion:this.runtime.rules.canonVersion,canonArtifactHash,memoryPolicyVersion:this.runtime.rules.memoryPolicyVersion,memoryMode:memoryMode.data,memoryPolicy,branchId:'root',parentBranchId:null,forkRevision:0,createdPolicyVersion:memoryPolicy.policyVersion,sourceMigrationId:null,state:{...state,facts:{...state.facts,creationRequestHash:hash}}});
  if(await this.repository.createForOwner(ownerId,save,characterProfile))return {status:'created',save,...(characterProfile ? {characterProfile} : {}),duplicate:false} as const;
  const winner=await this.repository.getForOwner(ownerId,saveId);
  return replay(winner);
 }
}
