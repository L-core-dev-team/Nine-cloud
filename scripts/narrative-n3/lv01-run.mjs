// LV01 operates on private copies of the frozen host. One invocation processes at most one pair.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createRequire} from 'node:module';
import {readFile,writeFile,mkdir,statfs} from 'node:fs/promises';
import {join,resolve} from 'node:path';
import {fileURLToPath,pathToFileURL} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {usdMeter} from './lv01-meter.mjs';
import {manifestSha,hash,json,packet,factSample,verifyVerdict} from './lv01-pair.mjs';
import {wireDraftProvider} from '../../apps/api/dist/narrative-engine/n3/provider-wire.js';
import {httpExchange} from '../../apps/api/dist/narrative-engine/n3/transport.js';

const root=fileURLToPath(new URL('../../',import.meta.url));
const control=resolve(root,'../../jx-narrative-n3-hardened');
const evidence=resolve(root,'../evidence');
const freeze=join(evidence,'screen-private');
const base=join(evidence,'LV01');
const {Pool}=createRequire(new URL('../../apps/api/package.json',import.meta.url))('pg');
const mode=process.argv[2];
assert.ok(['inspect','inspect-formal','admission','rehearse','pair','verdict','rehearse-verdict'].includes(mode));
const simulated=mode.startsWith('rehearse') || mode==='inspect';
const severeDrill=simulated && process.env.LV01_TEST_CASE==='severe';
const lostDrill=simulated && process.env.LV01_TEST_CASE==='lost';
const ledgerName=simulated?(severeDrill?'rehearsal-severe':lostDrill?'rehearsal-lost':'rehearsal-v2'):'formal';
const folder=join(base,ledgerName);
const parse=async path=>JSON.parse(await readFile(path,'utf8'));
const git=(cwd,...args)=>execFileSync('git',['-C',cwd,...args],{encoding:'utf8'}).trim();
const bytes=await readFile(join(freeze,'manifest.json'));
assert.equal(hash(bytes),manifestSha);
const manifest=JSON.parse(bytes);
const termsBytes=await readFile(join(freeze,'terms.json'));
assert.equal(hash(termsBytes),manifest.termsSha256);
const terms=JSON.parse(termsBytes);
assert.equal(manifest.cells.length,24);
assert.equal(git(control,'rev-parse','HEAD'),manifest.controlCommit);
assert.equal(git(root,'diff',manifest.candidateCommit,'--','apps/api/src/narrative-engine/n3',':(exclude)*.test.ts','packages/contracts/src'),'');
for (const [arm,dir] of [['control',control],['candidate',root]]) {
  for (const [file,sha] of Object.entries(manifest.runtimeHashes[arm]))
    assert.equal(hash(await readFile(join(dir,'apps/api/dist/narrative-engine/n3',file+'.js'))),sha,'RUNTIME_DRIFT');
}
await mkdir(folder,{recursive:true});
const book=new DatabaseSync(join(folder,'dispatch.sqlite'));
book.exec(`PRAGMA synchronous=FULL;
CREATE TABLE IF NOT EXISTS cells(ord INTEGER PRIMARY KEY CHECK(ord BETWEEN 1 AND 24),wire TEXT UNIQUE NOT NULL,
 attempt TEXT UNIQUE NOT NULL,reserveNano INTEGER NOT NULL,capture TEXT,outcome TEXT,stop TEXT);
CREATE TABLE IF NOT EXISTS pairs(pair INTEGER PRIMARY KEY, packet TEXT NOT NULL, verdict TEXT, decision TEXT);`);
book.exec('CREATE TABLE IF NOT EXISTS settlement(ord INTEGER PRIMARY KEY REFERENCES cells(ord),attempt TEXT UNIQUE NOT NULL,accounting TEXT NOT NULL)');
book.exec('create table if not exists prechecks(pair integer not null,sha text primary key, verdict text not null, decision text not null)');
const dbNames=['gpt-6-luna','deepseek-flash'].map((_,i)=>'lv01_'+(simulated?(severeDrill?'severe':lostDrill?'lost':'test_b'):'real')+'_m'+(i+1));
const password=await readFile(join(base,'db-password.local'),'utf8');
const pools=dbNames.map(database=>new Pool({host:'127.0.0.1',port:15681,user:'postgres',password,database,max:3}));
const load=async(dir,name)=>import(pathToFileURL(join(dir,'apps/api/dist/narrative-engine/n3',name+'.js')));
const registry=new Map();
async function context(cell) {
  const dir=cell.arm==='Omega'?root:control;
  const pool=pools[cell.model==='gpt-6-luna'?0:1];
  const binding=manifest.bindings.find(b=>b.scene===cell.scene && b.arm===cell.arm);
  const briefBytes=await readFile(join(freeze,binding.briefFile));
  assert.equal(hash(briefBytes),binding.briefSha256);
  const brief=JSON.parse(briefBytes);
  const target={save:brief.binding.saveId,turn:brief.binding.turnId};
  const authority=await readFile(join(freeze,cell.scene+'-authority.json'));
  assert.equal(hash(authority),manifest.bindings.find(b=>b.scene===cell.scene && b.traceSha256).traceSha256);
  const wireBytes=await readFile(join(freeze,cell.file));
  assert.equal(hash(wireBytes),cell.wireSha256);
  const cached=registry.get(cell.arm);
  let ns=cached;
  if (!ns) {
    const schemas=await pool.query("select nspname from pg_namespace where nspname ~ '^n3h_dev_[a-f0-9]{20}$'");
    for (const {nspname} of schemas.rows) {
      const row=(await pool.query('select brief from '+nspname+'.jobs where save_id=$1 and request_key=$2',[target.save,target.turn])).rows[0];
      if (row && hash(JSON.stringify(row.brief))===binding.briefSha256) {
        assert.ok(!ns,'AMBIGUOUS_FROZEN_JOB');ns=nspname;
      }
    }
    assert.ok(ns,'FROZEN_JOB_MISSING');registry.set(cell.arm,ns);
  }
  const {NarrativeN3Repository}=await load(dir,'repository');
  const {n3Policy}=await load(dir,'types');
  const {NarrativeN3Worker}=await load(dir,'runtime');
  const repo=new NarrativeN3Repository(pool,{...n3Policy,hardened:true},binding.protocol,120000,ns);
  const job=async()=>(await pool.query('select j.*,s.owner_id from '+ns+'.jobs j join public.game_saves s on s.id=j.save_id where j.save_id=$1 and j.request_key=$2',[target.save,target.turn])).rows[0];
  const frozen=await job();
  assert.equal(hash(JSON.stringify(frozen.brief)),binding.briefSha256);
  const profile={...manifest.profiles.find(p=>p.requestedModel===cell.model),format:cell.arm==='Omega'?'plain-text-v2':'plain-text'};
  const {makeWireRequest}=await load(dir,'provider-wire');
  const encode=req=>JSON.stringify(makeWireRequest(profile,req));
  assert.ok(Buffer.from(encode(repo.prepare(frozen,encode))).equals(wireBytes),'WORKER_WIRE_DRIFT');
  return {cell,brief,trace:JSON.parse(authority),wire:JSON.parse(wireBytes),wireBytes,repo,NarrativeN3Worker,job,pool,ns,target,profile,encode};
}

const rows=()=>book.prepare('select * from cells order by ord').all();
const reserveFor=c=>Math.round(terms.models[c.model].perCell*1e9);
async function ready() {
  const approvalPath='docs/research/narrative-evolution/omega-implementation/LV01-authorization.json';
  assert.equal(git(root,'diff','b886a2a9341f88210d6d2df88bacf702eafbd86f','--',approvalPath),'','OWNER_DECISION_DRIFT');
  const decision=await parse(join(root,approvalPath));
  assert.equal(decision.manifestSha256,manifestSha);
  assert.equal(decision.ownerDecision,'APPROVED_IN_OWNER_CHAT');
  assert.equal(decision.modelDispatchLimitUSD,0.1);
  const receipts=await parse(join(base,'owner-readiness.json'));
  assert.equal(receipts.manifestSha256,manifestSha);
  assert.equal(receipts.custodian,'LV01-CUSTODIAN');
  assert.equal(receipts.releasePaidDispatch,true,'OWNER_PAUSE_OR_MISSING_RELEASE');
  for(const id of Object.keys(decision.reviewers)) {
    const seat=receipts.seats[id];
    assert.equal(seat.model,decision.reviewers[id]);
    assert.equal(seat.independent,true);
    assert.ok(typeof seat.receipt==='string' && seat.receipt.trim(),'SEAT_RECEIPT_MISSING');
  }
  for(const d of ['C:/','D:/']) {const fs=await statfs(d,{bigint:true});assert.ok(fs.bavail*fs.bsize>=10n*1024n**3n,'DISK_GATE');}
  for(const key of ['N3H_NEW_OPENAI_KEY','N3H_NEW_DEEPSEEK_KEY']) assert.ok(process.env[key],'PRIVATE_LOADER_UNAVAILABLE');
}


function mockExchange(ctx) {
  return async(url,init)=>{
    assert.ok(Buffer.from(init.body).equals(ctx.wireBytes),'TRANSPORT_BYTES_DRIFT');
    assert.equal(url,terms.models[ctx.cell.model].endpoint);
    if(lostDrill) process.exit(74); // Isolated test: durable send, before durable response.
    const prose=['【LV01 离线传输夹具】',...(ctx.cell.arm==='N3-H'?ctx.brief.anchors.filter(a=>a.required).map(a=>'[['+(a.allowedFrame==='narration'?'F':'Q')+':'+a.ref+']]'):[])].join('\n\n');
    const data=ctx.profile.kind==='responses'?{model:ctx.cell.model,service_tier:'default',status:'completed',
      usage:{input_tokens:118,output_tokens:18},output:[{type:'message',content:[{type:'output_text',text:prose}]}]}:
      {model:ctx.cell.model,usage:{prompt_tokens:118,completion_tokens:18},choices:[{finish_reason:'stop',message:{content:prose}}]};
    return Response.json(data,{headers:{'x-request-id':'lv01-fixture-'+ctx.cell.order}});
  };
}

async function runCell(ctx) {
  const {repo,cell,target,ns,pool,job,profile,encode}=ctx;
  const get=()=>book.prepare('select * from cells where ord=?').get(cell.order);
  const settle=async(attempt,response)=>{
    const stored=get();
    assert.equal(stored.attempt,attempt);
    assert.deepEqual(JSON.parse(stored.capture),JSON.parse(JSON.stringify(response)));
    const fee=usdMeter(response,cell,terms.models[cell.model],simulated);
    const accounting=json(fee);
    book.prepare('insert into settlement(ord,attempt,accounting) values(?,?,?) on conflict(ord) do nothing').run(cell.order,attempt,accounting);
    const previous=book.prepare('select attempt,accounting from settlement where ord=?').get(cell.order);
    assert.equal(previous.attempt,attempt);
    assert.equal(previous.accounting,accounting,'SETTLEMENT_DRIFT');
    return attempt;
  };
  let record=get(),current=await job();
  if(record?.outcome) return JSON.parse(record.outcome);
  if(record) {
    assert.equal(record.wire,cell.wireSha256);assert.equal(current.attempt,record.attempt,'HOST_JOURNAL_DRIFT');
    if(!record.capture && current.evidence) {
      assert.equal(current.evidence.trace.attemptId,record.attempt);
      book.prepare('update cells set capture=? where ord=?').run(JSON.stringify(current.evidence),cell.order);
    }
    if(!get().capture) {
      book.prepare("update cells set stop='OUTCOME_OR_COST_UNKNOWN' where ord=?").run(cell.order);
      throw Error('OUTCOME_OR_COST_UNKNOWN_NO_RESEND');
    }
    // A file-backed capture survives a process crash before repository.receive.
    if(current.state==='IN_FLIGHT') await repo.receive(current,JSON.parse(get().capture));
    current=await job();
    await settle(current.attempt,JSON.parse(get().capture));
    if(current.state==='RAW_RECEIVED') {
      await repo.acknowledgeSettlement(current.attempt,current.attempt);
      await repo.finishOne(target);
    }
  } else {
    assert.ok(current.attempts===0 && !current.attempt && ['WITHHELD','QUEUED'].includes(current.state),'ALREADY_CLAIMED');
    await pool.query("update "+ns+".jobs set state='QUEUED' where save_id=$1 and request_key=$2 and state='WITHHELD' and attempts=0 and artifact is null",[target.save,target.turn]);
    const connection=simulated?{kind:'simulated',fetch:mockExchange(ctx)}:{kind:'official',credential:()=>process.env[profile.kind==='responses'?'N3H_NEW_OPENAI_KEY':'N3H_NEW_DEEPSEEK_KEY']};
    const exchange=httpExchange(profile,connection);
    const adapter=wireDraftProvider(profile,async(wire,signal,attempt)=>{
      assert.ok(Buffer.from(JSON.stringify(wire)).equals(ctx.wireBytes),'FINAL_BYTES_DRIFT');
      return exchange(wire,signal,attempt);
    });
    const sender=async(request,signal,attempt)=>{
      const reply=await adapter(request,signal,attempt);
      assert.equal(reply.trace.wireHash,'sha256:'+cell.wireSha256);
      assert.equal(reply.trace.attemptId,attempt);
      assert.equal(reply.source,simulated?'simulated-provider':'official-provider');
      const saved=book.prepare('update cells set capture=? where ord=? and attempt=? and capture is null').run(JSON.stringify(reply),cell.order,attempt);
      assert.equal(saved.changes,1,'CAPTURE_IDENTITY');
      if(simulated && process.env.LV01_TEST_CRASH_CAPTURE===String(cell.order)) process.exit(73);
      return reply;
    };
    sender.encodeWire=encode;
    const reserve=async(attempt,req)=>{
      assert.equal(hash(encode(req)),cell.wireSha256);
      if(!simulated) await ready();
      const existing=rows();
      assert.ok(existing.length<24 && existing.every(r=>r.outcome && !r.stop),'OPEN_EXPOSURE');
      const paid=existing.reduce((sum,r)=>sum+r.reserveNano,0); // Retain the full signed reserve, including any regional premium.
      assert.ok(paid+reserveFor(cell)<=1e8,'USD_DISPATCH_CAP');
      book.prepare('insert into cells(ord,wire,attempt,reserveNano) values(?,?,?,?)').run(cell.order,cell.wireSha256,attempt,reserveFor(cell));
    };
    const worker=new ctx.NarrativeN3Worker(repo,sender,90000,settle,reserve);
    await worker.drain(1,target);
  }
  record=get();current=await job();
  assert.ok(record,'NO_ATTEMPT');
  if(!record.capture) {book.prepare("update cells set stop='UNKNOWN' where ord=?").run(cell.order);throw Error('UNKNOWN_NO_RESEND');}
  const e=JSON.parse(record.capture);
  const view=await repo.read(current.owner_id,target.save,target.turn);
  await settle(record.attempt,e);
  const fee=JSON.parse(book.prepare('select accounting from settlement where ord=?').get(cell.order).accounting);
  const delivered=view?.artifact?.renderedProse??'';
  const issue=e.protocolError || (current.state==='OUTCOME_UNKNOWN' || e.finish==='unknown' ? 'OUTCOME_UNKNOWN' : e.identity!=='accepted'?'SERVED_MODEL_DRIFT':
    !Number.isSafeInteger(e.inputTokens)||!Number.isSafeInteger(e.outputTokens)||e.inputTokens>8192||e.outputTokens>2048?'USAGE_OUTSIDE_WINDOW':
    !simulated && profile.kind==='responses' && JSON.parse(e.raw.body).service_tier!=='default'?'TIER_UNVERIFIED':
    fee.actualUSD===null?'COST_UNKNOWN':fee.actualUSD>terms.models[cell.model].perCell?'RESERVATION_EXCEEDED':null);
  const row={order:cell.order,wireSha256:cell.wireSha256,attempt:record.attempt,servedModel:e.servedModel,
    inputTokens:e.inputTokens,outputTokens:e.outputTokens,costUSD:fee.actualUSD,conditionalTariffUSD:fee.localReservedUSD,costBasis:fee.basis,invoiceUSD:fee.invoiceUSD,
    finishReason:e.finish,latencyMs:Date.parse(e.trace.completedAt)-Date.parse(e.trace.startedAt),trace:e.trace,
    rawResponseSha256:e.raw.capture?.prefixSha256??null,inner:e.content,delivered,feedback:view?.feedback??current.feedback,
    clearedFactExcerpts:factSample({feedback:[],inner:'',delivered:'',state:'evidence'},ctx.brief,ctx.wire,ctx.trace).sources.map(({kind,quote})=>({kind,quote})),
    diagnostics:view?.artifact?.diagnostics??[],state:delivered?'DELIVERED':e.finish==='refusal'?'REFUSED':e.finish==='unknown'?'UNKNOWN':e.content?'FEEDBACK_ONLY':'EMPTY',issue};
  book.prepare('update cells set outcome=?,stop=? where ord=?').run(json(row),issue,cell.order);
  return row;
}

async function run(){
  const lock=await pools[0].connect();
  try {
    assert.ok((await lock.query("select pg_try_advisory_lock(46182026) as ok")).rows[0].ok,'LV01_ACTIVE');
    if(mode==='admission') {
      try {await ready();return {status:'ADMITTED',dispatches:0};}
      catch(error) {return {status:'BLOCKED',gate:error.code==='ENOENT'?'OWNER_READINESS_RECEIPTS_MISSING':error.message,dispatches:0};}
    }
    if(mode.startsWith('inspect')) {
      let hostAttempts=0;
      for(const cell of manifest.cells) {const ctx=await context(cell);hostAttempts+=(await ctx.job()).attempts;}
      return {newModelCalls:0,hostAttempts,journalReservations:rows().length,workerWireMatches:24};
    }
    if(mode.endsWith('verdict')) {
      const reply=await parse(process.argv[3]);
      const p=book.prepare("select * from pairs where verdict is null or decision='HOLD' order by pair limit 1").get();
      assert.ok(p,'NO_PENDING_PRECHECK');
      const decision=verifyVerdict(JSON.parse(p.packet),reply);
      book.exec('begin immediate');
      try {
        book.prepare('insert into prechecks(pair,sha,verdict,decision) values(?,?,?,?)').run(p.pair,hash(json(reply)),json(reply),decision);
        book.prepare('update pairs set verdict=?,decision=? where pair=?').run(json(reply),decision,p.pair);
        book.exec('commit');
      } catch (error) {book.exec('rollback');throw error;}
      return {pair:p.pair,decision};
    }
    if(rows().some(r=>r.stop)) return {status:'STOPPED',exposureRetained:true};
    const pairs=book.prepare('select * from pairs order by pair').all();
    const pending=pairs.find(p=>p.decision!=='RELEASE');
    if(pending) return {status:pending.decision??'AWAITING_F1',pair:pending.pair};
    if(pairs.length===12) return {status:'COMPLETE',calls:rows().length};
    if (!simulated) await ready();
    const n=pairs.length+1;
    const samples=[];
    for(const cell of manifest.cells.slice(2*(n-1),2*n)) {
      const ctx=await context(cell);
      const row=await runCell(ctx);
      samples.push(factSample(row,ctx.brief,ctx.wire,ctx.trace));
      if(row.issue) return {status:row.issue,order:cell.order,exposureRetained:row.costUSD===null};
    }
    const material=packet(n,samples);
    const serialized=json(material);
    book.prepare('insert into pairs(pair,packet) values(?,?)').run(n,serialized);
    return {pair:n,status:'AWAITING_F1',packetSha256:hash(serialized)};
  } finally {await lock.query('select pg_advisory_unlock_all()');lock.release();}
}

try {
  console.log(JSON.stringify(await run()));
} finally {
  // Recreate any missing handoff files after a crash without touching network dispatch.
  for(const p of book.prepare('select pair,packet from pairs order by pair').all()){
    const path=join(folder,'F1-pair-'+String(p.pair).padStart(2,'0')+'.json');
    try {await writeFile(path,p.packet,{flag:'wx'});}
    catch(error){if(error.code!=='EEXIST') throw error;assert.equal(await readFile(path,'utf8'),p.packet);}
  }
  for(const p of book.prepare('select pair,packet from pairs order by pair').all()){
    const material=JSON.parse(p.packet);
    const template={reviewerId:'LV01-F1',packetSha256:hash(p.packet),decision:null,rows:material.samples.map(s=>({id:s.id,claims:[]}))};
    const path=join(folder,'F1-pair-'+String(p.pair).padStart(2,'0')+'-blank.json');
    try {await writeFile(path,json(template),{flag:'wx'});}
    catch(error){if(error.code!=='EEXIST') throw error;assert.equal(await readFile(path,'utf8'),json(template));}
  }
  book.close();await Promise.all(pools.map(p=>p.end()));
}
