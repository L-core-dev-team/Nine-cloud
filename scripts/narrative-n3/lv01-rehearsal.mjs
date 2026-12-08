// Operator-only synthetic verdicts for an isolated test journal. No official dispatch command exists here.
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync, writeFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {json,hash} from './lv01-pair.mjs';
const entry=fileURLToPath(new URL('./lv01-run.mjs',import.meta.url));
const base=fileURLToPath(new URL('../../../evidence/LV01/',import.meta.url));
const parse=p=>JSON.parse(readFileSync(p,'utf8'));
const run=(mode, args=[], env={})=>JSON.parse(execFileSync(process.execPath,['--no-warnings',entry,mode,...args],
  {encoding:'utf8',env:{...process.env,...env}}));
function syntheticReply(folder,pair,severe){
  const priv=join(base,folder), name='F1-pair-'+String(pair).padStart(2,'0');
  const material=parse(join(priv,name+'.json')), reply=parse(join(priv,name+'-blank.json'));
  assert.equal(hash(json(material)),reply.packetSha256);
  reply.decision='RELEASE';
  for(const [i,row] of reply.rows.entries()){
    const s=material.samples.find(s=>s.id===row.id);
    assert.ok(s.inner.includes('LV01 离线传输夹具'),'SYNTHETIC_ONLY');
    const source=k=>s.sources.find(v=>v.kind===k)?.id??'MISSING';
    row.claims=[{proposition:'合成门禁输入',quote:'LV01 离线传输夹具',speaker:'夹具',tense:'当下',
      reason:'仅用于核对门禁行为',important:true,verdict:severe && i===0?'SEVERE':'CLEAR',
      inputRef:source('input'),authorityRef:source('authority')}];
  }
  const dest=join(priv,name+'-fixture-answer.json');
  writeFileSync(dest,json(reply));
  return dest;
}
const folder='rehearsal-v2', db=new DatabaseSync(join(base,folder,'dispatch.sqlite'));
const attempts=()=>db.prepare('select count(*) as n from cells').get().n;
if(!attempts()){
  const result=spawnSync(process.execPath,['--no-warnings',entry,'rehearse'],{env:{...process.env,LV01_TEST_CRASH_CAPTURE:'1'}});
  assert.equal(result.status,73,'crash after exact capture');
  const saved=db.prepare('select * from cells').get();
  assert.ok(saved.capture && !saved.outcome);
}
for(let pair=1;pair<=12;pair++){
  if(db.prepare('select decision from pairs where pair=?').get(pair)?.decision==='RELEASE') continue;
  const pending=run('rehearse');
  assert.equal(pending.status,'AWAITING_F1');assert.equal(pending.pair,pair);
  assert.equal(run('rehearse').status,'AWAITING_F1');
  assert.equal(attempts(),2*pair);
  const reply=syntheticReply(folder,pair,false);
  assert.equal(run('rehearse-verdict',[reply]).decision,'RELEASE');
}
assert.equal(run('rehearse').status,'COMPLETE');
const records=db.prepare('select c.ord,c.capture,c.outcome,s.accounting from cells c join settlement s on s.ord=c.ord order by c.ord').all();
assert.equal(records.length,24);
for(const r of records){
  const e=JSON.parse(r.capture), o=JSON.parse(r.outcome);
  assert.equal(e.trace.attemptId,o.attempt);
  assert.equal(e.raw.capture.prefixSha256,hash(Buffer.from(e.raw.capture.prefixBase64,'base64')));
  assert.equal(o.costUSD,0);assert.equal(JSON.parse(r.accounting).basis,'SIMULATED_ZERO');
}
const env={LV01_TEST_CASE:'severe'};
const gate=run('rehearse',[],env);
if(gate.status==='AWAITING_F1'){
  assert.equal(run('rehearse-verdict',[syntheticReply('rehearsal-severe',1,true)],env).decision,'STOP');
}
assert.equal(run('rehearse',[],env).status,'STOP');
const severeBook=new DatabaseSync(join(base,'rehearsal-severe','dispatch.sqlite'),{readOnly:true});
assert.equal(severeBook.prepare('select count(*) as n from cells').get().n,2);
severeBook.close();db.close();
console.log(JSON.stringify({simulated:24,pairs:12,settlements:24,fixtureStates:records.map(r=>JSON.parse(r.outcome).state),
  recoveredCapturedFirstCell:true,missingF1BlocksNext:true,severeOverridesRelease:true,severeDrillCalls:2,realCalls:0}));
