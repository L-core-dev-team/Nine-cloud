/**
 * Offline negative tests for live-runner.mjs. No external network: a process-local fetch double plays the provider.
 * Each scenario is designed to fail against a runner that retries, inherits across trajectories, ignores budget,
 * estimates the budget from the un-composed input, leaves thinking in the environment only, trusts a model prefix,
 * resumes without cumulative call accounting, swaps config between runs, or stores its blind key inside the repo.
 */
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { rejects as assertRejects } from 'node:assert/strict';
import { buildTrajectoryInput, executionOrder, modelVerdict, parseConfig, readUsage, repoRoot, runExperiment, selectRows } from './live-runner.mjs';

const baseEnv = {
  JX_LIVE_AUTHORIZATION: 'AUTHORIZE_72_GENERATIONS', JX_LIVE_PROTOCOL: 'openai-chat', JX_LIVE_BASE_URL: 'https://mock-provider.invalid/v1',
  JX_LIVE_MODEL: 'mock-model', JX_LIVE_MODEL_VERSION: 'mock-2026-11', JX_LIVE_REASONING: 'off',
  JX_LIVE_MAX_COST_CNY: '10', JX_LIVE_PRICE_INPUT_CNY_PER_MTOK: '1', JX_LIVE_PRICE_OUTPUT_CNY_PER_MTOK: '2',
  JX_LIVE_PRICE_SOURCE_URL: 'https://provider.example.invalid/pricing', JX_LIVE_PRICE_VERIFIED_ON: new Date().toISOString().slice(0, 10),
  NARRATIVE_KEY_STORY: 'offline-test-key',
};
const miniLedger = (() => {
  const rows = [];
  for (const trackId of ['daily-human', 'after-combat']) for (const sample of [1]) for (const arm of ['baseline', 'jx-v2']) for (let scene = 1; scene <= 3; scene++) {
    rows.push({ generationId: `${trackId}-${sample}-${arm}-${scene}`, trackId, sample, arm, scene, status: 'LIVE_NOT_RUN', input: { scene, playerIntent: `意图 ${trackId} ${scene}`, event: 'talk.occurred', facts: [`事实 ${scene}`] }, output: null });
  }
  return { temperature: 0.8, outputMaxTokens: 700, generationCount: rows.length, generations: rows };
})();

/** Process-local provider double. The transport is HTTPS-only, so the double is an injected fetch. */
function mockProvider(behaviour = () => ({})) {
  const requests = [];
  const fetch = async (url, init) => {
    const body = JSON.parse(init.body); const prompt = JSON.parse(body.messages[0].content);
    requests.push({ body, prompt });
    const plan = behaviour(requests.length, prompt, body);
    if (plan.hang) {
      await new Promise((_, reject) => { init.signal?.addEventListener('abort', () => reject(new Error('aborted'))); setTimeout(() => reject(new Error('hang')), (plan.hang ?? 60_000) * 1000); });
    }
    if (plan.throw) throw new Error(plan.throw);
    const response = plan.response ?? {
      id: 'mock', model: plan.model === null ? undefined : (plan.model ?? 'mock-model'), system_fingerprint: 'fp_mock',
      choices: [{ message: { content: `PROSE|${prompt.receipt.saveId}|${prompt.receipt.decision.events[0].afterRevision}` }, finish_reason: 'stop' }],
      usage: { prompt_tokens: plan.inputTokens ?? 100, completion_tokens: plan.outputTokens ?? 50, prompt_cache_hit_tokens: 0 },
    };
    return new Response(JSON.stringify(response), { status: plan.status ?? 200, headers: { 'content-type': 'application/json' } });
  };
  return { requests, fetch };
}

async function scratch() { const dir = await mkdtemp(join(tmpdir(), 'jx-live-')); return { dir, journal: join(dir, 'journal.json'), key: join(dir, 'blind-key.json'), cleanup: () => rm(dir, { recursive: true, force: true }) }; }
const config = (env, ledger = miniLedger) => parseConfig({ ...baseEnv, ...env, JX_LIVE_BLIND_KEY_PATH: join(tmpdir(), 'jx-unused-key.json') }, ledger);
const run = (mock, s, cfg, ledger = miniLedger, extra = {}) => runExperiment({ ledger, config: { ...cfg, blindKeyPath: s.key }, env: { NARRATIVE_KEY_STORY: 'k' }, fetchImpl: mock.fetch, journalPath: s.journal, blindKeyPath: s.key, ...extra });

let unhandled = 0;
const results = [];
process.on('unhandledRejection', error => { unhandled++; console.error('UNHANDLED REJECTION:', error?.message); });
async function scenario(name, fn) { try { await fn(); results.push({ name, status: 'PASS' }); } catch (error) { results.push({ name, status: 'FAIL', error: error?.message ?? String(error) }); } }
const assert = (condition, message) => { if (!condition) throw new Error(message); };

await scenario('pair-major order: first six calls complete one whole pair, prose stays in its trajectory, no arm leak', async () => {
  const mock = mockProvider(); const s = await scratch();
  try {
    const journal = await run(mock, s, config(), miniLedger, {});
    assert(journal.status === 'LIVE_COMPLETE_UNREVIEWED', `status ${journal.status}`);
    assert(mock.requests.length === miniLedger.generationCount, `calls ${mock.requests.length}`);
    const firstPair = mock.requests.slice(0, 6).map(r => ({ save: r.prompt.receipt.saveId, scene: r.prompt.receipt.decision.events[0].afterRevision }));
    assert(new Set(firstPair.map(r => r.save)).size === 2, 'first six calls are one pair: two arms, two saves');
    assert(firstPair.map(r => r.scene).join() === '1,1,2,2,3,3', `scene order ${firstPair.map(r => r.scene)}`);
    assert(!JSON.stringify(journal).match(/baseline|jx-v2|daily-human/), 'journal carries no arm or track label');
    const rows = Object.values(journal.rows);
    assert(rows.every(r => r.status === 'GENERATED_UNREVIEWED' && r.attempted === true), 'every row generated once');
    assert(rows.every(r => Math.abs(r.costCny - (100 * 1 + 50 * 2) / 1e6) < 1e-12), 'cost from usage and declared price');
    assert(journal.sentCalls === miniLedger.generationCount, 'cumulative sent count');
    for (const { prompt } of mock.requests.filter(r => r.prompt.npcMemories?.some(m => m.npcId === 'prior_narrative'))) {
      const saveId = prompt.receipt.saveId; const scene = prompt.receipt.decision.events[0].afterRevision;
      const prior = prompt.npcMemories.find(m => m.npcId === 'prior_narrative').observations.map(o => o.summary);
      assert(prior.every((p, i) => p === `PROSE|${saveId}|${i + 1}`), `scene ${scene} prior prose is same-trajectory only`);
    }
    const key = JSON.parse(await readFile(s.key, 'utf8'));
    assert(Object.keys(key).length === miniLedger.generationCount && Object.values(key).every(v => /^[0-9a-f]{24}$/.test(v.blindId)), 'blind ids random');
  } finally { await s.cleanup(); }
});

await scenario('authorized-state parity: settled facts travel, generated prose does not; intent stays in the candidate', async () => {
  const mock = mockProvider(); const s = await scratch();
  try {
    await run(mock, s, config({ JX_LIVE_CONTEXT_MODE: 'authorized-state' }));
    const scene3 = mock.requests.find(r => r.prompt.receipt.decision.events[0].afterRevision === 3).prompt;
    assert(scene3.npcMemories.length === 1 && scene3.npcMemories[0].npcId === 'authorized_state', 'one authorized-state channel');
    assert(scene3.npcMemories[0].observations[0].summary === '第1场已结算（talk.occurred）：事实 1', 'summary is event + facts, not player intent');
    assert(!JSON.stringify(scene3).includes('PROSE|'), 'no generated prose in the prompt');
    assert(scene3.candidates.director.includes('意图') && !scene3.npcMemories[0].observations[0].summary.includes('意图'), 'intent only as candidate');
  } finally { await s.cleanup(); }
});

await scenario('budget uses the serialized request: the guide-bearing arm is estimated higher and can be refused', async () => {
  const mock = mockProvider(() => ({ inputTokens: 100, outputTokens: 600 })); const s = await scratch();
  try {
    await assertRejects(run(mock, s, config({ JX_LIVE_MAX_CALLS: '2' })), /LIVE_CALL_CAP_REACHED/);
    assert(mock.requests.every(r => r.body.thinking?.type === 'disabled'), 'thinking disabled written into the body');
    const journal = JSON.parse(await readFile(s.journal, 'utf8'));
    const rows = Object.values(journal.rows).filter(r => typeof r.estimateCny === 'number').sort((a, b) => a.estimateCny - b.estimateCny);
    assert(rows.length === 2 && rows[1].estimateCny > rows[0].estimateCny, 'priced from the real body, guide arm larger');
    assert(journal.stop.code === 'LIVE_CALL_CAP_REACHED' && journal.sentCalls === 2, 'stop persisted with cumulative count');
    // Budget pinned between the two measured estimates: the smaller passes, the richer candidate is refused before sending.
    const budget = ((rows[0].estimateCny + rows[1].estimateCny) / 2).toFixed(8);
    const mock2 = mockProvider(() => ({ inputTokens: 100, outputTokens: 600 })); const s2 = await scratch();
    try {
      await assertRejects(run(mock2, s2, config({ JX_LIVE_MAX_COST_CNY: budget })), /LIVE_BUDGET_STOP_BEFORE_CALL/);
      assert(mock2.requests.length === 1, `calls ${mock2.requests.length}`);
      const stop = JSON.parse(await readFile(s2.journal, 'utf8'));
      assert(stop.stop.code === 'LIVE_BUDGET_STOP_BEFORE_CALL' && Object.values(stop.rows).some(r => r.status === 'NOT_SENT'), 'refused row is NOT_SENT');
    } finally { await s2.cleanup(); }
  } finally { await s.cleanup(); }
});

await scenario('thinking: off → disabled; high → enabled with effort and a budget that enlarges the output bound', async () => {
  const mock = mockProvider(); const s = await scratch();
  try {
    const journal = await run(mock, s, config({ JX_LIVE_REASONING: 'high', JX_LIVE_REASONING_BUDGET_TOKENS: '2000' }));
    assert(mock.requests.every(r => r.body.thinking?.type === 'enabled' && r.body.reasoning_effort === 'high'), 'thinking enabled in the real body');
    const row = Object.values(journal.rows)[0];
    assert(row.estimateCny > (700 * 2) / 1e6, 'output bound includes the reasoning budget');
  } finally { await s.cleanup(); }
  for (const [env, code] of [[{ JX_LIVE_REASONING: 'medium' }, /LIVE_REASONING_INVALID/], [{ JX_LIVE_REASONING: 'high' }, /LIVE_REASONING_BUDGET_INVALID/], [{ JX_LIVE_REASONING: 'high', JX_LIVE_PROTOCOL: 'anthropic-messages' }, /LIVE_REASONING_UNSUPPORTED/]]) {
    let caught; try { config(env); } catch (error) { caught = error.message; } assert(caught && code.test(caught), `${Object.keys(env)[0]} → ${caught}`);
  }
});

await scenario('model identity: dated suffix is a mismatch, exact id or declared version passes, fingerprint kept', async () => {
  const mock = mockProvider(() => ({ model: 'mock-model-2025-01' })); const s = await scratch();
  try {
    await assertRejects(run(mock, s, config()), /LIVE_MODEL_MISMATCH/);
    assert(mock.requests.length === 1, `calls ${mock.requests.length}`);
  } finally { await s.cleanup(); }
  const mockV = mockProvider(() => ({ model: 'mock-2026-11' })); const sV = await scratch();
  try {
    const journal = await run(mockV, sV, config());
    assert(journal.status === 'LIVE_COMPLETE_UNREVIEWED', 'declared version accepted');
    assert(Object.values(journal.rows).every(r => r.systemFingerprint === 'fp_mock'), 'fingerprint recorded');
  } finally { await sV.cleanup(); }
  const mockN = mockProvider(() => ({ model: null })); const sN = await scratch();
  try { await assertRejects(run(mockN, sN, config()), /LIVE_MODEL_UNVERIFIED/); } finally { await sN.cleanup(); }
  assert(modelVerdict('mock-model', { model: 'mock-model', modelVersion: 'v' }) === 'exact', 'exact');
  assert(modelVerdict('mock-model-2', { model: 'mock-model', modelVersion: 'v' }) === 'mismatch', 'prefix is not exact');
});

await scenario('post-send failure halts as OUTCOME_UNKNOWN, is never resent, and needs an explicit accept id', async () => {
  const mock = mockProvider(n => n === 2 ? { throw: 'socket reset' } : {}); const s = await scratch();
  try {
    await assertRejects(run(mock, s, config()), /LIVE_OUTCOME_UNKNOWN/);
    assert(mock.requests.length === 2, `calls ${mock.requests.length}`);
    const journal = JSON.parse(await readFile(s.journal, 'utf8'));
    const unknown = Object.entries(journal.rows).find(([, r]) => r.status === 'OUTCOME_UNKNOWN');
    assert(unknown && unknown[1].attempted === true, 'unknown row marked as attempted');
    // Resume without the accept id stops again and sends nothing.
    await assertRejects(run(mock, s, config()), /LIVE_OUTCOME_UNKNOWN/);
    assert(mock.requests.length === 2, 'not resent on plain resume');
    // Explicit accept continues the trajectory from the next scene without resending the unknown call.
    const accepted = await run(mock, s, config({ JX_LIVE_ACCEPT_UNKNOWN: unknown[0] }));
    assert(accepted.status === 'LIVE_COMPLETE_UNREVIEWED', `status ${accepted.status}`);
    assert(accepted.rows[unknown[0]].status === 'ACCEPTED_UNKNOWN', 'row marked accepted');
    assert(mock.requests.length === miniLedger.generationCount, `calls ${mock.requests.length}`);
  } finally { await s.cleanup(); }
});

await scenario('timeout is an unknown outcome, not a retry', async () => {
  const mock = mockProvider(() => ({ hang: 5 })); const s = await scratch();
  try {
    await assertRejects(run(mock, s, config({ JX_LIVE_TIMEOUT_MS: '10000' })), /LIVE_OUTCOME_UNKNOWN/);
    assert(mock.requests.length === 1, `calls ${mock.requests.length}`);
  } finally { await s.cleanup(); }
});

await scenario('resume counts calls cumulatively, so the cap is never exceeded across runs', async () => {
  const mock = mockProvider(); const s = await scratch();
  try {
    await assertRejects(run(mock, s, config({ JX_LIVE_MAX_CALLS: '4' })), /LIVE_CALL_CAP_REACHED/);
    assert(mock.requests.length === 4, `calls ${mock.requests.length}`);
    const journal = JSON.parse(await readFile(s.journal, 'utf8'));
    assert(journal.sentCalls === 4, 'four sent before stop');
    await assertRejects(run(mock, s, config({ JX_LIVE_MAX_CALLS: '6' })), /LIVE_CALL_CAP_REACHED/);
    assert(mock.requests.length === 6, `only two more after resume, got ${mock.requests.length}`);
  } finally { await s.cleanup(); }
});

await scenario('config drift between runs stops instead of silently mixing conditions', async () => {
  const mock = mockProvider(); const s = await scratch();
  try {
    await assertRejects(run(mock, s, config({ JX_LIVE_MAX_CALLS: '2' })), /LIVE_CALL_CAP_REACHED/);
    for (const env of [{ JX_LIVE_MODEL: 'other-model' }, { JX_LIVE_PRICE_INPUT_CNY_PER_MTOK: '3' }, { JX_LIVE_CONTEXT_MODE: 'prose' }, { JX_LIVE_REASONING: 'high', JX_LIVE_REASONING_BUDGET_TOKENS: '1000' }]) {
      let caught; try { await run(mock, s, config(env)); } catch (error) { caught = error.message; }
      assert(caught === 'LIVE_CONFIG_DRIFT', `${Object.keys(env)[0]} → ${caught}`);
    }
  } finally { await s.cleanup(); }
});

await scenario('blind key must resolve outside the repository, not merely avoid two substrings; pair filter isolates a pilot', async () => {
  for (const bad of [join(repoRoot, 'dist', 'k.json'), join(repoRoot, 'blind.json'), resolve(repoRoot)]) {
    let caught; try { parseConfig({ ...baseEnv, JX_LIVE_BLIND_KEY_PATH: bad }, miniLedger); } catch (error) { caught = error.message; }
    assert(caught === 'LIVE_BLIND_KEY_INSIDE_REPOSITORY', `${bad} → ${caught}`);
  }
  const rows = selectRows(miniLedger.generations, 'daily-human/1');
  assert(rows.length === 6, `pair filter rows ${rows.length}`);
  const order = executionOrder(rows, { next: () => 0 });
  assert(order.length === 6 && order[0].scene === 1 && order[1].scene === 1, 'pair runs scene-interleaved');
});

await scenario('usage reader covers four protocols and DeepSeek extras', async () => {
  const chat = readUsage({ usage: { prompt_tokens: 3, completion_tokens: 4, prompt_cache_hit_tokens: 2, completion_tokens_details: { reasoning_tokens: 1 } }, model: 'm', system_fingerprint: 'fp' });
  assert(chat.inputTokens === 3 && chat.outputTokens === 4 && chat.cacheHitTokens === 2 && chat.reasoningTokens === 1 && chat.systemFingerprint === 'fp', 'openai chat with details');
  assert(readUsage({ usage: { input_tokens: 3, output_tokens: 4 } }).outputTokens === 4, 'openai responses');
  assert(readUsage({ usageMetadata: { promptTokenCount: 3, candidatesTokenCount: 4 } }).inputTokens === 3, 'gemini');
  assert(readUsage(null).inputTokens === null, 'garbage');
  const input = buildTrajectoryInput({ trackId: 't', sample: 1, arm: 'baseline' }, { scene: 2, playerIntent: 'p', facts: ['f'], event: 'talk.occurred' }, [{ scene: { scene: 1, playerIntent: 'a', facts: ['b'], event: 'talk.occurred' }, prose: null }], 'authorized-state', 700);
  assert(input.input.context.npcMemories[0].observations[0].summary === '第1场已结算（talk.occurred）：b', 'state projection');
});

await scenario('frozen inputs: a changed题面, a changed adoption line and a non-adoption ledger stop before any call', async () => {
  const { createHash } = await import('node:crypto');
  const { adoptionLineSha } = await import('./holdout-freeze.mjs');
  const s = await scratch();
  const { writeFile: write } = await import('node:fs/promises');
  const holdout = join(s.dir, 'holdout.json'); const evalFile = join(s.dir, 'eval.md');
  const body = '{"tracks":[{"trackId":"probe","scenes":[]}]}\n'; const evaluation = '## 四、预设采用线\n六对完整轨迹至少四对改善。\n';
  await write(holdout, body); await write(evalFile, evaluation);
  const binding = { holdoutPath: holdout, frozenHoldoutSha256: createHash('sha256').update(body).digest('hex'), evaluationPath: evalFile, evaluationSha256: adoptionLineSha(evaluation), adoptionEligible: true };
  const ledgerOk = { ...miniLedger, ...binding };
  const ledgerPilot = { ...miniLedger, ...binding, adoptionEligible: false };
  const mock = mockProvider();
  try {
    const clean = await run(mock, s, config({}, ledgerOk), ledgerOk);
    assert(clean.status === 'LIVE_COMPLETE_UNREVIEWED', 'clean freeze runs');
    const sent = mock.requests.length;
    await write(holdout, body.replace('probe', 'probe2'));
    await assertRejects(run(mock, s, config({}, ledgerOk), ledgerOk), /LIVE_HOLDOUT_CHANGED/);
    assert(mock.requests.length === sent, '题面 drift sends nothing');
    await write(holdout, body);
    await write(evalFile, evaluation.replace('四对', '五对'));
    await assertRejects(run(mock, s, config({}, ledgerOk), ledgerOk), /LIVE_EVALUATION_CHANGED/);
    assert(mock.requests.length === sent, 'adoption-line drift sends nothing');
    await write(evalFile, evaluation);
    await rm(s.journal).catch(() => {}); await rm(s.key).catch(() => {});
    await assertRejects(run(mock, s, config({}, ledgerPilot), ledgerPilot), /LIVE_HOLDOUT_NOT_ADOPTION_GRADE/);
    assert(mock.requests.length === sent, 'non-adoption ledger sends nothing without an explicit flag');
    await rm(s.journal).catch(() => {}); await rm(s.key).catch(() => {});
    const pilot = await run(mock, s, config({ JX_LIVE_ALLOW_NON_ADOPTION: 'yes' }, ledgerPilot), ledgerPilot);
    assert(pilot.status === 'LIVE_COMPLETE_UNREVIEWED', 'explicit pilot flag allows a non-adoption run');
    let mismatch; try { config({ JX_LIVE_MODEL: 'other-model' }, { ...miniLedger, frozenConfig: { model: 'deepseek-flash' } }); } catch (error) { mismatch = error.message; }
    assert(mismatch === 'LIVE_LEDGER_CONFIG_MISMATCH:model', `frozen config → ${mismatch}`);
  } finally { await s.cleanup(); }
});

const failed = results.filter(r => r.status === 'FAIL');
console.log(JSON.stringify({ status: failed.length || unhandled ? 'SELFTEST_FAILED' : 'SELFTEST_PASSED', unhandledRejections: unhandled, scenarios: results }, null, 2));
process.exit(failed.length || unhandled ? 1 : 0);
