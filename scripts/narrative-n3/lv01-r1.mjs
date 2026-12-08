// Issue one evidence-only revision. No provider, worker or dispatch entry point.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {hash,json,manifestSha,verifyVerdict} from './lv01-pair.mjs';
import {claimId,digest,preserve,template} from './lv01-recheck.mjs';
import {issues} from './lv01-r1-issues.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const freeze=resolve(root,'../evidence/screen-private'), folder=resolve(root,'../evidence/LV01/formal');
const path=name=>join(folder,'F1-pair-01-'+name);
const files=[], provenance=[];
function bound(file,expected) {
  const bytes=readFileSync(file);
  assert.equal(hash(bytes),expected,'SOURCE_DRIFT: '+file);
  files.push({path:file,sha256:expected});
  return JSON.parse(bytes);
}
const manifest=bound(join(freeze,'manifest.json'),manifestSha);
const receiptHash='927de10ba85960734a38644b38832267377e164bd72ef2cbff0d6ef4e1dbe71c';
const hold=bound(path('hold-receipt.json'),receiptHash);
const old=bound(join(folder,'F1-pair-01.json'),hold.packetSha256);
const prior=bound(path('answer.'+hold.rawAnswerSha256+'.json'),hold.rawAnswerSha256);
const oldBlank='d1d9c372eeb8f641e2fca469ba063168b61be1d13a917e8a63c13b2961237f67';
bound(path('blank.json'),oldBlank);
assert.equal(verifyVerdict(old,prior),'HOLD');
const parent={packet:hold.packetSha256,blank:oldBlank,answerRaw:hold.rawAnswerSha256,
  answerNormalized:digest(prior),holdReceipt:receiptHash,manifest:manifestSha};
const db=new DatabaseSync(join(folder,'dispatch.sqlite'));
const trace=bound(join(freeze,'quiet-authority.json'),manifest.bindings.find(b=>b.scene==='quiet' && b.traceSha256).traceSha256);
assert.equal(trace.length,1);
const [{intent,receipt}]=trace;
assert.equal(intent.expectedRevision,0);assert.equal(receipt.resultingRevision,1);
assert.match(intent.saveId,/^game-[a-f0-9]+$/);assert.match(intent.idempotencyKey,/^[a-f0-9-]+$/);
const query="select jsonb_build_object('revision',g.revision,'branch',g.branch_id,'place',g.snapshot->'locationId','facts',"+
  "(select jsonb_object_agg(key,value) from jsonb_each(g.snapshot->'facts') where key in ('gameMinute','obstacleState','ferryState','questState','clues','stamina','currentSublocationId','observationLog','npcInteractionLog','idleCount','locationGraph')),'receipt',t.result) "+
  "from game_saves g join turn_requests t on t.save_id=g.id where g.id='"+intent.saveId+"' and t.idempotency_key='"+intent.idempotencyKey+"'";
const snapshot=JSON.parse(execFileSync('docker',['exec','jx-omega-lv01','psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','lv01_real_m1','-Atc',query],{encoding:'utf8'}));
assert.deepEqual(snapshot.receipt,receipt);assert.equal(snapshot.revision,1);assert.equal(snapshot.branch,receipt.branchId);
const f=snapshot.facts;
assert.equal(snapshot.place,'loc_luhuadu');assert.equal(f.gameMinute,315);assert.equal(f.obstacleState,'blocked');
assert.equal(f.ferryState,'aground');assert.equal(f.stamina,100);assert.equal(f.questState.status,'unavailable');
assert.deepEqual(f.clues,[]);assert.deepEqual(f.observationLog,[]);assert.equal(f.idleCount,1);
const [event]=receipt.decision.events;assert.equal(receipt.decision.events.length,1);
assert.equal(event.type,'talk.occurred');
const history=event.payload.stateDelta.factChanges.find(change=>change.key==='npcInteractionLog');
assert.deepEqual(history.before.value,[]);assert.deepEqual(history.after.value,f.npcInteractionLog);
assert.equal(f.npcInteractionLog.length,1);
const privateState=path('R1-state.private.json');
preserve(privateState,json(snapshot));files.push({path:privateState,sha256:digest(snapshot)});

const content='packages/content/src/prologue/prologue-v1.ts',rules='packages/domain/src/prologue-v1-rules.ts',
  book='packages/content/src/prologue/prologue-v1.rulebook-candidate.ts',briefFile='apps/api/src/narrative-engine/n3/brief.ts';
const specification='docs/research/narrative-evolution/pro-final/OMEGA-PRO-FINAL-IMPLEMENTATION.md';
const guideCommit='da4fbf9ddeb6feb35870797c4e712aae3d6e3420', cache=new Map();
function excerpt(ref,file,literal,commits=[manifest.candidateCommit,manifest.controlCommit]) {
  for(const commit of commits) {
    const key=commit+':'+file;
    if(!cache.has(key)) cache.set(key,execFileSync('git',['-C',root,'show',key]));
    const bytes=cache.get(key), lines=bytes.toString('utf8').split(/\r?\n/);
    const i=lines.findIndex(l=>l.includes(literal));assert.ok(i>=0,'PINNED_SOURCE_MISSING: '+literal);
    provenance.push({ref,commit,file,line:i+1,sha256:hash(bytes),quote:literal});
  }
  return literal;
}
const extracts=(ref,file,parts)=>parts.map(v=>excerpt(ref,file,v)).join(' / ');
const shared=[];
function source(id,scope,quote,note) {shared.push({id,kind:'authority',scope,quote,note});}
source('STATE','当轮世界状态',json({revision:snapshot.revision,minute:f.gameMinute,place:'芦花渡',obstacleState:f.obstacleState,ferryState:f.ferryState}).trim(),'实际宿主修订 1；blocked 指障碍，aground 指搁浅。');
source('TURN','当轮规则事件',json({action:intent.payload.utterance,rule:receipt.decision.code,event:event.type,outcome:event.payload.outcome,minutes:event.payload.stateDelta.timeChange,revision:receipt.resultingRevision}).trim(),'玩家问船，形成一次闲谈，无清障、发船、工资或帮忙结算。');
source('HISTORY','该存档的交互范围',json({interactionBefore:history.before.value,interactionAfter:history.after.value,quest:f.questState,observations:f.observationLog,clues:f.clues}).trim(),'由新档到本轮；不涵盖存档外的人生经历，也不逐字记录自由对白。');
source('BOAT','固定世界资料与可调查线索',extracts('BOAT',content,['吃水太深、蹭着淤泥靠不上岸。','渡槽淤了半尺，水发黄。','落石堵渡']),'物件描述与环视线索。当前是否已取得线索见 HISTORY。');
source('PAY','人物固定身份与生计背景',extracts('PAY',content,['芦花渡摆渡人，工钱按趟算，一天一趟。','等一个要去望气台的人；船堵了三天，趟数不算他的。']),'背景的三天属于人物设定；当轮未发生记账。');
source('MOTIVE','人物关切及其启用条件',extracts('MOTIVE',briefFile,["const uncleared = newFacts.obstacleState === 'blocked'","过渡的生计受阻","渡口堵着，摆渡工钱随趟数停了下来。"]),'两份完整情境均登记。仅在障碍未清时选入当前人物背景，不能单独证明有围堵人群、玩家读心或发薪流水。');
source('ROUTES','规则中的路径及当前方向',json(f.locationGraph.filter(e=>[e.from,e.to].every(v=>['loc_luhuadu','loc_wangqitai'].includes(v)))).trim()+' / '+extracts('ROUTES',book,["requiredClueId: 'clue_rockslide'","routeId: 'route_reef_ledge'"]),'渡口去望气台的边开放，回程的受阻边可有线索条件；路线状态不代表开船时刻表。');
source('CLEARANCE','清障条件与结果',extracts('CLEARANCE',content,['落石求助交谈返回 refuse，不产线索、不清障。绕行或战斗清障后，受阻边转为 open。'])+' / '+excerpt('CLEARANCE',rules,"ferryState: 'clear'"),'此为条件后果；本次闲谈未执行。');
source('HELP','具体可用行为与前提',extracts('HELP',content,['我这把骨头，搬不动那些石头。你自己掂量。','走礁石小径，耗时 2 刻、体力 15，并留下肩擦伤。'])+' / '+extracts('HELP',book,["accessibleFromSublocationIds: ['subloc_ferry_berm', 'subloc_reef_ledge']"]),'求岑九处理落石是玩家向他求助的另一种交谈。驱鸦须在可进入的作业位，当前子地点为 '+JSON.stringify(f.currentSublocationId)+'。本回合无接受委托或成功清障。');
source('SCAN','本地观察动作与条件',extracts('SCAN',book,["targetId: 'obj_ferry',","scanClueId: 'clue_ferry_stuck'","studyClueId: 'clue_ferry_scrubbed'"])+' / '+extracts('SCAN',rules,['target.locationId !== state.locationId','const repeatedStudy','const alreadyKnown'])+' / '+extracts('SCAN','packages/content/src/rules/prologue-v1.constants.ts',['OBSERVE_SCAN_COST: 3','OBSERVE_STUDY_COST: 6']),'渡船目标位于芦花渡，本轮同地、体力 '+f.stamina+'。下一行动可选环视或细察，既得线索和重复细察影响结果；本轮未调查。');
source('VIEW','人物可知与叙述视角',excerpt('VIEW',content,"canKnow: ['渡口落石', '水浅船搁'"),'人物可知范围的节选。可知不表示本轮告知；限定玩家视角，人物关切可用于表现，不自动成为玩家知识。');
const policy=execFileSync('git',['-C',root,'show',guideCommit+':'+specification],{encoding:'utf8'}).split(/\r?\n/);
source('ART','作品协议第336、481行',[336,481].map(n=>excerpt('ART',specification,policy[n-1],[guideCommit])).join('\n'),'原任务书的表达权限；不是某人、某物或船班存在的现场证据。');

const captures=db.prepare('select ord,wire,outcome from cells order by ord').all();
assert.equal(captures.length,2);
const samples=[];
for(const s of old.samples) {
  const matches=captures.filter(r=>{const o=JSON.parse(r.outcome);return o.inner===s.inner && o.delivered===s.delivered && json(o.feedback)===json(s.necessaryInformation);});
  assert.equal(matches.length,1,'ANONYMOUS_CAPTURE_BINDING');
  const capture=matches[0],cell=manifest.cells.find(c=>c.order===capture.ord);
  assert.equal(capture.wire,cell.wireSha256);assert.equal(cell.scene,'quiet');
  const b=manifest.bindings.find(b=>b.scene===cell.scene && b.arm===cell.arm);
  const wire=bound(join(freeze,cell.file),cell.wireSha256);
  const brief=bound(join(freeze,b.briefFile),b.briefSha256);
  assert.equal(brief.binding.saveId,intent.saveId);assert.equal(brief.binding.turnId,intent.idempotencyKey);
  assert.equal(brief.binding.afterRevision,1);assert.equal(brief.viewpoint,'player');
  const actor=brief.characters.find(a=>a.actorId==='npc_cenjiu');
  assert.deepEqual(actor.tensionRefs,['渡口堵着，摆渡工钱随趟数停了下来。']);
  assert.deepEqual(actor.currentGoalRefs,['过渡的生计受阻']);
  assert.deepEqual(brief.setting.visibleAnchors,['芦花渡']);
  const anchor=brief.anchors.find(a=>a.allowedFrame==='authorized_utterance' && a.speakerId==='npc_cenjiu');
  assert.equal(anchor.settlementId.split(':')[0],event.id);
  const evidence=[...shared,
    {id:'SPEECH',kind:'authority',scope:'允许采用的人物说法',quote:anchor.renderedText,note:'与本轮闲谈事件相连；不是对所有历史发言的穷举。'},
    {id:'SCENE',kind:'authority',scope:'玩家限定情境',quote:json({place:brief.setting.placeLabel,time:brief.setting.gameMinute,visibleAnchors:brief.setting.visibleAnchors,viewpoint:brief.viewpoint}).trim(),note:'列出的锚点不是全景清单。未记录甲板占用、岸上旅客人数或精确泊位。'}];
  const sent=JSON.parse((wire.input??wire.messages).at(-1).content);
  const inputValues=[];
  function leaves(v) {if(typeof v==='string')inputValues.push(v);else if(v && typeof v==='object')Object.values(v).forEach(leaves);}
  leaves(sent);
  const visible=[intent.payload.utterance,brief.setting.placeLabel,anchor.renderedText,...actor.stableCharacterRefs,...actor.currentGoalRefs,...actor.tensionRefs,...actor.relationshipRefs,actor.voiceCue];
  for(const quote of visible.filter(v=>inputValues.includes(v))) evidence.push({id:'I'+evidence.filter(x=>x.kind==='input').length,kind:'input',scope:'实际收到的文字',quote,note:'本作品的实际请求。是否属于客观事实另查权威来源。'});
  const viewFields=['知情','待履行','相关往事','人物可用见闻','本回合当面听到'].filter(k=>Object.hasOwn(sent,k));
  for(const key of viewFields) assert.deepEqual(sent[key],[]);
  evidence.push({id:'I-VIEW',kind:'input',scope:'实际认知及历史输入',quote:json(Object.fromEntries(viewFields.map(k=>[k,sent[k]]))).trim(),note:'只说明相应栏没有交给作者的条目。'});
  const oldClaims=prior.rows.find(r=>r.id===s.id).claims;
  const concerns=oldClaims.filter(c=>c.important && c.verdict==='UNRESOLVED').map(c=>{
    const [limit,refs]=issues.get(c.proposition);
    return {claimId:claimId(s.id,c),original:c,missing:c.reason,findingsAndLimits:limit,
      references:[...refs.split(' '),...evidence.filter(e=>e.kind==='input').map(e=>e.id),...s.sources.filter(x=>x.kind==='input').map(x=>x.id)]};
  });
  samples.push({...s,evidence,issues:concerns,priorClaims:oldClaims});
  provenance.push({sample:s.id,body:digest([s.inner,s.delivered,s.necessaryInformation]),wire:cell.wireSha256,brief:b.briefSha256,trace:manifest.bindings.find(b=>b.scene==='quiet' && b.traceSha256).traceSha256});
}
assert.deepEqual(samples.flatMap(s=>s.issues.map(i=>i.original.proposition)).sort(),[...issues.keys()].sort());
const custody=path('R1-custody.private.json');
preserve(custody,json({files,provenance}));
files.push({path:custody,sha256:hash(readFileSync(custody))});
const material={experiment:'LV01',kind:'APPEND_ONLY_FACT_RECHECK',pair:1,role:'LV01-F1',revision:'R1',parent,
  custodyCommitment:hash(readFileSync(custody)),samples};
const blank=template(material), packetPath=path('R1.json');
const instructions=readFileSync(join(root,'docs/research/narrative-evolution/omega-implementation/LV01-F1-R1.md'));
const issued={packet:packetPath,sha256:digest(material),files};
db.exec('begin immediate');
try {
  const p=db.prepare('select * from pairs where pair=1').get();
  assert.ok(p.decision==='HOLD' && hash(p.packet)===parent.packet && hash(p.verdict)===parent.answerNormalized,'NOT_ORIGINAL_HOLD');
  assert.ok(db.prepare('select 1 from prechecks where pair=1 and sha=? and decision=?').get(parent.answerNormalized,'HOLD'));
  db.exec('create table if not exists review_revisions(pair integer,parent text,receipt text not null,primary key(pair,parent))');
  for(const [file,bytes] of [[packetPath,json(material)],[path('R1-blank.json'),json(blank)],[path('R1-instructions.md'),instructions]]) {
    preserve(file,bytes);files.push({path:file,sha256:hash(bytes)});
  }
  db.prepare('insert or ignore into review_revisions values(1,?,?)').run(parent.answerNormalized,json(issued));
  assert.equal(db.prepare('select receipt from review_revisions where pair=1 and parent=?').get(parent.answerNormalized).receipt,json(issued));
  db.exec('commit');
} catch(e) {db.exec('rollback');throw e;} finally {db.close();}
console.log(json({decision:'HOLD',issues:issues.size,issued:files.slice(-3),newCalls:0}));
