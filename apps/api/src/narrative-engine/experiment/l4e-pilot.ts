import { createHash, createPublicKey, verify } from 'node:crypto';
import { providerAdapter, createProviderTransport, type ProviderConfig } from '@jiuxiao/domain/provider-narrative';
import { NarrativeScheduler, type RoleAdapter } from '@jiuxiao/domain/narrative-scheduler';
import { parseSceneOutput } from '../parse.js';
import { ARMS, OUTPUT_TOKENS, SLOTS, assertNoKnownSecret, experimentEngine, planBook, validateBook,
  type Book, type Cell, type Row, type Slot, type Task } from './l4e.js';
import { createCallRecorder, isTruncatedCall, type L4dCallRecord, type L4dPrice } from './l4d-recording.js';

export const PILOT = 'jx-narrative-l4e.1';
export const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
export const HEX = /^[a-f0-9]{64}$/;
export const BUDGET = { M1: .20, M2: .40, total: .60 } as const;
export const ROUTES = {
  M1: { provider: 'openai', endpoint: 'https://api.openai.com/v1/responses', config: { protocol: 'openai-responses',
    baseUrl: 'https://api.openai.com/v1', model: 'gpt-6-luna', reasoning: 'none', keyEnv: 'NARRATIVE_KEY_L4E_OPENAI' } },
  M2: { provider: 'deepseek', endpoint: 'https://api.deepseek.com/v1/chat/completions', config: { protocol: 'openai-chat',
    baseUrl: 'https://api.deepseek.com/v1', model: 'deepseek-flash', temperature: .8, thinking: 'disabled', keyEnv: 'NARRATIVE_KEY_L4E_DEEPSEEK' } },
} as const satisfies Record<Slot, { provider: string; endpoint: string; config: ProviderConfig }>;
const TIMEOUT_MS = 90_000;
export const ownerPin = (): string | null => '1e64b860850707b7c455efa199bf23f638ccf5ee173dae76fc83dda9b376232a'; // Owner Ed25519 SPKI DER SHA-256, independently reviewed and pinned 2026-12-02 (L4e.1 local admission).
export type StoryInput = Parameters<RoleAdapter>[0];
// Capture the authorized story input offline. Upstream role drafts, if present on the reference
// path, are frozen independently and replayed by the real scheduler, never obtained by a model here.
export type ProductSeed = Pick<StoryInput, 'receipt' | 'context'> & { upstream: Partial<Pick<StoryInput['candidates'], 'director' | 'premiumDirector'>> };
export type Inputs = { pilot: Book; explore: Book; product: Record<string, ProductSeed> };
export type Tariff = { input: number; cached: number; cacheWrite: number; output: number; responseModels: string[]; fingerprint?: string };
export type TokenBound = { requestSha256: string; inputMax: number; evidence: string };
export type Ticket = {
  experiment: typeof PILOT; authorization: 'LOCAL_ISOLATED_PILOT_ONLY'; candidateSha256: string; codeCommit: string;
  packetSha256: string; boundsSha256: string; reviewRosterSha256: string; ledgerPath: string; ledgerOpeningSha256: string; journalPath: string;
  seed: string; expiresAt: string; maxCalls: 18; tariffs: Record<Slot, Tariff>;
};
export type LiveRow = Row & { complete: boolean; gateAccepted: boolean | null; deliverable: boolean; failure: string | null; estimatedChargeCny: number | null; chargeBasis: 'usage-rate' | 'conservative-cache-write' | null };

export function authorizedTicket(raw: Buffer, signature: Buffer, pem: Buffer, pinnedSha: string, now = Date.now()): Ticket {
  const key = createPublicKey(pem);
  if (key.asymmetricKeyType !== 'ed25519' || !HEX.test(pinnedSha) || digest(key.export({ type: 'spki', format: 'der' })) !== pinnedSha
    || !verify(null, raw, key, signature)) throw new Error('L4E1_UNTRUSTED_APPROVAL');
  const x = JSON.parse(raw.toString('utf8')) as Ticket;
  if (x?.experiment !== PILOT || x.authorization !== 'LOCAL_ISOLATED_PILOT_ONLY' || x.maxCalls !== 18
    || !Number.isFinite(Date.parse(x.expiresAt)) || Date.parse(x.expiresAt) <= now
    || !/^[a-f0-9]{40}$/.test(x.codeCommit) || ![x.candidateSha256, x.packetSha256, x.boundsSha256, x.reviewRosterSha256, x.ledgerOpeningSha256, x.seed].every(h => HEX.test(h))) {
    throw new Error('L4E1_APPROVAL_SCOPE');
  }
  for (const slot of SLOTS) {
    const t = x.tariffs?.[slot];
    if (!t || ![t.input, t.cached, t.cacheWrite, t.output].every(n => Number.isFinite(n) && n >= 0)
      || t.input <= 0 || t.output <= 0 || t.cacheWrite < t.input || t.cached > t.input || !Array.isArray(t.responseModels)
      || !t.responseModels.length || t.responseModels.some(m => typeof m !== 'string' || !m.trim())
      || (t.fingerprint !== undefined && (typeof t.fingerprint !== 'string' || !t.fingerprint.trim()))) throw new Error('L4E1_TARIFF_OR_IDENTITY');
  }
  return x;
}

export function pilotPlan(input: Inputs, seed: string) {
  if (input.pilot?.stage !== 'PILOT' || input.explore?.stage !== 'EXPLORE') throw new Error('L4E1_STAGE_ISOLATION');
  const plan = planBook(input.pilot, seed);
  validateBook(input.explore);
  for (const key of [(t: Task) => t.taskId, (t: Task) => t.scene.sceneId, (t: Task) => JSON.stringify([t.world, t.scene.intent, t.scene.task])]) {
    const other = new Set(input.explore.tasks.map(key));
    if (input.pilot.tasks.some(t => other.has(key(t)))) throw new Error('L4E1_TASK_REUSE');
  }
  if (!input.product || Object.keys(input.product).length !== 3 || input.pilot.tasks.some(t => !Object.hasOwn(input.product, t.taskId))) throw new Error('L4E1_PRODUCT_COVERAGE');
  if (plan.length !== 18) throw new Error('L4E1_PILOT_MATRIX');
  return plan;
}

export async function productStory(seed: ProductSeed, story: RoleAdapter, signal: AbortSignal) {
  const slots = Object.keys(seed.upstream);
  if (slots.some(k => !['director', 'premiumDirector'].includes(k)) || Object.values(seed.upstream).some(v => typeof v !== 'string' || !v.trim() || v.length > 100_000)) throw new Error('L4E1_PRODUCT_UPSTREAM');
  const slot = (primary: RoleAdapter) => ({ enabled: true, timeoutMs: TIMEOUT_MS, maxOutputTokens: OUTPUT_TOKENS, retries: 0, primary });
  return new NarrativeScheduler({
    ...(seed.upstream.director ? { director: slot(async () => ({ text: seed.upstream.director!, outputTokens: null })) } : {}),
    ...(seed.upstream.premiumDirector ? { premiumDirector: slot(async () => ({ text: seed.upstream.premiumDirector!, outputTokens: null })) } : {}),
    story: slot(story),
  }, OUTPUT_TOKENS * (1 + slots.length)).run(seed.receipt, signal, seed.context);
}

async function render(cell: Cell, task: Task, seed: ProductSeed, key: string, fetcher: typeof fetch, signal: AbortSignal) {
  const { config } = ROUTES[cell.slot];
  const env = { [config.keyEnv]: key };
  if (cell.arm === 'N0') {
    if (seed.receipt?.resultingRevision !== task.world.revision || seed.receipt.decision.status !== 'accepted'
      || !seed.receipt.decision.events.some(e => e.type === task.eventType)) throw new Error('L4E1_PRODUCT_RECEIPT_DRIFT');
    return { prose: (await productStory(seed, providerAdapter(config, env, fetcher), signal)).text, trace: null, findings: [], metrics: null, rejected: false };
  }
  const transport = createProviderTransport(config, env, fetcher);
  const result = await experimentEngine(task, cell.arm, p => transport({ mode: 'legacy', prompt: p.prompt, maxOutputTokens: p.maxOutputTokens }, signal))
    .write({ world: task.world, scene: task.scene }, signal);
  return { prose: result.prose, trace: result.trace, findings: result.violations.map(({ code, severity }) => ({ code, severity })),
    metrics: result.metrics, rejected: result.status === 'rejected' };
}

export async function preview(cell: Cell, task: Task, product: ProductSeed) {
  let wire: string | undefined;
  await render(cell, task, product, 'synthetic-placeholder', async (url, init) => {
    if (wire || String(url) !== ROUTES[cell.slot].endpoint || typeof init?.body !== 'string') throw new Error('L4E1_PREFLIGHT_WIRE');
    wire = init.body;
    return new Response('{}');
  }, AbortSignal.timeout(TIMEOUT_MS)).catch(() => undefined);
  if (!wire) throw new Error('L4E1_NO_PREFLIGHT_REQUEST');
  const req = JSON.parse(wire);
  const prompt = cell.slot === 'M1' ? req.input : req.messages[0].content;
  assertNoKnownSecret(task, prompt);
  return { requestSha256: digest(wire), wire, promptChars: (prompt as string).length };
}

export function estimate(bound: TokenBound, tariff: Tariff) {
  if (!bound || !HEX.test(bound.requestSha256) || !Number.isSafeInteger(bound.inputMax) || bound.inputMax < 1 || bound.inputMax > 8192
    || typeof bound.evidence !== 'string' || !bound.evidence.trim()) throw new Error('L4E1_INPUT_BOUND');
  return (bound.inputMax * Math.max(tariff.input, tariff.cacheWrite, tariff.cached) + OUTPUT_TOKENS * tariff.output) / 1e6;
}

function priced(call: L4dCallRecord | null, bound: TokenBound, tariff: Tariff): Pick<LiveRow, 'estimatedChargeCny' | 'chargeBasis'> {
  const unknown = { estimatedChargeCny: null, chargeBasis: null } as const;
  if (!call || call.status !== 'SENT_OK') return unknown;
  const { inputTokens: i, outputTokens: o, reasoningTokens: reasoning } = call.usage;
  if (i === null || o === null || !Number.isSafeInteger(i) || !Number.isSafeInteger(o) || i < 1 || o < 0 ||
    i > bound.inputMax || o > OUTPUT_TOKENS || (reasoning !== null && (!Number.isSafeInteger(reasoning) || reasoning < 0 || reasoning > o))) return unknown;
  const usage = (call.responseBody as { usage?: { input_tokens_details?: { cached_tokens?: number; cache_write_tokens?: number }; prompt_cache_miss_tokens?: number } }).usage;
  const details = usage?.input_tokens_details;
  const hit = details?.cached_tokens ?? call.usage.cacheHitTokens ?? 0;
  const write = details?.cache_write_tokens;
  if (!Number.isSafeInteger(hit) || hit < 0 || hit > i || (write !== undefined && (!Number.isSafeInteger(write) || write < 0 || write + hit > i))
    || (usage?.prompt_cache_miss_tokens !== undefined && usage.prompt_cache_miss_tokens !== i - hit)) return unknown;
  const conservative = write === undefined && tariff.cacheWrite > tariff.input;
  const cost = (hit * tariff.cached + (write ?? 0) * tariff.cacheWrite + (i - hit - (write ?? 0)) * (conservative ? tariff.cacheWrite : tariff.input) + o * tariff.output) / 1e6;
  return { estimatedChargeCny: cost, chargeBasis: conservative ? 'conservative-cache-write' : 'usage-rate' };
}

/** Bound the raw evidence reader, and give the shared recorder a complete buffered response. */
async function buffered(response: Response) {
  const reader = response.body?.getReader();
  if (!reader) return new Response(null, { status: response.status });
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { value, done } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > 1_000_000) { await reader.cancel(); throw new Error('L4E1_RESPONSE_LIMIT'); }
      chunks.push(value);
    }
  } finally { reader.releaseLock(); }
  return new Response(Buffer.concat(chunks), { status: response.status });
}

export function assess(cell: Cell, call: L4dCallRecord | null, result: Awaited<ReturnType<typeof render>> | null, bound: TokenBound, tariff: Tariff): LiveRow {
  const cost = priced(call, bound, tariff);
  const identity = !!call?.servedModel && tariff.responseModels.includes(call.servedModel)
    && (!tariff.fingerprint || call.usage.systemFingerprint === tariff.fingerprint);
  const completeResponse = !!call && ['stop', 'completed'].includes(call.finishReason ?? '') && !isTruncatedCall(call);
  const sealed = call?.assistantText ?? '';
  const rawProse = cell.arm === 'N0' ? sealed : /<prose>([\s\S]*?)(?:<\/prose>|<trace>|$)/u.exec(sealed)?.[1] ?? parseSceneOutput(sealed).prose;
  // Remove transport delimiter and outer whitespace only; no authored words are rewritten.
  const prose = (rawProse || result?.prose || '').trim();
  const complete = completeResponse && prose.length > 0 && prose.length <= 100_000;
  const gateAccepted = cell.arm === 'N0' ? null : complete && !!result && !result.rejected;
  const deliverable = complete && identity && cost.estimatedChargeCny !== null && !!result && !result.rejected;
  const failure = !call ? 'NOT_SENT' : call.status !== 'SENT_OK' ? call.status : !identity ? 'MODEL_MISMATCH' : cost.estimatedChargeCny === null ? 'USAGE_UNVERIFIED'
    : !prose ? 'EMPTY' : !completeResponse ? 'INCOMPLETE' : !result ? 'ADAPTER_REJECT' : result.rejected ? 'DETERMINISTIC_REJECT' : null;
  return { ...cell, prose, status: !prose ? (failure === 'EMPTY' ? 'NO_USABLE_PROSE' : 'LOCAL_ERROR') : result?.rejected ? 'DETERMINISTIC_REJECT'
    : failure === null || failure === 'INCOMPLETE' ? 'READY_FOR_BLIND_REVIEW' : 'LOCAL_ERROR', trace: result?.trace ?? null,
    findings: result?.findings ?? [], metrics: result?.metrics ?? null, promptChars: call?.requestChars ?? 0, complete, gateAccepted, deliverable, failure, call, ...cost };
}

export async function dispatch(input: { cell: Cell; task: Task; product: ProductSeed; key: string; bound: TokenBound; tariff: Tariff;
  fetcher: typeof fetch; beforeSend: () => Promise<void> }): Promise<LiveRow> {
  const { cell, task, product, key, bound, tariff } = input;
  const route = ROUTES[cell.slot];
  const price: L4dPrice = { inputCnyPerMTok: tariff.input, outputCnyPerMTok: tariff.output, cachedInputCnyPerMTok: tariff.cached,
    sourceUrl: 'signed-tariff', verifiedOn: 'see-signed-pilot-ticket' };
  let marked = false;
  let blocked: unknown;
  const recorder = createCallRecorder({ maxCostCny: null, maxCalls: 1, price, fetchImpl: async (url, init) => {
    try {
      if (marked || String(url) !== route.endpoint || init?.method !== 'POST' || init.redirect !== 'error'
        || typeof init.body !== 'string' || digest(init.body) !== bound.requestSha256 || init.signal?.aborted) throw new Error('L4E1_WIRE_DRIFT');
      await input.beforeSend();
      marked = true;
      // If reservation took too long, record a conservative unknown and stop; do not start transport.
      if (init.signal?.aborted) throw new Error('L4E1_CANCELLED_AFTER_RESERVE');
    } catch (error) { blocked = error; throw error; }
    return buffered(await input.fetcher(url, init));
  } });
  recorder.beginPhase(PILOT, price, route.provider, 'generation', digest(JSON.stringify(route.config)));
  const result = await render(cell, task, product, key, recorder.fetch, AbortSignal.timeout(TIMEOUT_MS)).catch(() => null);
  if (!marked) throw blocked ?? new Error('L4E1_PRE_SEND_STOP');
  if (!recorder.last()) throw new Error('L4E1_DISPATCH_UNRESOLVED');
  return assess(cell, recorder.last(), result, bound, tariff);
}

export async function persistCell(io: {
  mark: () => Promise<void>; reserve: () => Promise<{ id: string }>; saveResponse: (row: LiveRow) => Promise<void>;
  settle: (id: string, amount: number | null) => Promise<void>; finish: (row: LiveRow) => Promise<void>;
}, request: (beforeSend: () => Promise<void>) => Promise<LiveRow>) {
  let reservation: { id: string } | undefined;
  const row = await request(async () => { await io.mark(); reservation = await io.reserve(); });
  if (!reservation) throw new Error('L4E1_NO_RESERVATION');
  await io.saveResponse(row);
  await io.settle(reservation.id, row.estimatedChargeCny);
  await io.finish(row);
  return row;
}

export function operational(plan: readonly Cell[], rows: readonly LiveRow[]) {
  const lookup = new Map(rows.map(r => [r.rowId, r]));
  const summarize = (cells: readonly Cell[]) => {
    const observed = cells.flatMap(c => lookup.get(c.rowId) ?? []);
    const complete = observed.filter(r => r.complete).length;
    const deliverable = observed.filter(r => r.deliverable).length;
    const accepted = observed.filter(r => r.gateAccepted === true).length;
    return { planned: cells.length, observed: observed.length, pending: cells.length - observed.length, complete, deliverable,
      reviewable: observed.filter(r => r.prose.trim()).length,
      failures: Object.fromEntries([...new Set(observed.flatMap(r => r.failure ? [r.failure] : []))].map(k => [k, observed.filter(r => r.failure === k).length])),
      generationRate: complete / cells.length, deliverableRate: deliverable / cells.length,
      acceptedOverPlanned: cells[0]?.arm === 'N0' ? null : accepted / cells.length,
      acceptedOverComplete: cells[0]?.arm === 'N0' || complete === 0 ? null : accepted / complete };
  };
  return Object.fromEntries(ARMS.map(arm => [arm, { ...summarize(plan.filter(c => c.arm === arm)),
    byModel: Object.fromEntries(SLOTS.map(slot => [slot, summarize(plan.filter(c => c.arm === arm && c.slot === slot))])) }]));
}
