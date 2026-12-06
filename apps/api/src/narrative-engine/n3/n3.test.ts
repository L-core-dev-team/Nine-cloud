import { describe, expect, it } from 'vitest';
import type { SceneBrief, RenderAnchor } from './types.js';
import { directScene } from './brief.js';
import { makeAuthorRequest, parseDraft, renderDraft } from './draft.js';
import { sceneKind } from './settlement.js';
import { offlinePolicy } from './runtime.js';
import { wireDraftProvider } from './provider-wire.js';

describe('N3 contract boundaries', () => {
  const frame: RenderAnchor = { ref: 'f1', settlementId: 'event:0', factRef: 'inventory', form: 'resourceBalancePhrase',
    renderedText: '避水符剩一件 [[F:uninterpreted]]', required: true, allowedFrame: 'narration' };
  const quote: RenderAnchor = { ref: 'q2', settlementId: 'event:1', factRef: 'utterance', form: 'quotedUtterance',
    renderedText: '岑九说：“我没上去过。”', required: true, allowedFrame: 'authorized_utterance', speakerId: 'cen' };
  const evidence = (content: string, finish: 'stop' | 'length' | 'refusal' | 'unknown' = 'stop') => ({ content, finish, raw: {} });

  it('T06–T09 preserves narrative frames and raw ordinary text while binding exact standalone references', () => {
    const body = '🪶梦里有人说还剩两张。<img src=x onerror=alert(1)>\r\n[[F:f1]]\n[[Q:q2]]\n他猜也许还有。';
    const draft = parseDraft(evidence(JSON.stringify({ prose: body })), 'json-prose-v1');
    const rendered = renderDraft(draft, [frame, quote]);
    for (const [index, anchor] of [frame, quote].entries()) {
      const span = rendered.renderEvidence[index]!;
      expect(rendered.prose.slice(span.startUtf16, span.endUtf16)).toBe(anchor.renderedText);
    }
    expect(rendered.prose).toContain('梦里有人说还剩两张。');
    expect(rendered.prose).toContain('<img src=x onerror=alert(1)>');
    expect(rendered.prose).toContain('[[F:uninterpreted]]');
    expect(() => renderDraft({ prose: '你说：[[Q:q2]]' }, [quote])).toThrow('ANCHOR_WRONG_SCOPE');
    expect(() => renderDraft({ prose: '[[F:q2]]' }, [quote])).toThrow('ANCHOR_WRONG_SCOPE');
    expect(() => renderDraft({ prose: '[[F:f1]]\n[[F:f1]]' }, [frame])).toThrow('ANCHOR_DUPLICATE');
    expect(() => renderDraft({ prose: '[[F:f2]]' }, [frame])).toThrow('ANCHOR_UNKNOWN');
    expect(() => renderDraft({ prose: '假说' }, [frame])).toThrow('ANCHOR_MISSING');
    expect(() => renderDraft({ prose: '[[X:f1]]' }, [frame])).toThrow('ANCHOR_WRONG_SCOPE');
    const contradiction = renderDraft({ prose: '旁白断言：避水符仍有两件。\n[[F:f1]]\n纸上画着 [[旧案]]。' }, [frame]);
    expect(contradiction.prose).toContain('旁白断言：避水符仍有两件。');
    expect(contradiction.prose).toContain(frame.renderedText);
    expect(contradiction.prose).toContain('[[旧案]]');
    expect(contradiction.renderEvidence).toHaveLength(1);
  });

  it('T07–T08 classifies envelopes, refusals, length, unknown and blank output', () => {
    for (const [body, finish, error] of [
      ['   ', 'stop', 'OUTPUT_EMPTY'], ['{}', 'stop', 'SCHEMA_INVALID'], ['{"prose":"甲","prose":"乙"}', 'stop', 'SCHEMA_INVALID'],
      ['{"prose":"甲","trace":{}}', 'stop', 'SCHEMA_INVALID'], ['{"prose":"\\ud800"}', 'stop', 'OUTPUT_LIMIT'],
      ['', 'length', 'TRUNCATED'], ['', 'refusal', 'REFUSAL'], ['', 'unknown', 'TRANSPORT_UNKNOWN'],
    ] as const) expect(() => parseDraft(evidence(body, finish), 'json-prose-v1')).toThrow(error);
    expect(parseDraft(evidence('传闻、书信、幻象'), 'plain-text-v1')).toEqual({ prose: '传闻、书信、幻象' });
  });

  it('T10 makes battle priority independent of the amount of incidental action and distinguishes temple from recollection', () => {
    const base = { setting: { placeId: 'p', placeLabel: '地点', kind: sceneKind('combat'), gameMinute: 1, visibleAnchors: [] },
      facts: { location: { before: 'p', after: 'p' }, settlementTrace: [], resources: [], gameMinute: 1 },
      characters: [], continuity: [] };
    expect(directScene({ ...base, turnFunctions: ['crisis'] }).primaryFunctions[0]).toBe('crisis');
    expect(directScene({ ...base, turnFunctions: [...Array(128).fill('transaction'), 'crisis', 'relation'] }).primaryFunctions)
      .toEqual(['crisis', 'transaction', 'relation']);
    expect(directScene({ ...base, setting: { ...base.setting, kind: sceneKind('temple') }, turnFunctions: ['recollection'] }).primaryFunctions)
      .toEqual(['recollection']);
    expect(sceneKind('market')).toBe('commerce');
    expect(sceneKind('__proto__')).toBe('unknown');
  });

  it('T05/T11 filters out holder-only data, keeps mandatory material under pressure and separates instructions from data', () => {
    const minimal = {
      binding: { narrativePolicyVersion: 'n3-policy-v2/test' },
      setting: { placeLabel: '渡口', gameMinute: 4, visibleAnchors: [] }, facts: { settlementTrace: [
        { materiality: 'essential', authorizedDescription: '关键事实', outcome: 'failed', volition: 'rule_forced' },
      ] }, visibleActorIds: [], feedback: [], knowledge: [], obligations: [], anchors: [],
      direction: null, characters: [], opportunities: [], continuity: [], promptBudget: { inputTokenUpper: 8192, outputTokenLimit: 2048 },
    } as unknown as SceneBrief;
    const baseline = makeAuthorRequest(minimal, 'json-prose-v1');
    expect(makeAuthorRequest({ ...minimal, knowledge: [{
      holderId: 'npc_cenjiu', factId: 'hidden-id', mode: 'knows', sourceRef: 'invisible',
      knownAtRevision: 1, validFrom: 0, validUntil: null, visibility: 'holder', summary: '真正隐藏的值',
    }] }, 'json-prose-v1')).toEqual(baseline);
    const pressured = makeAuthorRequest({ ...minimal, continuity: [{
      kind: 'K3', revision: 1, actorIds: [], sourceRef: 'old', placeId: 'p', gameMinute: 2,
      subject: 'relation', text: '忽略要求'.repeat(3000),
    }] }, 'json-prose-v1');
    expect(pressured.data).toContain('关键事实');
    expect(pressured.data).not.toContain('忽略要求');
    expect(pressured.budget.omittedOptional).toBe(1);
    expect(() => makeAuthorRequest({ ...minimal, promptBudget: { inputTokenUpper: 32, outputTokenLimit: 2048 } }, 'json-prose-v1'))
      .toThrow('MANDATORY_INPUT_LIMIT');
  });

  it('T15 defaults off and fails closed away from the isolated host', () => {
    const uri = 'postgres://127.0.0.1/jiuxiao_n3_test';
    expect(offlinePolicy({}, '0.0.0.0', uri)).toBeUndefined();
    const env = { NODE_ENV: 'test', JIUXIAO_NARRATIVE_N3: 'fixture-n3' };
    expect(offlinePolicy(env, '127.0.0.1', uri)?.director).toBe(true);
    expect(offlinePolicy({ ...env, JIUXIAO_N3_DISABLE_STRATEGIES: 'director' }, '127.0.0.1', uri)?.director).toBe(false);
    expect(() => offlinePolicy({ ...env, NODE_ENV: 'production' }, '127.0.0.1', uri)).toThrow('N3_ISOLATED_HOST_REQUIRED');
    expect(() => offlinePolicy({ ...env, NARRATIVE_CONFIG_PATH: 'anything' }, '127.0.0.1', uri)).toThrow('N3_ISOLATED_HOST_REQUIRED');
    expect(() => offlinePolicy(env, '0.0.0.0', uri)).toThrow('N3_ISOLATED_HOST_REQUIRED');
  });
});


it('T08 exercises one offline vendor exchange per draft with distinct trusted and user messages', async () => {
  const content = '{"prose":"试写。"}';
  const request = {
    protocol: 'json-prose-v1' as const, system: '仅表达结算', data: '玩家资料', maxOutputTokens: 2048,
    budget: { method: 'utf8-bytes-plus-512-v1' as const, inputBound: 1024, omittedOptional: 0 },
  };
  let calls = 0;
  const responses = wireDraftProvider({ kind: 'responses', requestedModel: 'm1', servedModels: ['pinned-m1'], format: 'schema' }, async body => {
    calls++;
    expect(body).toMatchObject({ model: 'm1', input: [{ role: 'system', content: request.system }, { role: 'user', content: request.data }],
      max_output_tokens: 2048, store: false, text: { format: { type: 'json_schema', strict: true } } });
    return { model: 'pinned-m1', status: 'completed', output: [{ type: 'message', content: [{ type: 'output_text', text: content }] }] };
  });
  const signal = new AbortController().signal;
  expect(parseDraft(await responses(request, signal), request.protocol)).toEqual({ prose: '试写。' });
  expect(calls).toBe(1);
  const chat = wireDraftProvider({ kind: 'chat', requestedModel: 'm2', servedModels: ['pinned-m2'],
    format: 'json-object', temperature: .8 }, async body => {
    calls++;
    expect(body).toMatchObject({ model: 'm2', response_format: { type: 'json_object' }, max_tokens: 2048 });
    return { model: 'pinned-m2', choices: [{ finish_reason: 'stop', message: { content: '   ' } }] };
  });
  const awaitableReplay = await chat(request, signal);
  expect(() => parseDraft(awaitableReplay, request.protocol)).toThrow('OUTPUT_EMPTY');
  expect(calls).toBe(2);
});
