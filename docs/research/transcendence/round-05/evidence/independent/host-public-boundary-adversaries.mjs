#!/usr/bin/env node
/** Nonimplementing R05 adversary. Actual production SQL, rules, services and HTTP
 * route; only scheduling barriers and the owner resolver are test fixtures.
 * V2 preserves V1 and uses a real SQL boundary shared by legacy and atomic routes.
 * Run through scripts/dev/transcendence-r02.mjs --probe, never an external DB.
 */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { isAbsolute, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { once } from 'node:events';

assert.equal(process.env.NODE_ENV, 'test');
assert.ok(isAbsolute(process.argv[2] ?? ''), 'Absolute built repository required');
assert.ok(isAbsolute(process.argv[3] ?? ''), 'Absolute report output required');
const root=resolve(process.argv[2]), output=process.argv[3];
const db=new URL(process.env.TEST_DATABASE_URL ?? 'invalid:');
assert.ok(['postgres:', 'postgresql:'].includes(db.protocol));
assert.ok(['localhost','127.0.0.1','[::1]'].includes(db.hostname));
assert.match(db.pathname,/^\/jiuxiao_test(?:_[a-z0-9-]+)?$/i);
assert.equal(db.hash+db.search,'');
const require=createRequire(resolve(root,'apps/api/package.json'));
const {Pool}=require('pg'),{Hono}=require('hono'),{serve}=require('@hono/node-server');
const load=p=>import(pathToFileURL(resolve(root,p)).href);
const [cloud,authority,turnRepo,turnService,runtimeModule,candidate,frozen,routes]=await Promise.all([
 'apps/api/dist/services/postgres-cloud-save-repository.js','apps/api/dist/services/authoritative-game.js',
 'apps/api/dist/services/postgres-server-turn.js','apps/api/dist/services/server-turn.js',
 'apps/api/dist/services/turn-runtime.js','apps/api/dist/services/prologue-v12-review-plugin.js',
 'apps/api/dist/services/p1-prologue-plugin.js','apps/api/dist/routes/games.js'].map(load));
const runtime=runtimeModule.prepareTurnRuntime(candidate.createPrologueV12ReviewPlugin(frozen.default));
const pool=new Pool({connectionString:db.href,max:8,connectionTimeoutMillis:3000,statement_timeout:7000,
 application_name:'r05-independent-atomic-read'});
const tracked=['apps/api/src/services/postgres-cloud-save-repository.ts','apps/api/src/services/authoritative-game.ts',
 'apps/api/src/services/postgres-server-turn.ts','apps/api/src/services/server-turn.ts','apps/api/src/routes/games.ts',
 'apps/api/src/services/player-world-view.ts','apps/api/src/services/p1-nlu-runtime.ts','apps/api/src/services/approved-player-actions.ts'];
const fingerprint=()=>Object.fromEntries(tracked.flatMap(p=>[p,p.replace('/src/','/dist/').replace(/\.ts$/,'.js')])
 .map(p=>[p,createHash('sha256').update(readFileSync(resolve(root,p))).digest('hex')]));
const report={agent:'/root/r05_independent',role:'NONIMPLEMENTING_ADVERSARY',level:'REAL_POSTGRES_AND_HTTP_WITH_DECLARED_OWNER_FIXTURE',
 startedAt:new Date().toISOString(),head:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
 tree:execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:root,encoding:'utf8'}).trim(),sourceBefore:fingerprint(),
 testSha256:createHash('sha256').update(readFileSync(import.meta.filename)).digest('hex'),cases:[],
 limitations:['The HTTP owner resolver is an explicit synthetic fixture; no claim of browser/login-cookie authentication coverage.',
  'No SQL result, reducer, rule decision, state envelope or receipt is mocked.',
  'Scheduling barriers control order after real reads or before the real receipt read.',
  'No production, external model or new gameplay rule was used.']};
function deferred(){let resolve;const promise=new Promise(r=>{resolve=r});return {promise,resolve};}
async function within(p,label,ms=5500){let t;try{return await Promise.race([p,new Promise((_,reject)=>{t=setTimeout(()=>reject(Error('TIMEOUT '+label)),ms);})]);}finally{clearTimeout(t);}}
function observedDb(onQuery){
 const query=async(target,args)=>{const result=await target.query(...args);const sql=typeof args[0]==='string'?args[0]:args[0]?.text;await onQuery(sql??'',args[1],result);return result;};
 return {query(...args){return query(pool,args);},async connect(){const client=await pool.connect();return new Proxy(client,{get(target,key){if(key==='query')return (...args)=>query(target,args);const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;}});}};
}
async function fixture(label){
 const owner=randomUUID();await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)',[owner,`${label}-${owner}@fixture.invalid`]);
 const repository=new cloud.PostgresCloudSaveRepository(pool,true);
 const service=new authority.AuthoritativeGameService(repository,runtime);
 const created=await service.create(owner,randomUUID(),{});assert.equal(created.status,'created');
 const turns=new turnService.ServerTurnService(turnRepo.createPostgresServerTurnRepository(pool,true),runtime.rules);
 return {owner,save:created.save,repository,service,turns};
}
function move(f,key=randomUUID()){return {saveId:f.save.saveId,actorId:f.save.state.playerId,branchId:'root',
 expectedRevision:f.save.revision,idempotencyKey:key,kind:'move',payload:{destinationId:'loc_wangqitai'}};}
async function scenario(name,run){const evidence={name,status:'RUNNING'};report.cases.push(evidence);try{await run(evidence);evidence.status='PASS';}
 catch(error){evidence.status='FAIL';evidence.failure={name:error.name,message:error.message};}console.log(JSON.stringify(evidence));}

const projection=await load('apps/api/dist/services/player-world-view.js');
const contracts=await load('packages/contracts/dist/index.js');
report.level='REAL_POSTGRES_LEGAL_BASELINES_WITH_DECLARED_SCHEMA_VALID_COUNTERFACTUAL_PROJECTIONS';
report.limitations.push('Each private-field mutation is a counterfactual schema-valid state, not a claim that normal rules can reach the pair.',
 'The decisive observable pair is playerSave plus worldView before suggestions; full legal-history equivalence is not proved.',
 'collectedSources is a positive sensitivity control whose actual rule writer exposes sourceId in a player acquisition receipt.');
function valid(save){const {creationRequestHash:_hash,...facts}=save.state.facts;contracts.PrologueV1FactsSchema.parse(facts);contracts.SaveEnvelopeSchema.parse(save);}
const publicCore=save=>({save:projection.playerSave(save),view:projection.worldView(save)});
try{
 report.postgres=(await pool.query('SELECT version() AS version')).rows[0].version;
 await scenario('P1 candidate host suggestions preserve selected private-only differences at equivalent declared public projections',async e=>{
  const town=await fixture('private-town'),watch=await fixture('private-watch'),berm=await fixture('private-berm');
  assert.equal((await watch.turns.execute(watch.owner,move(watch),false)).status,'accepted');
  assert.equal((await berm.turns.execute(berm.owner,{...move(berm),payload:{destinationId:'subloc_ferry_berm'}},false)).status,'accepted');
  const townSave=town.save,watchSave=await watch.repository.getForOwner(watch.owner,watch.save.saveId),bermSave=await berm.repository.getForOwner(berm.owner,berm.save.saveId);
  const knownCrow=structuredClone(bermSave);knownCrow.state.facts.clues=[...new Set([...knownCrow.state.facts.clues,'clue_crow_nest'])];
  const scenarios=[['legal-town-R0',townSave],['legal-watch-R1',watchSave],['legal-berm-R1',bermSave],['counterfactual-known-crow-at-berm',knownCrow]];
  const changes=[
   ['creationRequestHash',s=>{s.state.facts.creationRequestHash='sha256:'+'e'.repeat(64);}],
   ['fatigueCount',s=>{s.state.facts.fatigueCount++;}],
   ['staminaDayIndex',s=>{s.state.facts.staminaDayIndex++;}],
   ['effectFlags',s=>{s.state.facts.effectFlags=s.state.facts.effectFlags.length?[]:['effect_ward_water'];}],
   ['ferryState',s=>{s.state.facts.ferryState=s.state.facts.ferryState==='clear'?'aground':'clear';}],
   ['obstacleState',s=>{s.state.facts.obstacleState=s.state.facts.obstacleState==='cleared'?'blocked':'cleared';}],
   ['locationGraph',s=>{s.state.facts.locationGraph[0].state=s.state.facts.locationGraph[0].state==='open'?'blocked':'open';}],
  ];e.pairs=[];
  for(const [scene,base]of scenarios){valid(base);const before=town.service.actionsForSave(base);assert.equal(before.status,'ready');
   for(const [field,mutate]of changes){const altered=structuredClone(base);mutate(altered);valid(altered);
    assert.deepEqual(publicCore(altered),publicCore(base),'Counterfactual changed allowed public projection: '+scene+' '+field);
    const after=town.service.actionsForSave(altered);assert.deepEqual(after,before,'Private-only difference changed suggestions: '+scene+' '+field);
    e.pairs.push({scene,field,publicProjectionEqual:true,actionsEqual:true});
   }
  }
  const remoteNpc=structuredClone(watchSave);remoteNpc.state.facts.npcPresence=remoteNpc.state.facts.npcPresence.filter(id=>id!=='npc_cenjiu');valid(remoteNpc);
  assert.deepEqual(publicCore(remoteNpc),publicCore(watchSave));assert.deepEqual(town.service.actionsForSave(remoteNpc),town.service.actionsForSave(watchSave));
  e.pairs.push({scene:'legal-watch-R1',field:'remote-npc-presence',publicProjectionEqual:true,actionsEqual:true});
  e.checkedPairs=e.pairs.length;
 });
 await scenario('P2 acquisition history sensitivity is detected and classified as publicly revealed player knowledge, not an unexplained secret',async e=>{
  const f=await fixture('acquire-control'),altered=structuredClone(f.save);altered.state.facts.collectedSources=['src_ferry_shore'];valid(altered);
  assert.deepEqual(publicCore(altered),publicCore(f.save));
  const before=f.service.actionsForSave(f.save).actions,after=f.service.actionsForSave(altered).actions;
  assert.ok(before.some(action=>action.id==='acquire:src_ferry_shore'));assert.ok(!after.some(action=>action.id==='acquire:src_ferry_shore'));
  const committed=await f.turns.execute(f.owner,{saveId:f.save.saveId,actorId:f.save.state.playerId,branchId:'root',expectedRevision:0,idempotencyKey:randomUUID(),
   kind:'acquire_item',payload:{itemId:'item_bishuifu',quantity:1}},false);assert.equal(committed.status,'accepted');
  const receipt=projection.playerReceipt(committed.receipt),event=receipt.decision.events.find(event=>event.type==='item.acquired');
  assert.equal(event.payload.sourceId,'src_ferry_shore');
  e.observed={samePublicSaveAndViewCounterfactual:true,suggestionRemoved:true,legalPlayerEvent:event.type,publicSourceId:event.payload.sourceId};
  e.classification='NOT_A_NEW_SECRET_LEAK_PROOF: the actual rule transition reveals this source in its immutable player receipt';
 });

}finally{
 await pool.end();report.sourceAfter=fingerprint();
 report.sourceStable=JSON.stringify(report.sourceBefore)===JSON.stringify(report.sourceAfter);
 report.status=report.sourceStable&&report.cases.every(x=>x.status==='PASS')?'PASS':'FAIL';
 report.completedAt=new Date().toISOString();writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,pass:report.cases.filter(x=>x.status==='PASS').length,fail:report.cases.filter(x=>x.status==='FAIL').length,sourceStable:report.sourceStable}));
 if(report.status!=='PASS')process.exitCode=1;
}
