import type { RoleAdapter, RoleOutput } from '@jiuxiao/domain/narrative-scheduler';
import { LiteraryMemory } from './memory.js';
import { NarrativeEngine, type RepairProvider, type SceneProvider } from './engine.js';
import type { NarrativeMemoryStore, NarrativeScope } from './store.js';
import type { NarrativeMemoryEntry, NarrativeStateSource, SceneInput, SceneResult, WorldViewLike } from './types.js';

export type L4NarrativeExtras = {
  world: WorldViewLike;
  scene: SceneInput;
  ledger?: NarrativeStateSource;
  /** Required for memory isolation; without it the adapter falls back to baseline. */
  scope: NarrativeScope;
};

export type L4RoleInput = Parameters<RoleAdapter>[0] & {
  /** Supplied by an L4-aware host after it has read R1's authorized WorldView. */
  narrative?: L4NarrativeExtras;
};

export type L4RoleAdapter = (input: L4RoleInput, signal: AbortSignal) => Promise<RoleOutput>;

export type L4CallStats = {
  kind: 'l4' | 'baseline';
  status: string;
  providerCalls: number;
  baselineCalls: number;
  outputTokens: number | null;
};

export type L4AcceptedPayload = {
  scope: NarrativeScope;
  result: SceneResult;
  entry: NarrativeMemoryEntry;
};

export type L4RoleAdapterOptions = {
  enabled: boolean;
  baseline: RoleAdapter;
  provider: SceneProvider;
  repairer?: RepairProvider;
  memoryStore?: NarrativeMemoryStore;
  /** Called after an accepted/repaired scene; the host may stage it and commit after save. */
  onAccepted?: (payload: L4AcceptedPayload) => void | Promise<void>;
  /** Test/offline only: commit staged memory immediately instead of waiting for the host. */
  autoCommit?: boolean;
  /** Product default: a rejected scene falls back to the existing summary path once. */
  fallbackOnReject?: boolean;
  requireTrace?: boolean;
  strictPerson?: boolean;
  strictSystemTokens?: boolean;
  strictActionCues?: boolean;
  strictActionDirection?: boolean;
  director?: boolean;
  memoryRecall?: { budget?: number };
  literaryAudit?: boolean;
  maxPromptChars?: number;
  onReject?: (violations: readonly { code: string; severity: string; message: string }[]) => void;
  onError?: (error: unknown) => void;
  onCall?: (stats: L4CallStats) => void;
};

/**
 * Opt-in bridge from the existing RoleAdapter contract to L4.
 *
 * - disabled: the baseline receives the exact same input, no L4 prompt;
 * - enabled but no authorized projection/scope: baseline, never invented state;
 * - accepted: text is returned; memory is staged unless the host commits it;
 * - rejected/error: at most one baseline fallback; abort never starts a fallback.
 */
export function createL4RoleAdapter(options: L4RoleAdapterOptions): L4RoleAdapter {
  return async (input, signal) => {
    if (!options.enabled) return options.baseline(input, signal);
    throwIfAborted(signal);
    if (!input.narrative?.scope) {
      options.onError?.(new Error('L4_SCOPE_MISSING'));
      return options.baseline(input, signal);
    }

    const { scope, ...narrative } = input.narrative;
    const memory = options.memoryStore?.load(scope) ?? new LiteraryMemory();
    const engine = new NarrativeEngine({
      provider: options.provider,
      ...(options.repairer ? { repairer: options.repairer } : {}),
      memory,
      autoCommit: options.autoCommit ?? false,
      maxOutputTokens: input.maxOutputTokens,
      ...(options.requireTrace === undefined ? {} : { requireTrace: options.requireTrace }),
      ...(options.strictPerson === undefined ? {} : { strictPerson: options.strictPerson }),
      ...(options.strictSystemTokens === undefined ? {} : { strictSystemTokens: options.strictSystemTokens }),
      ...(options.strictActionCues === undefined ? {} : { strictActionCues: options.strictActionCues }),
      ...(options.strictActionDirection === undefined ? {} : { strictActionDirection: options.strictActionDirection }),
      ...(options.director === undefined ? {} : { director: options.director }),
      ...(options.memoryRecall === undefined ? {} : { memoryRecall: options.memoryRecall }),
      ...(options.literaryAudit === undefined ? {} : { literaryAudit: options.literaryAudit }),
      ...(options.maxPromptChars === undefined ? {} : { maxPromptChars: options.maxPromptChars }),
    });

    let baselineCalls = 0;
    const notifyError = (error: unknown): void => {
      try {
        options.onError?.(error);
      } catch {
        // Telemetry must never change the narrative outcome.
      }
    };
    const callBaseline = async (): Promise<RoleOutput> => {
      throwIfAborted(signal);
      if (baselineCalls >= 1) throw new Error('L4_BASELINE_DUPLICATE');
      baselineCalls++;
      const output = await options.baseline(input, signal);
      throwIfAborted(signal);
      try {
        options.onCall?.({ kind: 'baseline', status: 'fallback', providerCalls: 0, baselineCalls, outputTokens: output.outputTokens ?? null });
      } catch {
        // Telemetry must never change the narrative outcome.
      }
      return output;
    };

    let result: SceneResult;
    try {
      result = await engine.write(narrative, signal);
    } catch (error) {
      if (isAbort(error) || signal.aborted) throw error;
      notifyError(error);
      if (options.fallbackOnReject ?? true) return await callBaseline();
      throw error;
    }

    throwIfAborted(signal);
    try {
      options.onCall?.({
        kind: 'l4',
        status: result.status,
        providerCalls: result.providerCalls,
        baselineCalls: 0,
        outputTokens: result.outputTokens,
      });
    } catch {
      // Telemetry must never change the narrative outcome.
    }

    if (result.status === 'rejected') {
      try {
        options.onReject?.(result.violations);
      } catch {
        // Telemetry must never change the narrative outcome.
      }
      if (options.fallbackOnReject ?? true) return await callBaseline();
      throw new Error('L4_SCENE_REJECTED');
    }

    if (result.stagedMemory && options.onAccepted) {
      try {
        await options.onAccepted({ scope, result, entry: result.stagedMemory });
      } catch (error) {
        notifyError(error);
        const wrapped = new Error('L4_STAGING_FAILED');
        wrapped.cause = error;
        throw wrapped;
      }
      throwIfAborted(signal);
    }
    return { text: result.prose, outputTokens: result.outputTokens };
  };
}

function throwIfAborted(signal: AbortSignal): void {
  if (signal.aborted) {
    const error = new Error('L4_ABORTED');
    error.name = 'AbortError';
    throw error;
  }
}

function isAbort(error: unknown): boolean {
  return error instanceof Error && error.name === 'AbortError';
}
