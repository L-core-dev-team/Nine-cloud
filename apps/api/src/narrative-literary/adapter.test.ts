import { describe, expect, it, vi } from 'vitest';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { providerAdapter, type ProviderConfig } from '@jiuxiao/domain/provider-narrative';
import type { ProviderInput, RoleAdapter } from '../services/narrative-scheduler.js';
import { loadNarrativeSlots } from '../services/provider-narrative.js';
import { literaryProviderAdapter } from './adapter.js';
import { literaryGuidance, resolveLiteraryProfile, selectLiteraryScene } from './guide.js';

const config: ProviderConfig = { protocol: 'openai-chat', baseUrl: 'https://provider.example.invalid', model: 'fixture', keyEnv: 'NARRATIVE_KEY_STORY', temperature: 0.5, maxTokens: 900 };
const input = { role: 'story', receipt: { decision: { status: 'accepted', events: [] } }, candidates: { director: 'untrusted hints' }, context: { npcMemories: [] }, maxOutputTokens: 10 } as Parameters<RoleAdapter>[0];

function success() {
  return vi.fn<typeof fetch>().mockResolvedValue(Response.json({ choices: [{ message: { content: 'story' } }], usage: { completion_tokens: 2 } }));
}
function receipt(types: string[]) {
  return { decision: { status: 'accepted', events: types.map(type => ({ type })) } } as ProviderInput['receipt'];
}

// 每个用例击穿不同错误实现：忽略开关、全角色注入、场景错分、静默接受坏配置、只检查基线长度。
describe('literary provider adapter', () => {
  it('keeps the default request byte-identical to the baseline', async () => {
    const baselineFetch = success(), candidateFetch = success();
    const baseline = providerAdapter(config, { NARRATIVE_KEY_STORY: 'synthetic' }, baselineFetch);
    const candidate = literaryProviderAdapter(config, { NARRATIVE_KEY_STORY: 'synthetic' }, candidateFetch);
    await baseline(input, new AbortController().signal);
    await candidate(input, new AbortController().signal);
    expect(candidateFetch.mock.calls[0]?.[1]?.body).toBe(baselineFetch.mock.calls[0]?.[1]?.body);
  });

  it('adds versioned guidance only to an explicitly selected story adapter', async () => {
    const fetcher = success();
    const adapter = literaryProviderAdapter(config, { NARRATIVE_KEY_STORY: 'synthetic', NARRATIVE_LITERARY_PROFILE: 'jx-v2' }, fetcher);
    await adapter(input, new AbortController().signal);
    const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
    const prompt = JSON.parse(body.messages[0].content);
    expect(prompt.instruction).toContain('只叙述已提交回执');
    expect(prompt.literary_guidance).toMatchObject({ version: 'jx-v2', scene: 'daily' });
    expect(prompt.literary_guidance.core.length).toBeGreaterThan(80);
    expect(prompt.receipt).toEqual(input.receipt);
    expect(Object.keys(prompt)).toEqual(['instruction', 'role', 'receipt', 'npcMemories', 'playerConditionLines', 'npcUtterances', 'candidates', 'literary_guidance']);
  });

  it('leaves non-story roles unchanged even when the story experiment is enabled', async () => {
    const baselineFetch = success(), candidateFetch = success();
    const director = { ...input, role: 'director' } as ProviderInput;
    await providerAdapter(config, { NARRATIVE_KEY_STORY: 'synthetic' }, baselineFetch)(director, new AbortController().signal);
    await literaryProviderAdapter(config, { NARRATIVE_KEY_STORY: 'synthetic', NARRATIVE_LITERARY_PROFILE: 'jx-v2' }, candidateFetch)(director, new AbortController().signal);
    expect(candidateFetch.mock.calls[0]?.[1]?.body).toBe(baselineFetch.mock.calls[0]?.[1]?.body);
  });

  it('rejects unknown profile values before any provider call', async () => {
    const fetcher = success();
    expect(() => literaryProviderAdapter(config, { NARRATIVE_KEY_STORY: 'synthetic', NARRATIVE_LITERARY_PROFILE: 'latest' }, fetcher)).toThrow('NARRATIVE_LITERARY_PROFILE_INVALID');
    expect(fetcher).not.toHaveBeenCalled();
  });

  it('checks the actual candidate prompt size and preserves provider errors', async () => {
    const fetcher = success();
    const adapter = literaryProviderAdapter(config, { NARRATIVE_KEY_STORY: 'synthetic', NARRATIVE_LITERARY_PROFILE: 'jx-v2' }, fetcher);
    await expect(adapter({ ...input, candidates: { director: 'x'.repeat(100_001) } }, new AbortController().signal)).rejects.toThrow('NARRATIVE_CONTEXT_TOO_LARGE');
    expect(fetcher).not.toHaveBeenCalled();
    fetcher.mockRejectedValueOnce(new Error('network detail'));
    await expect(adapter(input, new AbortController().signal)).rejects.toThrow('PROVIDER_UNAVAILABLE');
    expect(fetcher).toHaveBeenCalledOnce();
  });

  it('is reachable through the current narrative slot loader', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'jx-literary-'));
    const fetcher = success();
    try {
      const path = join(dir, 'slots.json');
      await writeFile(path, JSON.stringify({ story: { enabled: true, primary: config } }));
      vi.stubGlobal('fetch', fetcher);
      const slots = await loadNarrativeSlots(path, { NARRATIVE_KEY_STORY: 'synthetic', NARRATIVE_LITERARY_PROFILE: 'jx-v2' });
      await slots.story!.primary(input, new AbortController().signal);
      const body = JSON.parse(String(fetcher.mock.calls[0]?.[1]?.body));
      expect(JSON.parse(body.messages[0].content).literary_guidance.version).toBe('jx-v2');
    } finally {
      vi.unstubAllGlobals();
      await rm(dir, { recursive: true, force: true });
    }
  });
});

describe('deterministic literary scene selection', () => {
  it.each([
    [['talk.occurred'], 'dialogue'],
    [['talk.topic_learned', 'talk.occurred'], 'dialogue'],
    [['combat.attack', 'talk.occurred'], 'combat'],
    [['combat.resolved', 'item.consumed'], 'combat'],
    [['cultivation.completed', 'talk.occurred'], 'cultivation'],
    [['cultivate.attempted'], 'cultivation'],
    [['world.calamity', 'talk.occurred'], 'epic'],
    [['injury.persisted'], 'aftermath'],
    [['item.consumed'], 'aftermath'],
    [['item.depleted', 'talk.occurred'], 'aftermath'],
    [['move.arrived'], 'daily'],
    [['observe.result'], 'daily'],
    [['quest.completed', 'quest.reward_claimed'], 'daily'],
  ] as const)('classifies %s as %s', (types, scene) => {
    expect(selectLiteraryScene(receipt([...types]))).toBe(scene);
  });

  it('never derives guidance from untrusted candidate prose', () => {
    const guidance = literaryGuidance(receipt(['talk.occurred']));
    expect(guidance.scene).toBe('dialogue');
    expect(JSON.stringify(guidance)).not.toContain('untrusted hints');
    expect(resolveLiteraryProfile({})).toBe('off');
  });
});
