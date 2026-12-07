import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {performance} from 'node:perf_hooks';
import {resolve,join} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';

const root=fileURLToPath(new URL('../../',import.meta.url));
const baseline=resolve(process.argv[2]);
const pinned='76994714fedaaea683fc3ee64c0cb87ad6293983';
const head=dir=>execFileSync('git',['-C',dir,'rev-parse','HEAD'],{encoding:'utf8'}).trim();
assert.equal(head(baseline),pinned);
assert.equal(execFileSync('git',['-C',baseline,'status','--porcelain','--untracked-files=no'],{encoding:'utf8'}),'');
const hash=data=>createHash('sha256').update(data).digest('hex');
const moduleAt=(dir,path)=>import(pathToFileURL(join(dir,'apps/api/dist',path)));
const url=new URL(process.env.N3_TEST_DATABASE_URL);
assert.ok(url.hostname==='127.0.0.1' && url.pathname==='/jiuxiao_n3_test');
const {Pool}=createRequire(new URL('../../apps/api/package.json',import.meta.url))('pg');
const pool=new Pool({connectionString:url.href,max:2});
const owner='omega-bench-'+randomUUID();
const client=await pool.connect();
const quantile=(list,q)=>list.toSorted((a,b)=>a-b)[Math.ceil(list.length*q)-1];
async function load(dir,protocol){
  const prefix='narrative-engine/n3/';
  const {compileScene,emptyHistory}=await moduleAt(dir,prefix+'brief.js');
  const {makeAuthorRequest}=await moduleAt(dir,prefix+'draft.js');
  const {n3Policy}=await moduleAt(dir,prefix+'types.js');
  const {NarrativeN3Repository}=await moduleAt(dir,prefix+'repository.js');
  const {makeWireRequest}=await moduleAt(dir,prefix+'provider-wire.js');
  const policy={...n3Policy,hardened:true};
  const profile={kind:'responses',format:protocol==='plain-text-v2'?protocol:'plain-text',requestedModel:'offline-comparison',servedModels:['offline-comparison']};
  const repo=new NarrativeN3Repository(pool,policy,protocol);
  const compiledFiles={};
  for (const file of ['brief','draft','repository','provider-wire']) compiledFiles[file]=hash(await readFile(join(dir,'apps/api/dist',prefix+file+'.js')));
  return {protocol,compiledFiles,repo,compile(input){
    const brief=compileScene(input,emptyHistory,policy,0,protocol);
    const encode=request=>JSON.stringify(makeWireRequest(profile,request));
    return Buffer.byteLength(encode(makeAuthorRequest(brief,protocol,encode)));
  }};
}
try {
  const {loadTurnPlugin,prepareTurnRuntime}=await moduleAt(root,'services/turn-runtime.js');
  const runtime=prepareTurnRuntime(await loadTurnPlugin(join(root,'apps/api/dist/services/p1-prologue-plugin.js')));
  const {PostgresCloudSaveRepository}=await moduleAt(root,'services/postgres-cloud-save-repository.js');
  const {AuthoritativeGameService}=await moduleAt(root,'services/authoritative-game.js');
  const {createPostgresServerTurnRepository}=await moduleAt(root,'services/postgres-server-turn.js');
  const {ServerTurnService}=await moduleAt(root,'services/server-turn.js');
  await client.query('INSERT INTO auth_accounts(id,email) VALUES($1,$2)',[owner,owner+'@example.invalid']);
  const games=new AuthoritativeGameService(new PostgresCloudSaveRepository(pool),runtime);
  const saved=await games.create(owner,randomUUID(),{memoryMode:'continue'});
  assert.equal(saved.status,'created');
  let commit;
  const native=createPostgresServerTurnRepository(pool,true,undefined,async(_client,input)=>{commit=input});
  const service=new ServerTurnService(native,runtime.rules);
  const samples=[];
  let before=saved.save;
  for (const action of [{kind:'free_text',payload:{text:'对岑九说：这石头怎么办'}},
    {kind:'cultivate',payload:{techniqueId:'tech_breath_basic',minutes:2}}]) {
    const receipt=await service.execute(owner,{...action,actorId:before.state.playerId,saveId:before.saveId,
      branchId:'root',expectedRevision:before.revision,idempotencyKey:randomUUID()},false);
    assert.equal(receipt.status,'accepted');
    samples.push({commit,input:{before,after:commit.save,receipt:commit.receipt,requested:true,
      ...(action.payload.text?{playerExpression:action.payload.text}:{})}});
    before=commit.save;
  }
  const variants=await Promise.all([load(baseline,'plain-text-v1'),load(root,'plain-text-v2')]);
  const metrics=variants.map(()=>({compileMs:[],seedMs:[],queries:[],wireBytes:[],cpuUs:[],heapChange:[]}));
  for (let round=0;round<36;round++) {
    for (const {commit,input} of samples) {
      for(const index of round%2?[1,0]:[0,1]) {
        const v=variants[index],m=metrics[index];
        const cpu=process.cpuUsage(),heap=process.memoryUsage().heapUsed,start=performance.now();
        let bytes=0;
        for(let j=0;j<8;j++) bytes=v.compile(input);
        const elapsed=(performance.now()-start)/8;
        const used=process.cpuUsage(cpu),heapDelta=(process.memoryUsage().heapUsed-heap)/8;
        await client.query('BEGIN');
        let queries=0;
        const measured={query:(...args)=>{queries++;return client.query(...args)}};
        const sqlStart=performance.now();
        let seedMs;
        try {await v.repo.seed(measured,commit,input);seedMs=performance.now()-sqlStart}
        finally {await client.query('ROLLBACK')}
        if (round>=6) {
          m.compileMs.push(elapsed);m.cpuUs.push((used.user+used.system)/8);m.heapChange.push(heapDelta);
          m.queries.push(queries);m.seedMs.push(seedMs);m.wireBytes.push(bytes);
        }
      }
    }
  }
  const summary=metrics.map((m,i)=>({protocol:variants[i].protocol,compiledFiles:variants[i].compiledFiles,
    metrics:Object.fromEntries(Object.entries(m).map(([k,v])=>[k,{p50:quantile(v,.5),p95:quantile(v,.95),max:Math.max(...v)}]))}));
  console.log(JSON.stringify({candidate:head(root),baseline:pinned,node:process.version,pg:(await client.query('SHOW server_version')).rows[0].server_version,
    fixtureDigest:hash(JSON.stringify(samples)),scope:'two matched P1 actions; isolated PG; alternating arms; empty prior narrative history; signed-in test identity',
    measuredBatches:60,compilesPerBatch:8,heapMeasure:'process heap delta per compile batch, includes GC',summary},null,2));
} finally {client.release();await pool.end();}
