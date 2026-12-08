import { httpExchange } from './transport.js';
import { expect, it, vi } from 'vitest';
import { approvedVoiceAnchors, firstUnreadParagraph, gameClock, meaningClosure } from './context.js';
import { parseDraft, renderDraft, type AuthorRequest } from './draft.js';
import { makeWireRequest, wireDraftProvider } from './provider-wire.js';
it('preserves authored text, distinguishes marker leakage, keeps the v1 reader',()=>{
  const wire={raw:{},finish:'stop' as const,content:'  一句。\r\n一句。\n'};
  expect(renderDraft(parseDraft(wire,'plain-text-v2'),[],'plain-text-v2').prose).toBe(wire.content);
  expect(parseDraft(wire,'plain-text-v1').prose).toBe(wire.content.trim());
  expect(()=>parseDraft({...wire,content:'[[Q:q1]]'},'plain-text-v2')).toThrow('RESERVED_ANCHOR');
  expect(gameClock(345)).toEqual({gameMinute:345,localTime:'05:45',phase:'晨间'});
  expect(gameClock(360).phase).toBe('晨间');
  expect(gameClock(540)).not.toHaveProperty('phase');
  expect(gameClock(360).localTime).toBe('06:00');
  expect(()=>meaningClosure([],['missing'])).toThrow('INCOMPLETE_FACT_CLOSURE');
});
it('rejects mismatched wire protocols before either provider exchange',()=>{
  const request:AuthorRequest={protocol:'plain-text-v2',system:'写作',data:'{}',maxOutputTokens:128,
    budget:{inputBound:600,method:'utf8-bytes-plus-512-v1',omittedOptional:0}};
  const profiles=[{kind:'responses',requestedModel:'fixture',servedModels:['fixture']},
    {kind:'chat',requestedModel:'fixture',servedModels:['fixture'],temperature:1}] as const;
  for(const profile of profiles){
    const wire=makeWireRequest({...profile,format:'plain-text-v2'},request);
    expect(wire).not.toHaveProperty('response_format');
    expect(wire).not.toHaveProperty('text');
    expect(()=>makeWireRequest({...profile,format:'plain-text'},request)).toThrow('DRAFT_PROTOCOL_DRIFT');
  }
});

it('retains bounded original bytes and rejects invalid UTF-8 without substituting prose',async()=>{
  const profile={kind:'chat',format:'plain-text-v2',servedModels:['sim'],requestedModel:'sim',temperature:1} as const;
  const exchange=(bytes:Uint8Array<ArrayBuffer>)=>httpExchange(profile,{kind:'simulated',fetch:async()=>new Response(bytes)});
  const bad=await exchange(Uint8Array.of(0xc0,0xaf))({},new AbortController().signal);
  expect(bad.trace.problem).toBe('INVALID_UTF8');
  expect(bad.body).toBe('');
  expect(bad.capture).toMatchObject({complete:true,decoding:'invalid',prefixBase64:'wK8=',receivedBytes:2});
  const limited=await exchange(new Uint8Array(4*1024*1024+1))({},new AbortController().signal);
  expect(limited.trace.problem).toBe('RESPONSE_SIZE_LIMIT');
  expect(limited.capture).toMatchObject({complete:false,receivedBytes:4194305,prefixBytes:4194304});
});

it('redacts a reflected synthetic credential and retains usage on model identity drift',async()=>{
  const profile={kind:'chat',format:'plain-text-v2',servedModels:['fixture'],requestedModel:'fixture',temperature:1} as const;
  const fixture='offline-reflection-sentinel';
  const fake=vi.fn(async()=>new Response(JSON.stringify({x:fixture}),{headers:{'x-request-id':fixture}}));
  vi.stubGlobal('fetch',fake);
  try {
    const result=await httpExchange(profile,{kind:'official',credential:()=>fixture})({},new AbortController().signal);
    expect(fake).toHaveBeenCalledTimes(1);
    expect(result.trace.problem).toBe('CREDENTIAL_REFLECTION');
    expect(result.capture).toMatchObject({redacted:true,prefixBytes:0,prefixBase64:null});
    expect(JSON.stringify(result)).not.toContain(fixture);
  } finally {vi.unstubAllGlobals()}
  const provider=wireDraftProvider(profile,async()=>({model:'other',usage:{prompt_tokens:27,completion_tokens:3},
    choices:[{message:{content:'测试原稿'},finish_reason:'stop'}]}));
  const response=await provider({protocol:'plain-text-v2',system:'作品',data:'{}',maxOutputTokens:20,
    budget:{inputBound:700,method:'utf8-bytes-plus-512-v1',omittedOptional:0}},new AbortController().signal);
  expect(response).toMatchObject({servedModel:'other',inputTokens:27,outputTokens:3});
  expect(()=>parseDraft(response,'plain-text-v2')).toThrow('IDENTITY_MISMATCH');
});

it('recalls only whole unread passages within the Unicode codepoint budget',()=>{
  const body='甲🌙。\r\n\r\n后来。';
  expect(firstUnreadParagraph(body,0,3)).toBe('甲🌙。');
  expect(firstUnreadParagraph(body,1,3)).toBe('后来。');
  expect(firstUnreadParagraph(body,Array.from(body).length)).toBeUndefined();
  expect(firstUnreadParagraph('甲'.repeat(161),0)).toBeUndefined();
});

it('admits an editor-selected literal span only against a currently visible, byte-bound content source',async()=>{
  const {PROLOGUE_V1_CONTENT_PACK}=await import('@jiuxiao/content/p1-review-candidate');
  const {hashData}=await import('./settlement.js');
  const {FactBundleSchema}=await import('../../../../../packages/contracts/dist/narrative-omega.js');
  const entry=PROLOGUE_V1_CONTENT_PACK.entries.find(row=>row.id==='npc_cenjiu')!;
  const artifactHash=hashData(entry),actorId=entry.id;
  const fact=FactBundleSchema.parse({id:'w',subjectIds:[actorId],source:[{kind:'content',entryId:actorId,artifactHash,fieldPath:'content.identity'}],
    dependsOn:[],frame:'current',eventMinute:345,learnedMinute:345,validFrom:345,validUntil:null,
    predicate:'work.compensation',value:{unit:'trip',dailyTrips:1,condition:'按趟算'}});
  const text='芦花渡摆渡人';
  const anchor={actorId,fieldPath:'content.identity' as const,ruleVersion:'fixture',artifactHash,sourceHash:hashData(text),
    start:0,end:Array.from(text).length,reviewRef:'test-fixture-only'};
  expect(approvedVoiceAnchors([fact],'fixture')).toEqual([]);
  expect(approvedVoiceAnchors([fact],'fixture',[anchor])).toEqual([{text,sourceRef:artifactHash,reviewRef:anchor.reviewRef}]);
  expect(approvedVoiceAnchors([],'fixture',[anchor])).toEqual([]);
  expect(approvedVoiceAnchors([fact],'other',[anchor])).toEqual([]);
  expect(approvedVoiceAnchors([fact],'fixture',[{...anchor,start:1}])).toEqual([]);
});
