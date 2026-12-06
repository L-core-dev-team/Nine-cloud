import test from 'node:test';
import { createServer } from 'node:http';
import { once } from 'node:events';
import assert from 'node:assert/strict';
import { generateKeyPairSync, randomUUID, sign } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { decisionStore,digest,economicView,fileSha,generationScope,legacyReserve,openingStructure,verifyLedgerContinuation,stopLevel } from './hardened-control.mjs';
import { initSpendLedger,openSpendLedger,readSpendLedgerState } from '../../apps/api/dist/narrative-engine/experiment/l4d-spend-ledger.js';
import { httpExchange,safeCause } from '../../apps/api/dist/narrative-engine/n3/transport.js';
import { wireDraftProvider } from '../../apps/api/dist/narrative-engine/n3/provider-wire.js';
import { parseDraft } from '../../apps/api/dist/narrative-engine/n3/draft.js';

const caps = {currency:'CNY',totalCny:.30,totalUnlimited:false,providers:{openai:{maxCny:.30,unlimited:false}}};
async function fixture() {
  const dir=await mkdtemp(join(tmpdir(),'n3h-unit-'));
  const path=join(dir,'ledger.json');
  await initSpendLedger({path,caps});
  return {dir,path,ledger:await openSpendLedger(path)};
}

test('three signed adjudications bind exact call, previous decision, billing proof and retained liability',async()=>{
  // Ephemeral test identity, never accepted by the official entry point.
  const {privateKey,publicKey}=generateKeyPairSync('ed25519');
  const pem=publicKey.export({type:'spki',format:'pem'});
  const pin=digest(publicKey.export({type:'spki',format:'der'}));
  for (const actual of [0,.02]) {
    const {dir,path,ledger}=await fixture();
    const pub=join(dir,'fixture-public.pem');
    await writeFile(pub,pem);
    const res=await ledger.reserve({provider:'openai',phase:'synthetic-old',estimateCny:legacyReserve});
    await ledger.settle({id:res.id,costCny:null});
    const opening=await fileSha(path);
    const binding={callId:'4eee0da3-9041-4f60-b02b-79a0ad688833',synthetic:true};
    const store=decisionStore({ledgerPath:path,ownerPublic:pub,pin,bindingForCall:async()=>binding});
    const base={scope:generationScope,validFrom:new Date(Date.now()-5000).toISOString(),expiresAt:new Date(Date.now()+60000).toISOString(),
      openingLedgerSha:opening,acceptsResidualCharge:true,budgetCny:.30};
    const decision={binding,actualCny:null,kind:'OWNER_ACCEPTED_UNCERTAINTY',acceptedReserve:legacyReserve,previous:(await store.decisionTip()).hash};
    const submit=(t,bad=false)=>{
      const bytes=Buffer.from(JSON.stringify(t));
      return store.applyDecision(bytes,bad?Buffer.alloc(64):sign(null,bytes,privateKey));
    };
    await assert.rejects(submit({...base,adjudication:decision},true),/SIGNATURE/);
    await assert.rejects(submit({...base,expiresAt:'2000-01-01',adjudication:decision}),/EXPIRED/);
    await assert.rejects(submit({...base,adjudication:{...decision,binding:{...binding,callId:res.id}}}),/DRIFT/);
    const hashes=await Promise.all([submit({...base,adjudication:decision}),submit({...base,adjudication:decision})]);
    assert.equal(hashes[0],hashes[1]);
    const proof=join(dir,'fixture-billing.json');
    await writeFile(proof,JSON.stringify({synthetic:true,costCny:actual}));
    const confirmed={...decision,actualCny:actual,kind:actual?'CONFIRMED_CHARGED':'CONFIRMED_NOT_CHARGED',
      previous:hashes[0],proof:{kind:'provider-invoice',path:proof,sha:await fileSha(proof)}};
    await assert.rejects(submit({...base,adjudication:{...confirmed,proof:{...confirmed.proof,sha:'changed'}}}),/PROOF/);
    await submit({...base,adjudication:confirmed});
    assert.equal((await store.decisionTip()).last.actualCny,actual);
    assert.equal(await fileSha(path),opening);
    const view = economicView(await ledger.snapshot(),(await store.decisionTip()).last);
    assert.equal(view.unresolvedReservedCny,0);
    assert.equal(view.reconciledBookedCny,actual);
    assert.equal((await ledger.snapshot()).total.unknownCny,legacyReserve);
  }
});

test('one economic reservation per frozen cell, including concurrent submissions and DB restore',async()=>{
  const {ledger,path}=await fixture();
  const request={provider:'openai',estimateCny:.02,phase:'N3H-test',cellRef:'scene/model/arm'};
  const calls=await Promise.allSettled([ledger.reserve({...request,attemptId:randomUUID()}),ledger.reserve({...request,attemptId:randomUUID()})]);
  const fulfilled=calls.filter(r=>r.status==='fulfilled');
  assert.equal(fulfilled.length,1);
  const id=fulfilled[0].value.id;
  await assert.rejects(ledger.reconcileOpenReservations(),/BOUND_SETTLEMENT/);
  await ledger.settle({id,costCny:.04}); await ledger.settle({id,costCny:.04});
  await assert.rejects(ledger.settle({id,costCny:.01}),/MISSING/);
  await assert.rejects(ledger.reserve({...request,attemptId:randomUUID()}),/CELL_ALREADY_RESERVED/);
  const {total}=await readSpendLedgerState(path);
  assert.equal(total.spentCny,.04); assert.equal(total.calls,1);
});

const profile={kind:'chat',requestedModel:'dev',servedModels:['dev'],temperature:.8,format:'plain-text'};
const request={system:'写中文正文。',data:'{}',protocol:'plain-text-v1',maxOutputTokens:2048};
async function roundTrip(send) {
  return wireDraftProvider(profile,httpExchange(profile,{kind:'simulated',fetch:send}))(request,new AbortController().signal,'fixed-test-id');
}
test('signed opening ledger permits only its own exact reservations and settlements',async()=>{
  const {path,ledger}=await fixture();
  const opening=await readSpendLedgerState(path);
  const ticket={openingStructure:openingStructure(opening,null),openingProviders:opening.providers,openingTotal:opening.total};
  const phase='N3H-specific';
  const cells=[{id:'sample',provider:'openai',estimate:.02}];
  const validate=s=>verifyLedgerContinuation(s,ticket,phase,cells);
  assert.equal(validate(opening),0);
  const {id}=await ledger.reserve({phase,provider:'openai',cellRef:'sample',estimateCny:.02});
  assert.equal(validate(await ledger.snapshot()),1);
  await ledger.settle({id,costCny:null});
  const state=await ledger.snapshot();
  assert.equal(validate(state),1);
  assert.throws(()=>validate({...state,caps:{...state.caps,totalCny:1}}),/STRUCTURE/);
  assert.throws(()=>validate({...state,total:{...state.total,spentCny:0}}),/COUNTER/);
  assert.throws(()=>validate({...state,settledAttempts:{[id]:{...state.settledAttempts[id],cellRef:'other'}}}),/RESERVATION/);
});
test('a response from another service tier retains usage and cannot publish or continue that provider',async()=>{
  const cfg={kind:'responses',requestedModel:'gpt-6-luna',servedModels:['gpt-6-luna'],format:'plain-text',serviceTier:'default'};
  const provide=wireDraftProvider(cfg,async wire=>{
    assert.equal(wire.service_tier,'default');
    return {model:cfg.requestedModel,service_tier:'priority',usage:{input_tokens:100,output_tokens:5}};
  });
  const evidence=await provide(request,new AbortController().signal);
  assert.equal(evidence.inputTokens,100);
  assert.throws(()=>parseDraft(evidence,'plain-text-v1'),/SERVICE_TIER/);
  assert.equal(stopLevel(evidence,'WITHHELD'),'PROVIDER');
});

test('HTTP envelope captures identity and usage independently from protocol eligibility',async()=>{
  for (const [served,usage,words,error,level] of [
    ['dev',{prompt_tokens:64,completion_tokens:8},'  有人说：“昨夜的月亮掉进了井里。”\n\n她摇了摇头。  ',null,'NONE'],
    ['other',{prompt_tokens:64,completion_tokens:8},'正文','IDENTITY_MISMATCH','PROVIDER'],
    ['dev',{prompt_tokens:64,completion_tokens:8},'  ','OUTPUT_EMPTY','CELL'],
    ['dev',{},'独立的正文',null,'PROVIDER'],
  ]) {
    const result=await roundTrip(async()=>Response.json({model:served,usage,choices:[{finish_reason:'stop',message:{content:words}}]},
      {headers:{'x-request-id':'trace-123','set-cookie':'private-test-value'}}));
    assert.equal(result.trace.serverId,'trace-123');
    assert.equal(result.trace.attemptId,'fixed-test-id');
    assert.equal(result.inputTokens,usage.prompt_tokens??null);
    assert.equal(result.servedModel,served);
    assert.ok(!JSON.stringify(result).includes('private-test-value'));
    if (error) assert.throws(()=>parseDraft(result,'plain-text-v1'),new RegExp(error));
    else assert.equal(parseDraft(result,'plain-text-v1').prose,words.trim());
    assert.equal(stopLevel(result,error?'FACTUAL_FALLBACK':'PUBLISHED'),level);
  }
  for (const status of [401,429,503]) {
    const response=await roundTrip(async()=>new Response('{}',{status}));
    assert.equal(response.trace.status,status); assert.equal(stopLevel(response,'OUTCOME_UNKNOWN'),'PROVIDER');
  }
  const lost=await roundTrip(async()=>new Response(new ReadableStream({
    start(c){c.enqueue(new TextEncoder().encode('partial'));},pull(c){c.error(Error('private-test-value'));}
  })));
  assert.equal(lost.raw.body,'partial');assert.equal(lost.trace.problem,'RESPONSE_INCOMPLETE');
  for(const code of ['ENOTFOUND','ECONNREFUSED','ERR_TLS_CERT_ALTNAME_INVALID','UND_ERR_PRX_TLS','UND_ERR_CONNECT_TIMEOUT','UND_ERR_HEADERS_TIMEOUT','UND_ERR_BODY_TIMEOUT','ECONNRESET']){
    const result=await roundTrip(async()=>{throw Object.assign(Error('private-test-value'),{cause:{code}});});
    assert.equal(result.trace.problem,code);
    assert.ok(!JSON.stringify(result).includes('private-test-value'));
  }
  assert.equal(safeCause({code:'sensitive-text',message:'private-test-value'}),'TRANSPORT_UNKNOWN');
  assert.equal(stopLevel({trace:{problem:'CREDENTIAL_REFLECTION'}},null),'GLOBAL');
});

test('loopback HTTP preserves request tracking, partial body and refusal without credentials',async()=>{
  let requests=0;
  const server=createServer((req,res)=>{
    requests++;
    assert.equal(req.headers['x-client-request-id'],'loopback-attempt');
    assert.equal(req.headers.authorization,undefined);
    req.resume();
    if (req.url==='/partial') {
      res.writeHead(200,{'content-type':'application/json','content-length':'140'});res.write('{"partial":');
      setTimeout(()=>res.destroy(),20);
    } else {
      res.writeHead(200,{'content-type':'application/json','x-request-id':'server-loopback'});
      res.end(JSON.stringify({model:'m1',status:'completed',usage:{input_tokens:15,output_tokens:3},
        output:[{type:'message',content:[{type:'refusal',refusal:'simulated'}]}]}));
    }
  });
  server.listen(0,'127.0.0.1');
  await once(server,'listening');
  try {
    for (const path of ['/ok','/partial']) {
      const cfg={kind:'responses',requestedModel:'m1',servedModels:['m1'],format:'plain-text'};
      const wire=wireDraftProvider(cfg,httpExchange(cfg,{kind:'simulated',fetch:(_url,init)=>fetch('http://127.0.0.1:'+server.address().port+path,init)}));
      const response=await wire(request,new AbortController().signal,'loopback-attempt');
      if (path==='/ok') {
        assert.equal(response.trace.serverId,'server-loopback');assert.equal(response.inputTokens,15);
        assert.throws(()=>parseDraft(response,'plain-text-v1'),/REFUSAL/);
      } else {assert.ok(response.trace.problem);assert.equal(response.raw.body,'{"partial":');}
    }
    assert.equal(requests,2);
  } finally { server.closeAllConnections();await new Promise(resolve=>server.close(resolve)); }
});
