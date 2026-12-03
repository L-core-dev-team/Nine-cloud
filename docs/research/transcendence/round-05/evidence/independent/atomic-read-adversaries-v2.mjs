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
 'apps/api/src/services/postgres-server-turn.ts','apps/api/src/services/server-turn.ts','apps/api/src/routes/games.ts'];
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

try{
 report.postgres=(await pool.query('SELECT version() AS version')).rows[0].version;
 await scenario('I1 concurrent legal turn must not turn an ordinary read into a mixed-snapshot 503',async e=>{
  const f=await fixture('read-race'),reached=deferred(),release=deferred();let captured=false;
  const observed=observedDb(async(sql,_params,result)=>{
   if(!captured && /\bFROM\s+game_saves\b/i.test(sql) && result.rows?.length){captured=true;e.firstReadSqlSha256=createHash('sha256').update(sql).digest('hex');
    e.firstReadRowRevision=result.rows[0].revision??null;reached.resolve();await within(release.promise,'release first snapshot');}
  });
  const reader=new authority.AuthoritativeGameService(new cloud.PostgresCloudSaveRepository(observed,true),runtime);
  const reading=reader.read(f.owner,f.save.saveId).then(value=>({ok:true,value}),error=>({ok:false,error}));
  try{
   await within(reached.promise,'first real save SELECT');
   const committed=await within(f.turns.execute(f.owner,move(f),false),'concurrent writer makes progress');
   assert.equal(committed.status,'accepted');assert.equal(committed.receipt.resultingRevision,1);
   e.concurrentWrite={status:committed.status,revision:committed.receipt.resultingRevision};
  }finally{release.resolve();}
  const read=await within(reading,'ordinary read result');
  e.observed=read.ok?{status:read.value.status,revision:read.value.save?.revision,receiptRevision:read.value.latestReceipt?.resultingRevision??null}:{status:'ERROR',error:read.error.message};
  assert.ok(read.ok,'A legal concurrent turn caused read failure: '+read.error?.message);
  assert.equal(read.value.status,'ready');
  assert.ok([0,1].includes(read.value.save.revision),'Read must linearize to one actually committed snapshot');
  if(read.value.save.revision===0)assert.equal(read.value.latestReceipt,null);
  else assert.equal(read.value.latestReceipt?.resultingRevision,1);
  const stranger=await reader.read(randomUUID(),f.save.saveId);assert.equal(stranger.status,'not_found');
  e.crossOwner='not_found';
 });

 await scenario('I2 receipt recovery must return one committed snapshot across a concurrent original turn',async e=>{
  const f=await fixture('receipt-race'),reached=deferred(),release=deferred(),key=randomUUID();
  let intercepted=false;
  const observed=observedDb(async(sql,_params,result)=>{
   if(!intercepted && /\bFROM\s+turn_requests\b/i.test(sql)){
    intercepted=true;e.firstReceiptSqlSha256=createHash('sha256').update(sql).digest('hex');
    e.firstReceiptRows=result.rows?.length;reached.resolve();await within(release.promise,'release receipt snapshot');
   }
  });
  const reader=new authority.AuthoritativeGameService(new cloud.PostgresCloudSaveRepository(observed,true),runtime);
  const repository=turnRepo.createPostgresServerTurnRepository(observed,true);
  const app=new Hono();routes.mountGames(app,reader,{resolveOwnerId:async request=>request.headers.get('x-independent-fixture-owner')},undefined,undefined,undefined,
   (owner,id,requestKey)=>repository.getReceiptForOwner(owner,id,requestKey));
  const server=serve({fetch:app.fetch,hostname:'127.0.0.1',port:0});
  if(!server.listening)await once(server,'listening');
  const origin='http://127.0.0.1:'+server.address().port;
  const request=async owner=>{const response=await fetch(`${origin}/api/games/${f.save.saveId}/receipts/${key}`,{headers:{'x-independent-fixture-owner':owner},signal:AbortSignal.timeout(6500)});
   return {status:response.status,body:await response.json()};};
  try{
   const requesting=request(f.owner);
   try{
    await within(reached.promise,'real HTTP route first turn_requests SELECT');
    const committed=await within(f.turns.execute(f.owner,move(f,key),false),'concurrent original turn');
    assert.equal(committed.status,'accepted');assert.equal(committed.receipt.resultingRevision,1);
    e.concurrentWrite={status:committed.status,revision:committed.receipt.resultingRevision};
   }finally{release.resolve();}
   const response=await within(requesting,'HTTP recovery response');
   e.observed={httpStatus:response.status,status:response.body.status,revision:response.body.revision,receiptRevision:response.body.receipt?.resultingRevision??null};
   assert.equal(response.status,200);
   if(response.body.status==='confirmed'){
    assert.equal(response.body.receipt.idempotencyKey,key);assert.equal(response.body.receipt.saveId,f.save.saveId);
    assert.ok(response.body.revision>=response.body.receipt.resultingRevision,'Confirmed receipt is newer than its envelope revision');
   }else{
    assert.equal(response.body.status,'unknown');assert.equal(response.body.receipt,null);assert.equal(response.body.revision,0);
   }
   const fresh=await within(request(f.owner),'fresh HTTP recovery after commit');
   e.fresh={httpStatus:fresh.status,status:fresh.body.status,revision:fresh.body.revision,receiptRevision:fresh.body.receipt?.resultingRevision??null};
   assert.equal(fresh.status,200);assert.equal(fresh.body.status,'confirmed');assert.equal(fresh.body.receipt.idempotencyKey,key);
   assert.equal(fresh.body.receipt.resultingRevision,1);assert.ok(fresh.body.revision>=1);
   const denied=await request(randomUUID());assert.equal(denied.status,404);e.crossOwnerHttpStatus=denied.status;
  }finally{release.resolve();server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
 });
}finally{
 await pool.end();report.sourceAfter=fingerprint();
 report.sourceStable=JSON.stringify(report.sourceBefore)===JSON.stringify(report.sourceAfter);
 report.status=report.sourceStable&&report.cases.every(x=>x.status==='PASS')?'PASS':'FAIL';
 report.completedAt=new Date().toISOString();writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,pass:report.cases.filter(x=>x.status==='PASS').length,fail:report.cases.filter(x=>x.status==='FAIL').length,sourceStable:report.sourceStable}));
 if(report.status!=='PASS')process.exitCode=1;
}
