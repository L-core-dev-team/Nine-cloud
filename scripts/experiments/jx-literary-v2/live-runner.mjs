/**
 * JX literary V2 live A/B runner.
 *
 * Invariants (each has a negative self-test in live-runner.selftest.mjs):
 *  - A trajectory (track × sample × arm) is sequential: scene N reads only scenes <N of the same trajectory.
 *  - One provider call per planned generation. No retry. A failed call is recorded INVALID and never resent.
 *  - Budget is enforced before every call from declared, sourced prices; unknown usage stops the run.
 *  - The served model is captured from the provider response and must match the requested model.
 *  - Blind ids are random and the key lives outside the repository; results never carry arm names.
 *  - A journal row left in CALLING by a crash becomes OUTCOME_UNKNOWN on resume and halts the run.
 *
 * Default invocation (no --live) only prints LIVE_NOT_RUN and makes no network request.
 */
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { providerAdapter } from '../../../packages/domain/dist/provider-narrative.js';
import { literaryProviderAdapter } from '../../../apps/api/dist/narrative-literary/adapter.js';

export const PROTOCOLS = ['openai-chat', 'openai-responses', 'anthropic-messages', 'gemini-content'];
export const CONTEXT_MODES = ['authorized-state', 'prose'];
export const AUTHORIZATION = 'AUTHORIZE_72_GENERATIONS';
const EVIDENCE_DIR = 'docs/research/jx-narrative-literary-v2/evidence';
const MEMORY_WINDOW = 6;

export const root = new URL('../../../', import.meta.url);
export const ledgerUrl = new URL(`${EVIDENCE_DIR}/experiment-ledger.json`, root);
export const journalUrl = new URL(`${EVIDENCE_DIR}/live-journal.json`, root);

const sha256 = value => createHash('sha256').update(value).digest('hex');
const fail = code => { throw new Error(code); };

/** Parse and validate the live configuration. Every missing or implausible value is a hard stop. */
export function parseConfig(env, ledger, now = new Date()) {
  if (env.JX_LIVE_AUTHORIZATION !== AUTHORIZATION) fail('LIVE_NOT_AUTHORIZED');
  const required = [
    'JX_LIVE_PROTOCOL', 'JX_LIVE_BASE_URL', 'JX_LIVE_MODEL', 'JX_LIVE_MODEL_VERSION', 'JX_LIVE_REASONING',
    'JX_LIVE_MAX_COST_CNY', 'JX_LIVE_PRICE_INPUT_CNY_PER_MTOK', 'JX_LIVE_PRICE_OUTPUT_CNY_PER_MTOK',
    'JX_LIVE_PRICE_SOURCE_URL', 'JX_LIVE_PRICE_VERIFIED_ON', 'JX_LIVE_BLIND_KEY_PATH', 'NARRATIVE_KEY_STORY',
  ];
  for (const key of required) if (!env[key]?.trim()) fail(`LIVE_CONFIG_MISSING:${key}`);
  if (!PROTOCOLS.includes(env.JX_LIVE_PROTOCOL)) fail('LIVE_PROTOCOL_INVALID');
  if (!/^https?:\/\//.test(env.JX_LIVE_BASE_URL)) fail('LIVE_BASE_URL_INVALID');
  const number = key => { const value = Number(env[key]); if (!Number.isFinite(value) || value <= 0) fail(`LIVE_CONFIG_INVALID:${key}`); return value; };
  const maxCostCny = number('JX_LIVE_MAX_COST_CNY');
  const priceInput = number('JX_LIVE_PRICE_INPUT_CNY_PER_MTOK');
  const priceOutput = number('JX_LIVE_PRICE_OUTPUT_CNY_PER_MTOK');
  if (!/^https?:\/\//.test(env.JX_LIVE_PRICE_SOURCE_URL)) fail('LIVE_PRICE_SOURCE_INVALID');
  const verifiedOn = new Date(env.JX_LIVE_PRICE_VERIFIED_ON);
  if (Number.isNaN(verifiedOn.getTime()) || verifiedOn > now || now - verifiedOn > 30 * 86_400_000) fail('LIVE_PRICE_STALE');
  const blindKeyPath = env.JX_LIVE_BLIND_KEY_PATH.replace(/\\/g, '/');
  if (blindKeyPath.includes('docs/research') || blindKeyPath.includes('evidence/')) fail('LIVE_BLIND_KEY_INSIDE_REPOSITORY');
  const contextMode = env.JX_LIVE_CONTEXT_MODE ?? 'authorized-state';
  if (!CONTEXT_MODES.includes(contextMode)) fail('LIVE_CONTEXT_MODE_INVALID');
  const maxCalls = env.JX_LIVE_MAX_CALLS === undefined ? ledger.generationCount : Number(env.JX_LIVE_MAX_CALLS);
  if (!Number.isInteger(maxCalls) || maxCalls < 1 || maxCalls > ledger.generationCount) fail('LIVE_MAX_CALLS_INVALID');
  const charsPerToken = env.JX_LIVE_INPUT_TOKEN_ESTIMATE_PER_CHAR === undefined ? 1.5 : Number(env.JX_LIVE_INPUT_TOKEN_ESTIMATE_PER_CHAR);
  if (!(charsPerToken >= 1)) fail('LIVE_TOKEN_ESTIMATE_INVALID');
  return {
    protocol: env.JX_LIVE_PROTOCOL, baseUrl: env.JX_LIVE_BASE_URL, model: env.JX_LIVE_MODEL,
    modelVersion: env.JX_LIVE_MODEL_VERSION, reasoning: env.JX_LIVE_REASONING, keyEnv: 'NARRATIVE_KEY_STORY',
    temperature: ledger.temperature, maxCostCny, priceInput, priceOutput, priceSourceUrl: env.JX_LIVE_PRICE_SOURCE_URL,
    priceVerifiedOn: env.JX_LIVE_PRICE_VERIFIED_ON, blindKeyPath, contextMode, maxCalls, charsPerToken,
    stopConditions: { maxFailures: 8, maxConsecutiveFailures: 3 },
  };
}

/** Deterministic receipt for one scene. The save is per trajectory; the event is per scene. No arm or sample label. */
function receiptFor(row, scene) {
  const seed = sha256(`jx-receipt-v2|${row.trackId}|${row.sample}|${row.arm}`);
  const sceneSeed = sha256(`${seed}|${scene.scene}`);
  const hex = (source, offset) => source.slice(offset, offset + 12);
  const saveId = `save_${hex(seed, 0)}`;
  const events = [{
    id: `${hex(sceneSeed, 0).slice(0, 8)}-${hex(sceneSeed, 0).slice(8)}-4${hex(sceneSeed, 4).slice(1, 4)}-8${hex(sceneSeed, 8).slice(1, 4)}-${hex(sceneSeed, 12).slice(0, 12)}`,
    saveId, branchId: 'root', type: scene.event, beforeRevision: scene.scene - 1, afterRevision: scene.scene,
    occurredAt: '2026-01-01T00:00:00.000Z', source: 'RULES', ruleVersion: 'prologue-v1', payload: { facts: scene.facts },
  }];
  return {
    idempotencyKey: events[0].id, saveId, requestFingerprint: `sha256:v1:${sceneSeed}${sceneSeed.slice(0, 8)}`,
    branchId: 'root', rulesVersion: 'prologue-v1', clockMinute: 480 + scene.scene * 10,
    rng: { seed: `sha256:v1:${sha256(sceneSeed + 'rng')}`, draws: 1 },
    decision: { status: 'accepted', events, revision: scene.scene - 1, nextRevision: scene.scene }, resultingRevision: scene.scene,
  };
}

/**
 * Build the story RoleInput for one scene from its own trajectory only.
 * `prior` holds earlier scenes of the same (track, sample, arm) with their generated prose.
 */
export function buildTrajectoryInput(row, scene, prior, contextMode, outputMaxTokens) {
  const memories = [];
  if (prior.length > 0) {
    memories.push({
      npcId: 'authorized_state',
      observations: prior.slice(-MEMORY_WINDOW).map(item => ({
        summary: `第${item.scene.scene}场已结算：${item.scene.playerIntent} 事实：${item.scene.facts.join('；')}`, accessibility: 1,
      })),
    });
  }
  if (contextMode === 'prose' && prior.some(item => item.prose)) {
    memories.push({
      npcId: 'prior_narrative',
      observations: prior.filter(item => item.prose).slice(-MEMORY_WINDOW).map(item => ({ summary: item.prose, accessibility: 1 })),
    });
  }
  const input = {
    role: 'story',
    receipt: receiptFor(row, scene),
    candidates: { director: `玩家意图（仅作表达建议，不得覆盖已结算事实）：${scene.playerIntent}` },
    context: { npcMemories: memories, playerConditionLines: [], npcUtterances: [] },
    maxOutputTokens: outputMaxTokens,
  };
  return { input, inputSha256: sha256(JSON.stringify(input)) };
}

/** Group ledger rows into trajectories and order them scene-by-scene so paired arms run close in time. */
export function executionOrder(rows, trajectories) {
  const byTrajectory = new Map();
  for (const row of rows) {
    const key = trajectoryKey(row);
    if (!byTrajectory.has(key)) byTrajectory.set(key, []);
    byTrajectory.get(key).push(row);
  }
  for (const list of byTrajectory.values()) list.sort((a, b) => a.scene - b.scene);
  const shuffled = [...byTrajectory.keys()];
  for (let i = shuffled.length - 1; i > 0; i--) { const j = trajectories.next() % (i + 1); [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]]; }
  const order = [];
  for (let scene = 1; scene <= Math.max(...rows.map(r => r.scene)); scene++) for (const key of shuffled) { const row = byTrajectory.get(key).find(r => r.scene === scene); if (row) order.push(row); }
  return order;
}

export function trajectoryKey(row) { return `${row.trackId}|${row.sample}|${row.arm}`; }

/** Extract usage and served model from any of the four protocol response shapes. */
export function readUsage(body) {
  if (!body || typeof body !== 'object') return { inputTokens: null, outputTokens: null, servedModel: null };
  const usage = body.usage ?? body.usageMetadata ?? {};
  const inputTokens = usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokenCount ?? null;
  const outputTokens = usage.completion_tokens ?? usage.output_tokens ?? usage.candidatesTokenCount ?? null;
  return { inputTokens: typeof inputTokens === 'number' ? inputTokens : null, outputTokens: typeof outputTokens === 'number' ? outputTokens : null, servedModel: typeof body.model === 'string' ? body.model : null };
}

/** Cost in CNY from token counts and per-million prices. Returns null when usage is incomplete. */
export function costCny(usage, price) {
  if (usage.inputTokens === null || usage.outputTokens === null) return null;
  return (usage.inputTokens * price.priceInput + usage.outputTokens * price.priceOutput) / 1_000_000;
}

/**
 * Run the experiment. `fetchImpl` is the only network entry; the self-test injects a local mock.
 * Returns the journal. Throws LIVE_* codes for every stop condition after persisting the journal.
 */
export async function runExperiment({ ledger, config, env, fetchImpl = fetch, now = () => new Date(), log = () => {}, journalPath = journalUrl, blindKeyPath = config.blindKeyPath }) {
  // Blind key: fresh random ids per run, persisted outside the repository before any call.
  const blindKey = {};
  let journal = { schemaVersion: 'jx-literary-live-journal-v2', status: 'LIVE_RUNNING', startedAt: now().toISOString(), rows: {}, stop: null };
  try { journal = JSON.parse(await readFile(journalPath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (Object.keys(journal.rows).length > 0) {
    const blindKeyRaw = await readFile(blindKeyPath, 'utf8').catch(() => null);
    if (!blindKeyRaw) fail('LIVE_BLIND_KEY_MISSING_FOR_RESUME');
    Object.assign(blindKey, JSON.parse(blindKeyRaw));
  }
  let fetchCalls = 0; let lastUsage = { inputTokens: null, outputTokens: null, servedModel: null }; let pendingStop = null;
  const guardedFetch = async (url, init) => {
    if (fetchCalls >= config.maxCalls) { pendingStop = 'LIVE_CALL_CAP_REACHED'; throw new Error('LIVE_CALL_CAP_REACHED'); }
    fetchCalls++;
    const response = await fetchImpl(url, init);
    try { lastUsage = readUsage(await response.clone().json()); } catch { lastUsage = { inputTokens: null, outputTokens: null, servedModel: null }; }
    return response;
  };
  const adaptersLive = {
    baseline: providerAdapter(config, env, guardedFetch),
    'jx-v2': literaryProviderAdapter(config, { ...env, NARRATIVE_LITERARY_PROFILE: 'jx-v2' }, guardedFetch),
  };
  const seed = randomBytes(4).readUInt32LE(0); let seedState = seed;
  const order = executionOrder(ledger.generations, { next: () => (seedState = (seedState * 1664525 + 1013904223) >>> 0) });
  const trajectoryState = new Map(); // key -> [{scene, prose}]
  let failures = 0; let consecutiveFailures = 0; let spentCny = Object.values(journal.rows).reduce((sum, r) => sum + (r.costCny ?? 0), 0);
  const persist = async () => { await writeFile(journalPath, JSON.stringify(journal, null, 2) + '\n'); };
  const stop = async (code, detail) => { journal.status = code; journal.stop = { code, detail: detail ?? null, fetchCalls, spentCny, at: now().toISOString() }; await persist(); fail(code); };

  for (const row of order) {
    const key = trajectoryKey(row);
    const prior = trajectoryState.get(key) ?? [];
    if (prior.length !== row.scene - 1) await stop('LIVE_TRAJECTORY_GAP', `trajectory ${key} lacks scene ${prior.length + 1} before ${row.scene}`);
    const scene = { scene: row.scene, playerIntent: row.playerIntent ?? row.input.playerIntent, facts: row.facts ?? row.input.facts, event: row.event ?? row.input.event };
    const blindId = blindKey[`${key}|${row.scene}`]?.blindId;
    const recorded = blindId ? journal.rows[blindId] : undefined;
    if (recorded?.status === 'CALLING') await stop('LIVE_OUTCOME_UNKNOWN', `blind ${blindId} was mid-call when the previous run ended; not resent`);
    if (recorded && ['GENERATED_UNREVIEWED', 'INVALID_PROVIDER'].includes(recorded.status)) {
      prior.push({ scene, prose: recorded.status === 'GENERATED_UNREVIEWED' ? recorded.output : null });
      trajectoryState.set(key, prior);
      continue;
    }
    const { input, inputSha256 } = buildTrajectoryInput(row, scene, prior, config.contextMode, ledger.outputMaxTokens);
    // Pre-call budget gate: conservative upper bound of this call's cost.
    const promptChars = JSON.stringify(input).length;
    const estimate = (promptChars * config.charsPerToken * config.priceInput + ledger.outputMaxTokens * config.priceOutput) / 1_000_000;
    if (spentCny + estimate > config.maxCostCny) await stop('LIVE_BUDGET_STOP_BEFORE_CALL', `spent ${spentCny.toFixed(4)} + estimate ${estimate.toFixed(4)} > ${config.maxCostCny}`);
    const newBlindId = blindId ?? randomBytes(12).toString('hex');
    blindKey[`${key}|${row.scene}`] = { blindId: newBlindId, trackId: row.trackId, sample: row.sample, arm: row.arm, scene: row.scene };
    await writeFile(blindKeyPath, JSON.stringify(blindKey, null, 2) + '\n');
    journal.rows[newBlindId] = { blindId: newBlindId, scene: row.scene, status: 'CALLING', inputSha256, callStartedAt: now().toISOString(), contextMode: config.contextMode };
    await persist();
    let result;
    try {
      const output = await adaptersLive[row.arm](input, new AbortController().signal);
      const usage = lastUsage; const cost = costCny(usage, config);
      if (cost === null) { journal.rows[newBlindId] = { ...journal.rows[newBlindId], status: 'COST_UNKNOWN', output: output.text, outputTokens: output.outputTokens, servedModel: usage.servedModel }; await stop('LIVE_COST_UNKNOWN', `provider returned no usage for blind ${newBlindId}; budget cannot be guaranteed`); }
      if (usage.servedModel && !usage.servedModel.startsWith(config.model)) { journal.rows[newBlindId] = { ...journal.rows[newBlindId], status: 'MODEL_MISMATCH', servedModel: usage.servedModel }; await stop('LIVE_MODEL_MISMATCH', `requested ${config.model}, served ${usage.servedModel}`); }
      spentCny += cost;
      result = { ...journal.rows[newBlindId], status: 'GENERATED_UNREVIEWED', fetchCalls: 1, output: output.text, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, servedModel: usage.servedModel, costCny: cost, finishedAt: now().toISOString() };
      consecutiveFailures = 0;
    } catch (error) {
      // Stops raised by our own checks inside the try carry LIVE_ codes and must propagate, not count as provider failures.
      if (/^LIVE_/.test(error?.message ?? '')) throw error;
      // The transport masks every fetch-layer error as PROVIDER_UNAVAILABLE; our own stops travel via pendingStop.
      if (pendingStop) { journal.rows[newBlindId] = { ...journal.rows[newBlindId], status: 'NOT_SENT' }; await stop(pendingStop, 'stop condition raised before the provider call was sent'); }
      failures++; consecutiveFailures++;
      result = { ...journal.rows[newBlindId], status: 'INVALID_PROVIDER', fetchCalls: 1, output: null, error: error instanceof Error ? error.message : 'UNKNOWN_PROVIDER_ERROR', finishedAt: now().toISOString() };
    }
    journal.rows[newBlindId] = result; journal.fetchCalls = fetchCalls; journal.spentCny = spentCny; await persist();
    log(`${result.status} scene ${row.scene} cost ${result.costCny ?? 'n/a'}`);
    if (result.status === 'GENERATED_UNREVIEWED') prior.push({ scene, prose: result.output });
    else prior.push({ scene, prose: null });
    trajectoryState.set(key, prior);
    if (failures >= config.stopConditions.maxFailures) await stop('LIVE_STOP_MAX_FAILURES');
    if (consecutiveFailures >= config.stopConditions.maxConsecutiveFailures) await stop('LIVE_STOP_CONSECUTIVE_FAILURES');
  }
  journal.status = 'LIVE_COMPLETE_UNREVIEWED'; journal.fetchCalls = fetchCalls; journal.spentCny = spentCny; journal.finishedAt = now().toISOString();
  await persist();
  return journal;
}

async function main() {
  const ledger = JSON.parse(await readFile(ledgerUrl, 'utf8'));
  if (!process.argv.includes('--live')) { console.log(`LIVE_NOT_RUN: ${ledger.generationCount} frozen generations. Run offline-report.mjs to reproduce the plan.`); return; }
  if (ledger.status !== 'LIVE_NOT_RUN' && ledger.status !== 'FROZEN') fail(`LEDGER_NOT_RUNNABLE:${ledger.status}`);
  const config = parseConfig(process.env, ledger);
  const journal = await runExperiment({ ledger, config, env: process.env, log: line => console.error(line) });
  console.log(JSON.stringify({ status: journal.status, fetchCalls: journal.fetchCalls, spentCny: journal.spentCny, contextMode: config.contextMode, servedModel: config.model, priceSource: config.priceSourceUrl }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
