#!/usr/bin/env node
/** Independent R06 reachability probe. Real initial state, real rule decisions,
 * event reduction and turn validation; no database/model/browser claim. */
import assert from 'node:assert/strict';
import { randomUUID, createHash } from 'node:crypto';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, isAbsolute, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
const [rootArg, outArg, stopArg='2050']=process.argv.slice(2);
assert.ok(isAbsolute(rootArg??'')&&isAbsolute(outArg??''));
const root=resolve(rootArg), output=resolve(outArg), stop=Number(stopArg);
assert.ok(Number.isSafeInteger(stop)&&stop>2048&&stop<=12000);
const load=p=>import(pathToFileURL(resolve(root,p)).href);
const [domain, contracts, base, candidate, policy, runtimeModule, authority]=await Promise.all([
 'packages/domain/dist/index.js','packages/contracts/dist/index.js','apps/api/dist/services/p1-prologue-plugin.js',
 'apps/api/dist/services/prologue-v12-review-plugin.js','apps/api/dist/services/p1-memory-policy.js',
 'apps/api/dist/services/turn-runtime.js','apps/api/dist/services/authoritative-game.js'].map(load));
const tracked=['packages/domain/src/prologue-v1-rules.ts','packages/domain/src/event-log.ts',
 'packages/contracts/src/prologue.ts','apps/api/src/services/prologue-v12-review-plugin.ts',
 'apps/api/src/services/p1-rule-semantic-functions.ts','apps/api/src/services/p1-memory-policy.ts'];
const fingerprint=()=>Object.fromEntries(tracked.flatMap(p=>[p,p.replace('/src/','/dist/').replace(/\.ts$/,'.js')])
 .map(p=>[p,createHash('sha256').update(readFileSync(resolve(root,p))).digest('hex')]));
const plugin=candidate.createPrologueV12ReviewPlugin(base.default);
const runtime=runtimeModule.prepareTurnRuntime(plugin);
const saveId=randomUUID(),ownerId=randomUUID(),memoryPolicy=policy.createP1SaveMemoryPolicy('continue');
let save=contracts.SaveEnvelopeSchema.parse({schemaVersion:3,saveId,revision:0,
 ruleVersion:runtime.rules.ruleVersion,canonVersion:runtime.rules.canonVersion,
 canonArtifactHash:await authority.computeCanonRuntimeArtifactHash(runtime.rules.canonVersion),
 memoryPolicyVersion:runtime.rules.memoryPolicyVersion,memoryMode:'continue',memoryPolicy,
 branchId:'root',parentBranchId:null,forkRevision:0,createdPolicyVersion:memoryPolicy.policyVersion,sourceMigrationId:null,
 state:runtime.initialState({ownerId,saveId,choices:{}})});
let lastAcceptedEvent;
const bytes=value=>new TextEncoder().encode(JSON.stringify(value)).byteLength;
const report={agent:'/root/r06_adversary',role:'NONIMPLEMENTING_ADVERSARY',node:process.version,
 level:'REAL_RULES_AND_TURN_VALIDATION_FROM_REAL_INITIAL_STATE_NO_DATABASE',
 startedAt:new Date().toISOString(),head:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
 tree:execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:root,encoding:'utf8'}).trim(),
 testSha256:createHash('sha256').update(readFileSync(import.meta.filename)).digest('hex'),
 ruleVersion:save.ruleVersion,sourceBefore:fingerprint(),completedTransitions:0,checkpoints:[],
 limitations:['All transitions use actual rules and reducers; no forged state or no-op replacement reducer.',
 'This probe executes the domain transaction path, not PostgreSQL persistence, HTTP, browser or external model.',
 'Success requires every requested transition to complete; a size-induced domain rejection is not sustained playability.',
 'Any derived minimum next event is diagnostic only, not a mocked rule result or committed database event.']};
const started=performance.now();
try {
 for(let n=1;n<=stop;n++) {
  const intent={saveId,actorId:save.state.playerId,branchId:'root',expectedRevision:save.revision,
   idempotencyKey:randomUUID(),kind:'talk',payload:{npcId:'npc_cenjiu',utterance:'这石头怎么办'}};
  try {
   const result=await domain.prepareTurn({intent,save,decide:runtime.rules.decide.bind(runtime.rules),reduce:runtime.rules.reduce.bind(runtime.rules)});
   if(result.status!=='prepared') {
    report.boundary={turn:n,status:result.status,decision:result.receipt?.decision};
    if(lastAcceptedEvent&&Array.isArray(save.state.facts.npcInteractionLog)) {
     const log=save.state.facts.npcInteractionLog, minute=save.state.facts.gameMinute,
      delta=lastAcceptedEvent.payload.stateDelta.timeChange;
     const payload={npcId:'npc_cenjiu',topicTag:'obstacle_rockslide',outcome:'refuse',kecCount:1,stateDelta:{
      timeChange:delta,locationChange:null,factChanges:[
       {key:'gameMinute',before:{present:true,value:minute},after:{present:true,value:minute+delta}},
       {key:'npcInteractionLog',before:{present:true,value:log},after:{present:true,value:[...log,{npcId:'npc_cenjiu',topicTag:'obstacle_rockslide',outcome:'refuse'}]}}
      ]}};
     const minimumEvent={...lastAcceptedEvent,id:randomUUID(),beforeRevision:save.revision,afterRevision:save.revision+1,payload};
     const parsed=contracts.DomainEventSchema.safeParse(minimumEvent);
     report.capacityDiagnosis={kind:'DERIVED_LOWER_BOUND_USING_MANDATORY_LOG_AND_CLOCK_DELTA',
      actualLastAcceptedPayloadBytes:bytes(lastAcceptedEvent.payload),actualCurrentFactsBytes:bytes(save.state.facts),
      minimumNextPayloadBytes:bytes(payload),minimumNextEventAccepted:parsed.success,
      minimumNextIssues:parsed.success?[]:parsed.error.issues,
      currentLogEntries:log.length,declaredInteractionLogMaximum:2048,declaredEventPayloadMaximumBytes:256000};
    }
    break;
   }
   save=result.save;report.completedTransitions=n;
   assert.equal(save.revision,n);
   assert.equal(save.state.locationId,'loc_luhuadu');
   assert.equal(result.receipt.decision.status,'accepted');
   assert.ok(result.receipt.decision.events.some(e=>e.type==='talk.occurred'));
   lastAcceptedEvent=result.receipt.decision.events.find(e=>e.type==='talk.occurred');
   if(n===1||n%512===0) {
    const point={turn:n,revision:save.revision,interactionLog:save.state.facts.npcInteractionLog.length,
     gameMinute:save.state.facts.gameMinute,elapsedMs:Math.round(performance.now()-started)};
    report.checkpoints.push(point);console.log(JSON.stringify(point));
   }
  }catch(error){report.boundary={turn:n,status:'THROWN_EXCEPTION',name:error.name,message:error.message,issues:error.issues??null};break;}
 }
 report.status=report.completedTransitions===stop?'PASS':report.completedTransitions===0?'SETUP_FAILED':'FAIL';
 report.finalRevision=save.revision;report.finalInteractionLog=save.state.facts.npcInteractionLog.length;
 report.finalStateSha256=createHash('sha256').update(JSON.stringify(save)).digest('hex');
}catch(error){report.status='SETUP_OR_PROBE_FAILED';report.error={name:error.name,message:error.message};}
finally{
 report.elapsedMs=Math.round(performance.now()-started);report.sourceAfter=fingerprint();
 report.sourceStable=JSON.stringify(report.sourceBefore)===JSON.stringify(report.sourceAfter);
 if(!report.sourceStable)report.status='SOURCE_CHANGED';
 report.completedAt=new Date().toISOString();mkdirSync(dirname(output),{recursive:true});
 writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,completed:report.completedTransitions,boundary:report.boundary,sourceStable:report.sourceStable}));
 if(report.status!=='PASS')process.exitCode=1;
}
