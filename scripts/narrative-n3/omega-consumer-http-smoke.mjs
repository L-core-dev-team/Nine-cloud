// Real isolated HTTP/PG/consumer journey, without a browser or paid provider.
// Browser layout, visibility and rendering still require omega-host-smoke.mjs.
import assert from 'node:assert/strict';
import {fork} from 'node:child_process';
import {once} from 'node:events';
import {randomUUID} from 'node:crypto';
import {setTimeout as delay} from 'node:timers/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {OmegaReadingPageSchema} from '../../packages/contracts/dist/narrative-omega.js';

if(!process.env.OMEGA_CONSUMERS_ROOT) throw Error('OMEGA_CONSUMERS_ROOT_REQUIRED');
const origin='http://127.0.0.1:19874';
for(const port of [19873,19874]) if(await fetch('http://127.0.0.1:'+port+'/ready').catch(()=>null)) throw Error('TEST_PORT_IN_USE');
const load=name=>import(pathToFileURL(resolve(process.env.OMEGA_CONSUMERS_ROOT,'Nine-cloud-'+name,'packages/runtime-r06/index.mjs')).href);
const visual=await load('Yingjie'),genesis=await load('Genesis-of-Destiny');
let host,errorLog='',cookie='';
async function api(path,method='GET',data,authenticated=true) {
  const response=await fetch(origin+path,{method,redirect:'error',headers:{Origin:origin,
    ...(authenticated&&cookie?{Cookie:cookie}:{}),...(data===undefined?{}:{'Content-Type':'application/json'})},
    ...(data===undefined?{}:{body:JSON.stringify(data)})});
  const cookies=response.headers.getSetCookie();
  if(authenticated&&cookies.length)cookie=cookies.map(value=>value.split(';')[0]).join('; ');
  return {status:response.status,body:response.status===204?null:await response.json()};
}
try {
  host=fork(new URL('./play.mjs',import.meta.url),[],{silent:true,env:{...process.env,
    N3_SESSION_SECRET:randomUUID()+randomUUID(),JIUXIAO_NARRATIVE_N3:'fixture-omega',JIUXIAO_OMEGA_OPERATION:'normal',
    N3_PLAY_PORT:'19874',N3_API_PORT:'19873'}});
  host.stdout.resume();host.stderr.on('data',chunk=>{errorLog=(errorLog+chunk).slice(-2000);});
  let ready=false;
  for(let n=0;n<150;n++) {
    if(host.exitCode!==null)throw Error('HOST_EXIT '+errorLog);
    if((await fetch(origin+'/ready').catch(()=>null))?.ok){ready=true;break;}await delay(100);
  }
  assert(ready,'HOST_NOT_READY '+errorLog);
  assert.equal((await api('/api/auth/guest','POST',{})).status,201);
  const created=await api('/api/games','POST',{idempotencyKey:randomUUID(),choices:{}});
  assert.equal(created.status,201);
  const base='/api/games/'+created.body.save.saveId,experience=base+'/experience';
  const read=async()=>{const result=await api(experience);assert.equal(result.status,200);OmegaReadingPageSchema.parse(result.body);return result.body;};
  assert.equal((await api(experience,'GET',undefined,false)).status,401);
  const action={text:'对岑九说：请替我留绳',expectedRevision:0,idempotencyKey:randomUUID(),requestNarrative:true};
  const accepted=await api(base+'/turns','POST',action);assert.equal(accepted.status,200);
  let first;
  for(let n=0;n<150;n++){first=await read();if(first.story.items[0]?.presentation.status==='published')break;await delay(100);}
  const item=first.story.items[0],presentation=item.presentation;
  assert.equal(presentation.status,'published');assert.equal(presentation.generationMode,'fixture');
  assert.match(item.feedback.join('\n'),/我留到下一趟船/);assert(item.text.length>0);
  assert.deepEqual((await api(base+'/turns','POST',action)).body.receipt,accepted.body.receipt);
  assert.equal((await read()).revision,1);
  assert.doesNotMatch(JSON.stringify(first),/omegaDynamics|stateDelta|creationRequestHash/);

  const media={sessionGeneration:1,sequence:1,taskId:randomUUID()};
  const plan=visual.projectOmegaVisual(first,first.scope,media);assert.equal(plan.eligible,true);
  assert.equal(visual.acceptsOmegaVisual(plan.token,visual.projectOmegaVisual(first,first.scope,{...media,sequence:2})),false);
  const foreign=structuredClone(first);foreign.story.items[0].receipt.saveId='game-'+'f'.repeat(64);
  assert.equal(visual.projectOmegaVisual(foreign,first.scope,media).eligible,false);
  const unbound=structuredClone(first);unbound.story.items[0].presentation.publication=null;
  assert.throws(()=>genesis.projectOmegaExperience(unbound,first.scope),/GENESIS_OMEGA_PUBLICATION_MISMATCH/);
  const projection=genesis.projectOmegaExperience(first,first.scope);
  const activation=genesis.prepareActivation(projection,'genesis:omega.ferry.waive',randomUUID());
  assert.equal(genesis.matchReceipt(activation,null).status,'unknown');
  const waived=await api(activation.route,'POST',activation.request);assert.equal(waived.status,200);
  assert.deepEqual((await api(activation.route,'POST',activation.request)).body.receipt,waived.body.receipt);
  assert.equal(genesis.matchReceipt(activation,waived.body.receipt).decision,'accepted');
  const next=await read();assert.equal(next.revision,2);
  assert.equal(next.story.items[0].presentation.status,'not_requested');
  assert.equal(visual.acceptsOmegaVisual(plan.token,visual.projectOmegaVisual(next,next.scope,media)),false);
  assert(genesis.projectOmegaExperience(next,next.scope).memories.length>=2);

  const progress=await api(experience+'/read','POST',{turnId:presentation.turnId,epoch:first.scope.deletionEpoch,
    publicationId:presentation.publication.publicationId,contentHash:presentation.publication.contentHash,codepoints:Array.from(item.text).length});
  assert.equal(progress.body.accepted,true);
  for(let revision=2;revision<21;revision++) {
    const result=await api(base+'/turns','POST',{text:'观察渡船',idempotencyKey:randomUUID(),expectedRevision:revision,requestNarrative:false});
    assert.equal(result.status,200);assert.equal(result.body.receipt.resultingRevision,revision+1);
  }
  const latest=await read();assert.equal(latest.revision,21);assert.equal(latest.story.items.length,20);
  const history=await api(experience+'/history?before='+latest.story.nextBefore+'&epoch='+first.scope.deletionEpoch);
  assert.equal(history.status,200);assert.equal(history.body.story.items.length,1);
  assert.equal(history.body.story.items[0].text,item.text);
  assert.equal(history.body.story.items[0].readCodepoints,Array.from(item.text).length);
  assert.equal((await api(base+'/narrative/n3/archive','DELETE')).status,204);
  const erased=await read();assert.deepEqual(erased.story.items,[]);assert(erased.scope.deletionEpoch>first.scope.deletionEpoch);
  assert.equal(visual.acceptsOmegaVisual(plan.token,visual.projectOmegaVisual(erased,erased.scope,media)),false);
  console.log(JSON.stringify({result:'PASS',transport:'real-loopback-http',database:'PostgreSQL',browser:false,
    publication:'offline-fixture',paidCalls:0,worldRevision:21,checks:['guest-auth','anonymous-denied','actual-speech',
      'same-action-receipt','public-scope','foreign-visual-denied','unbound-memory-denied','waiver-idempotency',
      'late-visual-denied','reading-progress','history-original-bytes','erasure-epoch']}));
} finally {
  if(host?.connected&&host.exitCode===null){const stopped=once(host,'exit');host.send('stop');await stopped;}
}
