/**
 * JX literary V2 live A/B runner.
 *
 * Invariants (each has a negative self-test in live-runner.selftest.mjs):
 *  - A trajectory (track × sample × arm) is sequential: scene N reads only scenes <N of the same trajectory.
 *  - Pair-major order: one (track, sample) pair's two arms finish before the next pair starts.
 *  - One provider call per planned generation. No retry, ever. A post-send failure becomes OUTCOME_UNKNOWN and halts.
 *  - Budget is gated *before* sending, from the serialized request body the transport will actually send,
 *    plus an explicit output bound that includes reasoning tokens.
 *  - Thinking mode is written into the real provider body, not merely parsed from the environment.
 *  - The served model must equal the requested model or the declared version exactly; a fingerprint is kept.
 *  - Journal and config are bound by a fingerprint; a resume that changes model, price, context or candidate stops.
 *  - Blind ids are random and the key lives outside the repository (resolved path, not string matching).
 *  - A journal row left in CALLING by a crash becomes OUTCOME_UNKNOWN on resume and halts.
 *
 * Default invocation (no --live) only prints LIVE_NOT_RUN and makes no network request.
 */
import { createHash, randomBytes } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { relative, isAbsolute, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { providerAdapter } from '../../../packages/domain/dist/provider-narrative.js';
import { literaryProviderAdapter } from '../../../apps/api/dist/narrative-literary/adapter.js';

export const PROTOCOLS = ['openai-chat', 'openai-responses', 'anthropic-messages', 'gemini-content'];
export const CONTEXT_MODES = ['authorized-state', 'prose'];
export const REASONING_MODES = ['off', 'high', 'max'];
export const PRICE_TIERS = ['peak', 'idle'];
export const AUTHORIZATION = 'AUTHORIZE_72_GENERATIONS';
const EVIDENCE_DIR = 'docs/research/jx-narrative-literary-v2/evidence';
const MEMORY_WINDOW = 6;

export const root = new URL('../../../', import.meta.url);
export const repoRoot = fileURLToPath(root);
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
  const blindKeyPath = env.JX_LIVE_BLIND_KEY_PATH;
  const relativeKey = relative(resolve(repoRoot), resolve(blindKeyPath));
  if (relativeKey === '' || (!relativeKey.startsWith('..') && !isAbsolute(relativeKey))) fail('LIVE_BLIND_KEY_INSIDE_REPOSITORY');
  if (!/[\\/]/.test(blindKeyPath)) fail('LIVE_BLIND_KEY_PATH_INVALID');
  const contextMode = env.JX_LIVE_CONTEXT_MODE ?? 'authorized-state';
  if (!CONTEXT_MODES.includes(contextMode)) fail('LIVE_CONTEXT_MODE_INVALID');
  const reasoning = env.JX_LIVE_REASONING.trim().toLowerCase();
  if (!REASONING_MODES.includes(reasoning)) fail('LIVE_REASONING_INVALID');
  if (reasoning !== 'off' && env.JX_LIVE_PROTOCOL !== 'openai-chat') fail('LIVE_REASONING_UNSUPPORTED');
  const reasoningBudgetTokens = reasoning === 'off' ? 0 : Number(env.JX_LIVE_REASONING_BUDGET_TOKENS);
  if (reasoning !== 'off' && (!Number.isInteger(reasoningBudgetTokens) || reasoningBudgetTokens < 1 || reasoningBudgetTokens > 200_000)) fail('LIVE_REASONING_BUDGET_INVALID');
  const priceTier = env.JX_LIVE_PRICE_TIER ?? 'peak';
  if (!PRICE_TIERS.includes(priceTier)) fail('LIVE_PRICE_TIER_INVALID');
  const timeoutMs = env.JX_LIVE_TIMEOUT_MS === undefined ? 180_000 : Number(env.JX_LIVE_TIMEOUT_MS);
  if (!Number.isInteger(timeoutMs) || timeoutMs < 10_000 || timeoutMs > 900_000) fail('LIVE_TIMEOUT_INVALID');
  const maxCalls = env.JX_LIVE_MAX_CALLS === undefined ? null : Number(env.JX_LIVE_MAX_CALLS);
  if (maxCalls !== null && (!Number.isInteger(maxCalls) || maxCalls < 1)) fail('LIVE_MAX_CALLS_INVALID');
  const charsPerToken = env.JX_LIVE_INPUT_TOKEN_ESTIMATE_PER_CHAR === undefined ? 1 : Number(env.JX_LIVE_INPUT_TOKEN_ESTIMATE_PER_CHAR);
  if (!(charsPerToken >= 0.5)) fail('LIVE_TOKEN_ESTIMATE_INVALID');
  const pairFilter = env.JX_LIVE_PAIR?.trim() || null;
  if (pairFilter && !/^[\w.-]+\/\d+$/.test(pairFilter)) fail('LIVE_PAIR_INVALID');
  const acceptUnknown = (env.JX_LIVE_ACCEPT_UNKNOWN ?? '').split(',').map(s => s.trim()).filter(Boolean);
  if (acceptUnknown.some(id => !/^[0-9a-f]{24}$/.test(id))) fail('LIVE_ACCEPT_UNKNOWN_INVALID');
  // A frozen ledger carries the conditions that were registered before the run; the environment may not renegotiate them.
  if (ledger.frozenConfig) {
    for (const key of ['protocol', 'baseUrl', 'model', 'modelVersion', 'reasoning', 'contextMode']) {
      const declared = ledger.frozenConfig[key];
      const actual = key === 'protocol' ? env.JX_LIVE_PROTOCOL : key === 'baseUrl' ? env.JX_LIVE_BASE_URL : key === 'model' ? env.JX_LIVE_MODEL : key === 'modelVersion' ? env.JX_LIVE_MODEL_VERSION : key === 'reasoning' ? env.JX_LIVE_REASONING.trim().toLowerCase() : contextMode;
      if (declared !== undefined && declared !== actual) fail(`LIVE_LEDGER_CONFIG_MISMATCH:${key}`);
    }
  }
  return {
    protocol: env.JX_LIVE_PROTOCOL, baseUrl: env.JX_LIVE_BASE_URL, model: env.JX_LIVE_MODEL,
    modelVersion: env.JX_LIVE_MODEL_VERSION, reasoning, reasoningBudgetTokens, keyEnv: 'NARRATIVE_KEY_STORY',
    temperature: ledger.temperature, maxCostCny, priceInput, priceOutput, priceTier, priceSourceUrl: env.JX_LIVE_PRICE_SOURCE_URL,
    priceVerifiedOn: env.JX_LIVE_PRICE_VERIFIED_ON, blindKeyPath, contextMode, maxCalls, charsPerToken, timeoutMs, pairFilter, acceptUnknown,
    outputMaxTokens: ledger.outputMaxTokens, outputBound: ledger.outputMaxTokens + reasoningBudgetTokens,
    holdoutSha256: ledger.frozenHoldoutSha256 ?? null, adoptionEligible: ledger.adoptionEligible !== false,
    allowNonAdoption: env.JX_LIVE_ALLOW_NON_ADOPTION === 'yes',
  };
}

/**
 * Verify the frozen inputs before the first call: the题面 bytes, the adoption line, and whether this
 * ledger is allowed to produce adoption evidence at all. A public holdout can only ever be a pilot.
 */
export async function verifyFrozenInputs({ ledger, config, env = {} }) {
  const holdoutPath = ledger.holdoutPath ? resolve(repoRoot, ledger.holdoutPath) : env.JX_LIVE_HOLDOUT_PATH ? resolve(env.JX_LIVE_HOLDOUT_PATH) : null;
  if (ledger.frozenHoldoutSha256) {
    if (!holdoutPath) fail('LIVE_HOLDOUT_PATH_MISSING');
    const raw = await readFile(holdoutPath, 'utf8').catch(() => null);
    if (raw === null) fail('LIVE_HOLDOUT_MISSING');
    if (sha256(raw) !== ledger.frozenHoldoutSha256) fail('LIVE_HOLDOUT_CHANGED');
  }
  if (ledger.evaluationPath && ledger.evaluationSha256) {
    const text = await readFile(resolve(repoRoot, ledger.evaluationPath), 'utf8').catch(() => null);
    if (text === null) fail('LIVE_EVALUATION_MISSING');
    const section = text.split(/^## /m).find(part => part.startsWith('四、预设采用线'));
    if (!section) fail('LIVE_EVALUATION_MISSING');
    if (sha256(section.replace(/\s+/g, ' ').trim()) !== ledger.evaluationSha256) fail('LIVE_EVALUATION_CHANGED');
  }
  if (config.adoptionEligible === false && !config.allowNonAdoption) fail('LIVE_HOLDOUT_NOT_ADOPTION_GRADE');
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
 * `authorized-state` mirrors what the product can actually pass: settled events and facts, never generated prose.
 * `prose` is a counterfactual channel (the product has no verbatim prose memory) and is labelled as such in the journal.
 */
export function buildTrajectoryInput(row, scene, prior, contextMode, outputMaxTokens) {
  const memories = [];
  if (prior.length > 0) {
    memories.push({
      npcId: 'authorized_state',
      observations: prior.slice(-MEMORY_WINDOW).map(item => ({
        summary: `第${item.scene.scene}场已结算（${item.scene.event}）：${item.scene.facts.join('；')}`, accessibility: 1,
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

export function trajectoryKey(row) { return `${row.trackId}|${row.sample}|${row.arm}`; }
export function pairKey(row) { return `${row.trackId}/${row.sample}`; }

/** Restrict the ledger to one pair, so a 12-call pilot can complete a full six-scene pair. */
export function selectRows(rows, pairFilter) {
  return pairFilter ? rows.filter(row => pairKey(row) === pairFilter) : rows;
}

/**
 * Pair-major order: each (track, sample) pair runs scene 1..N with both arms interleaved, then the next pair.
 * The first 12 calls therefore complete one whole pair instead of six unrelated scene-1 rows.
 */
export function executionOrder(rows, trajectories) {
  const byPair = new Map();
  for (const row of rows) { const key = pairKey(row); if (!byPair.has(key)) byPair.set(key, []); byPair.get(key).push(row); }
  const pairs = [...byPair.keys()];
  for (let i = pairs.length - 1; i > 0; i--) { const j = trajectories.next() % (i + 1); [pairs[i], pairs[j]] = [pairs[j], pairs[i]]; }
  const order = [];
  for (const pair of pairs) {
    const list = byPair.get(pair);
    const arms = [...new Set(list.map(r => r.arm))];
    const maxScene = Math.max(...list.map(r => r.scene));
    for (let scene = 1; scene <= maxScene; scene++) for (const arm of arms) {
      const row = list.find(r => r.scene === scene && r.arm === arm); if (row) order.push(row);
    }
  }
  return order;
}

/** Extract usage, served model and backend fingerprint from any of the four protocol response shapes. */
export function readUsage(body) {
  const empty = { inputTokens: null, outputTokens: null, servedModel: null, systemFingerprint: null, cacheHitTokens: null, reasoningTokens: null };
  if (!body || typeof body !== 'object') return empty;
  const usage = body.usage ?? body.usageMetadata ?? {};
  const inputTokens = usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokenCount ?? null;
  const outputTokens = usage.completion_tokens ?? usage.output_tokens ?? usage.candidatesTokenCount ?? null;
  const detail = usage.completion_tokens_details ?? {};
  return {
    inputTokens: typeof inputTokens === 'number' ? inputTokens : null,
    outputTokens: typeof outputTokens === 'number' ? outputTokens : null,
    servedModel: typeof body.model === 'string' ? body.model : null,
    systemFingerprint: typeof body.system_fingerprint === 'string' ? body.system_fingerprint : null,
    cacheHitTokens: typeof usage.prompt_cache_hit_tokens === 'number' ? usage.prompt_cache_hit_tokens : null,
    reasoningTokens: typeof detail.reasoning_tokens === 'number' ? detail.reasoning_tokens : null,
  };
}

/** Exact model identity: the served name must equal the requested id or the declared version. No prefix, no alias. */
export function modelVerdict(servedModel, config) {
  if (!servedModel) return 'unverifiable';
  if (servedModel === config.model || servedModel === config.modelVersion) return 'exact';
  return 'mismatch';
}

/** Cost in CNY, pricing every input token at the declared (cache-miss) rate: a deliberate upper bound. */
export function costCny(usage, price) {
  if (usage.inputTokens === null || usage.outputTokens === null) return null;
  return (usage.inputTokens * price.priceInput + usage.outputTokens * price.priceOutput) / 1_000_000;
}

/** Everything that must not change between a run and its resume. */
export function bindingOf(ledger, config, candidateSha) {
  return {
    ledgerSha256: sha256(JSON.stringify(ledger)), candidateSha,
    holdoutSha256: ledger.frozenHoldoutSha256 ?? null,
    adoptionEligible: ledger.adoptionEligible !== false,
    protocol: config.protocol, baseUrl: config.baseUrl, model: config.model, modelVersion: config.modelVersion,
    contextMode: config.contextMode, reasoning: config.reasoning, reasoningBudgetTokens: config.reasoningBudgetTokens,
    temperature: config.temperature, outputMaxTokens: config.outputMaxTokens,
    priceInput: config.priceInput, priceOutput: config.priceOutput, priceTier: config.priceTier,
    charsPerToken: config.charsPerToken,
  };
}

function bindThinking(body, config) {
  if (config.protocol !== 'openai-chat') return;
  body.thinking = { type: config.reasoning === 'off' ? 'disabled' : 'enabled' };
  if (config.reasoning !== 'off') body.reasoning_effort = config.reasoning;
  else delete body.reasoning_effort;
}

/**
 * Run the experiment. `fetchImpl` is the only network entry; the self-test injects a process-local double.
 * Returns the journal. Throws LIVE_* codes for every stop condition after persisting the journal.
 */
export async function runExperiment({ ledger, config, env, fetchImpl = fetch, now = () => new Date(), log = () => {}, journalPath = journalUrl, blindKeyPath = config.blindKeyPath, candidateSha = null }) {
  await verifyFrozenInputs({ ledger, config, env });
  const rows = selectRows(ledger.generations, config.pairFilter);
  if (!rows.length) fail('LIVE_PAIR_EMPTY');
  const maxCalls = config.maxCalls ?? rows.length;
  if (maxCalls > rows.length) fail('LIVE_MAX_CALLS_INVALID');
  const binding = bindingOf(ledger, config, candidateSha);
  const blindKey = {};

  let journal = { schemaVersion: 'jx-literary-live-journal-v3', status: 'LIVE_RUNNING', startedAt: now().toISOString(), rows: {}, stop: null };
  try { journal = JSON.parse(await readFile(journalPath, 'utf8')); } catch (error) { if (error.code !== 'ENOENT') throw error; }
  if (journal.binding && JSON.stringify(journal.binding) !== JSON.stringify(binding)) fail('LIVE_CONFIG_DRIFT');
  journal.binding = binding;
  // A resumed journal must not keep the previous run's terminal status: a half-finished run would read as complete.
  if (journal.status !== 'LIVE_RUNNING') {
    journal.status = 'LIVE_RUNNING'; journal.stop = null;
    await writeFile(journalPath, JSON.stringify(journal, null, 2) + '\n');
  }
  if (Object.keys(journal.rows).length > 0) {
    const blindKeyRaw = await readFile(blindKeyPath, 'utf8').catch(() => null);
    if (!blindKeyRaw) fail('LIVE_BLIND_KEY_MISSING_FOR_RESUME');
    Object.assign(blindKey, JSON.parse(blindKeyRaw));
  }

  // Cumulative across resumes: only rows that actually reached the provider count.
  let sentCalls = Object.values(journal.rows).filter(r => r.attempted === true).length;
  let lastUsage = readUsage(null); let pendingStop = null; let transportError = null; let lastEstimate = null;
  const guardedFetch = async (url, init) => {
    if (sentCalls >= maxCalls) { pendingStop = { code: 'LIVE_CALL_CAP_REACHED', detail: `${sentCalls} >= ${maxCalls}` }; throw new Error('LIVE_CALL_CAP_REACHED'); }
    const body = JSON.parse(init.body);
    bindThinking(body, config);
    const serialized = JSON.stringify(body);
    const promptTokens = serialized.length / config.charsPerToken;
    const estimate = (promptTokens * config.priceInput + config.outputBound * config.priceOutput) / 1_000_000;
    if (spentCny + estimate > config.maxCostCny) { pendingStop = { code: 'LIVE_BUDGET_STOP_BEFORE_CALL', detail: `spent ${spentCny.toFixed(5)} + estimate ${estimate.toFixed(5)} > ${config.maxCostCny}` }; throw new Error('LIVE_BUDGET_STOP_BEFORE_CALL'); }
    sentCalls++;
    lastEstimate = { requestChars: serialized.length, promptTokens: Math.ceil(promptTokens), outputBound: config.outputBound, estimateCny: estimate, reasoning: config.reasoning };
    const signal = AbortSignal.any([init.signal ?? new AbortController().signal, AbortSignal.timeout(config.timeoutMs)]);
    let response;
    try { response = await fetchImpl(url, { ...init, body: serialized, signal }); }
    catch (error) { transportError = error; throw error; }
    // Capture usage and the served model from a clone; the transport still reads the original body.
    try { lastUsage = readUsage(await response.clone().json()); } catch { lastUsage = readUsage(null); }
    return response;
  };
  const adaptersLive = {
    baseline: providerAdapter(config, env, guardedFetch),
    'jx-v2': literaryProviderAdapter(config, { ...env, NARRATIVE_LITERARY_PROFILE: 'jx-v2' }, guardedFetch),
  };
  // Order is derived from the frozen ledger, not from a per-run random seed: a resume replays the same sequence.
  const seedState = Number.parseInt(sha256(JSON.stringify(ledger)).slice(0, 8), 16);
  let seedCursor = seedState;
  const order = executionOrder(rows, { next: () => (seedCursor = (seedCursor * 1664525 + 1013904223) >>> 0) });
  const trajectoryState = new Map();
  let spentCny = Object.values(journal.rows).reduce((sum, r) => sum + (r.costCny ?? 0), 0);
  const persist = async () => { await writeFile(journalPath, JSON.stringify(journal, null, 2) + '\n'); };
  const stop = async (code, detail) => { journal.status = code; journal.stop = { code, detail: detail ?? null, sentCalls, spentCny, at: now().toISOString() }; await persist(); fail(code); };

  for (const row of order) {
    const key = trajectoryKey(row);
    const prior = trajectoryState.get(key) ?? [];
    if (prior.length !== row.scene - 1) await stop('LIVE_TRAJECTORY_GAP', `trajectory ${key} lacks scene ${prior.length + 1} before ${row.scene}`);
    const scene = { scene: row.scene, playerIntent: row.playerIntent ?? row.input.playerIntent, facts: row.facts ?? row.input.facts, event: row.event ?? row.input.event };
    const blindId = blindKey[`${key}|${row.scene}`]?.blindId;
    const recorded = blindId ? journal.rows[blindId] : undefined;
    const accepted = recorded && ['CALLING', 'OUTCOME_UNKNOWN'].includes(recorded.status) && config.acceptUnknown.includes(blindId);
    if (recorded?.status === 'CALLING' && !accepted) await stop('LIVE_OUTCOME_UNKNOWN', `blind ${blindId} was mid-call when the previous run ended; not resent`);
    if (recorded?.status === 'OUTCOME_UNKNOWN' && !accepted) await stop('LIVE_OUTCOME_UNKNOWN', `blind ${blindId} has an unknown billing outcome; not resent`);
    if (recorded && ['GENERATED_UNREVIEWED', 'INVALID_PROVIDER', 'OUTCOME_UNKNOWN', 'ACCEPTED_UNKNOWN'].includes(recorded.status)) {
      if (accepted) journal.rows[blindId] = { ...recorded, status: 'ACCEPTED_UNKNOWN', acceptedAt: now().toISOString() };
      prior.push({ scene, prose: recorded.status === 'GENERATED_UNREVIEWED' ? recorded.output : null });
      trajectoryState.set(key, prior);
      continue;
    }
    const { input, inputSha256 } = buildTrajectoryInput(row, scene, prior, config.contextMode, ledger.outputMaxTokens);
    const newBlindId = blindId ?? randomBytes(12).toString('hex');
    blindKey[`${key}|${row.scene}`] = { blindId: newBlindId, trackId: row.trackId, sample: row.sample, arm: row.arm, scene: row.scene };
    await writeFile(blindKeyPath, JSON.stringify(blindKey, null, 2) + '\n');
    journal.rows[newBlindId] = { blindId: newBlindId, scene: row.scene, status: 'CALLING', inputSha256, callStartedAt: now().toISOString(), contextMode: config.contextMode, attempted: false };
    await persist();
    pendingStop = null; transportError = null; lastEstimate = null; lastUsage = readUsage(null);
    try {
      const output = await adaptersLive[row.arm](input, new AbortController().signal);
      const usage = lastUsage; const cost = costCny(usage, config);
      const verdict = modelVerdict(usage.servedModel, config);
      if (cost === null) { journal.rows[newBlindId] = { ...journal.rows[newBlindId], status: 'COST_UNKNOWN', attempted: true, output: output.text, outputTokens: output.outputTokens, servedModel: usage.servedModel }; await stop('LIVE_COST_UNKNOWN', `provider returned no usage for blind ${newBlindId}; budget cannot be guaranteed`); }
      if (verdict === 'unverifiable') { journal.rows[newBlindId] = { ...journal.rows[newBlindId], status: 'MODEL_UNVERIFIED', attempted: true, output: output.text, servedModel: usage.servedModel }; await stop('LIVE_MODEL_UNVERIFIED', `provider response carries no model field for blind ${newBlindId}`); }
      if (verdict === 'mismatch') { journal.rows[newBlindId] = { ...journal.rows[newBlindId], status: 'MODEL_MISMATCH', attempted: true, servedModel: usage.servedModel }; await stop('LIVE_MODEL_MISMATCH', `requested ${config.model} / ${config.modelVersion}, served ${usage.servedModel}`); }
      spentCny += cost;
      journal.rows[newBlindId] = { ...journal.rows[newBlindId], status: 'GENERATED_UNREVIEWED', attempted: true, output: output.text, inputTokens: usage.inputTokens, outputTokens: usage.outputTokens, reasoningTokens: usage.reasoningTokens, servedModel: usage.servedModel, systemFingerprint: usage.systemFingerprint, cacheHitTokens: usage.cacheHitTokens, costCny: cost, estimateCny: lastEstimate?.estimateCny ?? null, finishedAt: now().toISOString() };
    } catch (error) {
      if (/^LIVE_/.test(error?.message ?? '') && !pendingStop) throw error;
      if (pendingStop) {
        journal.rows[newBlindId] = { ...journal.rows[newBlindId], status: 'NOT_SENT', attempted: false };
        await stop(pendingStop.code, pendingStop.detail);
      }
      // Post-send failure: the provider may have generated and billed. Never resend; halt for an explicit decision.
      journal.rows[newBlindId] = { ...journal.rows[newBlindId], status: 'OUTCOME_UNKNOWN', attempted: true, error: transportError ? 'TRANSPORT_ERROR' : (error instanceof Error ? error.message : 'UNKNOWN_PROVIDER_ERROR'), estimateCny: lastEstimate?.estimateCny ?? null, finishedAt: now().toISOString() };
      await stop('LIVE_OUTCOME_UNKNOWN', `call ${newBlindId} left without a usable response; not resent. Inspect and, if acceptable, rerun with JX_LIVE_ACCEPT_UNKNOWN=${newBlindId}`);
    }
    const finalRow = journal.rows[newBlindId];
    journal.sentCalls = sentCalls; journal.spentCny = spentCny; await persist();
    log(`${finalRow.status} scene ${row.scene} cost ${finalRow.costCny ?? 'n/a'}`);
    prior.push({ scene, prose: finalRow.status === 'GENERATED_UNREVIEWED' ? finalRow.output : null });
    trajectoryState.set(key, prior);
  }
  journal.status = 'LIVE_COMPLETE_UNREVIEWED'; journal.sentCalls = sentCalls; journal.spentCny = spentCny; journal.finishedAt = now().toISOString();
  await persist();
  return journal;
}

async function main() {
  const ledger = JSON.parse(await readFile(ledgerUrl, 'utf8'));
  if (!process.argv.includes('--live')) { console.log(`LIVE_NOT_RUN: ${ledger.generationCount} frozen generations. Run offline-report.mjs to reproduce the plan.`); return; }
  if (ledger.status !== 'LIVE_NOT_RUN' && ledger.status !== 'FROZEN') fail(`LEDGER_NOT_RUNNABLE:${ledger.status}`);
  const config = parseConfig(process.env, ledger);
  const candidateSha = process.env.JX_LIVE_CANDIDATE_SHA ?? null;
  const journal = await runExperiment({ ledger, config, env: process.env, log: line => console.error(line), candidateSha });
  console.log(JSON.stringify({ status: journal.status, sentCalls: journal.sentCalls, spentCny: journal.spentCny, contextMode: config.contextMode, model: config.model, priceSource: config.priceSourceUrl }, null, 2));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main();
