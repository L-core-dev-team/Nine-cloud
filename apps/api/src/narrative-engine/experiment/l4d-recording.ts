/**
 * Transport-level recording for L4d.
 *
 * Every provider call goes through this wrapper, whether it comes from the
 * product `providerAdapter` (arm A) or the narrative engine (B/C). No retry is
 * added here. A call that may have been sent but has no usable response stays
 * OUTCOME_UNKNOWN in the journal; the runner must never silently resend it.
 */
import { createHash } from 'node:crypto';
import type { L4dSpendLedger } from './l4d-spend-ledger.js';

export type L4dPrice = {
  inputCnyPerMTok: number;
  outputCnyPerMTok: number;
  /** Optional discounted rate for provider-reported cache hits. */
  cachedInputCnyPerMTok?: number;
  sourceUrl: string;
  verifiedOn: string;
};

export type L4dUsage = {
  inputTokens: number | null;
  outputTokens: number | null;
  servedModel: string | null;
  systemFingerprint: string | null;
  cacheHitTokens: number | null;
  reasoningTokens: number | null;
};

export type L4dCallRecord = {
  sequence: number;
  /** Anonymous, deterministic ID for cross-referencing a private evidence row. */
  callId: string;
  phase: string;
  /** Logical role, not a second budget ledger. */
  role: string | null;
  provider: string | null;
  status: 'SENT_OK' | 'HTTP_ERROR' | 'TRANSPORT_ERROR' | 'NOT_SENT' | 'RESPONSE_UNREADABLE';
  startedAt: string;
  requestStartedAt: string;
  responseReceivedAt: string | null;
  latencyMs: number;
  requestSha256: string;
  requestChars: number;
  requestBody: unknown;
  /** SHA of the effective provider configuration, supplied by the caller. */
  effectiveConfigSha256: string | null;
  outputBound: number;
  responseSha256: string | null;
  /** Raw provider response, kept only in private evidence directories. */
  responseText: string | null;
  /** Parsed provider response; contains the assistant answer, not model reasoning. */
  responseBody: unknown;
  /** Provider-returned assistant text/content, exactly as received. */
  assistantText: string | null;
  finishReason: string | null;
  httpStatus: number | null;
  servedModel: string | null;
  usage: L4dUsage;
  budgetEstimateCny: number;
  costCny: number | null;
  error: string | null;
};

export type CallRecorder = {
  fetch: typeof fetch;
  calls: L4dCallRecord[];
  spentCny: number;
  beginPhase(phase: string, price?: L4dPrice, provider?: string, role?: string, effectiveConfigSha256?: string | null): void;
  last(): L4dCallRecord | null;
};

export type L4dProviderBudget = {
  /** Null is only valid for an explicitly unlimited provider. */
  maxCny: number | null;
  maxCalls: number | null;
  unlimited: boolean;
  spentCny: number;
  sentCalls: number;
};

/** Shared across generation, repair, runtime audit and evaluation audit. */
export type L4dBudgetLedger = {
  spentCny: number;
  sentCalls: number;
  maxTotalCny: number | null;
  maxCalls: number | null;
  /** Per-provider ceilings. A missing provider is a configuration error. */
  providers: Record<string, L4dProviderBudget>;
};

const EMPTY_USAGE: L4dUsage = {
  inputTokens: null,
  outputTokens: null,
  servedModel: null,
  systemFingerprint: null,
  cacheHitTokens: null,
  reasoningTokens: null,
};

export function readUsage(body: unknown): L4dUsage {
  if (!body || typeof body !== 'object') return { ...EMPTY_USAGE };
  const record = body as Record<string, unknown>;
  const usage = (record.usage ?? record.usageMetadata ?? {}) as Record<string, unknown>;
  const completionDetails = (usage.completion_tokens_details ?? {}) as Record<string, unknown>;
  const input = usage.prompt_tokens ?? usage.input_tokens ?? usage.promptTokenCount;
  const output = usage.completion_tokens ?? usage.output_tokens ?? usage.candidatesTokenCount;
  return {
    inputTokens: typeof input === 'number' ? input : null,
    outputTokens: typeof output === 'number' ? output : null,
    servedModel: typeof record.model === 'string' ? record.model : null,
    systemFingerprint: typeof record.system_fingerprint === 'string' ? record.system_fingerprint : null,
    cacheHitTokens: typeof usage.prompt_cache_hit_tokens === 'number'
      ? usage.prompt_cache_hit_tokens
      : typeof usage.cache_read_input_tokens === 'number'
        ? usage.cache_read_input_tokens
        : null,
    reasoningTokens: typeof completionDetails.reasoning_tokens === 'number'
      ? completionDetails.reasoning_tokens
      : typeof usage.reasoning_tokens === 'number'
        ? usage.reasoning_tokens
        : null,
  };
}

/** Extract the provider-returned assistant text without replaying it to any generator. */
export function readAssistantText(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, any>;
  const parts = (rows: unknown): string => Array.isArray(rows)
    ? rows
      .filter((part: any) => part && part.thought !== true && (part.type === undefined || part.type === 'text' || part.type === 'output_text'))
      .map((part: any) => typeof part.text === 'string' ? part.text : '')
      .join('')
    : '';
  if (Array.isArray(record.choices)) {
    const content = record.choices[0]?.message?.content;
    if (typeof content === 'string') return content;
    if (Array.isArray(content)) return parts(content);
  }
  if (Array.isArray(record.output)) {
    return record.output
      .filter((row: any) => row?.type === 'message')
      .map((row: any) => parts(row.content))
      .join('');
  }
  if (Array.isArray(record.content)) return parts(record.content);
  if (Array.isArray(record.candidates)) return parts(record.candidates[0]?.content?.parts);
  return null;
}

export function readFinishReason(body: unknown): string | null {
  if (!body || typeof body !== 'object') return null;
  const record = body as Record<string, any>;
  const candidate = Array.isArray(record.choices) ? record.choices[0] : undefined;
  const reason = candidate?.finish_reason ?? candidate?.finishReason
    ?? (Array.isArray(record.candidates) ? record.candidates[0]?.finishReason : undefined)
    ?? record.stop_reason
    ?? record.status;
  return typeof reason === 'string' ? reason : null;
}

/**
 * A truncated response is an engineering failure, not a negative literary
 * judgement. Providers report `length`; some reasoning providers also consume
 * the entire output bound before emitting any content.
 */
export function isTruncatedCall(record: Pick<L4dCallRecord, 'finishReason' | 'assistantText' | 'usage' | 'outputBound'>): boolean {
  if (record.finishReason === 'length' || record.finishReason === 'max_tokens') return true;
  return !record.assistantText?.trim()
    && record.outputBound > 0
    && record.usage.outputTokens !== null
    && record.usage.outputTokens >= record.outputBound;
}

export function modelVerdict(servedModel: string | null, requestedModel: string, declaredVersion: string): 'exact' | 'unverifiable' | 'mismatch' {
  if (!servedModel) return 'unverifiable';
  return servedModel === requestedModel || servedModel === declaredVersion ? 'exact' : 'mismatch';
}

export function costCny(usage: L4dUsage, price: L4dPrice): number | null {
  if (usage.inputTokens === null || usage.outputTokens === null) return null;
  const cached = Math.max(0, Math.min(usage.inputTokens, usage.cacheHitTokens ?? 0));
  const uncached = Math.max(0, usage.inputTokens - cached);
  const cachedRate = price.cachedInputCnyPerMTok ?? price.inputCnyPerMTok;
  return (uncached * price.inputCnyPerMTok + cached * cachedRate + usage.outputTokens * price.outputCnyPerMTok) / 1_000_000;
}

/** Output bound from the serialized request body, including reasoning tokens. */
export function outputBoundOf(body: unknown): number {
  if (!body || typeof body !== 'object') return 0;
  const record = body as Record<string, unknown>;
  const direct = record.max_tokens ?? record.max_completion_tokens ?? record.max_output_tokens;
  if (typeof direct === 'number' && Number.isFinite(direct)) return Math.max(0, direct);
  const generation = record.generationConfig;
  if (generation && typeof generation === 'object') {
    const value = (generation as Record<string, unknown>).maxOutputTokens;
    if (typeof value === 'number' && Number.isFinite(value)) return Math.max(0, value);
  }
  return 0;
}

export type CallRecorderOptions = {
  fetchImpl?: typeof fetch;
  price: L4dPrice;
  /** Null means no pre-call budget gate (mock rehearsal only). */
  maxCostCny: number | null;
  /** Optional per-recorder call ceiling, already adjusted for resumed journal rows. */
  maxCalls?: number | null;
  /** Deliberately conservative: one character counts as one input token. */
  charsPerToken?: number;
  /** Optional shared ledger for a global cost/call ceiling across all phases. */
  ledger?: L4dBudgetLedger;
  /** Optional cross-journal spend ledger; reservations survive a crashed batch. */
  sharedSpendLedger?: L4dSpendLedger;
  /** Provider key used for the first call; beginPhase may switch it. */
  provider?: string;
  now?: () => Date;
};

/**
 * Wrap a fetch implementation. The caller announces a phase before each call;
 * the wrapper records the actual request body and response usage, not a trace.
 */
export function createCallRecorder(options: CallRecorderOptions): CallRecorder {
  const fetchImpl = options.fetchImpl ?? fetch;
  const now = options.now ?? (() => new Date());
  const charsPerToken = options.charsPerToken ?? 1;
  const calls: L4dCallRecord[] = [];
  let spentCny = 0;
  let ownSentCalls = 0;
  let phase = 'generation';
  let activePrice = options.price;
  let activeProvider = options.provider ?? null;
  let activeRole: string | null = null;
  let activeConfigSha256: string | null = null;

  const recorder: CallRecorder = {
    fetch: async (input, init) => {
      const started = now();
      const startedMs = started.getTime();
      let requestText = '';
      let requestBody: unknown = null;
      try {
        requestText = typeof init?.body === 'string' ? init.body : '';
        requestBody = requestText ? JSON.parse(requestText) : null;
      } catch {
        requestBody = null;
      }
      const requestSha256 = createHash('sha256').update(requestText).digest('hex');
      const sequence = calls.length + 1;
      const callId = `call_${String(sequence).padStart(4, '0')}_${requestSha256.slice(0, 8)}`;
      const outputBound = outputBoundOf(requestBody);
      const estimate = (requestText.length / charsPerToken * activePrice.inputCnyPerMTok
        + outputBound * activePrice.outputCnyPerMTok) / 1_000_000;
      const priorTotal = options.ledger?.spentCny ?? spentCny;
      const totalEstimate = priorTotal + estimate;
      const totalCap = options.ledger?.maxTotalCny ?? null;
      const providerScope = activeProvider ? options.ledger?.providers[activeProvider] : undefined;
      const stopBeforeCall = (error: string): never => {
        const stopped: L4dCallRecord = {
          sequence,
          callId,
          phase,
          role: activeRole,
          provider: activeProvider,
          status: 'NOT_SENT',
          startedAt: started.toISOString(),
          requestStartedAt: started.toISOString(),
          responseReceivedAt: null,
          latencyMs: 0,
          requestSha256,
          requestChars: requestText.length,
          requestBody,
          effectiveConfigSha256: activeConfigSha256,
          outputBound,
          responseSha256: null,
          responseText: null,
          responseBody: null,
          assistantText: null,
          finishReason: null,
          httpStatus: null,
          servedModel: null,
          usage: { ...EMPTY_USAGE },
          budgetEstimateCny: estimate,
          costCny: null,
          error,
        };
        calls.push(stopped);
        throw new Error(error);
      };
      if (activeProvider && options.ledger && !providerScope) {
        stopBeforeCall(`L4D_PROVIDER_UNCONFIGURED:${activeProvider}`);
      }
      if (options.maxCostCny !== null && spentCny + estimate > options.maxCostCny) {
        stopBeforeCall('L4D_BUDGET_STOP_BEFORE_CALL');
      }
      if (providerScope && providerScope.maxCny !== null && providerScope.spentCny + estimate > providerScope.maxCny) {
        stopBeforeCall(`L4D_PROVIDER_BUDGET_STOP_BEFORE_CALL:${activeProvider}`);
      }
      if (totalCap !== null && totalEstimate > totalCap) {
        stopBeforeCall('L4D_TOTAL_BUDGET_STOP_BEFORE_CALL');
      }
      const callCap = options.ledger?.maxCalls ?? null;
      const phaseCallCap = options.maxCalls ?? null;
      if (providerScope && providerScope.maxCalls !== null && providerScope.sentCalls + 1 > providerScope.maxCalls) {
        stopBeforeCall(`L4D_PROVIDER_CALL_STOP_BEFORE_CALL:${activeProvider}`);
      }
      if (phaseCallCap !== null && ownSentCalls + 1 > phaseCallCap) {
        stopBeforeCall('L4D_PHASE_CALL_STOP_BEFORE_CALL');
      }
      if (callCap !== null && options.ledger!.sentCalls + 1 > callCap) {
        stopBeforeCall('L4D_TOTAL_CALL_STOP_BEFORE_CALL');
      }
      let sharedReservation: { id: string } | null = null;
      if (options.sharedSpendLedger) {
        if (!activeProvider) stopBeforeCall('L4D_SPEND_LEDGER_PROVIDER_REQUIRED');
        try {
          sharedReservation = await options.sharedSpendLedger.reserve({
            provider: activeProvider!,
            estimateCny: estimate,
            phase,
          });
        } catch (error) {
          stopBeforeCall(error instanceof Error ? error.message : 'L4D_SPEND_LEDGER_RESERVE_FAILED');
        }
      }
      if (options.ledger) options.ledger.sentCalls += 1;
      if (providerScope) providerScope.sentCalls += 1;
      ownSentCalls += 1;

      let response: Response;
      try {
        response = await fetchImpl(input, init);
      } catch (error) {
        if (sharedReservation && options.sharedSpendLedger) {
          await options.sharedSpendLedger.settle({ id: sharedReservation.id, costCny: null }).catch(() => undefined);
        }
        const failed: L4dCallRecord = {
          sequence,
          callId,
          phase,
          role: activeRole,
          provider: activeProvider,
          status: 'TRANSPORT_ERROR',
          startedAt: started.toISOString(),
          requestStartedAt: started.toISOString(),
          responseReceivedAt: null,
          latencyMs: Math.max(0, now().getTime() - startedMs),
          requestSha256,
          requestChars: requestText.length,
          requestBody,
          effectiveConfigSha256: activeConfigSha256,
          outputBound,
          responseSha256: null,
          responseText: null,
          responseBody: null,
          assistantText: null,
          finishReason: null,
          httpStatus: null,
          servedModel: null,
          usage: { ...EMPTY_USAGE },
          budgetEstimateCny: estimate,
          costCny: null,
          error: error instanceof Error ? error.message : 'TRANSPORT_ERROR',
        };
        calls.push(failed);
        throw error;
      }

      let responseText: string | null = null;
      let responseBody: unknown = null;
      try {
        responseText = await response.clone().text();
        responseBody = JSON.parse(responseText) as unknown;
      } catch {
        responseBody = null;
      }
      const usage = readUsage(responseBody);
      const assistantText = readAssistantText(responseBody);
      const finishReason = readFinishReason(responseBody);
      const responseReceivedAt = now();
      const cost = costCny(usage, activePrice);
      if (cost !== null) {
        spentCny += cost;
        if (options.ledger) options.ledger.spentCny += cost;
        if (providerScope) providerScope.spentCny += cost;
      }
      const record: L4dCallRecord = {
        sequence,
        callId,
        phase,
        role: activeRole,
        provider: activeProvider,
        status: response.ok ? (responseBody === null ? 'RESPONSE_UNREADABLE' : 'SENT_OK') : 'HTTP_ERROR',
        startedAt: started.toISOString(),
        requestStartedAt: started.toISOString(),
        responseReceivedAt: responseReceivedAt.toISOString(),
        latencyMs: Math.max(0, responseReceivedAt.getTime() - startedMs),
        requestSha256,
        requestChars: requestText.length,
        requestBody,
        effectiveConfigSha256: activeConfigSha256,
        outputBound,
        responseSha256: responseText === null ? null : createHash('sha256').update(responseText).digest('hex'),
        responseText,
        responseBody,
        assistantText,
        finishReason,
        httpStatus: response.status,
        servedModel: usage.servedModel,
        usage,
        budgetEstimateCny: estimate,
        costCny: cost,
        error: response.ok ? null : `HTTP_${response.status}`,
      };
      calls.push(record);
      if (sharedReservation && options.sharedSpendLedger) {
        try {
          await options.sharedSpendLedger.settle({ id: sharedReservation.id, costCny: cost });
        } catch {
          throw new Error('L4D_SPEND_LEDGER_SETTLE_FAILED');
        }
      }
      return response;
    },
    calls,
    get spentCny() { return spentCny; },
    beginPhase(next: string, price?: L4dPrice, provider?: string, role?: string, effectiveConfigSha256?: string | null) {
      phase = next;
      if (price) activePrice = price;
      if (provider) activeProvider = provider;
      if (role) activeRole = role;
      activeConfigSha256 = effectiveConfigSha256 ?? null;
    },
    last() { return calls.at(-1) ?? null; },
  };
  return recorder;
}
