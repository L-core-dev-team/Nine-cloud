import { describe, expect, it, vi } from 'vitest';
import { createProviderTransport, effectiveProviderTransportConfig } from './provider-protocol.js';

const signal = new AbortController().signal;
const env = { NARRATIVE_KEY_TEST: 'test-key' };

function capture(response: unknown) {
  const calls: { url: string; body: Record<string, unknown> }[] = [];
  const fetcher = vi.fn(async (input: URL | RequestInfo, init?: RequestInit) => {
    calls.push({ url: String(input), body: JSON.parse(String(init?.body)) as Record<string, unknown> });
    return new Response(JSON.stringify(response), { status: 200, headers: { 'content-type': 'application/json' } });
  }) as unknown as typeof fetch;
  return { calls, fetcher };
}

describe('provider protocol L4d.3 request shapes', () => {
  it('sends gpt-6-luna with reasoning_effort none and max_completion_tokens, without sampling', async () => {
    const { calls, fetcher } = capture({
      model: 'gpt-6-luna',
      choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    });
    const transport = createProviderTransport({
      protocol: 'openai-chat', baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna',
      keyEnv: 'NARRATIVE_KEY_TEST', temperature: 0.8, top_p: 0.9, reasoning: 'none',
    }, env, fetcher);
    await transport({ mode: 'legacy', prompt: 'synthetic', maxOutputTokens: 16 }, signal);
    const body = calls[0]!.body;
    expect(body.reasoning_effort).toBe('none');
    expect(body.max_completion_tokens).toBe(16);
    expect(body).not.toHaveProperty('max_tokens');
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('top_p');
  });

  it('sends DeepSeek thinking enabled with max_tokens when no reasoning tier is set', async () => {
    const { calls, fetcher } = capture({
      model: 'deepseek-flash',
      choices: [{ message: { content: 'ok' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    });
    const transport = createProviderTransport({
      protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com', model: 'deepseek-flash',
      keyEnv: 'NARRATIVE_KEY_TEST', thinking: 'enabled',
    }, env, fetcher);
    await transport({ mode: 'legacy', prompt: 'synthetic', maxOutputTokens: 16 }, signal);
    const body = calls[0]!.body;
    expect(body.thinking).toEqual({ type: 'enabled' });
    expect(body.max_tokens).toBe(16);
    expect(body).not.toHaveProperty('reasoning_effort');
  });

  it('sends DeepSeek JSON mode together with thinking and max_completion_tokens', async () => {
    const { calls, fetcher } = capture({
      model: 'deepseek-v4-pro',
      choices: [{ message: { content: '{"claims":[]}' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    });
    const transport = createProviderTransport({
      protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-pro',
      keyEnv: 'NARRATIVE_KEY_TEST', thinking: 'enabled', reasoning: 'high', responseFormat: 'json_object',
    }, env, fetcher);
    await transport({ mode: 'legacy', prompt: 'synthetic json', maxOutputTokens: 8192 }, signal);
    const body = calls[0]!.body;
    expect(body.thinking).toEqual({ type: 'enabled' });
    expect(body.reasoning_effort).toBe('high');
    expect(body.response_format).toEqual({ type: 'json_object' });
    expect(body.max_completion_tokens).toBe(8192);
    expect(body).not.toHaveProperty('max_tokens');
  });

  it('honours an explicit max_tokens field for DeepSeek reasoning calls', async () => {
    const { calls, fetcher } = capture({
      model: 'deepseek-v4-pro',
      choices: [{ message: { content: '{"claims":[]}' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    });
    const transport = createProviderTransport({
      protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-pro',
      keyEnv: 'NARRATIVE_KEY_TEST', thinking: 'enabled', reasoning: 'high',
      maxTokensField: 'max_tokens',
    }, env, fetcher);
    await transport({ mode: 'legacy', prompt: 'synthetic json', maxOutputTokens: 8192 }, signal);
    const body = calls[0]!.body;
    expect(body.max_tokens).toBe(8192);
    expect(body).not.toHaveProperty('max_completion_tokens');
  });

  it('sends Gemini thinkingLevel inside generationConfig', async () => {
    const { calls, fetcher } = capture({
      candidates: [{ content: { parts: [{ text: 'ok' }] } }],
      usageMetadata: { candidatesTokenCount: 1 },
    });
    const transport = createProviderTransport({
      protocol: 'gemini-content', baseUrl: 'https://generativelanguage.googleapis.com/v1beta',
      model: 'gemini-3.1-flash-lite', keyEnv: 'NARRATIVE_KEY_TEST', thinkingLevel: 'low', temperature: 0,
    }, env, fetcher);
    await transport({ mode: 'legacy', prompt: 'synthetic', maxOutputTokens: 16 }, signal);
    const body = calls[0]!.body;
    expect(body.generationConfig).toMatchObject({ maxOutputTokens: 16, thinkingConfig: { thinkingLevel: 'low' } });
  });

  it('treats null temperature/topP as unset without changing thinking or max_tokens', async () => {
    const { calls, fetcher } = capture({
      model: 'deepseek-v4-pro',
      choices: [{ message: { content: '{"claims":[]}' }, finish_reason: 'stop' }],
      usage: { prompt_tokens: 1, completion_tokens: 1 },
    });
    const transport = createProviderTransport({
      protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-pro',
      keyEnv: 'NARRATIVE_KEY_TEST', thinking: 'enabled', reasoning: 'high',
      maxTokensField: 'max_tokens',
      temperature: null, topP: null,
    } as unknown as Parameters<typeof createProviderTransport>[0], env, fetcher);
    await transport({ mode: 'legacy', prompt: 'synthetic', maxOutputTokens: 8192 }, signal);
    const body = calls[0]!.body;
    expect(body).not.toHaveProperty('temperature');
    expect(body).not.toHaveProperty('top_p');
    expect(body.thinking).toEqual({ type: 'enabled' });
    expect(body.max_tokens).toBe(8192);
    expect(effectiveProviderTransportConfig({
      protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-pro',
      keyEnv: 'NARRATIVE_KEY_TEST', thinking: 'enabled', reasoning: 'high',
    })).toEqual(effectiveProviderTransportConfig({
      protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-pro',
      keyEnv: 'NARRATIVE_KEY_TEST', thinking: 'enabled', reasoning: 'high',
      temperature: null, topP: null,
    } as unknown as Parameters<typeof createProviderTransport>[0]));
  });

  it('rejects non-numeric or conflicting sampling values instead of silently ignoring them', () => {
    expect(() => createProviderTransport({
      protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-pro',
      keyEnv: 'NARRATIVE_KEY_TEST', temperature: '0' as unknown as number,
    }, env, vi.fn() as unknown as typeof fetch)).toThrow('INVALID_PROVIDER_PARAMETER');
    expect(() => createProviderTransport({
      protocol: 'openai-chat', baseUrl: 'https://api.deepseek.com', model: 'deepseek-v4-pro',
      keyEnv: 'NARRATIVE_KEY_TEST', top_p: 0.5, topP: 0.6,
    } as unknown as Parameters<typeof createProviderTransport>[0], env, vi.fn() as unknown as typeof fetch)).toThrow('INVALID_PROVIDER_PARAMETER');
  });
});
