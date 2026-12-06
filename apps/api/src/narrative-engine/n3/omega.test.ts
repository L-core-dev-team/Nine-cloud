import { expect, it } from 'vitest';
import { gameClock, meaningClosure } from './context.js';
import { parseDraft, renderDraft, type AuthorRequest } from './draft.js';
import { makeWireRequest } from './provider-wire.js';
it('preserves authored text, distinguishes marker leakage, keeps the v1 reader',()=>{
  const wire={raw:{},finish:'stop' as const,content:'  一句。\r\n一句。\n'};
  expect(renderDraft(parseDraft(wire,'plain-text-v2'),[],'plain-text-v2').prose).toBe(wire.content);
  expect(parseDraft(wire,'plain-text-v1').prose).toBe(wire.content.trim());
  expect(()=>parseDraft({...wire,content:'[[Q:q1]]'},'plain-text-v2')).toThrow('RESERVED_ANCHOR');
  expect(gameClock(345).localTime).toBe('05:45');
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
