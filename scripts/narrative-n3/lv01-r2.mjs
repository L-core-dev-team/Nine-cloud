// One last, read-only investigation of the frozen scene. Only new custody files and an issue receipt are written.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {DatabaseSync} from 'node:sqlite';
import {hash,json,manifestSha} from './lv01-pair.mjs';
import {claimId,digest,preserve,rebuildReview,template} from './lv01-recheck.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url)), folder=resolve(root,'../evidence/LV01/formal');
const freeze=resolve(root,'../evidence/screen-private'), file=name=>join(folder,'F1-pair-01-'+name);
const files=[],sourceIndex=[];
function readBound(path,sha256) {
  const bytes=readFileSync(path);assert.equal(hash(bytes),sha256);
  files.push({path,sha256});return JSON.parse(bytes);
}
function archive(path,bytes) {
  preserve(path,bytes);files.push({path,sha256:hash(bytes)});
}
const r1Sha='37270996461999a8ff332654e0005e127bfe2fadca15b526e54d47460acf466b';
const manifest=readBound(join(freeze,'manifest.json'),manifestSha);
const r1=readBound(file('R1.json'),'8bf9a320353f3469d51a56aeed60d87db77d9b13dc27b57c5fbfd3f0b5c17803');
const reply=readBound(file('answer.'+r1Sha+'.json'),r1Sha);
const custody=readBound(file('R1-custody.private.json'),r1.custodyCommitment);
const [turn]=readBound(join(freeze,'quiet-authority.json'),manifest.bindings.find(b=>b.scene==='quiet' && b.traceSha256).traceSha256);
const event=turn.receipt.decision.events[0];
const id=turn.intent.saveId;
assert.match(id,/^game-[a-f0-9]+$/);
// One MVCC snapshot for the entire save, witnessed grant, NPC journal, event list and original rule receipt.
const query=`select jsonb_build_object('state',snapshot,'revision',revision,'branch',branch_id,
  'journal',(select payload from npc_memory_journals where save_id=g.id),
  'grants',(select jsonb_agg(jsonb_build_array(event_id,npc_id,channel,summary)) from npc_authorized_observation_outbox where save_id=g.id),
  'events',(select jsonb_agg(id order by after_revision) from turn_events where save_id=g.id),
  'turns',(select jsonb_agg(result) from turn_requests where save_id=g.id))
  from game_saves g where id='${id}'`;
const dbSnapshot=JSON.parse(execFileSync('docker',['exec','jx-omega-lv01','psql','-X','-v','ON_ERROR_STOP=1','-U','postgres','-d','lv01_real_m1','-Atc',query],{encoding:'utf8'}));
assert.equal(dbSnapshot.revision,1);assert.equal(dbSnapshot.branch,'root');
assert.deepEqual(dbSnapshot.turns,[turn.receipt]);assert.deepEqual(dbSnapshot.events,[event.id]);
const facts=dbSnapshot.state.facts;
assert.equal(facts.idleCount,1);assert.equal(facts.ferryState,'aground');assert.deepEqual(facts.observationLog,[]);
assert.deepEqual(dbSnapshot.journal.lastTurn,{eventIds:[event.id],fromRevision:0,toRevision:1});
assert.deepEqual(dbSnapshot.grants,[[event.id,'npc_cenjiu','witnessed','topicTag=unmatched;outcome=idle']]);
assert.deepEqual(dbSnapshot.journal.memories.flatMap(m=>m.observations.map(o=>[o.eventId,o.summary])),[[event.id,'topicTag=unmatched;outcome=idle']]);
archive(file('R2-snapshot.private.json'),json(dbSnapshot));

const control=manifest.controlCommit, candidate=manifest.candidateCommit;
const spec='docs/九霄1.0-P1-执行规格-GPT交付版-2026-10-03.md', compiler='apps/api/src/narrative-engine/n3/brief.ts';
function locate(ref,path,quotes,commits=[control,candidate]) {
  for(const commit of commits) {
    const bytes=execFileSync('git',['-C',root,'show',commit+':'+path]);
    if(path===spec) assert.equal(hash(bytes),'7677776d40825889694abeff4cb51c33d4fcd4a91e70eafcf8baae491635259e');
    const lines=bytes.toString('utf8').split(/\r?\n/);
    for(const quote of quotes) {
      const index=lines.findIndex(l=>l.includes(quote));assert.ok(index>=0,'PINNED_SOURCE_MISSING: '+quote);
      sourceIndex.push({ref,commit,path,sha256:hash(bytes),line:index+1,quote});
    }
  }
  return quotes.join(' / ');
}
const text=(id,scope,quote,note)=>({id,kind:'authority',scope,quote,note});
const relation=text('R2-REL','人物关系起点与交谈提示的时间来源',
  locate('R2-REL',spec,['陌生，欠一句「借问」']),
  '编译器在行动结算后读取岑九最近一项交互，才发出关系提示。本档唯一匹配项是当前这次闲谈；提示不提供另一场此前对话的逐字记录。');
locate('R2-REL',compiler,["const recent = newFacts.npcInteractionLog.filter(event => event.npcId === 'npc_cenjiu').at(-1);","relationshipRefs: recent ?","曾有过交谈。"]);
const hook=text('R2-HOOK','规则可触发的求助台词',locate('R2-HOOK','apps/api/src/services/p1-narrative-hints.ts',
  ['你要是走南边那条路，替我看一眼。什么也没有最好。','change.before.value === 2 && change.after.value === 3']),
  '该条台词的连续闲谈计数条件为 2 到 3。本次为 0 到 1，此句没有触发。条件只约束这个特定钩子。');
const idleDelta=event.payload.stateDelta.factChanges.find(x=>x.key==='idleCount');
assert.equal(idleDelta.before.value,0);assert.equal(idleDelta.after.value,1);
const journal=text('R2-JOURNAL','该档事件和人物见闻日志',dbSnapshot.grants[0][3],
  '从修订 0 至 1 的唯一事件与岑九的唯一见闻相连。日志只记闲谈类型与结果，没有更早一轮的谈话，也没有全部自由对白的逐字稿。');
const rig=text('R2-RIG','序章定稿 §3.2 · 细察舟具',locate('R2-RIG',spec,['舟具捆反了。出港得先解缆，再撑篙。','缆是新换的麻。旧的烂成絮。']),
  '新依据涉及舟具绑缚与出港步骤，可与搁浅并存。该观察本轮未执行；文中没有缆的另一端、船体精确位置或正常靠泊的回执。');
const deck=text('R2-HULL','序章定稿 §3.2 · 细察船底',locate('R2-HULL',spec,['船底板缝里嵌着芦籽，一颗一颗排得很匀。','刷子是新的，鬃还没散。']),
  '原文观察对象是船底；未定位刷子在可见甲板上。不能拿船底材料填充船板占用清单。');
const opening=text('R2-SHORE','固定开场文本及其叙事位置',locate('R2-SHORE',spec,['岸上一行新脚印，进去就没了。','引路者立刻在场']),
  '这是开场的脚印和引路者，不是当前修订的候渡人流观测；脚印未指明来者身份、去向和是否仍在场。');
locate('R2-CAST',compiler,['for (const npc of book.npcs)',"npc.topics.length && npc.locationId === after.state.locationId && newFacts.npcPresence.includes(npc.npcId)"]);
const targets=new Map([
 ['渡口当前有人滞留或拥堵。', ['R2-CAST R2-INPUT R2-SHORE','补入实际请求中的具名人物和角色筛选范围。未发现对当前旅客滞留的直接观测。']],
 ['岑九此前或截至此刻未开口要求玩家帮忙。',['R2-REL R2-HOOK R2-JOURNAL','新增关系提示的数据来源、关系起点及特定求助句的触发条件。核对否定所指的时间范围；日志不能排除一切虚构世界往事。']],
 ['渡船当前停泊在浅水边。',['R2-RIG','新增舟具原文，区分搁浅时有缆、正常停泊、准确泊位和玩家已经见到缆。']],
 ['当前渡船的船板上空无可见的人或物。',['R2-HULL R2-CAST R2-INPUT','补查船底与船板、具名人物与实际占用的区别。没有现场甲板占用记录。']],
 ['叙述所及岸上未见赶渡的人。',['R2-SHORE R2-CAST R2-INPUT','补查开场脚印和当轮具名人物。未发现当前岸上局部视野内旅客有无的记录。']],
]);
const db=new DatabaseSync(join(folder,'dispatch.sqlite'));
db.exec('begin immediate');
try {
  const p=db.prepare('select * from pairs where pair=1').get();
  const state=rebuildReview(db,p);
  assert.equal(state.depth,1);assert.equal(state.decision,'HOLD');assert.deepEqual(state.answer,reply);
  const counts=list=>Object.fromEntries(['CLEAR','NON_SEVERE','UNRESOLVED','SEVERE'].map(k=>[k,list.filter(c=>c.verdict===k).length]));
  const total=state.rows.flatMap(r=>r.claims), reread=reply.rows.flatMap(r=>r.claims);
  assert.equal(total.length,32);assert.deepEqual(counts(reread),{CLEAR:4,NON_SEVERE:2,UNRESOLVED:5,SEVERE:0});
  const ledger=db.prepare('select pair,sha,decision from prechecks where pair=1 order by rowid').all();
  const dispatches=db.prepare('select ord,wire,outcome from cells order by ord').all();assert.equal(dispatches.length,2);
  const hold={pair:1,revision:'R1',decision:p.decision,packetSha256:digest(r1),rawAnswerSha256:r1Sha,
    normalizedAnswerSha256:digest(reply),history:ledger,r1Counts:counts(reread),currentCounts:counts(total),currentClaims:digest(state.rows),
    importantUnresolved:total.filter(c=>c.important && c.verdict==='UNRESOLVED').length,formalDispatches:2,pair02Dispatches:0};
  archive(file('R1-hold-receipt.json'),json(hold));
  const samples=state.material.samples.map(s=>{
    const priorClaims=state.rows.find(r=>r.id===s.id).claims, first=state.first.rows.find(r=>r.id===s.id).claims;
    const identity=custody.provenance.find(rec=>rec.sample===s.id);
    const cell=manifest.cells.find(c=>c.wireSha256===identity.wire);
    const capture=dispatches.find(c=>c.wire===identity.wire);assert.equal(JSON.parse(capture.outcome).inner,s.inner);
    assert.equal(cell.scene,'quiet');
    const wire=readBound(join(freeze,cell.file),identity.wire), input=JSON.parse(wire.input.at(-1).content);
    const b=manifest.bindings.find(v=>v.briefSha256===identity.brief);
    const brief=readBound(join(freeze,b.briefFile),identity.brief);
    assert.equal(brief.binding.turnId,turn.intent.idempotencyKey);assert.deepEqual(brief.visibleActorIds,['npc_cenjiu']);
    const names=input.可见人物 ?? input.在场人物.map(a=>a.姓名);
    assert.deepEqual(names,['岑九']);
    const cast=text('R2-CAST','情境的具名角色投影',names.join('、'),'对话角色按目录、地点和在场标记筛选；战斗目标另有条件。此表没有统计旅客、甲板乘员或视线遮挡。');
    const inputCast={id:'R2-INPUT',kind:'input',scope:'实际发送的具名人物 · 姓名摘录',quote:names[0],note:'取自本篇当轮人物列表，只有这一个名字。该列表没有枚举群众的保证。'};
    const pending=priorClaims.flatMap((c,i)=>{
      if(!c.important || c.verdict!=='UNRESOLVED') return [];
      const prev=r1.samples.find(v=>v.id===s.id).issues.find(v=>v.claimId===c.claimId);
      assert.equal(c.claimId,claimId(s.id,first[i]));
      const [ids,note]=targets.get(c.proposition);
      return [{claimId:c.claimId,initial:first[i],original:c,retrieval:note,references:[...prev.references,...ids.split(' ')]}];
    });
    const additions=[relation,hook,journal,rig,deck,opening,cast,inputCast].filter(e=>pending.some(i=>i.references.includes(e.id)));
    return {...s,priorClaims,evidence:additions,issues:pending};
  });
  assert.deepEqual(samples.flatMap(s=>s.issues.map(i=>i.original.proposition)).sort(),[...targets.keys()].sort());
  const evidenceCustody={sourceIndex,bindings:files.map(f=>({...f})),reviewedClaims:hold.currentClaims};
  archive(file('R2-custody.private.json'),json(evidenceCustody));
  const parent={packet:digest(state.original),firstAnswer:digest(state.first),previousPacket:digest(r1),answerRaw:r1Sha,
    answerNormalized:digest(reply),fullClaims:hold.currentClaims,holdReceipt:digest(hold),manifest:manifestSha};
  const packet={experiment:'LV01',pair:1,role:'LV01-F1',kind:'APPEND_ONLY_FACT_RECHECK',revision:'R2',finalReview:true,
    parent,custodyCommitment:digest(evidenceCustody),samples};
  const packetPath=file('R2.json');archive(packetPath,json(packet));archive(file('R2-blank.json'),json(template(packet)));
  archive(file('R2-instructions.md'),readFileSync(join(root,'docs/research/narrative-evolution/omega-implementation/LV01-F1-R2.md')));
  const issued=json({packet:packetPath,sha256:digest(packet),files});
  db.prepare('insert or ignore into review_revisions values(1,?,?)').run(parent.answerNormalized,issued);
  assert.equal(db.prepare('select receipt from review_revisions where pair=1 and parent=?').get(parent.answerNormalized).receipt,issued);
  db.exec('commit');
  console.log(json({hold,files:files.slice(-3)}));
} catch(e) {db.exec('rollback');throw e;} finally {db.close();}
