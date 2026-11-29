import { LiteraryMemory, type MemoryContext } from './memory.js';
import { parseSceneOutput } from './parse.js';
import { buildLiteraryPrompt } from './prompt.js';
import { projectNarrativeState } from './project.js';
import { hasHardViolation, validateScene, type ValidateOptions } from './validate.js';
import type {
  NarrativeState,
  NarrativeStateSource,
  SceneInput,
  SceneResult,
  Violation,
  WorldViewLike,
} from './types.js';

export type SceneProviderInput = {
  prompt: string;
  state: NarrativeState;
  maxOutputTokens: number;
  signal?: AbortSignal;
};

export type SceneProvider = (input: SceneProviderInput) => Promise<{ text: string; outputTokens?: number | null }>;

export type RepairProviderInput = SceneProviderInput & {
  prose: string;
  violations: readonly Violation[];
};

export type RepairProvider = (input: RepairProviderInput) => Promise<{ text: string; outputTokens?: number | null } | null>;

export type NarrativeEngineOptions = {
  provider: SceneProvider;
  repairer?: RepairProvider;
  memory?: LiteraryMemory;
  maxOutputTokens?: number;
  maxPromptChars?: number;
  requireTrace?: boolean;
  strictPerson?: boolean;
};

export class NarrativeEngine {
  readonly memory: LiteraryMemory;
  readonly #provider: SceneProvider;
  readonly #repairer: RepairProvider | undefined;
  readonly #maxOutputTokens: number;
  readonly #maxPromptChars: number;
  readonly #validate: ValidateOptions;

  constructor(options: NarrativeEngineOptions) {
    this.#provider = options.provider;
    this.#repairer = options.repairer;
    this.memory = options.memory ?? new LiteraryMemory();
    this.#maxOutputTokens = options.maxOutputTokens ?? 900;
    this.#maxPromptChars = options.maxPromptChars ?? 80_000;
    this.#validate = {
      requireTrace: options.requireTrace ?? true,
      strictPerson: options.strictPerson ?? false,
    };
    if (!Number.isSafeInteger(this.#maxOutputTokens) || this.#maxOutputTokens < 1 || this.#maxOutputTokens > 16_000) {
      throw new Error('L4_ENGINE_INVALID: maxOutputTokens');
    }
    if (!Number.isSafeInteger(this.#maxPromptChars) || this.#maxPromptChars < 1_000 || this.#maxPromptChars > 100_000) {
      throw new Error('L4_ENGINE_INVALID: maxPromptChars');
    }
  }

  async write(input: {
    world: WorldViewLike;
    scene: SceneInput;
    ledger?: NarrativeStateSource;
  }, signal?: AbortSignal): Promise<SceneResult> {
    const state = projectNarrativeState(input.world, input.scene, input.ledger);
    const memory = this.memory.context(state.threads);
    const prompt = buildLiteraryPrompt({
      state,
      memory,
      sceneType: input.scene.sceneType,
      task: input.scene.task,
    });
    if (prompt.length > this.#maxPromptChars) {
      return {
        status: 'rejected',
        state,
        prompt,
        prose: '',
        trace: null,
        violations: [{ code: 'PROMPT_TOO_LARGE', severity: 'hard', message: `prompt ${prompt.length} 超过上限 ${this.#maxPromptChars}` }],
        providerCalls: 0,
        outputTokens: null,
      };
    }

    let providerCalls = 0;
    let outputTokens: number | null = null;
    const first = await this.callProvider(prompt, state, signal);
    providerCalls++;
    outputTokens = first.outputTokens;
    let parsed = parseSceneOutput(first.text);
    let violations = validateScene(state, parsed.prose, parsed.trace, this.#validate);

    if (hasHardViolation(violations) && this.#repairer) {
      const repaired = await this.#repairer({ prompt, state, prose: parsed.prose, violations, maxOutputTokens: this.#maxOutputTokens, ...(signal ? { signal } : {}) });
      providerCalls++;
      if (repaired) {
        outputTokens = addTokens(outputTokens, repaired.outputTokens ?? null);
        parsed = parseSceneOutput(repaired.text);
        violations = validateScene(state, parsed.prose, parsed.trace, this.#validate);
      }
    }

    const status = hasHardViolation(violations) ? 'rejected' : providerCalls > 1 ? 'repaired' : 'accepted';
    if (status !== 'rejected') {
      this.memory.add({
        sceneId: state.sceneId,
        prose: parsed.prose,
        factLabels: state.narrator.mayState,
        threadIds: state.threads.map(thread => thread.id),
        ...(state.voice?.samples ? { styleNotes: state.voice.samples } : {}),
        revision: state.revision,
      });
    }
    return {
      status,
      state,
      prompt,
      prose: parsed.prose,
      trace: parsed.trace,
      violations,
      providerCalls,
      outputTokens,
    };
  }

  async callProvider(prompt: string, state: NarrativeState, signal?: AbortSignal) {
    const result = await this.#provider({ prompt, state, maxOutputTokens: this.#maxOutputTokens, ...(signal ? { signal } : {}) });
    if (!result || typeof result.text !== 'string') throw new Error('L4_PROVIDER_INVALID');
    return {
      text: result.text,
      outputTokens: typeof result.outputTokens === 'number' && Number.isFinite(result.outputTokens) ? result.outputTokens : null,
    };
  }

  /** Exposed for tests and for hosts that want to validate a cached scene. */
  validate(state: NarrativeState, prose: string, trace: ReturnType<typeof parseSceneOutput>['trace']) {
    return validateScene(state, prose, trace, this.#validate);
  }

  buildMemoryContext(state: NarrativeState): MemoryContext {
    return this.memory.context(state.threads);
  }
}

function addTokens(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return a + b;
}
