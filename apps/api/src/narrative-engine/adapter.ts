import type { RoleAdapter, RoleOutput } from '@jiuxiao/domain/narrative-scheduler';
import { LiteraryMemory } from './memory.js';
import { NarrativeEngine, type RepairProvider, type SceneProvider } from './engine.js';
import type { NarrativeStateSource, SceneInput, WorldViewLike } from './types.js';

export type L4NarrativeExtras = {
  world: WorldViewLike;
  scene: SceneInput;
  ledger?: NarrativeStateSource;
};

export type L4RoleInput = Parameters<RoleAdapter>[0] & {
  /** Supplied by an L4-aware host after it has read R1's authorized WorldView. */
  narrative?: L4NarrativeExtras;
};

export type L4RoleAdapter = (input: L4RoleInput, signal: AbortSignal) => Promise<RoleOutput>;

export type L4RoleAdapterOptions = {
  enabled: boolean;
  baseline: RoleAdapter;
  provider: SceneProvider;
  repairer?: RepairProvider;
  memory?: LiteraryMemory;
  /** Product default: a rejected scene falls back to the existing summary path. */
  fallbackOnReject?: boolean;
  requireTrace?: boolean;
  strictPerson?: boolean;
  maxPromptChars?: number;
  onReject?: (violations: readonly { code: string; severity: string; message: string }[]) => void;
  onError?: (error: unknown) => void;
};

/**
 * Opt-in bridge from the existing RoleAdapter contract to L4.
 *
 * When disabled, the baseline adapter receives the exact same input and no L4
 * prompt is assembled. When enabled but the host did not supply an authorized
 * narrative projection, the baseline is used rather than inventing state.
 */
export function createL4RoleAdapter(options: L4RoleAdapterOptions): L4RoleAdapter {
  const memory = options.memory ?? new LiteraryMemory();
  return async (input, signal) => {
    if (!options.enabled) return options.baseline(input, signal);
    if (!input.narrative) {
      options.onError?.(new Error('L4_CONTEXT_MISSING'));
      return options.baseline(input, signal);
    }
    const engine = new NarrativeEngine({
      provider: options.provider,
      ...(options.repairer ? { repairer: options.repairer } : {}),
      memory,
      maxOutputTokens: input.maxOutputTokens,
      ...(options.requireTrace === undefined ? {} : { requireTrace: options.requireTrace }),
      ...(options.strictPerson === undefined ? {} : { strictPerson: options.strictPerson }),
      ...(options.maxPromptChars === undefined ? {} : { maxPromptChars: options.maxPromptChars }),
    });
    try {
      const result = await engine.write(input.narrative, signal);
      if (result.status === 'rejected') {
        options.onReject?.(result.violations);
        if (options.fallbackOnReject ?? true) return options.baseline(input, signal);
        throw new Error('L4_SCENE_REJECTED');
      }
      const tokens = result.outputTokens !== null && result.outputTokens <= input.maxOutputTokens ? result.outputTokens : null;
      return { text: result.prose, outputTokens: tokens };
    } catch (error) {
      options.onError?.(error);
      if (options.fallbackOnReject ?? true) return options.baseline(input, signal);
      throw error;
    }
  };
}
