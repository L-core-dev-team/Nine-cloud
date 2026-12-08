// Create a genuine v1 publication with the historical writer and read it across a schema upgrade.
import assert from 'node:assert/strict';
import {randomUUID,createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {execFileSync} from 'node:child_process';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

assert.equal(process.argv.length,3,'supply the built N3-H checkout');
const old=resolve(process.argv[2]),current=fileURLToPath(new URL('../../',import.meta.url));
const git=(...args)=>execFileSync('git',['-C',old,...args],{encoding:'utf8'}).trim();
assert.equal(git('rev-parse','HEAD'),'76994714fedaaea683fc3ee64c0cb87ad6293983');
assert.equal(git('status','--porcelain','--untracked-files=no'),'');
const moduleAt=(dir,path)=>import(pathToFileURL(join(dir,'apps/api/dist',path+'.js')));
const url=new URL(process.env.N3_TEST_DATABASE_URL);
assert.ok(url.hostname==='127.0.0.1' && url.pathname==='/jiuxiao_n3_test');
const {Pool}=createRequire(new URL('../../apps/api/package.json',import.meta.url))('pg');
const pool=new Pool({connectionString:url.href});
const space='n3h_dev_'+randomUUID().replaceAll('-','').slice(0,20);
const owner='omega-replay-'+randomUUID();
const n3='narrative-engine/n3/';
try {
  const runtime=await moduleAt(old,n3+'runtime');
  await runtime.installOfflineSchema(pool,space);
  const {prepareTurnRuntime,loadTurnPlugin}=await moduleAt(old,'services/turn-runtime');
  const rules=prepareTurnRuntime(await loadTurnPlugin(join(old,'apps/api/dist/services/p1-prologue-plugin.js')));
  const {AuthoritativeGameService}=await moduleAt(old,'services/authoritative-game');
  const {PostgresCloudSaveRepository}=await moduleAt(old,'services/postgres-cloud-save-repository');
  const {createN3TurnHost}=await moduleAt(old,n3+'host');
  await pool.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)',[owner,owner+'@example.invalid']);
  const {save}=await new AuthoritativeGameService(new PostgresCloudSaveRepository(pool),rules).create(owner,randomUUID(),{memoryMode:'continue'});
  const target={save:save.saveId,turn:randomUUID()};
  async function repository(dir){
    const {NarrativeN3Repository}=await moduleAt(dir,n3+'repository');
    const {n3Policy}=await moduleAt(dir,n3+'types');
    return new NarrativeN3Repository(pool,{...n3Policy,hardened:true},'plain-text-v1',30000,space);
  }
  const historical=await repository(old);
  const turn=await createN3TurnHost(pool,rules.rules,historical).service.execute(owner,{
    kind:'talk',payload:{npcId:'npc_cenjiu',utterance:'今天船上忙吗'},saveId:save.saveId,actorId:save.state.playerId,
    branchId:'root',expectedRevision:save.revision,idempotencyKey:target.turn},true);
  assert.equal(turn.status,'accepted');
  let calls=0;
  const fixture=async(...args)=>{calls++;return runtime.fixtureProvider(...args)};
  await new runtime.NarrativeN3Worker(historical,fixture,15000,async (id,response)=>{
    assert.equal(response.source,'offline-fixture');return id;
  }).drain(3,target);
  const original=await historical.read(owner,target.save,target.turn);
  assert.equal(original.state,'PUBLISHED');
  assert.equal(calls,1);
  const upgraded=await moduleAt(current,n3+'runtime');
  await upgraded.installOfflineSchema(pool,space);
  await upgraded.installOfflineSchema(pool,space);
  const next=await repository(current);
  for(const repo of [next,historical]) {
    const view=await repo.read(owner,target.save,target.turn);
    assert.deepEqual(view.artifact,original.artifact);
    assert.equal(await repo.reserve(target),null);
    assert.deepEqual((await repo.archive(owner,target.save,10))[0].artifact,original.artifact);
  }
  assert.equal((await pool.query('SELECT attempts FROM '+space+'.jobs WHERE save_id=$1 AND request_key=$2',[target.save,target.turn])).rows[0].attempts,1);
  console.log(JSON.stringify({protocol:'plain-text-v1',bytes:Buffer.byteLength(original.artifact.renderedProse),
    sha256:createHash('sha256').update(original.artifact.renderedProse).digest('hex'),fixtureCalls:calls,schemaReapplications:2,paidCalls:0}));
} finally {await pool.end()}
