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
assert.ok(isAbsolute(process.argv[5]??''),'Absolute Yingjie runtime module required');
const visualPath=process.argv[5],visual=await import(pathToFileURL(visualPath).href);
report.visualProvider={path:visualPath,sha256:createHash('sha256').update(readFileSync(visualPath)).digest('hex')};
const {StoryArchive}=await load('apps/api/dist/services/story-archive.js');
const {mountServerTurnRoutes}=await load('apps/api/dist/routes/turns.js');
report.provider={path:genesisPath,sha256:createHash('sha256').update(readFileSync(genesisPath)).digest('hex')};
report.limitations.push('Secret-extension and malformed-frame cases are explicit wire fixtures, not a universal information-flow proof.',
 'Account closure is set directly on this probe-owned fixture account; the account lifecycle UI is not exercised.');
async function withFixture(label,run){
 const f=await fixture(label),archive=new StoryArchive(pool),repository=turnRepo.createPostgresServerTurnRepository(pool,true),app=new Hono();
 mountServerTurnRoutes(app,{service:f.turns,auth:{resolveOwnerId:async request=>request.headers.get('x-independent-fixture-owner')}});
 routes.mountGames(app,f.service,{resolveOwnerId:async request=>request.headers.get('x-independent-fixture-owner')},f.turns,undefined,archive,
  (owner,id,key)=>repository.getReceiptForOwner(owner,id,key),frame=>({genesis:genesis.projectExperience(frame),visual:visual.projectVisual(frame)}));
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
const fixtureDirectory=resolve(output,'..');
const saveFixture=(name,body)=>writeFileSync(resolve(fixtureDirectory,name),JSON.stringify(body,null,2)+'\n');
report.limitations.push('Actual provider plans are tested here; browser image decode, visual appearance, signed-in cookies and UI late-response admission are NOT_RUN by this agent.');
try{
 report.postgres=(await pool.query('SELECT version() AS version')).rows[0].version;
 await scenario('V1 actual three-repository HTTP projection distinguishes unobserved, blocked and cleared states across legal turns',async e=>withFixture('three-repo-visual',async f=>{
  const r0=await f.frame();saveFixture('fixture-r0-experience.json',r0);assert.equal(r0.revision,0);assert.equal(r0.integrations.visual.eligible,false);
  const first=await f.post(f.activate(r0,'genesis:move:loc_wangqitai'));assert.equal(first.body.status,'accepted');
  const r1=await f.frame();saveFixture('fixture-r1-unobserved-experience.json',r1);assert.equal(r1.revision,1);
  assert.equal(r1.integrations.visual.eligible,false);assert.equal(r1.integrations.visual.reason,'NO_CURRENT_BLOCKED_WITNESS');
  const scan=await f.post(f.activate(r1,'genesis:observe:obstacle_rockslide:scan'));assert.equal(scan.body.status,'accepted');
  const blocked=await f.frame();saveFixture('fixture-r2-blocked-experience.json',blocked);assert.equal(blocked.revision,2);
  const picture=blocked.integrations.visual;assert.equal(picture.eligible,true);assert.equal(picture.reason,'CURRENT_BLOCKED_OBSERVATION');
  assert.equal(picture.sourceRevision,blocked.revision);assert.equal(picture.frame.cleared,false);assert.equal(picture.layers.length,1);assert.equal(picture.layers[0].kind,'flock');
  const bypass=await f.post(f.activate(blocked,'genesis:move:loc_luhuadu'));assert.equal(bypass.body.status,'accepted');assert.equal(bypass.body.receipt.resultingRevision,3);
  const r3=await f.frame();assert.equal(r3.view.obstacleCleared,true);assert.equal(r3.integrations.visual.eligible,false);assert.equal(r3.integrations.visual.reason,'UNSUPPORTED_PLACE');
  const returnToWatch=await f.post(f.activate(r3,'genesis:move:loc_wangqitai'));assert.equal(returnToWatch.body.status,'accepted');
  const cleared=await f.frame();saveFixture('fixture-r4-cleared-experience.json',cleared);assert.equal(cleared.revision,4);
  const clearPicture=cleared.integrations.visual;assert.equal(clearPicture.eligible,true);assert.equal(clearPicture.reason,'PUBLIC_CLEARANCE');
  assert.equal(clearPicture.frame.cleared,true);assert.deepEqual(clearPicture.layers,[]);assert.ok(clearPicture.caption.includes('尚未呈现'));
  assert.ok(clearPicture.plate.includes('-cleared'));assert.notEqual(clearPicture.token,picture.token);
  assert.equal(cleared.game.save.revision,cleared.view.revision);assert.equal(cleared.integrations.genesis.sourceRevision,cleared.integrations.visual.sourceRevision);
  e.flow=[r0,r1,blocked,r3,cleared].map(frame=>({revision:frame.revision,place:frame.view.place.id,visualEligible:frame.integrations.visual.eligible,visualReason:frame.integrations.visual.reason,
   visualRevision:frame.integrations.visual.sourceRevision,genesisRevision:frame.integrations.genesis.sourceRevision,clearance:frame.view.obstacleCleared}));
  e.wireRejects=[];
  const attacks=[
   ['unknown-clearance',r1,x=>{delete x.view.obstacleCleared;}],
   ['historical-clue-is-not-current-proof',blocked,x=>{x.view.currentFacts=[];x.view.sceneSpec.anchors=x.view.sceneSpec.anchors.filter(a=>a.kind!=='fact');}],
   ['forged-clearance-without-quest',blocked,x=>{x.view.obstacleCleared=true;x.view.sceneSpec.clearance=true;}],
   ['old-blocked-fact-after-clearance',cleared,x=>{x.view.currentFacts.push({id:'clue_rockslide',label:'落石'});}],
   ['mixed-visual-revision',blocked,x=>{x.view.sceneSpec.stand.revision--;}],
   ['unreviewed-rule',blocked,x=>{for(const target of[x.identity,x.view,x.view.sceneSpec.stand])target.ruleVersion+='-unreviewed';}],
  ];
  for(const[name,source,mutate]of attacks){const wire=structuredClone(source);mutate(wire);const denied=visual.projectVisual(wire);
   assert.equal(denied.eligible,false,'Untrusted frame admitted: '+name);e.wireRejects.push({name,reason:denied.reason});}
  e.database=await f.database();assert.deepEqual(e.database,{revision:4,receipts:4});
 }));

}finally{
 await pool.end();report.sourceAfter=fingerprint();
 report.sourceStable=JSON.stringify(report.sourceBefore)===JSON.stringify(report.sourceAfter);
 report.provider.sha256After=createHash('sha256').update(readFileSync(genesisPath)).digest('hex');
 report.providerStable=report.provider.sha256===report.provider.sha256After;
 report.visualProvider.sha256After=createHash('sha256').update(readFileSync(visualPath)).digest('hex');
 report.visualProviderStable=report.visualProvider.sha256===report.visualProvider.sha256After;
 report.status=report.sourceStable&&report.providerStable&&report.visualProviderStable&&report.cases.every(x=>x.status==='PASS')?'PASS':'FAIL';
 report.completedAt=new Date().toISOString();writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,pass:report.cases.filter(x=>x.status==='PASS').length,fail:report.cases.filter(x=>x.status==='FAIL').length,sourceStable:report.sourceStable}));
 if(report.status!=='PASS')process.exitCode=1;
}
