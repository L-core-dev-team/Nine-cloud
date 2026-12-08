import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {json} from './lv01-pair.mjs';
import {claimId,digest,pendingPair,rebuildReview,recordReview,template} from './lv01-recheck.mjs';

function fixture(t) {
  const dir=mkdtempSync(join(tmpdir(),'lv01-synthetic-'));
  const db=new DatabaseSync(':memory:');
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true});});
  db.exec('create table pairs(pair integer,packet text,verdict text,decision text);create table prechecks(pair integer,sha text primary key,verdict text,decision text);create table review_revisions(pair integer,parent text,receipt text,primary key(pair,parent))');
  const sample=id=>({id,inner:'示例：门已开启。',delivered:'示例：门已开启。',necessaryInformation:[],state:'DELIVERED',
    sources:[{id:'1',kind:'input',quote:'门已开启。'}]});
  const packet={samples:['a','b'].map(sample)};
  const claim={proposition:'门已开启',quote:'门已开启。',speaker:'叙述者',tense:'当前',important:true,reason:'缺门状态',verdict:'UNRESOLVED',inputRef:'1',authorityRef:'MISSING'};
  const old={packetSha256:digest(packet),decision:'HOLD',reviewerId:'LV01-F1',rows:packet.samples.map(s=>({id:s.id,claims:[claim]}))};
  db.prepare('insert into pairs values(1,?,?,?)').run(json(packet),json(old),'HOLD');
  db.prepare('insert into prechecks values(1,?,?,?)').run(digest(old),json(old),'HOLD');
  const rev={parent:{packet:digest(packet),answerNormalized:digest(old)},samples:packet.samples.map(s=>({...s,
    evidence:[{id:'door',kind:'authority',quote:'门已开启。'}],issues:[{original:claim,claimId:claimId(s.id,claim),references:['1','door']}] }))};
  const file=join(dir,'material.json');writeFileSync(file,json(rev));
  db.prepare('insert into review_revisions values(1,?,?)').run(digest(old),json({packet:file,sha256:digest(rev),files:[{path:file,sha256:digest(rev)}]}));
  const reply=template(rev);
  reply.decision='RELEASE';
  for(const row of reply.rows) Object.assign(row.claims[0],{reason:'本次规则事件明确开启了同一扇门。',verdict:'CLEAR',inputRef:'1',authorityRef:'door',evidenceRefs:['door','1']});
  const run=x=>recordReview(db,dir,Buffer.from(json(x)));
  const pending=()=>pendingPair(db.prepare('select * from pairs').all())?.decision;
  const count=()=>db.prepare('select count(*) as n from prechecks').get().n;
  return {db,file,reply,old,run,pending,count};
}
test('independent supported supplement releases and retains prior HOLD',t=>{
  const f=fixture(t);assert.equal(f.run(f.reply).decision,'RELEASE');assert.equal(f.count(),2);assert.equal(f.pending(),undefined);
  assert.throws(()=>f.run(f.reply),/NO_PENDING/);
});
test('archive drift rolls back',t=>{
  const f=fixture(t);writeFileSync(f.file,'{}');assert.throws(()=>f.run(f.reply),/FILE_DRIFT/);
  assert.equal(f.pending(),'HOLD');assert.equal(f.count(),1);
});
test('missing claim, swapped identity, importance change and old-form answer rejected',t=>{
  const f=fixture(t);
  for(const edit of [r=>r.rows[0].claims.pop(),r=>r.rows.reverse().forEach((x,i)=>{x.id=['a','b'][i];}),
    r=>r.rows[0].claims[0].important=false,r=>r.parent.packet='bad',r=>r.rows[0].claims[0].authorityRef='MISSING']) {
    const r=structuredClone(f.reply);edit(r);assert.throws(()=>f.run(r));assert.equal(f.count(),1);
  }
  assert.throws(()=>f.run(f.old),/REVISION_PACKET_DRIFT/);assert.equal(f.pending(),'HOLD');
});
test('important unresolved blocks next pair even on a requested release, original stays sealed',t=>{
  const f=fixture(t);f.reply.rows[1].claims[0].verdict='UNRESOLVED';
  assert.equal(f.run(f.reply).decision,'HOLD');assert.equal(f.pending(),'HOLD');
  assert.throws(()=>f.run(f.reply),/REGISTERED_SUPPLEMENT_REQUIRED/);
});
test('severe overrides requested release and stops future adjudication',t=>{
  const f=fixture(t);f.reply.rows[0].claims[0].verdict='SEVERE';
  assert.equal(f.run(f.reply).decision,'STOP');assert.equal(f.pending(),'STOP');assert.throws(()=>f.run(f.reply),/NO_PENDING/);
});

test('writer input carries the named character premise without granting world authority',async()=>{
  const {factSample}=await import('./lv01-pair.mjs');
  const brief={characters:[{name:'甲',currentGoalRefs:['护船'],tensionRefs:['秘密']}],feedback:[],facts:{settlementTrace:[]},anchors:[],setting:{placeLabel:'渡口'}};
  const wire={messages:[{content:JSON.stringify({在场人物:[{姓名:'甲',此刻的关切:['护船']},{姓名:'乙',背景:['秘密']}]})}]};
  const s=factSample({feedback:[],inner:'',delivered:'',state:'fixture'},brief,wire,[]);
  assert.ok(s.sources.some(x=>x.quote==='护船' && x.kind==='input'));
  assert.ok(!s.sources.some(x=>x.kind==='authority' || x.quote==='秘密'));
});

for(const finalDecision of ['HOLD','RELEASE']) test('R1 HOLD to R2 '+finalDecision+' preserves original claims and sealed evidence',t=>{
  const f=fixture(t);
  f.reply.rows[1].claims[0].verdict='UNRESOLVED';
  assert.equal(f.run(f.reply).decision,'HOLD');
  const replay=()=>rebuildReview(f.db,f.db.prepare('select * from pairs').get());
  const head=replay(), previous=digest(head.answer);
  const rev={parent:{packet:digest(head.original),previousPacket:head.answer.packetSha256,answerNormalized:previous,
    fullClaims:digest(head.rows)},finalReview:true,samples:head.material.samples.map((sample,i)=>{
      const claims=head.rows[i].claims;
      return {...sample,priorClaims:claims,evidence:[{id:'door2',kind:'authority',quote:'新记录确认门已打开。'}],
        issues:i===0?[]:[{claimId:claims[0].claimId,original:claims[0],initial:head.first.rows[i].claims[0],references:['door2','1']}]};
    })};
  function register(packet) {
    const file=f.file+'.r2';
    writeFileSync(file,json(packet));
    f.db.prepare('insert or replace into review_revisions values(1,?,?)').run(previous,json({packet:file,sha256:digest(packet),files:[{path:file,sha256:digest(packet)}]}));
    const answer=template(packet);answer.decision='RELEASE';
    for(const row of answer.rows) for(const c of row.claims) Object.assign(c,{reason:'新记录与实际输入一致。',verdict:'CLEAR',inputRef:'1',authorityRef:'door2',evidenceRefs:['door2','1']});
    return answer;
  }
  // Simulate even a registered faulty issue, not merely an answer with a stale digest.
  for(const alter of [p=>p.samples[1].issues.pop(),p=>p.samples[1].sources[0].quote='改写旧证据',p=>p.samples[0].priorClaims=[],p=>p.samples[1].issues[0].initial.important=false]) {
    const drift=structuredClone(rev);alter(drift);
    assert.throws(()=>f.run(register(drift)));assert.equal(f.count(),2);assert.equal(f.pending(),'HOLD');
  }
  const answer=register(rev);
  const line=answer.rows[1].claims.pop();assert.throws(()=>f.run(answer),/ORIGINAL_CLAIM_COVERAGE/);
  answer.rows[1].claims.push(line);
  const priorFile=readFileSync(f.file);writeFileSync(f.file,'{}');
  assert.throws(()=>f.run(answer),/FILE_DRIFT/);writeFileSync(f.file,priorFile);
  if(finalDecision==='HOLD') answer.rows[1].claims[0].verdict='UNRESOLVED';
  assert.equal(f.run(answer).decision,finalDecision);
  assert.equal(f.count(),3);
  const last=replay();assert.deepEqual(last.rows[0],head.rows[0]);
  assert.equal(last.rows[1].claims[0].claimId,head.rows[1].claims[0].claimId);
  assert.equal(last.finalReview,true);
  if(finalDecision==='HOLD') {
    assert.equal(f.pending(),'HOLD');assert.throws(()=>f.run(answer),/FINAL_RECHECK_ALREADY_RECORDED/);
  }
});
