/**
 * Offline negative tests for live-runner.mjs. No external network: a local http server plays the provider.
 * Each scenario is designed to fail against a runner that retries, inherits across trajectories,
 * ignores budget, leaks arms, trusts the requested model, or resends after an unknown outcome.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rejects as assertRejects } from 'node:assert/strict';
import { buildTrajectoryInput, parseConfig, readUsage, runExperiment, trajectoryKey } from './live-runner.mjs';

const baseEnv = {
  JX_LIVE_AUTHORIZATION: 'AUTHORIZE_72_GENERATIONS', JX_LIVE_PROTOCOL: 'openai-chat', JX_LIVE_BASE_URL: 'http://127.0.0.1:1/v1',
  JX_LIVE_MODEL: 'mock-model', JX_LIVE_MODEL_VERSION: 'mock-2026-11', JX_LIVE_REASONING: 'none',
  JX_LIVE_MAX_COST_CNY: '10', JX_LIVE_PRICE_INPUT_CNY_PER_MTOK: '1', JX_LIVE_PRICE_OUTPUT_CNY_PER_MTOK: '2',
  JX_LIVE_PRICE_SOURCE_URL: 'https://provider.example.invalid/pricing', JX_LIVE_PRICE_VERIFIED_ON: new Date().toISOString().slice(0, 10),
  NARRATIVE_KEY_STORY: 'offline-test-key',
};
const miniLedger = (() => {
  const rows = [];
  for (const trackId of ['daily-human', 'after-combat']) for (const sample of [1, 2]) for (const arm of ['baseline', 'jx-v2']) for (let scene = 1; scene <= 3; scene++) {
    rows.push({ generationId: `${trackId}-${sample}-${arm}-${scene}`, trackId, sample, arm, scene, status: 'LIVE_NOT_RUN', input: { scene, playerIntent: `意图 ${trackId} ${scene}`, event: 'talk.occurred', facts: [`事实 ${scene}`] }, output: null, retry: 0 });
  }
  return { temperature: 0.8, outputMaxTokens: 700, generationCount: rows.length, generations: rows };
})();

/** In-process provider double. The transport is HTTPS-only, so the mock is an injected fetch, as in the vitest suite. */
async function startMock(behaviour) {
  const requests = [];
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body); const prompt = JSON.parse(body.messages[0].content);
    requests.push({ body, prompt, url: String(url) });
    const plan = behaviour(requests.length, prompt);
    return new Response(JSON.stringify(plan.response ?? { model: plan.model ?? 'mock-model', choices: [{ message: { content: `PROSE|${prompt.receipt.saveId}|${prompt.receipt.decision.events[0].afterRevision}` } }], usage: { prompt_tokens: plan.inputTokens !== undefined ? plan.inputTokens : 100, completion_tokens: plan.outputTokens !== undefined ? plan.outputTokens : 50 } }), { status: plan.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { url: 'https://mock-provider.invalid/v1', requests, fetch, close: async () => {} };
}

async function scratch() {
  const dir = await mkdtemp(join(tmpdir(), 'jx-live-selftest-'));
  return { dir, journal: join(dir, 'journal.json'), key: join(dir, 'blind-key.json'), cleanup: () => rm(dir, { recursive: true, force: true }) };
}

function config(env, ledger, url) { return parseConfig({ ...baseEnv, ...env, JX_LIVE_BASE_URL: url, JX_LIVE_BLIND_KEY_PATH: join(tmpdir(), 'jx-live-selftest-key-never-used.json') }, ledger); }
const run = (mock, s, cfg, ledger = miniLedger) => runExperiment({ ledger, config: { ...cfg, blindKeyPath: s.key }, env: { NARRATIVE_KEY_STORY: 'k' }, fetchImpl: mock.fetch, journalPath: s.journal, blindKeyPath: s.key });

let unhandled = 0;
const results = [];
process.on('unhandledRejection', error => { unhandled++; console.error('UNHANDLED REJECTION:', error?.message); });
const PLANNED = miniLedger.generationCount;
async function scenario(name, fn) { try { await fn(); results.push({ name, status: 'PASS' }); } catch (error) { results.push({ name, status: 'FAIL', error: error?.message ?? String(error), stack: error?.stack?.split('\n')[1] }); } }
const assert = (condition, message) => { if (!condition) throw new Error(message); };

await scenario('happy path: every planned generation called exactly once, same-trajectory prose only, no arm leak', async () => {
  const mock = await startMock(() => ({})); const s = await scratch();
  try {
    const cfg = { ...config({}, miniLedger, mock.url), contextMode: 'prose', blindKeyPath: s.key };
    const journal = await run(mock, s, cfg);
    assert(journal.status === 'LIVE_COMPLETE_UNREVIEWED', `status ${journal.status}`);
    assert(mock.requests.length === PLANNED, `calls ${mock.requests.length}`);
    const rows = Object.values(journal.rows);
    assert(rows.every(r => r.status === 'GENERATED_UNREVIEWED' && r.fetchCalls === 1), 'every row generated once');
    assert(rows.every(r => r.costCny === (100 * 1 + 50 * 2) / 1e6), 'cost from usage and declared price');
    assert(!JSON.stringify(journal).match(/baseline|jx-v2|daily-human/), 'journal carries no arm or track label');
    for (const { prompt } of mock.requests) {
      const saveId = prompt.receipt.saveId; const scene = prompt.receipt.decision.events[0].afterRevision;
      const prior = (prompt.npcMemories.find(m => m.npcId === 'prior_narrative')?.observations ?? []).map(o => o.summary);
      assert(prior.length === scene - 1, `scene ${scene} has ${prior.length} prior prose`);
      assert(prior.every((p, i) => p === `PROSE|${saveId}|${i + 1}`), `prior prose for scene ${scene} belongs to the same trajectory`);
      const state = prompt.npcMemories.find(m => m.npcId === 'authorized_state')?.observations.length ?? 0;
      assert(state === scene - 1, `authorized state window for scene ${scene}`);
      assert(new RegExp(`意图 [\\w-]+ ${scene}$`).test(prompt.candidates.director), 'current scene intent only');
    }
    const key = JSON.parse(await readFile(s.key, 'utf8'));
    assert(Object.keys(key).length === PLANNED && Object.values(key).every(v => /^[0-9a-f]{24}$/.test(v.blindId)), 'blind ids random, key separate');
    assert(!/[-](x|y)$/.test(Object.values(key)[0].blindId), 'blind id carries no arm suffix');
  } finally { await mock.close(); await s.cleanup(); }
});

await scenario('authorized-state mode (product parity): prior facts travel, prior prose does not', async () => {
  const mock = await startMock(() => ({})); const s = await scratch();
  try {
    const cfg = { ...config({}, miniLedger, mock.url), contextMode: 'authorized-state', blindKeyPath: s.key };
    await run(mock, s, cfg);
    const scene3 = mock.requests.find(r => r.prompt.receipt.decision.events[0].afterRevision === 3).prompt;
    assert(scene3.npcMemories.length === 1 && scene3.npcMemories[0].npcId === 'authorized_state', 'only authorized state channel');
    assert(scene3.npcMemories[0].observations.length === 2, 'two prior scenes');
    assert(!JSON.stringify(scene3).includes('PROSE|'), 'no generated prose in prompt');
    const v2 = mock.requests.filter(r => r.prompt.literary_guidance).length;
    assert(v2 === PLANNED / 2 && mock.requests.length - v2 === PLANNED / 2, 'arms paired');
  } finally { await mock.close(); await s.cleanup(); }
});

await scenario('budget: second call refused before it is sent', async () => {
  const mock = await startMock(() => ({ outputTokens: 600 })); const s = await scratch();
  try {
    // Phase 1: one allowed call measures the real prompt size; the budget is then set between call 1 and call 2.
    await assertRejects(run(mock, s, { ...config({ JX_LIVE_MAX_CALLS: '1' }, miniLedger, mock.url), blindKeyPath: s.key }), /LIVE_CALL_CAP_REACHED/);
    const promptChars = mock.requests[0].body.messages[0].content.length;
    const estimate = (promptChars * 1.5 * 1 + 700 * 2) / 1e6; const spent = (100 * 1 + 600 * 2) / 1e6;
    const budget = (estimate + spent / 2).toFixed(7);
    const callsAfterPhase1 = mock.requests.length;
    // Phase 2: fresh journal, budget = estimate + half of one real call. Call 1 passes, call 2 is refused.
    await rm(s.journal); await rm(s.key);
    await assertRejects(run(mock, s, { ...config({ JX_LIVE_MAX_COST_CNY: budget }, miniLedger, mock.url), blindKeyPath: s.key }), /LIVE_BUDGET_STOP_BEFORE_CALL/);
    assert(mock.requests.length === callsAfterPhase1 + 1, `calls ${mock.requests.length - callsAfterPhase1} in phase 2`);
    const journal = JSON.parse(await readFile(s.journal, 'utf8'));
    assert(journal.status === 'LIVE_BUDGET_STOP_BEFORE_CALL' && Math.abs(journal.spentCny - spent) < 1e-9, 'journal records stop and actual spend');
  } finally { await mock.close(); await s.cleanup(); }
});

await scenario('provider failure: recorded INVALID once, no retry, run continues', async () => {
  const mock = await startMock(n => n === 3 ? { status: 500, response: { error: 'boom' } } : {}); const s = await scratch();
  try {
    const cfg = { ...config({}, miniLedger, mock.url), blindKeyPath: s.key };
    const journal = await run(mock, s, cfg);
    assert(mock.requests.length === PLANNED, `calls ${mock.requests.length}`);
    const invalid = Object.values(journal.rows).find(r => r.status === 'INVALID_PROVIDER');
    assert(invalid && invalid.fetchCalls === 1 && Object.values(journal.rows).filter(r => r.status === 'INVALID_PROVIDER').length === 1, 'exactly one invalid row');
  } finally { await mock.close(); await s.cleanup(); }
});

await scenario('consecutive failures: stop at three, no further calls', async () => {
  const mock = await startMock(n => n >= 2 && n <= 4 ? { status: 500, response: {} } : {}); const s = await scratch();
  try {
    const cfg = { ...config({}, miniLedger, mock.url), blindKeyPath: s.key };
    await assertRejects(run(mock, s, cfg), /LIVE_STOP_CONSECUTIVE_FAILURES/);
    assert(mock.requests.length === 4, `calls ${mock.requests.length}`);
  } finally { await mock.close(); await s.cleanup(); }
});

await scenario('missing usage: LIVE_COST_UNKNOWN, no further calls', async () => {
  const mock = await startMock(() => ({ inputTokens: null, outputTokens: null })); const s = await scratch();
  try {
    const cfg = { ...config({}, miniLedger, mock.url), blindKeyPath: s.key };
    await assertRejects(run(mock, s, cfg), /LIVE_COST_UNKNOWN/);
    assert(mock.requests.length === 1, `calls ${mock.requests.length}`);
  } finally { await mock.close(); await s.cleanup(); }
});

await scenario('served model: dated suffix of the requested model accepted, different model stops', async () => {
  const mock = await startMock(() => ({ model: 'mock-model-2025-01' })); const s = await scratch();
  try {
    const cfg = { ...config({}, miniLedger, mock.url), blindKeyPath: s.key };
    await run(mock, s, cfg);
    assert(mock.requests.length === PLANNED, 'dated suffix accepted');
  } finally { await mock.close(); await s.cleanup(); }
  const mock2 = await startMock(() => ({ model: 'other-model' })); const s2 = await scratch();
  try {
    const cfg = { ...config({}, miniLedger, mock2.url), blindKeyPath: s2.key };
    await assertRejects(run(mock2, s2, cfg), /LIVE_MODEL_MISMATCH/);
    assert(mock2.requests.length === 1, `calls ${mock2.requests.length}`);
  } finally { await mock2.close(); await s2.cleanup(); }
});

await scenario('resume: completed rows skipped, CALLING row becomes OUTCOME_UNKNOWN without resend', async () => {
  const mock = await startMock(() => ({})); const s = await scratch();
  try {
    const cfg = { ...config({}, miniLedger, mock.url), blindKeyPath: s.key };
    await run(mock, s, cfg);
    assert(mock.requests.length === PLANNED, 'first run complete');
    await run(mock, s, cfg);
    assert(mock.requests.length === PLANNED, 'resume sends nothing for completed rows');
    const journal = JSON.parse(await readFile(s.journal, 'utf8'));
    const first = Object.values(journal.rows)[0]; first.status = 'CALLING'; delete first.finishedAt;
    await writeFile(s.journal, JSON.stringify(journal));
    await assertRejects(run(mock, s, cfg), /LIVE_OUTCOME_UNKNOWN/);
    assert(mock.requests.length === PLANNED, 'unknown outcome is not resent');
    await rm(s.key);
    await assertRejects(run(mock, s, cfg), /LIVE_BLIND_KEY_MISSING_FOR_RESUME/);
  } finally { await mock.close(); await s.cleanup(); }
});

await scenario('call cap and config gates', async () => {
  const mock = await startMock(() => ({})); const s = await scratch();
  try {
    const cfg = { ...config({ JX_LIVE_MAX_CALLS: '5' }, miniLedger, mock.url), blindKeyPath: s.key };
    await assertRejects(run(mock, s, cfg), /LIVE_CALL_CAP_REACHED/);
    assert(mock.requests.length === 5, `calls ${mock.requests.length}`);
  } finally { await mock.close(); await s.cleanup(); }
  for (const [env, code] of [
    [{ JX_LIVE_AUTHORIZATION: '' }, /LIVE_NOT_AUTHORIZED/], [{ JX_LIVE_MODEL: '' }, /LIVE_CONFIG_MISSING:JX_LIVE_MODEL/],
    [{ JX_LIVE_PRICE_VERIFIED_ON: '2026-01-01' }, /LIVE_PRICE_STALE/], [{ JX_LIVE_MAX_COST_CNY: '0' }, /LIVE_CONFIG_INVALID:JX_LIVE_MAX_COST_CNY/],
    [{ JX_LIVE_CONTEXT_MODE: 'vibes' }, /LIVE_CONTEXT_MODE_INVALID/], [{ JX_LIVE_BLIND_KEY_PATH: 'D:/repo/docs/research/x/evidence/k.json' }, /LIVE_BLIND_KEY_INSIDE_REPOSITORY/],
    [{ JX_LIVE_MAX_CALLS: String(miniLedger.generationCount + 1) }, /LIVE_MAX_CALLS_INVALID/], [{ JX_LIVE_PRICE_SOURCE_URL: 'trust me' }, /LIVE_PRICE_SOURCE_INVALID/],
  ]) { let caught; try { parseConfig({ ...baseEnv, ...env, JX_LIVE_BLIND_KEY_PATH: env.JX_LIVE_BLIND_KEY_PATH ?? 'C:/tmp/k.json' }, miniLedger); } catch (error) { caught = error.message; } assert(caught && code.test(caught), `${Object.keys(env)[0]} → ${caught}`); }
});

await scenario('usage reader covers the four protocol shapes', async () => {
  assert(readUsage({ usage: { prompt_tokens: 3, completion_tokens: 4 }, model: 'm' }).inputTokens === 3, 'openai chat');
  assert(readUsage({ usage: { input_tokens: 3, output_tokens: 4 } }).outputTokens === 4, 'openai responses');
  assert(readUsage({ usage: { input_tokens: 3, output_tokens: 4 } }).servedModel === null, 'anthropic has no model in usage');
  assert(readUsage({ usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4 } }).inputTokens === 3, 'gemini');
  assert(readUsage(null).inputTokens === null, 'garbage');
  const input = buildTrajectoryInput({ trackId: 't', sample: 1, arm: 'baseline' }, { scene: 2, playerIntent: 'p', facts: ['f'], event: 'talk.occurred' }, [{ scene: { scene: 1, playerIntent: 'a', facts: ['b'] }, prose: null }], 'authorized-state', 700);
  assert(input.input.context.npcMemories[0].observations[0].summary.startsWith('第1场已结算'), 'state projection');
  assert(trajectoryKey({ trackId: 't', sample: 1, arm: 'x' }) === 't|1|x', 'trajectory key');
});

const failed = results.filter(r => r.status === 'FAIL');
console.log(JSON.stringify({ status: failed.length || unhandled ? 'SELFTEST_FAILED' : 'SELFTEST_PASSED', unhandledRejections: unhandled, scenarios: results }, null, 2));
process.exit(failed.length || unhandled ? 1 : 0);
