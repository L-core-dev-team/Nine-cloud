import { LiteraryMemory, type MemoryContext, type MemoryCommitResult, type MemoryContextOptions } from './memory.js';
import { parseSceneOutput } from './parse.js';
import { buildLiteraryPrompt } from './prompt.js';
import { projectNarrativeState } from './project.js';
import { projectForAuditor, projectForNarrator } from './visibility.js';
import { hasHardViolation, validateScene, type ValidateOptions } from './validate.js';
import { compareSemanticClaims, type SemanticAuditor } from './semantic.js';
import type { R2Reviewer } from './r2-semantic.js';
import {
  compileSceneIntent,
  sceneDirectorStateFromState,
  type CompiledSceneIntent,
} from './l4c3-literary-system.js';
import { auditNarrativeSurface } from './l4c3-audit.js';
import type {
  NarrativeMemoryEntry,
  NarrativePromptState,
  NarrativeState,
  NarrativeStateSource,
  SceneInput,
  SceneAttempt,
  SceneResult,
  Violation,
  WorldViewLike,
} from './types.js';

export type SceneProviderInput = {
  prompt: string;
  state: NarrativePromptState;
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
  semanticAuditor?: SemanticAuditor;
  /**
   * R2 reviewer. Optional and off by default; a runtime route must be explicitly
   * enabled by its own validated policy. When present it replaces the legacy
   * claim auditor rather than double-charging both paths.
   */
  semanticReviewer?: R2Reviewer;
  memory?: LiteraryMemory;
  maxOutputTokens?: number;
  maxPromptChars?: number;
  maxProviderCalls?: number;
  /** Test/offline only: commit staged memory immediately. Product hosts should call `commit`. */
  autoCommit?: boolean;
  requireTrace?: boolean;
  strictPerson?: boolean;
  strictSystemTokens?: boolean;
  strictActionCues?: boolean;
  strictActionDirection?: boolean;
  strictSemantic?: boolean;
  /** L4c.3 candidate: compile a scene brief from settled state. Default off. */
  director?: boolean;
  /** L4c.3 candidate: budget the long-term signal projection. Default off. */
  memoryRecall?: { budget?: number };
  /** L4c.3 candidate: emit soft review findings after generation. Default off. */
  literaryAudit?: boolean;
};

export class NarrativeEngine {
  readonly memory: LiteraryMemory;
  readonly #provider: SceneProvider;
  readonly #repairer: RepairProvider | undefined;
  readonly #auditor: SemanticAuditor | undefined;
  readonly #semanticReviewer: R2Reviewer | undefined;
  readonly #maxOutputTokens: number;
  readonly #maxPromptChars: number;
  readonly #maxProviderCalls: number;
  readonly #autoCommit: boolean;
  readonly #strictSemantic: boolean;
  readonly #director: boolean;
  readonly #memoryRecallBudget: number | null;
  readonly #literaryAudit: boolean;
  readonly #validate: ValidateOptions;

  constructor(options: NarrativeEngineOptions) {
    this.#provider = options.provider;
    this.#repairer = options.repairer;
    this.#auditor = options.semanticAuditor;
    this.#semanticReviewer = options.semanticReviewer;
    this.memory = options.memory ?? new LiteraryMemory();
    this.#maxOutputTokens = options.maxOutputTokens ?? 900;
    this.#maxPromptChars = options.maxPromptChars ?? 80_000;
    this.#maxProviderCalls = options.maxProviderCalls ?? 2;
    this.#autoCommit = options.autoCommit ?? false;
    this.#strictSemantic = options.strictSemantic ?? false;
    this.#director = options.director ?? false;
    this.#memoryRecallBudget = options.memoryRecall
      ? Math.max(1, options.memoryRecall.budget ?? 24)
      : null;
    this.#literaryAudit = options.literaryAudit ?? false;
    this.#validate = {
      requireTrace: options.requireTrace ?? true,
      strictPerson: options.strictPerson ?? false,
      strictSystemTokens: options.strictSystemTokens ?? false,
      strictActionCues: options.strictActionCues ?? false,
      strictActionDirection: options.strictActionDirection ?? false,
    };
    if (!Number.isSafeInteger(this.#maxOutputTokens) || this.#maxOutputTokens < 1 || this.#maxOutputTokens > 16_000) {
      throw new Error('L4_ENGINE_INVALID: maxOutputTokens');
    }
    if (!Number.isSafeInteger(this.#maxPromptChars) || this.#maxPromptChars < 1_000 || this.#maxPromptChars > 100_000) {
      throw new Error('L4_ENGINE_INVALID: maxPromptChars');
    }
    if (!Number.isSafeInteger(this.#maxProviderCalls) || this.#maxProviderCalls < 1 || this.#maxProviderCalls > 3) {
      throw new Error('L4_ENGINE_INVALID: maxProviderCalls');
    }
  }

  async write(input: {
    world: WorldViewLike;
    scene: SceneInput;
    ledger?: NarrativeStateSource;
  }, signal?: AbortSignal): Promise<SceneResult> {
    throwIfAborted(signal);
    const state = projectNarrativeState(input.world, input.scene, input.ledger);
    const promptState = projectForNarrator(state);
    const memory = this.memory.context(
      state.threads,
      this.#memoryRecallBudget === null
        ? {}
        : {
            recall: {
              enabled: true,
              budget: this.#memoryRecallBudget,
              presentNpcIds: state.cast.map(character => character.id),
              placeId: state.place.id,
              taskKeywords: keywordsFromText(input.scene.task ?? ''),
            },
          },
    );
    const directorBrief = this.#director
      ? compileSceneIntent(sceneDirectorStateFromState(state))
      : null;
    const prompt = buildLiteraryPrompt({
      state: promptState,
      memory,
      sceneType: input.scene.sceneType,
      task: input.scene.task,
      ...(directorBrief ? { director: directorBrief } : {}),
    });
    const metrics = {
      promptChars: prompt.length,
      recalledSignals: memory.signals.length,
      deferredSignals: memory.deferredSignals?.length ?? 0,
      ...(directorBrief ? { directorBeat: directorBrief.recommendedBeat } : {}),
      ...(memory.recall
        ? {
            recallBudget: memory.recall.budget,
            recallMandatoryIds: [...memory.recall.mandatoryIds],
            recallBudgetExceeded: memory.recall.recalledCount > memory.recall.budget,
          }
        : {}),
    };
    if (prompt.length > this.#maxPromptChars) {
      return {
        status: 'rejected',
        state,
        promptState,
        prompt,
        prose: '',
        trace: null,
        violations: [{ code: 'PROMPT_TOO_LARGE', severity: 'hard', message: `prompt ${prompt.length} 超过上限 ${this.#maxPromptChars}` }],
        providerCalls: 0,
        outputTokens: null,
        attempts: [],
        metrics,
        stagedMemory: null,
      };
    }

    let providerCalls = 0;
    let outputTokens: number | null = null;
    const attempts: SceneAttempt[] = [];
    const first = await this.callProvider(prompt, promptState, signal);
    providerCalls++;
    throwIfAborted(signal);
    outputTokens = first.outputTokens;
    let parsed = parseSceneOutput(first.text);
    let violations = await this.validateOutput(state, parsed.prose, parsed.trace, signal);
    attempts.push({
      phase: 'initial',
      prose: parsed.prose,
      trace: parsed.trace,
      violations: repairSafeViolations(violations, state.narrator.mustNotState),
      outputTokens: first.outputTokens,
    });
    throwIfAborted(signal);

    if (hasHardViolation(violations) && this.#repairer && providerCalls < this.#maxProviderCalls) {
      const repaired = await this.#repairer({
        prompt,
        state: promptState,
        prose: parsed.prose,
        violations: repairSafeViolations(violations, state.narrator.mustNotState),
        maxOutputTokens: this.#maxOutputTokens,
        ...(signal ? { signal } : {}),
      });
      providerCalls++;
      throwIfAborted(signal);
      if (repaired) {
        outputTokens = addTokens(outputTokens, repaired.outputTokens ?? null);
        parsed = parseSceneOutput(repaired.text);
        violations = await this.validateOutput(state, parsed.prose, parsed.trace, signal);
        attempts.push({
          phase: 'repair',
          prose: parsed.prose,
          trace: parsed.trace,
          violations: repairSafeViolations(violations, state.narrator.mustNotState),
          outputTokens: repaired.outputTokens ?? null,
        });
        throwIfAborted(signal);
      }
    }

    const status = hasHardViolation(violations) ? 'rejected' : providerCalls > 1 ? 'repaired' : 'accepted';
    const stagedMemory = status === 'rejected'
      ? null
      : {
          commitId: `${state.turnId}@${state.revision}`,
          sceneId: state.sceneId,
          turnId: state.turnId,
          revision: state.revision,
          prose: parsed.prose,
          factLabels: state.narrator.mayState,
          threadIds: state.threads.map(thread => thread.id),
          ...(state.voice?.samples ? { styleNotes: state.voice.samples } : {}),
          ...(state.memorySignals ? { signals: state.memorySignals } : {}),
        };
    if (stagedMemory && this.#autoCommit) this.memory.commit(stagedMemory);
    return {
      status,
      state,
      promptState,
      prompt,
      prose: parsed.prose,
      trace: parsed.trace,
      violations: repairSafeViolations(violations, state.narrator.mustNotState),
      providerCalls,
      outputTokens,
      attempts,
      metrics,
      stagedMemory,
    };
  }

  /** Host calls this only after its own save/receipt transaction succeeds. */
  commit(result: SceneResult): MemoryCommitResult {
    if (result.status === 'rejected' || !result.stagedMemory) throw new Error('L4_COMMIT_REJECTED');
    return this.memory.commit(result.stagedMemory);
  }

  async callProvider(prompt: string, state: NarrativePromptState, signal?: AbortSignal) {
    throwIfAborted(signal);
    const result = await this.#provider({ prompt, state, maxOutputTokens: this.#maxOutputTokens, ...(signal ? { signal } : {}) });
    throwIfAborted(signal);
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

  buildMemoryContext(state: NarrativeState, options: MemoryContextOptions = {}): MemoryContext {
    return this.memory.context(state.threads, options);
  }

  async validateOutput(
    state: NarrativeState,
    prose: string,
    trace: ReturnType<typeof parseSceneOutput>['trace'],
    signal?: AbortSignal,
  ): Promise<Violation[]> {
    const violations = validateScene(state, prose, trace, this.#validate);
    const review = this.#literaryAudit ? literaryReviewViolations(state, prose) : [];
    if (this.#semanticReviewer) {
      const reviewed = await this.#semanticReviewer({ state: projectForAuditor(state), prose, ...(signal ? { signal } : {}) });
      throwIfAborted(signal);
      return [...violations, ...review, ...reviewed.violations];
    }
    if (!this.#auditor) return [...violations, ...review];
    const claims = await this.#auditor({ state: projectForAuditor(state), prose, ...(signal ? { signal } : {}) });
    throwIfAborted(signal);
    const semantic = compareSemanticClaims(claims, {
      prose,
      state,
      ...(trace ? { trace } : {}),
      strict: this.#strictSemantic,
    });
    return [...violations, ...review, ...semantic];
  }
}

/**
 * Repair feedback must not become a second disclosure channel. Forbidden-fact
 * violations carry an authority ID, not the forbidden sentence; strip any
 * legacy/free-form detail that could contain the hidden text.
 */
function repairSafeViolations(violations: readonly Violation[], hiddenFacts: readonly string[] = []): Violation[] {
  const secret = hiddenFacts
    .map(fact => fact.trim())
    .filter(fact => fact.length >= 2);
  return violations.map(violation => {
    const repeatsSecret = secret.some(fact =>
      violation.message.includes(fact) || Boolean(violation.detail?.includes(fact)));
    if (violation.code !== 'FORBIDDEN_FACT' && !repeatsSecret) return violation;
    return {
      code: violation.code,
      severity: violation.severity,
      message: '正文中有一处禁止在旁白确认的事实；请定位并改写该句，不要复述具体秘密。',
    };
  });
}

function literaryReviewViolations(state: NarrativeState, prose: string): Violation[] {
  const audit = auditNarrativeSurface({
    prose,
    entities: [...state.cast, ...state.offstage, ...state.unknown].map(character => ({
      id: character.id,
      name: character.name,
      aliases: character.aliases,
      presence: character.presence,
      ...(character.lifecycle ? { lifecycle: character.lifecycle } : {}),
    })),
    settledRuleForced: state.actions.some(action => action.actor === 'player' && action.volition === 'rule_forced'),
  });
  return audit.findings.map(finding => ({
    code: 'NARRATIVE_REVIEW',
    severity: 'soft',
    message: finding.explanation,
    detail: `${finding.kind}/${finding.frame}: ${finding.evidence.slice(0, 120)}`,
  }));
}

function keywordsFromText(text: string): string[] {
  const matches = text.match(/[A-Za-z0-9_]{3,}|[\u4e00-\u9fff]{2,6}/gu) ?? [];
  return [...new Set(matches)].slice(0, 8);
}

function addTokens(a: number | null, b: number | null): number | null {
  if (a === null) return b;
  if (b === null) return a;
  return a + b;
}

function throwIfAborted(signal?: AbortSignal): void {
  if (signal?.aborted) {
    const error = new Error('L4_ABORTED');
    error.name = 'AbortError';
    throw error;
  }
}
