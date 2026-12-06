import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { WorldStateSchema, type TurnReceipt, type WorldState, type MemoryMode, type SaveMemoryPolicy } from '@jiuxiao/contracts';
import { RuleResolver, type ActionRuleProvider } from './rule-resolver.js';
import { AUTHOR_RULES_GATE } from './author-rules-gate.js';
import type { ServerTurnRules } from './server-turn.js';
import { NarrativeScheduler, type NarrativeContext, type RoleSlot, type NarrativeRole } from './narrative-scheduler.js';
import { P1_REVIEW_RULE_APPROVAL, type P1ReviewRuleApproval } from './p1-review-rule-approval.js';
import { loadP1NluRuntime, type P1NluRuntime } from './p1-nlu-runtime.js';
import { computeRuleSemanticDigest } from './rule-semantic-fingerprint.js';
import { evaluateP1ReviewSemanticGate } from './p1-review-semantic-gate.js';
import { createP1RuleSemanticDependencies, type P1RuleSemanticInputSources } from './p1-rule-semantic-functions.js';
import { TRANSCENDENCE_R03_ENGINEERING_IDENTITY, type TranscendenceR03EngineeringIdentity } from './transcendence-r03-identity.js';
import { TRANSCENDENCE_R05_ENGINEERING_IDENTITY, type TranscendenceR05EngineeringIdentity } from './transcendence-r05-identity.js';
import { TRANSCENDENCE_R06_ENGINEERING_IDENTITY, type TranscendenceR06EngineeringIdentity } from './transcendence-r06-identity.js';

/** Historical rule metadata and an integrated engineering identity have distinct
 * scopes. Neither is an implicit production or host-preview approval. */
export type TurnPlugin = {
 reviewApproval?: P1ReviewRuleApproval;
 engineeringIdentity?: TranscendenceR03EngineeringIdentity | TranscendenceR05EngineeringIdentity | TranscendenceR06EngineeringIdentity;
 rules?: ServerTurnRules;
 provider?: ActionRuleProvider;
 grantsForEvent: ServerTurnRules['grantsForEvent'];
 policyForNpc: ServerTurnRules['policyForNpc'];
 initialState: (input: {ownerId:string;saveId:string;choices:Readonly<Record<string,unknown>>}) => WorldState;
 narrativeFallback?: (receipt: TurnReceipt, context: NarrativeContext) => string;
 resolveFreeText?: P1NluRuntime['resolveFreeText'];
 actionSuggestions?: P1NluRuntime['actionSuggestions'];
 createMemoryPolicy?: (mode: MemoryMode) => SaveMemoryPolicy;
};
export function prepareTurnRuntime(plugin: TurnPlugin, slots:Partial<Record<NarrativeRole,RoleSlot>>={},budget=32768) {
 if (!plugin || typeof plugin.grantsForEvent!=='function' || typeof plugin.policyForNpc!=='function' || typeof plugin.initialState!=='function' || (plugin.narrativeFallback!==undefined&&typeof plugin.narrativeFallback!=='function') || (!!plugin.rules === !!plugin.provider)) throw new Error('INVALID_TURN_PLUGIN');
 const baseRules:ServerTurnRules=plugin.rules ?? new RuleResolver(plugin.provider!,plugin.grantsForEvent,plugin.policyForNpc);
 if(typeof baseRules.decide!=='function'||typeof baseRules.reduce!=='function'||typeof baseRules.ruleVersion!=='string'||typeof baseRules.canonVersion!=='string'||typeof baseRules.memoryPolicyVersion!=='string')throw new Error('INVALID_TURN_PLUGIN_RULES');
 const rules:ServerTurnRules=plugin.resolveFreeText?{
  ruleVersion:baseRules.ruleVersion,
  canonVersion:baseRules.canonVersion,
  memoryPolicyVersion:baseRules.memoryPolicyVersion,
  grantsForEvent:baseRules.grantsForEvent,
  ...(baseRules.supersessionsForEvent ? {supersessionsForEvent:baseRules.supersessionsForEvent.bind(baseRules)} : {}),
  ...(baseRules.narrativeMemorySemantics ? {narrativeMemorySemantics:baseRules.narrativeMemorySemantics} : {}),
  ...(baseRules.assertMemoryPolicy ? {assertMemoryPolicy:baseRules.assertMemoryPolicy.bind(baseRules)} : {}),
  policyForNpc:baseRules.policyForNpc.bind(baseRules),
  decide(intent,save){return intent.kind==='free_text'
   ?plugin.resolveFreeText!(intent,save,baseRules.decide.bind(baseRules))
   :baseRules.decide(intent,save);},
  reduce:baseRules.reduce.bind(baseRules),
 }:baseRules;
 const scheduler=new NarrativeScheduler(slots,budget,trace=>console.info(JSON.stringify({event:'narrative_job',...trace})));
 return {rules,narrator:scheduler.narrator(),narrativeFallback:plugin.narrativeFallback,
  ...(plugin.actionSuggestions?{actionSuggestions:plugin.actionSuggestions}:{}),
  ...(plugin.createMemoryPolicy?{createMemoryPolicy:plugin.createMemoryPolicy}:{}),
  initialState:(input:Parameters<TurnPlugin['initialState']>[0])=>WorldStateSchema.parse(plugin.initialState(structuredClone(input)))};
}
export async function loadTurnPlugin(path:string|undefined,load:(url:string)=>Promise<unknown>=url=>import(url)):Promise<TurnPlugin|undefined>{
 if (!path) return undefined;
 // A request, URL, model output or environment-provided JavaScript string is never evaluated.
 if (!isAbsolute(path) || /[\r\n\0]/.test(path) || !/\.(mjs|js)$/.test(path)) throw new Error('TURN_PLUGIN_LOCAL_PATH_REQUIRED');
 const reviewPluginPath=resolve(fileURLToPath(new URL('./p1-prologue-plugin.js',import.meta.url)));
  if(resolve(path)===reviewPluginPath){
  // This exact candidate can only be loaded outside production. Production
  // continues to use the independent Canon/deployment gate below.
  if(process.env.NODE_ENV==='production')return undefined;
  const implementationFingerprint=readEngineeringImplementationFingerprint();
  const module=await load(pathToFileURL(path).href);
  if(!module||typeof module!=='object'||!('default' in module))throw new Error('INVALID_TURN_PLUGIN');
  const candidate=module as {
   default:TurnPlugin;
   P1_RULE_SEMANTIC_INPUTS?:P1RuleSemanticInputSources;
  };
  const plugin=candidate.default;
  if(!candidate.P1_RULE_SEMANTIC_INPUTS)throw new Error('P1_REVIEW_RULE_SEMANTIC_INPUTS_MISSING');
  const semanticDependencies=createP1RuleSemanticDependencies({...candidate.P1_RULE_SEMANTIC_INPUTS,implementationFingerprint});
  const actualSemanticDigest=computeRuleSemanticDigest(semanticDependencies);
  const byteDiagnostics=await readReviewBytePinDiagnostics();
  const identity=TRANSCENDENCE_R06_ENGINEERING_IDENTITY;
  const gate=evaluateP1ReviewSemanticGate(identity.semanticSha256,actualSemanticDigest,byteDiagnostics);
  if(gate.status==='semantic_mismatch')throw new Error(gate.error);
  // The frozen base still identifies its historical rules. It cannot supply a
  // new engineering approval, and its old semantic pin is not used above.
  if(plugin.engineeringIdentity!==undefined)throw new Error('R06_BASE_IDENTITY_UNEXPECTED');
  if(!matchesHistoricalP1ReviewPlugin(plugin))throw new Error('P1_REVIEW_RULE_APPROVAL_MISMATCH');
  console.info(JSON.stringify({event:'transcendence_engineering_candidate_loaded',
   scope:identity.scope,kind:identity.kind,authority:identity.authority,
   sourceSha256:implementationFingerprint,semanticSha256:actualSemanticDigest,
   historicalRuleScope:P1_REVIEW_RULE_APPROVAL.scope,
   bundlePinMatches:byteDiagnostics.bundleMatches,pluginSourcePinMatches:byteDiagnostics.pluginSourceMatches,
  }));
  const {reviewApproval:_historicalApproval,...basePlugin}=plugin;
  const reviewedPlugin:TurnPlugin={...basePlugin,engineeringIdentity:identity,...await loadP1NluRuntime()};
  prepareTurnRuntime(reviewedPlugin);
  return reviewedPlugin;
 }
 // A configured file is not evidence that production rules were approved.
 // Keep the normal runtime closed until its independent author gate is signed.
 const gate=AUTHOR_RULES_GATE;
 if(gate.status==='BLOCKED_BY_OWNER'||!gate.ActionRulesVersion||!gate.CombatRulesVersion)return undefined;
 const module=await load(pathToFileURL(path).href);
 if (!module || typeof module!=='object' || !('default' in module)) throw new Error('INVALID_TURN_PLUGIN');
 const plugin=(module as {default:TurnPlugin}).default;
 if(!plugin.provider||plugin.provider.version.ActionRulesVersion!==gate.ActionRulesVersion||plugin.provider.version.CombatRulesVersion!==gate.CombatRulesVersion)throw new Error('AUTHOR_RULES_VERSION_MISMATCH');
 prepareTurnRuntime(plugin);
 return plugin;
}

function readEngineeringImplementationFingerprint():string{
 const digestScript=resolve(fileURLToPath(new URL('../../../../scripts/transcendence-r06-source-digest.mjs',import.meta.url)));
 const result=spawnSync(process.execPath,[digestScript],{encoding:'utf8',windowsHide:true});
 if(result.status!==0)throw new Error('P1_REVIEW_RULE_SEMANTIC_SOURCE_UNAVAILABLE');
 try{
  const actual=(JSON.parse(result.stdout) as {sha256?:unknown}).sha256;
  if(typeof actual==='string'&&/^sha256:[0-9a-f]{64}$/.test(actual)){
   if(actual!==TRANSCENDENCE_R06_ENGINEERING_IDENTITY.sourceSha256)throw new Error(`R06_SOURCE_MISMATCH expected=${TRANSCENDENCE_R06_ENGINEERING_IDENTITY.sourceSha256} actual=${actual}`);
   return actual;
  }
 }catch(error){
  if(error instanceof Error&&error.message.startsWith('R06_SOURCE_MISMATCH'))throw error;
 }
 throw new Error('P1_REVIEW_RULE_SEMANTIC_SOURCE_INVALID');
}

/** Exact candidate data, not an arbitrary nonempty scope or a caller's new pin. */
export function matchesTranscendenceR03Identity(value: unknown): value is TranscendenceR03EngineeringIdentity {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const expected=TRANSCENDENCE_R03_ENGINEERING_IDENTITY;
 const row=value as Record<string,unknown>;
 return Object.keys(row).length===Object.keys(expected).length
  &&Object.entries(expected).every(([key,entry])=>row[key]===entry);
}

/** Retained historical R05 metadata, never approval of the current R06 source. */
export function matchesTranscendenceR05Identity(value: unknown): value is TranscendenceR05EngineeringIdentity {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const expected=TRANSCENDENCE_R05_ENGINEERING_IDENTITY;
 const row=value as Record<string,unknown>;
 return Object.keys(row).length===Object.keys(expected).length
  &&Object.entries(expected).every(([key,entry])=>row[key]===entry);
}

/** Only the exact R06 tuple identifies this non-production implementation. */
export function matchesTranscendenceR06Identity(value: unknown): value is TranscendenceR06EngineeringIdentity {
 if(!value||typeof value!=='object'||Array.isArray(value))return false;
 const expected=TRANSCENDENCE_R06_ENGINEERING_IDENTITY;
 const row=value as Record<string,unknown>;
 return Object.keys(row).length===Object.keys(expected).length
  &&Object.entries(expected).every(([key,entry])=>row[key]===entry);
}

async function readReviewBytePinDiagnostics():Promise<{bundleMatches:boolean|null;pluginSourceMatches:boolean|null}>{
 let bundleMatches:boolean|null=null;
 const digestScript=resolve(fileURLToPath(new URL('../../../../scripts/p1-rule-candidate-digest.mjs',import.meta.url)));
 const result=spawnSync(process.execPath,[digestScript],{encoding:'utf8',windowsHide:true});
 if(result.status===0){
  try{
   const actual=(JSON.parse(result.stdout) as {sha256?:unknown}).sha256;
   if(typeof actual==='string')bundleMatches=`sha256:${actual}`===P1_REVIEW_RULE_APPROVAL.bundleSha256;
  }catch{}
 }
 let pluginSourceMatches:boolean|null=null;
 try{
  const source=await readFile(new URL('../../src/services/p1-prologue-plugin.ts',import.meta.url),'utf8');
  const normalized=source.replace(/\r\n/g,'\n');
  const actual=`sha256:${createHash('sha256').update(normalized,'utf8').digest('hex')}`;
  pluginSourceMatches=actual===P1_REVIEW_RULE_APPROVAL.pluginSourceSha256;
 }catch{}
 return {bundleMatches,pluginSourceMatches};
}

export function matchesHistoricalP1ReviewPlugin(plugin:TurnPlugin):boolean{
 const approval=plugin?.reviewApproval;
 return !!plugin?.rules&&approval?.scope===P1_REVIEW_RULE_APPROVAL.scope
  &&approval.semanticSha256===P1_REVIEW_RULE_APPROVAL.semanticSha256
  &&approval.ruleVersion===P1_REVIEW_RULE_APPROVAL.ruleVersion
  &&approval.canonVersion===P1_REVIEW_RULE_APPROVAL.canonVersion
  &&approval.actionRulesVersion===P1_REVIEW_RULE_APPROVAL.actionRulesVersion
  &&approval.combatRulesVersion===P1_REVIEW_RULE_APPROVAL.combatRulesVersion
  &&approval.memoryPolicyVersion===P1_REVIEW_RULE_APPROVAL.memoryPolicyVersion
  &&plugin.rules.ruleVersion===P1_REVIEW_RULE_APPROVAL.ruleVersion
  &&plugin.rules.canonVersion===P1_REVIEW_RULE_APPROVAL.canonVersion
  &&plugin.rules.memoryPolicyVersion===P1_REVIEW_RULE_APPROVAL.memoryPolicyVersion;
}
