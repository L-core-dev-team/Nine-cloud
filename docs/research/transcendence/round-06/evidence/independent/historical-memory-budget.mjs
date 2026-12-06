#!/usr/bin/env node
/** Independent R06 as-of capacity adversary. One genuine game/turn followed by
 * explicitly synthetic, schema-valid future event/outbox rows in owned PG.
 * The real repository adapter and real ServerTurnService are never replaced. */
import assert from 'node:assert/strict';
import { createHash, randomUUID } from 'node:crypto';
import { createRequire } from 'node:module';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { resolve, isAbsolute, dirname } from 'node:path';
import { pathToFileURL } from 'node:url';
assert.equal(process.env.NODE_ENV,'test');
const [rootArg,outArg]=process.argv.slice(2);
assert.ok(isAbsolute(rootArg??'')&&isAbsolute(outArg??''));
const root=resolve(rootArg), output=resolve(outArg), database=new URL(process.env.TEST_DATABASE_URL??'invalid:');
assert.ok(['postgres:','postgresql:'].includes(database.protocol));
assert.ok(['localhost','127.0.0.1','[::1]'].includes(database.hostname));
assert.match(database.pathname,/^\/jiuxiao_test(?:_[a-z0-9-]+)?$/i);
assert.equal(database.hash+database.search,'');
const require=createRequire(resolve(root,'apps/api/package.json')), {Pool}=require('pg');
const load=p=>import(pathToFileURL(resolve(root,p)).href);
const [domain,contracts,cloud,authority,adapter,server,memRepo,context,base,candidate,runtimeModule]=await Promise.all([
 'packages/domain/dist/index.js','packages/contracts/dist/index.js',
 'apps/api/dist/services/postgres-cloud-save-repository.js','apps/api/dist/services/authoritative-game.js',
 'apps/api/dist/services/postgres-server-turn.js','apps/api/dist/services/server-turn.js',
 'apps/api/dist/services/npc-memory-turn-transaction.js','apps/api/dist/services/narrative-memory-context.js',
 'apps/api/dist/services/p1-prologue-plugin.js','apps/api/dist/services/prologue-v12-review-plugin.js',
 'apps/api/dist/services/turn-runtime.js'].map(load));
const pool=new Pool({connectionString:database.href,max:4,connectionTimeoutMillis:4000,statement_timeout:20000,application_name:'r06-independent-memory-budget'});
let observed=[];
const wrapped={async query(...args){const result=await pool.query(...args);const sql=typeof args[0]==='string'?args[0]:args[0]?.text;
 if(sql?.startsWith('SELECT o.grant_id'))observed.push({throughRevision:args[1]?.[5]??null,rows:result.rowCount});return result;},connect:()=>pool.connect()};
const tracked=['apps/api/src/services/narrative-memory-context.ts','apps/api/src/services/npc-memory-turn-transaction.ts',
 'apps/api/src/services/postgres-server-turn.ts','apps/api/src/services/server-turn.ts','packages/domain/src/memory/turn-journal.ts'];
const fingerprint=()=>Object.fromEntries(tracked.flatMap(p=>[p,p.replace('/src/','/dist/').replace(/\.ts$/,'.js')])
 .map(p=>[p,createHash('sha256').update(readFileSync(resolve(root,p))).digest('hex')]));
const report={agent:'/root/r06_adversary',role:'NONIMPLEMENTING_ADVERSARY',node:process.version,
 level:'REAL_POSTGRES_REPOSITORY_AND_SERVER_TURN_WITH_EXPLICIT_SYNTHETIC_FUTURE_STORAGE_FIXTURE',
 startedAt:new Date().toISOString(),head:execFileSync('git',['rev-parse','HEAD'],{cwd:root,encoding:'utf8'}).trim(),
 tree:execFileSync('git',['rev-parse','HEAD^{tree}'],{cwd:root,encoding:'utf8'}).trim(),
 testSha256:createHash('sha256').update(readFileSync(import.meta.filename)).digest('hex'),sourceBefore:fingerprint(),cases:[],
 limitations:['One initial game and one talk commit use the actual v1.2 rules and actual atomic repository.',
 'The following 10000 rows are declared persisted schema-valid future observations, not 10000 executed P1 player actions. Current P1 reaches an earlier interaction/event budget boundary.',
 'Synthetic future events pass actual contract parsing, actual grant projection and outbox validation; PostgreSQL builds their real event hash chain and enforces original FKs/triggers.',
 'The capture-only narrator callback observes context delivery; it is not an external model or literary quality test.',
 'No HTTP authentication, browser, T1 host admission, production database, or paid model was exercised.']};
async function scenario(name,fn){const c={name,status:'RUNNING'};report.cases.push(c);try{await fn(c);c.status='PASS';}catch(e){c.status='FAIL';c.error={name:e.name,message:e.message};}console.log(JSON.stringify(c));}
const stats=()=>({queries:observed.length,returnedSqlRows:observed.reduce((n,x)=>n+x.rows,0),boundaries:[...new Set(observed.map(x=>x.throughRevision))]});
try{
 report.postgres=(await pool.query('SELECT version() AS version')).rows[0].version;
 const runtime=runtimeModule.prepareTurnRuntime(candidate.createPrologueV12ReviewPlugin(base.default));
 const owner=randomUUID(),npc='npc_cenjiu';
 await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)',[owner,owner+'@fixture.invalid']);
 const saves=new cloud.PostgresCloudSaveRepository(pool,true),games=new authority.AuthoritativeGameService(saves,runtime);
 const created=await games.create(owner,randomUUID(),{});assert.equal(created.status,'created');
 const repository=adapter.createPostgresServerTurnRepository(wrapped,true), raw=new memRepo.PostgresNpcMemoryTurnRepository(wrapped,true);
 let captureCount=0,captured;
 const turns=new server.ServerTurnService(repository,runtime.rules,async(_r,_s,c)=>{captureCount++;captured=structuredClone(c);return '独立测试已接收授权上下文。';});
 const request={saveId:created.save.saveId,actorId:created.save.state.playerId,branchId:'root',expectedRevision:0,
  idempotencyKey:randomUUID(),kind:'talk',payload:{npcId:npc,utterance:'这石头怎么办'}};
 const committed=await turns.execute(owner,request,false);assert.equal(committed.status,'accepted');assert.equal(committed.duplicate,false);
 const receipt=committed.receipt,saveAtOne=await saves.getForOwner(owner,request.saveId);
 assert.equal(receipt.resultingRevision,1);assert.equal(saveAtOne.revision,1);
 const immutableBefore=JSON.stringify((await pool.query('SELECT result FROM turn_requests WHERE save_id=$1 AND idempotency_key=$2',[request.saveId,request.idempotencyKey])).rows[0].result);
 observed=[];
 const contextBefore=await context.buildNarrativeMemoryContext({ownerId:owner,receipt,save:saveAtOne,readAuthorizedPage:repository.getAuthorizedObservationPage});
 assert.equal(contextBefore.npcMemories[0]?.observations.length,1);
 const beforeReplay=await turns.execute(owner,request,true);assert.equal(beforeReplay.status,'accepted');assert.equal(beforeReplay.duplicate,true);assert.equal(beforeReplay.narrative.status,'received');
 assert.equal(captureCount,1);report.initialControl={revision:1,authorizedRows:1,narratorInvoked:true,contextPresent:captured.npcMemories.length>0};
 const eventBase=receipt.decision.events.find(e=>e.type==='talk.occurred');assert.ok(eventBase);
 const initialSeq=Number((await pool.query('SELECT max(sequence) AS seq FROM turn_events WHERE save_id=$1',[request.saveId])).rows[0].seq);
 for(let start=0;start<10000;start+=500){const events=[],grants=[];
  for(let j=start;j<Math.min(start+500,10000);j++){
   const revision=j+2,event=contracts.DomainEventSchema.parse({...eventBase,id:randomUUID(),beforeRevision:revision-1,afterRevision:revision,
    payload:{npcId:npc,topicTag:'obstacle_rockslide',outcome:'refuse',fixture:'future-storage-capacity'}});
   const grant=runtime.rules.grantsForEvent(event)[0];assert.ok(grant);
   const out={grantId:[request.saveId,'root',event.id,npc].map(x=>`${x.length}:${x}`).join(''),grantIdVersion:1,
    saveId:request.saveId,branchId:'root',npcId:npc,eventId:event.id,eventRevision:revision,observedAtMinute:receipt.clockMinute+15*(j+1),
    channel:grant.channel,memoryClass:grant.memoryClass??'unclassified',authorizationPolicyVersion:grant.authorizationPolicyVersion,
    authorizedFields:grant.authorizedFields,authorizedFacts:grant.authorizedFacts,summary:grant.visibleSummary};
   domain.assertAuthorizedObservationOutboxRecord(out);
   events.push({id:event.id,request_key:'future-fixture-'+revision,sequence:initialSeq+j+1,before_revision:revision-1,after_revision:revision,payload:event.payload,occurred_at:event.occurredAt});
   grants.push(out);
  }
  const client=await pool.connect();try{await client.query('BEGIN');
   await client.query(`INSERT INTO turn_events(id,save_id,idempotency_key,sequence,event_type,source,rule_version,before_revision,after_revision,payload,occurred_at,branch_id)
    SELECT x.id,$2,x.request_key,x.sequence,'talk.occurred','RULES',$3,x.before_revision,x.after_revision,x.payload,x.occurred_at::timestamptz,'root'
    FROM jsonb_to_recordset($1::jsonb) x(id text,request_key text,sequence integer,before_revision integer,after_revision integer,payload jsonb,occurred_at text) ORDER BY x.sequence`,[JSON.stringify(events),request.saveId,saveAtOne.ruleVersion]);
   await client.query(`INSERT INTO npc_authorized_observation_outbox(grant_id,grant_id_version,save_id,branch_id,npc_id,event_id,event_revision,observed_at_minute,channel,memory_class,authorization_policy_version,authorized_fields,authorized_facts,summary)
    SELECT x->>'grantId',1,x->>'saveId','root',x->>'npcId',x->>'eventId',(x->>'eventRevision')::integer,(x->>'observedAtMinute')::bigint,
    x->>'channel',x->>'memoryClass',x->>'authorizationPolicyVersion',x->'authorizedFields',x->'authorizedFacts',x->>'summary'
    FROM jsonb_array_elements($1::jsonb) x`,[JSON.stringify(grants)]);
   await client.query('COMMIT');
  }catch(error){await client.query('ROLLBACK');throw error;}finally{client.release();}
 }
 const future=structuredClone(saveAtOne);future.revision=10001;future.state.elapsedMinutes+=150000;future.state.facts.gameMinute+=150000;
 contracts.SaveEnvelopeSchema.parse(future);const {creationRequestHash:_creation,...futureFacts}=future.state.facts;contracts.PrologueV1FactsSchema.parse(futureFacts);
 await pool.query('UPDATE game_saves SET revision=$2,snapshot=$3::jsonb WHERE id=$1',[request.saveId,future.revision,JSON.stringify(future.state)]);
 report.futureFixture={outboxRows:Number((await pool.query('SELECT count(*) AS n FROM npc_authorized_observation_outbox WHERE save_id=$1',[request.saveId])).rows[0].n),
  originalReceiptRevision:receipt.resultingRevision,storedSaveRevision:future.revision,eventHashChainValid:(await pool.query('SELECT verify_turn_event_chain($1) AS ok',[request.saveId])).rows[0].ok};
 assert.equal(report.futureFixture.outboxRows,10001);assert.equal(report.futureFixture.eventHashChainValid,true);
 await scenario('Historical R1 narrative context is independent of 10000 later stored observations through the real adapter',async c=>{
  observed=[];try{const actual=await context.buildNarrativeMemoryContext({ownerId:owner,receipt,save:future,readAuthorizedPage:repository.getAuthorizedObservationPage});
   c.contextEqual=JSON.stringify(actual)===JSON.stringify(contextBefore);assert.deepEqual(actual,contextBefore);
  }finally{c.reads=stats();}
 });
 await scenario('Raw repository as-of positive control reads only R1 and wrong owner reads nothing',async c=>{
  observed=[];const page=await raw.getAuthorizedObservationPage(owner,request.saveId,npc,undefined,100,1);
  assert.equal(page.items.length,1);assert.equal(page.nextCursor,null);assert.equal(page.items[0].eventRevision,1);
  c.authorizedRead=stats();observed=[];
  const denied=await raw.getAuthorizedObservationPage('another-fixture-owner',request.saveId,npc,undefined,100,1);
  assert.equal(denied.items.length,0);assert.equal(denied.nextCursor,null);c.wrongOwnerRead=stats();
 });
 await scenario('Original accepted request retry still delivers the same historical memory through real ServerTurnService',async c=>{
  observed=[];const before=captureCount, replay=await turns.execute(owner,request,true);
  c.actual={status:replay.status,duplicate:replay.duplicate,narrative:replay.narrative,callbackDelta:captureCount-before,reads:stats()};
  assert.equal(replay.status,'accepted');assert.equal(replay.duplicate,true);assert.deepEqual(replay.receipt,receipt);
  assert.equal(replay.narrative.status,'received');assert.equal(captureCount-before,1);assert.deepEqual(captured.npcMemories,contextBefore.npcMemories);
 });
 const immutableAfter=JSON.stringify((await pool.query('SELECT result FROM turn_requests WHERE save_id=$1 AND idempotency_key=$2',[request.saveId,request.idempotencyKey])).rows[0].result);
 report.originalReceiptUnchanged=immutableBefore===immutableAfter;assert.equal(report.originalReceiptUnchanged,true);
}catch(error){report.setupOrControlError={name:error.name,message:error.message,stack:error.stack};}
finally{
 await pool.end();report.sourceAfter=fingerprint();report.sourceStable=JSON.stringify(report.sourceBefore)===JSON.stringify(report.sourceAfter);
 report.status=report.setupOrControlError?'SETUP_OR_CONTROL_FAILED':!report.sourceStable?'SOURCE_CHANGED':report.cases.length===3&&report.cases.every(x=>x.status==='PASS')?'PASS':'FAIL';
 report.completedAt=new Date().toISOString();mkdirSync(dirname(output),{recursive:true});writeFileSync(output,JSON.stringify(report,null,2)+'\n');
 console.log(JSON.stringify({status:report.status,cases:report.cases.length,pass:report.cases.filter(x=>x.status==='PASS').length,fail:report.cases.filter(x=>x.status==='FAIL').length,sourceStable:report.sourceStable,setupOrControlError:report.setupOrControlError}));
 if(report.status!=='PASS')process.exitCode=1;
}
