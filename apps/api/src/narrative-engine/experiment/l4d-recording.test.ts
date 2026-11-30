import { describe, expect, it, vi } from 'vitest';
import { createCallRecorder, type L4dBudgetLedger, type L4dPrice } from './l4d-recording.js';

const price: L4dPrice = { inputCnyPerMTok: 1, outputCnyPerMTok: 1, sourceUrl: 'https://example.invalid', verifiedOn: '2026-11-30' };
const body = (chars: number) => JSON.stringify({ model: 'm', max_tokens: 50, messages: [{ role: 'user', content: 'x'.repeat(chars) }] });

function okFetch(): typeof fetch {
  return async () => new Response(JSON.stringify({
    model: 'm', choices: [{ message: { content: 'ok' } }], usage: { prompt_tokens: 100, completion_tokens: 50 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

describe('L4d shared budget ledger', () => {
  it('shares a call ceiling across independent recorders', async () => {
    const ledger: L4dBudgetLedger = { spentCny: 0, sentCalls: 0, maxTotalCny: 10, maxCalls: 1, providers: {} };
    const firstFetch = vi.fn(okFetch());
    const secondFetch = vi.fn(okFetch());
    const first = createCallRecorder({ fetchImpl: firstFetch, price, maxCostCny: null, ledger });
    const second = createCallRecorder({ fetchImpl: secondFetch, price, maxCostCny: null, ledger });
    await first.fetch('https://example.invalid', { method: 'POST', body: body(10) });
    expect(ledger.sentCalls).toBe(1);
    await expect(second.fetch('https://example.invalid', { method: 'POST', body: body(10) }))
      .rejects.toThrow('L4D_TOTAL_CALL_STOP_BEFORE_CALL');
    expect(secondFetch).not.toHaveBeenCalled();
    expect(second.last()?.status).toBe('NOT_SENT');
  });

  it('shares a total cost ceiling across independent recorders', async () => {
    const ledger: L4dBudgetLedger = { spentCny: 0, sentCalls: 0, maxTotalCny: 0.001, maxCalls: null, providers: {} };
    const first = createCallRecorder({ fetchImpl: okFetch(), price, maxCostCny: null, ledger });
    const secondFetch = vi.fn(okFetch());
    const second = createCallRecorder({ fetchImpl: secondFetch, price, maxCostCny: null, ledger });
    await first.fetch('https://example.invalid', { method: 'POST', body: body(10) });
    expect(ledger.spentCny).toBeGreaterThan(0);
    await expect(second.fetch('https://example.invalid', { method: 'POST', body: body(50_000) }))
      .rejects.toThrow('L4D_TOTAL_BUDGET_STOP_BEFORE_CALL');
    expect(secondFetch).not.toHaveBeenCalled();
  });

  it('enforces provider caps independently and does not let DeepSeek spend OpenAI budget', async () => {
    const ledger: L4dBudgetLedger = {
      spentCny: 0,
      sentCalls: 0,
      maxTotalCny: null,
      maxCalls: null,
      providers: {
        openai: { maxCny: 0.001, maxCalls: null, unlimited: false, spentCny: 0, sentCalls: 0 },
        deepseek: { maxCny: null, maxCalls: null, unlimited: true, spentCny: 0, sentCalls: 0 },
      },
    };
    const openaiFetch = vi.fn(okFetch());
    const openai = createCallRecorder({ fetchImpl: openaiFetch, price, maxCostCny: null, provider: 'openai', ledger });
    await expect(openai.fetch('https://example.invalid', { method: 'POST', body: body(50_000) }))
      .rejects.toThrow('L4D_PROVIDER_BUDGET_STOP_BEFORE_CALL:openai');
    expect(openaiFetch).not.toHaveBeenCalled();

    const deepseekFetch = vi.fn(okFetch());
    const deepseek = createCallRecorder({ fetchImpl: deepseekFetch, price, maxCostCny: null, provider: 'deepseek', ledger });
    await deepseek.fetch('https://example.invalid', { method: 'POST', body: body(50_000) });
    expect(deepseekFetch).toHaveBeenCalledTimes(1);
    expect(ledger.providers.deepseek?.sentCalls).toBe(1);
    expect(ledger.providers.openai?.sentCalls).toBe(0);
    expect(ledger.providers.deepseek?.spentCny).toBeGreaterThan(0);
  });

  it('rejects a provider call over its own call cap', async () => {
    const ledger: L4dBudgetLedger = {
      spentCny: 0,
      sentCalls: 0,
      maxTotalCny: null,
      maxCalls: null,
      providers: {
        openai: { maxCny: 100, maxCalls: 1, unlimited: false, spentCny: 0, sentCalls: 0 },
      },
    };
    const fetchSpy = vi.fn(okFetch());
    const recorder = createCallRecorder({ fetchImpl: fetchSpy, price, maxCostCny: null, provider: 'openai', ledger });
    await recorder.fetch('https://example.invalid', { method: 'POST', body: body(10) });
    await expect(recorder.fetch('https://example.invalid', { method: 'POST', body: body(10) }))
      .rejects.toThrow('L4D_PROVIDER_CALL_STOP_BEFORE_CALL:openai');
    expect(fetchSpy).toHaveBeenCalledTimes(1);
    expect(ledger.providers.openai?.sentCalls).toBe(1);
  });

  it('rejects a provider missing from the shared budget map before transport', async () => {
    const ledger: L4dBudgetLedger = { spentCny: 0, sentCalls: 0, maxTotalCny: null, maxCalls: null, providers: {} };
    const fetchSpy = vi.fn(okFetch());
    const recorder = createCallRecorder({ fetchImpl: fetchSpy, price, maxCostCny: null, provider: 'openai', ledger });
    await expect(recorder.fetch('https://example.invalid', { method: 'POST', body: body(10) }))
      .rejects.toThrow('L4D_PROVIDER_UNCONFIGURED:openai');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
