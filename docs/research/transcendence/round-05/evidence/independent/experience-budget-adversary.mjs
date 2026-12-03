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
const genesisPath=process.argv[4];
const genesis=await import(pathToFileURL(genesisPath).href);
const {StoryArchive}=await load('apps/api/dist/services/story-archive.js');
report.provider={path:genesisPath,sha256:createHash('sha256').update(readFileSync(genesisPath)).digest('hex')};
report.limitations.push('The large narrative text is an explicit bounded synthetic fixture. This exercises transport/history limits, not literary/model quality.');
try{
 report.postgres=(await pool.query('SELECT version() AS version')).rows[0].version;
 await scenario('B1 legal stored narrative history remains readable after actual Genesis decoration',async e=>{
  const f=await fixture('large-history');
  const first=await f.turns.execute(f.owner,move(f),false);assert.equal(first.status,'accepted');
  const second=await f.turns.execute(f.owner,{saveId:f.save.saveId,actorId:f.save.state.playerId,branchId:'root',expectedRevision:1,
   idempotencyKey:randomUUID(),kind:'observe',payload:{targetId:'obstacle_rockslide',method:'scan'}},false);
  assert.equal(second.status,'accepted');assert.equal(second.receipt.resultingRevision,2);
  const archive=new StoryArchive(pool), texts=['潮水'.repeat(49000),'远山'.repeat(49000)];
  await archive.retain(first.receipt,'deterministic',()=>texts[0]);
  await archive.retain(second.receipt,'deterministic',()=>texts[1]);
  const core=await f.service.readExperience(f.owner,f.save.saveId,archive);assert.equal(core.status,'ready');
  const integrations={genesis:genesis.projectExperience(core.experience)};
  e.textSizes=texts.map(text=>({characters:text.length,utf8Bytes:Buffer.byteLength(text)}));
  e.coreBytes=Buffer.byteLength(JSON.stringify(core.experience));
  e.unpaginatedDecoratedBytes=Buffer.byteLength(JSON.stringify({...core.experience,integrations}));
  const app=new Hono(),repo=turnRepo.createPostgresServerTurnRepository(pool,true);
  routes.mountGames(app,f.service,{resolveOwnerId:async request=>request.headers.get('x-independent-fixture-owner')},f.turns,undefined,archive,
   (owner,id,key)=>repo.getReceiptForOwner(owner,id,key),experience=>({genesis:genesis.projectExperience(experience)}));
  const server=serve({fetch:app.fetch,hostname:'127.0.0.1',port:0});if(!server.listening)await once(server,'listening');
  const base='http://127.0.0.1:'+server.address().port+'/api/games/'+f.save.saveId+'/experience';
  try{
   const seen=new Map();let before,prior=Infinity; e.pages=[];
   for(let i=0;i<5;i++){
    const response=await fetch(base+(before===undefined?'':'?before='+before),{headers:{'x-independent-fixture-owner':f.owner},signal:AbortSignal.timeout(6500)});
    const raw=await response.text(),body=JSON.parse(raw),size=Buffer.byteLength(raw);
    e.pages.push({httpStatus:response.status,bytes:size,code:body.code??null,revisions:body.story?.items?.map(item=>item.receipt.resultingRevision)??[],nextBefore:body.story?.nextBefore??null});
    assert.equal(response.status,200,'Valid bounded story history makes integrated experience unavailable');
    assert.ok(size<=950000,'Integrated response exceeds its stated byte budget');
    assert.equal(body.revision,2);assert.ok(body.integrations?.genesis);
    for(const item of body.story.items){const r=item.receipt.resultingRevision;assert.ok(!seen.has(r),'Repeated story revision while paging');seen.set(r,item.text);}
    if(body.story.nextBefore===null)break;
    assert.ok(Number.isSafeInteger(body.story.nextBefore)&&body.story.nextBefore<prior,'Story cursor does not advance');
    prior=before=body.story.nextBefore;
   }
   assert.equal(seen.size,2,'Valid history was lost by the response-size fix');
   assert.equal(seen.get(1),texts[0]);assert.equal(seen.get(2),texts[1]);
  }finally{server.closeAllConnections?.();await new Promise(resolve=>server.close(resolve));}
 });

}finally{
 await pool.end();report.sourceAfter=fingerprint();
 report.sourceStable=JSON.stringify(report.sourceBefore)===JSON.stringify(report.sourceAfter);
 report.status=report.sourceStable&&report.cases.every(x=>x.status==='PASS')?'PASS':'FAIL';
 report.completedAt=new Date().toISOString();writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,pass:report.cases.filter(x=>x.status==='PASS').length,fail:report.cases.filter(x=>x.status==='FAIL').length,sourceStable:report.sourceStable}));
 if(report.status!=='PASS')process.exitCode=1;
}
