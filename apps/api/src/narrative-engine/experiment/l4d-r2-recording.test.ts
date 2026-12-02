import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { createCallRecorder, isTruncatedCall, readAssistantText, readFinishReason, type L4dPrice } from './l4d-recording.js';

const price: L4dPrice = {
  inputCnyPerMTok: 1,
  outputCnyPerMTok: 1,
  sourceUrl: 'https://example.invalid',
  verifiedOn: '2026-12-02',
};

function recorderWith(response: unknown, status = 200) {
  const fetcher = (async () => new Response(JSON.stringify(response), {
    status,
    headers: { 'content-type': 'application/json' },
  })) as unknown as typeof fetch;
  return createCallRecorder({ fetchImpl: fetcher, price, maxCostCny: null });
}

const requestBody = JSON.stringify({ model: 'synthetic', max_tokens: 8, messages: [{ role: 'user', content: 'x' }] });

describe('R2 raw evidence recorder', () => {
  it('stores the actual assistant content, finish reason and response body', async () => {
    const response = {
      model: 'synthetic-served',
      choices: [{ message: { content: '{"claims":[]}' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 12, completion_tokens: 4, completion_tokens_details: { reasoning_tokens: 1 } },
    };
    const recorder = recorderWith(response);
    recorder.beginPhase('r2-evaluation-claims', price, 'deepseek', 'evaluation-claims', 'sha-config');
    await recorder.fetch('https://example.invalid', { method: 'POST', body: requestBody });
    const call = recorder.last()!;
    expect(call.status).toBe('SENT_OK');
    expect(call.callId).toMatch(/^call_0001_[0-9a-f]{8}$/);
    expect(call.effectiveConfigSha256).toBe('sha-config');
    expect(call.responseBody).toEqual(response);
    expect(call.assistantText).toBe('{"claims":[]}');
    expect(call.finishReason).toBe('stop');
    expect(call.responseText).toBe(JSON.stringify(response));
    expect(call.responseSha256).toBe(createHash('sha256').update(JSON.stringify(response)).digest('hex'));
    expect(call.requestStartedAt).toBe(call.startedAt);
    expect(call.responseReceivedAt).toBeTruthy();
  });

  it('flags reasoning-only exhaustion as truncation, not as an empty valid review', async () => {
    const response = {
      model: 'synthetic-served',
      choices: [{ message: { content: '' }, finish_reason: 'length' }],
      usage: { prompt_tokens: 12, completion_tokens: 8, completion_tokens_details: { reasoning_tokens: 8 } },
    };
    const recorder = recorderWith(response);
    await recorder.fetch('https://example.invalid', { method: 'POST', body: requestBody });
    const call = recorder.last()!;
    expect(call.assistantText).toBe('');
    expect(call.finishReason).toBe('length');
    expect(isTruncatedCall(call)).toBe(true);
  });

  it('also flags a silent reasoning exhaustion when the provider omits finish_reason', async () => {
    const recorder = recorderWith({
      choices: [{ message: { content: '' } }],
      usage: { prompt_tokens: 12, completion_tokens: 8, completion_tokens_details: { reasoning_tokens: 8 } },
    });
    await recorder.fetch('https://example.invalid', { method: 'POST', body: requestBody });
    expect(isTruncatedCall(recorder.last()!)).toBe(true);
  });

  it('keeps unreadable HTTP bodies as evidence instead of pretending success', async () => {
    const fetcher = (async () => new Response('not-json', { status: 200 })) as unknown as typeof fetch;
    const recorder = createCallRecorder({ fetchImpl: fetcher, price, maxCostCny: null });
    await recorder.fetch('https://example.invalid', { method: 'POST', body: requestBody });
    const call = recorder.last()!;
    expect(call.status).toBe('RESPONSE_UNREADABLE');
    expect(call.responseText).toBe('not-json');
    expect(call.responseBody).toBeNull();
    expect(call.assistantText).toBeNull();
  });

  it('preserves the config binding on a not-sent budget stop', async () => {
    const ledger = {
      spentCny: 0, sentCalls: 0, maxTotalCny: 10, maxCalls: 1,
      providers: { deepseek: { maxCny: null, maxCalls: null, unlimited: true, spentCny: 0, sentCalls: 0 } },
    };
    const recorder = createCallRecorder({
      fetchImpl: (async () => new Response(JSON.stringify({
        choices: [{ message: { content: '{"claims":[]}' }, finish_reason: 'stop' }],
        usage: { prompt_tokens: 1, completion_tokens: 1 },
      }))) as unknown as typeof fetch,
      price,
      maxCostCny: null,
      provider: 'deepseek',
      ledger,
    });
    recorder.beginPhase('r2-evaluation-claims', price, 'deepseek', 'evaluation-claims', 'sha-config');
    await recorder.fetch('https://example.invalid', { method: 'POST', body: requestBody });
    await expect(recorder.fetch('https://example.invalid', { method: 'POST', body: requestBody }))
      .rejects.toThrow('L4D_TOTAL_CALL_STOP_BEFORE_CALL');
    expect(recorder.last()?.status).toBe('NOT_SENT');
    expect(recorder.last()?.effectiveConfigSha256).toBe('sha-config');
  });
});

describe('provider response extraction', () => {
  it('ignores thought parts but preserves assistant text', () => {
    expect(readAssistantText({ choices: [{ message: { content: [{ type: 'text', text: 'a' }, { type: 'text', text: 'b' }] } }] })).toBe('ab');
    expect(readAssistantText({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'ok' }] }] })).toBe('ok');
    expect(readAssistantText({ content: [{ type: 'text', text: 'c' }] })).toBe('c');
    expect(readAssistantText({ candidates: [{ content: { parts: [{ text: 'd' }] } }] })).toBe('d');
    expect(readFinishReason({ choices: [{ finish_reason: 'length' }] })).toBe('length');
  });
});
