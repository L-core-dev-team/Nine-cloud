/**
 * Transport-level recording for L4d.
 *
 * Every provider call goes through this wrapper, whether it comes from the
 * product `providerAdapter` (arm A) or the narrative engine (B/C). No retry is
 * added here. A call that may have been sent but has no usable response stays
 * OUTCOME_UNKNOWN in the journal; the runner must never silently resend it.
 */
import { createHash } from 'node:crypto';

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
  phase: string;
  status: 'SENT_OK' | 'HTTP_ERROR' | 'TRANSPORT_ERROR' | 'NOT_SENT' | 'RESPONSE_UNREADABLE';
  startedAt: string;
  latencyMs: number;
  requestSha256: string;
  requestChars: number;
  requestBody: unknown;
  responseSha256: string | null;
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
  beginPhase(phase: string, price?: L4dPrice): void;
  last(): L4dCallRecord | null;
};

/** Shared across generation, repair, runtime audit and evaluation audit. */
export type L4dBudgetLedger = {
  spentCny: number;
  sentCalls: number;
  maxTotalCny: number | null;
  maxCalls: number | null;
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
    cacheHitTokens: typeof usage.prompt_cache_hit_tokens === 'number' ? usage.prompt_cache_hit_tokens : null,
    reasoningTokens: typeof completionDetails.reasoning_tokens === 'number' ? completionDetails.reasoning_tokens : null,
  };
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
      const outputBound = outputBoundOf(requestBody);
      const estimate = (requestText.length / charsPerToken * activePrice.inputCnyPerMTok
        + outputBound * activePrice.outputCnyPerMTok) / 1_000_000;
      const priorTotal = options.ledger?.spentCny ?? spentCny;
      const totalEstimate = priorTotal + estimate;
      const totalCap = options.ledger?.maxTotalCny ?? null;
      if ((options.maxCostCny !== null && spentCny + estimate > options.maxCostCny)
        || (totalCap !== null && totalEstimate > totalCap)) {
        const stopped: L4dCallRecord = {
          sequence: calls.length + 1,
          phase,
          status: 'NOT_SENT',
          startedAt: started.toISOString(),
          latencyMs: 0,
          requestSha256,
          requestChars: requestText.length,
          requestBody,
          responseSha256: null,
          httpStatus: null,
          servedModel: null,
          usage: { ...EMPTY_USAGE },
          budgetEstimateCny: estimate,
          costCny: null,
          error: totalCap !== null && totalEstimate > totalCap ? 'L4D_TOTAL_BUDGET_STOP_BEFORE_CALL' : 'L4D_BUDGET_STOP_BEFORE_CALL',
        };
        calls.push(stopped);
        throw new Error(stopped.error!);
      }
      const callCap = options.ledger?.maxCalls ?? null;
      const phaseCallCap = options.maxCalls ?? null;
      if (phaseCallCap !== null && ownSentCalls + 1 > phaseCallCap) {
        const stopped: L4dCallRecord = {
          sequence: calls.length + 1,
          phase,
          status: 'NOT_SENT',
          startedAt: started.toISOString(),
          latencyMs: 0,
          requestSha256,
          requestChars: requestText.length,
          requestBody,
          responseSha256: null,
          httpStatus: null,
          servedModel: null,
          usage: { ...EMPTY_USAGE },
          budgetEstimateCny: estimate,
          costCny: null,
          error: 'L4D_PHASE_CALL_STOP_BEFORE_CALL',
        };
        calls.push(stopped);
        throw new Error('L4D_PHASE_CALL_STOP_BEFORE_CALL');
      }
      if (callCap !== null && options.ledger!.sentCalls + 1 > callCap) {
        const stopped: L4dCallRecord = {
          sequence: calls.length + 1,
          phase,
          status: 'NOT_SENT',
          startedAt: started.toISOString(),
          latencyMs: 0,
          requestSha256,
          requestChars: requestText.length,
          requestBody,
          responseSha256: null,
          httpStatus: null,
          servedModel: null,
          usage: { ...EMPTY_USAGE },
          budgetEstimateCny: estimate,
          costCny: null,
          error: 'L4D_TOTAL_CALL_STOP_BEFORE_CALL',
        };
        calls.push(stopped);
        throw new Error('L4D_TOTAL_CALL_STOP_BEFORE_CALL');
      }
      if (options.ledger) options.ledger.sentCalls += 1;
      ownSentCalls += 1;

      let response: Response;
      try {
        response = await fetchImpl(input, init);
      } catch (error) {
        const failed: L4dCallRecord = {
          sequence: calls.length + 1,
          phase,
          status: 'TRANSPORT_ERROR',
          startedAt: started.toISOString(),
          latencyMs: Math.max(0, now().getTime() - startedMs),
          requestSha256,
          requestChars: requestText.length,
          requestBody,
          responseSha256: null,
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
      const cost = costCny(usage, activePrice);
      if (cost !== null) {
        spentCny += cost;
        if (options.ledger) options.ledger.spentCny += cost;
      }
      const record: L4dCallRecord = {
        sequence: calls.length + 1,
        phase,
        status: response.ok ? (responseBody === null ? 'RESPONSE_UNREADABLE' : 'SENT_OK') : 'HTTP_ERROR',
        startedAt: started.toISOString(),
        latencyMs: Math.max(0, now().getTime() - startedMs),
        requestSha256,
        requestChars: requestText.length,
        requestBody,
        responseSha256: responseText === null ? null : createHash('sha256').update(responseText).digest('hex'),
        httpStatus: response.status,
        servedModel: usage.servedModel,
        usage,
        budgetEstimateCny: estimate,
        costCny: cost,
        error: response.ok ? null : `HTTP_${response.status}`,
      };
      calls.push(record);
      return response;
    },
    calls,
    get spentCny() { return spentCny; },
    beginPhase(next: string, price?: L4dPrice) {
      phase = next;
      if (price) activePrice = price;
    },
    last() { return calls.at(-1) ?? null; },
  };
  return recorder;
}
