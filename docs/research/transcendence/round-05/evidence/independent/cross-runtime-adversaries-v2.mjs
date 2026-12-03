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
 'apps/api/src/services/player-experience.ts','apps/api/src/services/story-archive.ts'];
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

assert.ok(isAbsolute(process.argv[4]??''),'Absolute Genesis runtime module required');
const genesisPath=process.argv[4],genesis=await import(pathToFileURL(genesisPath).href);
const {StoryArchive}=await load('apps/api/dist/services/story-archive.js');
const {mountServerTurnRoutes}=await load('apps/api/dist/routes/turns.js');
report.provider={path:genesisPath,sha256:createHash('sha256').update(readFileSync(genesisPath)).digest('hex')};
report.limitations.push('Secret-extension and malformed-frame cases are explicit wire fixtures, not a universal information-flow proof.',
 'Account closure is set directly on this probe-owned fixture account; the account lifecycle UI is not exercised.');
async function withFixture(label,run){
 const f=await fixture(label),archive=new StoryArchive(pool),repository=turnRepo.createPostgresServerTurnRepository(pool,true),app=new Hono();
 mountServerTurnRoutes(app,{service:f.turns,auth:{resolveOwnerId:async request=>request.headers.get('x-independent-fixture-owner')}});
 routes.mountGames(app,f.service,{resolveOwnerId:async request=>request.headers.get('x-independent-fixture-owner')},f.turns,undefined,archive,
  (owner,id,key)=>repository.getReceiptForOwner(owner,id,key),frame=>({genesis:genesis.projectExperience(frame)}));
 const server=serve({fetch:app.fetch,hostname:'127.0.0.1',port:0});if(!server.listening)await once(server,'listening');
 const origin='http://127.0.0.1:'+server.address().port;
 const request=async(path,body,owner=f.owner,expected)=>{
  const headers={};if(owner!==null)headers['x-independent-fixture-owner']=owner;if(expected!==undefined)headers['x-jiuxiao-account']=expected;
  if(body!==undefined)headers['Content-Type']='application/json';
  const response=await fetch(origin+path,{method:body===undefined?'GET':'POST',headers,...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(6500)});
  return {status:response.status,body:await response.json(),cacheControl:response.headers.get('cache-control')};
 };
 f.path='/api/games/'+f.save.saveId;f.request=request;f.archive=archive;f.receipt=key=>repository.getReceiptForOwner(f.owner,f.save.saveId,key);
 f.frame=async()=>{const result=await request(f.path+'/experience');assert.equal(result.status,200,JSON.stringify(result.body));return result.body;};
 f.activate=(frame,id,key=randomUUID())=>genesis.prepareActivation(genesis.projectExperience(frame),id,key);
 f.post=activation=>{assert.equal(typeof activation.route,'string');return request(activation.route,activation.request);};
 f.database=async()=>{const save=await pool.query('SELECT revision FROM game_saves WHERE id=$1 AND owner_id=$2',[f.save.saveId,f.owner]);
  const requests=await pool.query('SELECT count(*)::int AS n FROM turn_requests WHERE save_id=$1',[f.save.saveId]);return {revision:save.rows[0].revision,receipts:requests.rows[0].n};};
 try{return await run(f);}finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
}
try{
 report.postgres=(await pool.query('SELECT version() AS version')).rows[0].version;
 await scenario('X1 an opportunity selected at R0 cannot silently execute after another request reaches R1',async e=>withFixture('stale-click',async f=>{
  const frame=await f.frame(),stale=f.activate(frame,'genesis:move:loc_wangqitai');
  const other=f.activate(frame,'genesis:move:loc_wangqitai');
  const committed=await f.post(other);assert.equal(committed.status,200);assert.equal(committed.body.status,'accepted');
  assert.equal(committed.body.receipt.resultingRevision,1);
  const rejected=await f.post(stale);e.observed={httpStatus:rejected.status,...rejected.body};
  assert.equal(rejected.status,409);assert.equal(rejected.body.code,'REVISION_CONFLICT');assert.equal(rejected.body.currentRevision,1);
  e.database=await f.database();assert.deepEqual(e.database,{revision:1,receipts:1});
  assert.equal(stale.request.expectedRevision,0);assert.equal(await f.receipt(stale.request.idempotencyKey),null);
 }));
 await scenario('X2 lost-response retry recovers its original receipt after R2; reusing its key for new text conflicts',async e=>withFixture('retry-scope',async f=>{
  const firstActivation=f.activate(await f.frame(),'genesis:move:loc_wangqitai');
  const first=await f.post(firstActivation);assert.equal(first.status,200);assert.equal(first.body.status,'accepted');
  const nextActivation=f.activate(await f.frame(),'genesis:observe:obstacle_rockslide:scan');
  const second=await f.post(nextActivation);assert.equal(second.status,200);assert.equal(second.body.status,'accepted');assert.equal(second.body.receipt.resultingRevision,2);
  const retry=await f.post(firstActivation);assert.equal(retry.status,200);assert.equal(retry.body.duplicate,true);
  assert.deepEqual(retry.body.receipt,first.body.receipt);
  const recovered=genesis.matchReceipt(firstActivation,retry.body.receipt);assert.equal(recovered.status,'confirmed');assert.equal(recovered.resultingRevision,1);
  const conflict=await f.request(f.path+'/turns',{...firstActivation.request,text:nextActivation.request.text});
  assert.equal(conflict.status,409);assert.equal(conflict.body.code,'IDEMPOTENCY_CONFLICT');
  e.observed={retryHttpStatus:retry.status,duplicate:retry.body.duplicate,recoveredRevision:recovered.resultingRevision,conflictHttpStatus:conflict.status,conflictCode:conflict.body.code};
  e.database=await f.database();assert.deepEqual(e.database,{revision:2,receipts:2});
  const recovery=await f.request(f.path+'/receipts/'+firstActivation.request.idempotencyKey);
  assert.equal(recovery.status,200);assert.equal(recovery.body.revision,2);assert.equal(recovery.body.receipt.resultingRevision,1);
  assert.deepEqual(genesis.matchReceipt(firstActivation,recovery.body.receipt),recovered);
 }));
 await scenario('X3 deterministic text arriving at the same world revision updates readable history without replacing receipt identity',async e=>withFixture('late-story',async f=>{
  const activation=f.activate(await f.frame(),'genesis:move:loc_wangqitai'),first=await f.post(activation);assert.equal(first.body.status,'accepted');
  const before=await f.frame(),oldItem=before.story.items.find(item=>item.receipt.idempotencyKey===activation.request.idempotencyKey);
  assert.equal(before.revision,1);assert.equal(oldItem.text,null);
  const raw=await f.receipt(activation.request.idempotencyKey);
  const text=runtime.narrativeFallback(raw,{npcMemories:[]});assert.ok(typeof text==='string'&&text.length>0);
  assert.equal(await f.archive.retain(raw,'deterministic',()=>text),text);
  const after=await f.frame(),newItem=after.story.items.find(item=>item.receipt.idempotencyKey===activation.request.idempotencyKey);
  assert.equal(after.revision,1);assert.deepEqual(newItem.receipt,oldItem.receipt);assert.equal(newItem.text,text);assert.equal(newItem.source,'deterministic');
  const priorProjection=genesis.projectExperience(before),nextProjection=genesis.projectExperience(after);
  assert.deepEqual(nextProjection.memories.map(item=>item.id),priorProjection.memories.map(item=>item.id));
  e.observed={beforeRevision:before.revision,afterRevision:after.revision,beforeText:oldItem.text,afterText:text,receiptUnchanged:true,memoryIdsUnchanged:true};
  e.database=await f.database();assert.deepEqual(e.database,{revision:1,receipts:1});
 }));
 await scenario('X4 foreign scope, mixed revision and poisoned receipt frames are rejected while unknown secret extensions cannot change proposals',async e=>withFixture('frame-attacks',async f=>{
  const first=await f.post(f.activate(await f.frame(),'genesis:move:loc_wangqitai'));assert.equal(first.body.status,'accepted');
  const frame=await f.frame(),expected=genesis.projectExperience(frame);e.rejected=[];
  const attacks=[
   ['view-revision',x=>x.view.revision++],
   ['view-save',x=>x.view.saveId='game-'+'f'.repeat(64)],
   ['view-rule',x=>x.view.ruleVersion+='-wrong'],
   ['scene-place',x=>x.view.sceneSpec.stand.placeId='loc_foreign'],
   ['receipt-save',x=>x.story.items[0].receipt.saveId='game-'+'f'.repeat(64)],
   ['receipt-key',x=>x.story.items[0].receipt.idempotencyKey='not-a-key'],
   ['event-revision',x=>x.story.items[0].receipt.decision.events[0].afterRevision++],
   ['event-rule',x=>x.story.items[0].receipt.decision.events[0].ruleVersion+='-wrong'],
   ['duplicate-action-id',x=>x.actions.push({...x.actions[0],text:'unrelated action'})],
  ];
  for(const [name,mutate]of attacks){const poisoned=structuredClone(frame);mutate(poisoned);assert.throws(()=>genesis.projectExperience(poisoned),{name:'GenesisContractError'});e.rejected.push(name);}
  const a=structuredClone(frame),b=structuredClone(frame);
  a.hiddenWorld={secretEligible:true,rngSeed:11};b.hiddenWorld={secretEligible:false,rngSeed:719};
  a.story.items[0].receipt.rng={seed:'SECRET_A'};b.story.items[0].receipt.rng={seed:'SECRET_B'};
  a.actions[0].secretRank=900;b.actions[0].secretRank=-900;
  assert.deepEqual(genesis.projectExperience(a),expected);assert.deepEqual(genesis.projectExperience(b),expected);
  assert.ok(!JSON.stringify(expected).includes('SECRET_'));e.publicInputClosure='equal outputs for declared unknown-field fixtures';
  const selected=genesis.prepareActivation(expected,expected.opportunities[0].id,randomUUID());assert.ok(Object.isFrozen(selected.request));
 }));
 await scenario('X5 authenticated owner/save boundaries and account closure block experience and recovery reads',async e=>withFixture('owner-guards',async f=>{
  const activation=f.activate(await f.frame(),'genesis:move:loc_wangqitai'),committed=await f.post(activation);assert.equal(committed.body.status,'accepted');
  const stranger=randomUUID(),key=activation.request.idempotencyKey;e.statuses={};
  for(const [label,path,owner,expected,status]of[
   ['anonymous',f.path+'/experience',null,undefined,401],
   ['expected-owner-mismatch',f.path+'/experience',f.owner,stranger,401],
   ['other-owner-experience',f.path+'/experience',stranger,undefined,404],
   ['other-owner-receipt',f.path+'/receipts/'+key,stranger,undefined,404],
   ['wrong-save','/api/games/game-'+'f'.repeat(64)+'/experience',f.owner,undefined,404]]){
    const response=await f.request(path,undefined,owner,expected);assert.equal(response.status,status);e.statuses[label]=response.status;
  }
  const allowed=await f.request(f.path+'/experience');assert.match(allowed.cacheControl,/no-store/);
  await pool.query('UPDATE auth_accounts SET closed_at=now() WHERE id=$1',[f.owner]);
  const closed=await f.request(f.path+'/experience'),closedReceipt=await f.request(f.path+'/receipts/'+key);
  assert.equal(closed.status,404);assert.equal(closedReceipt.status,404);e.statuses.closedExperience=closed.status;e.statuses.closedReceipt=closedReceipt.status;
 }));

 await scenario('X6 a typed acquisition executes through the existing authoritative route and its disappeared opportunity still recovers exactly once',async e=>withFixture('typed-proposal',async f=>{
  const frame=await f.frame(),activation=f.activate(frame,'genesis:acquire:src_ferry_shore');
  assert.equal(activation.route,'/api/turns');assert.equal(activation.request.intent.kind,'acquire_item');
  assert.equal(activation.request.intent.actorId,frame.game.save.state.playerId);
  assert.equal(activation.request.intent.expectedRevision,0);
  const first=await f.post(activation);assert.equal(first.status,200);assert.equal(first.body.status,'accepted');assert.equal(first.body.receipt.resultingRevision,1);
  const after=await f.frame();assert.ok(!genesis.projectExperience(after).opportunities.some(item=>item.id===activation.opportunityId));
  const moveActivation=f.activate(after,'genesis:move:subloc_ferry_berm');
  const moved=await f.post(moveActivation);assert.equal(moved.body.status,'accepted');assert.equal(moved.body.receipt.resultingRevision,2);
  const returnActivation=f.activate(await f.frame(),'genesis:return-to-location');assert.equal(returnActivation.route,'/api/turns');
  const returned=await f.post(returnActivation);assert.equal(returned.body.status,'accepted');assert.equal(returned.body.receipt.resultingRevision,3);
  const duplicate=await f.post(activation);assert.equal(duplicate.status,200);assert.equal(duplicate.body.duplicate,true);assert.deepEqual(duplicate.body.receipt,first.body.receipt);
  const recovery=genesis.matchReceipt(activation,duplicate.body.receipt);assert.equal(recovery.status,'confirmed');assert.equal(recovery.resultingRevision,1);
  const altered=structuredClone(activation.request);altered.intent.payload.quantity=2;
  const conflict=await f.request(activation.route,altered);assert.equal(conflict.status,409);assert.equal(conflict.body.code,'IDEMPOTENCY_CONFLICT');
  const final=await f.frame();assert.equal(final.game.save.state.facts.inventory.find(row=>row.itemId==='item_bishuifu')?.quantity,1);
  e.observed={typedRoute:activation.route,firstRevision:1,opportunityDisappeared:true,currentRevision:final.revision,duplicate:duplicate.body.duplicate,recoveredRevision:recovery.resultingRevision,
   conflictHttpStatus:conflict.status,conflictCode:conflict.body.code};
  e.database=await f.database();assert.deepEqual(e.database,{revision:3,receipts:3});
 }));

}finally{
 await pool.end();report.sourceAfter=fingerprint();
 report.sourceStable=JSON.stringify(report.sourceBefore)===JSON.stringify(report.sourceAfter);
 report.provider.sha256After=createHash('sha256').update(readFileSync(genesisPath)).digest('hex');
 report.providerStable=report.provider.sha256===report.provider.sha256After;
 report.status=report.sourceStable&&report.providerStable&&report.cases.every(x=>x.status==='PASS')?'PASS':'FAIL';
 report.completedAt=new Date().toISOString();writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,pass:report.cases.filter(x=>x.status==='PASS').length,fail:report.cases.filter(x=>x.status==='FAIL').length,sourceStable:report.sourceStable}));
 if(report.status!=='PASS')process.exitCode=1;
}
