/**
 * L4d main experiment and long-trajectory runner.
 *
 * Arm A is the actual product `story` RoleAdapter, fed the same settled facts.
 * B/C/D1/D2 use `NarrativeEngine`; each row owns a fresh memory object, so no
 * arm, sample or branch can read another's prose. Every call is recorded by a
 * transport wrapper; no retry is introduced. The runner stops on unknown
 * billing, unknown model identity, or a mid-call crash.
 */
import { createHash, randomBytes } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname } from 'node:path';
import { providerAdapter, createProviderTransport, type ProviderConfig } from '@jiuxiao/domain/provider-narrative';
import { NarrativeEngine, type RepairProvider, type SceneProvider } from '../engine.js';
import { LiteraryMemory } from '../memory.js';
import { projectNarrativeState } from '../project.js';
import { projectForAuditor } from '../visibility.js';
import { compareSemanticClaims, type SemanticClaim, type SemanticAuditor } from '../semantic.js';
import type { R2Claim, R2Diagnostics, R2Reviewer } from '../r2-semantic.js';
import type { NarrativeState, SceneResult, Violation } from '../types.js';
import {
  L4D_FORMAL_ARMS,
  L4D_TASKSET_SCHEMA,
  authoritativeTrace,
  baselineCoverage,
  buildArmConfig,
  buildBaselineRoleInput,
  sha256,
  validateTaskSet,
  type L4dArm,
  type L4dTask,
  type L4dTaskSet,
  type L4dTaskSetMode,
} from './l4d-contract.js';
import {
  createCallRecorder,
  modelVerdict,
  type CallRecorder,
  type L4dBudgetLedger,
  type L4dCallRecord,
  type L4dPrice,
  type L4dProviderBudget,
} from './l4d-recording.js';
import type { L4dSpendLedger } from './l4d-spend-ledger.js';

export type L4dMode = 'main' | 'long';

export type L4dRowStatus =
  | 'PENDING'
  | 'CALLING'
  | 'GENERATED_UNREVIEWED'
  | 'REPAIRED_UNREVIEWED'
  | 'REJECTED'
  | 'NOT_SENT'
  | 'OUTCOME_UNKNOWN'
  | 'MODEL_MISMATCH'
  | 'MODEL_UNVERIFIED'
  | 'COST_UNKNOWN'
  | 'PROVIDER_INVALID'
  | 'EVALUATION_FAILED';

export type L4dEvaluation = {
  auditorModel: string;
  claims: readonly SemanticClaim[];
  /** R2 event claims, when the R2 reviewer was used instead of the legacy auditor. */
  r2Claims?: readonly R2Claim[];
  /** R2 coverage/diagnostic counters; absence means the legacy path was used. */
  r2Diagnostics?: R2Diagnostics;
  violations: readonly { code: string; severity: string; message: string; detail?: string }[];
  hardCodes: readonly string[];
  calls: readonly L4dCallRecord[];
  costCny: number;
};

export type L4dRow = {
  rowId: string;
  taskId: string;
  stratum: string;
  modelId: string;
  arm: L4dArm;
  sample: number;
  sceneIndex: number;
  branchId: string;
  status: L4dRowStatus;
  blindId?: string;
  startedAt?: string;
  finishedAt?: string;
  promptSha256?: string;
  promptChars?: number;
  outputChars?: number;
  outputTokens?: number | null;
  servedModel?: string | null;
  output?: { prose: string; trace: unknown | null; raw?: string | null };
  attempts?: readonly {
    phase: 'initial' | 'repair';
    prose: string;
    trace: unknown | null;
    violations: readonly { code: string; severity: string; message: string; detail?: string }[];
    outputTokens: number | null;
  }[];
  violations?: readonly { code: string; severity: string; message: string; detail?: string }[];
  metrics?: Record<string, unknown>;
  baselineInput?: unknown;
  narrativeState?: NarrativeState;
  calls?: readonly L4dCallRecord[];
  runtimeCalls?: readonly L4dCallRecord[];
  evaluation?: L4dEvaluation;
  memory?: {
    before: number;
    after: number;
    recalled: number;
    deferred: number;
    mandatoryIds: readonly string[];
    budgetExceeded: boolean;
  };
  /** Private checkpoint used only to resume a long-run branch without replaying prose. */
  memorySnapshot?: ReturnType<LiteraryMemory['snapshot']>;
  error?: string;
};

export type L4dJournal = {
  schemaVersion: 'jx-narrative-l4d-journal-v1';
  status: 'RUNNING' | 'COMPLETE_UNREVIEWED' | 'STOPPED';
  binding: Record<string, unknown>;
  startedAt: string;
  updatedAt: string;
  rows: Record<string, L4dRow>;
  order: readonly string[];
  costs: {
    generationCny: number;
    runtimeAuditCny: number;
    evaluationAuditCny: number;
    totalCny: number;
    generationCalls: number;
    runtimeAuditCalls: number;
    evaluationAuditCalls: number;
  };
  stop?: { code: string; detail: string | null; at: string };
};

export type L4dBlindEntry = {
  blindId: string;
  rowId: string;
  taskId: string;
  modelId: string;
  arm: L4dArm;
  sample: number;
  sceneIndex: number;
  branchId: string;
};

export type L4dBlindKey = Record<string, L4dBlindEntry>;

export type L4dModel = ProviderConfig & {
  id: string;
  modelVersion: string;
  price: L4dPrice;
  provider: string;
  budget: Omit<L4dProviderBudget, 'spentCny' | 'sentCalls'>;
};

export type L4dRunnerOptions = {
  mode: L4dMode;
  /** Formal means adoption-grade; mock is for zero-cost rehearsal only. */
  taskSetMode?: L4dTaskSetMode;
  taskset: L4dTaskSet;
  models: readonly L4dModel[];
  arms?: readonly L4dArm[];
  samples?: number;
  env: Record<string, string | undefined>;
  journalPath: string;
  blindKeyPath: string;
  maxOutputTokens: number;
  maxPromptChars?: number;
  maxCostCny: number | null;
  /** Global ceiling across generation, repair, runtime audit and evaluation. */
  maxTotalCostCny?: number | null;
  /** Per-provider ceilings; a missing provider is rejected before transport. */
  providerBudgets?: Readonly<Record<string, Omit<L4dProviderBudget, 'spentCny' | 'sentCalls'>>>;
  maxTotalCalls?: number | null;
  /** Optional phase call ceilings; resumed rows are subtracted before the recorder. */
  maxGenerationCalls?: number | null;
  maxRuntimeAuditCalls?: number | null;
  maxEvaluationAuditCalls?: number | null;
  runtimeAuditBudgetCny: number | null;
  evaluationAuditBudgetCny: number | null;
  codeCommit: string;
  operator: string;
  seed?: string;
  fetchImpl?: typeof fetch;
  now?: () => Date;
  /** A separate auditor per generation/audit role; no trace is passed. */
  runtimeAuditorFactory?: (input: { model: L4dModel; arm: L4dArm; recorder: CallRecorder }) => SemanticAuditor;
  evaluationAuditorFactory?: (input: { model: L4dModel; recorder: CallRecorder }) => SemanticAuditor;
  /** R2 alternative to the legacy claim auditor; mutually exclusive per path. */
  runtimeReviewerFactory?: (input: { model: L4dModel; arm: L4dArm; recorder: CallRecorder }) => R2Reviewer;
  evaluationReviewerFactory?: (input: { model: L4dModel; recorder: CallRecorder }) => R2Reviewer;
  auditorModel: string;
  auditorPrice: L4dPrice;
  /** Provider key for the auditor; used by per-provider budgets. */
  auditorProvider?: string;
  /** Formal/pilot runs must pass a gate that verifies the frozen manifest first. */
  formalGate?: () => string[];
  /** Cross-journal cumulative spend ledger; required by paid CLI modes. */
  sharedSpendLedger?: L4dSpendLedger;
  /** Long-trajectory tracks; ignored in main mode. */
  longTracks?: readonly L4dLongTrack[];
};

export type L4dLongTrack = {
  trackId: string;
  branchId: string;
  tasks: readonly L4dTask[];
  /** Optional initial memory snapshot for a branch replay. */
  checkpoint?: ReturnType<LiteraryMemory['snapshot']>;
};

export type L4dRunResult = {
  journal: L4dJournal;
  blindKey: L4dBlindKey;
};

const TERMINAL_SKIP: ReadonlySet<L4dRowStatus> = new Set([
  'GENERATED_UNREVIEWED',
  'REPAIRED_UNREVIEWED',
  'REJECTED',
]);

const TERMINAL_STOP: ReadonlySet<L4dRowStatus> = new Set([
  'CALLING',
  'OUTCOME_UNKNOWN',
  'MODEL_MISMATCH',
  'MODEL_UNVERIFIED',
  'COST_UNKNOWN',
  'PROVIDER_INVALID',
  'EVALUATION_FAILED',
]);

export async function runL4dExperiment(options: L4dRunnerOptions): Promise<L4dRunResult> {
  const taskSetMode = options.taskSetMode ?? (options.taskset.status === 'MOCK_ONLY'
    ? 'mock'
    : options.taskset.adoptionEligible === false ? 'pilot' : 'formal');
  if (taskSetMode !== 'mock') {
    if (!options.formalGate) throw new Error('L4D_FORMAL_GATE_REQUIRED');
    const gateErrors = options.formalGate();
    if (gateErrors.length) throw new Error(`L4D_FORMAL_GATE_REJECTED:${gateErrors.join(',')}`);
    if (!options.sharedSpendLedger) throw new Error('L4D_SPEND_LEDGER_REQUIRED');
  }
  const errors = validateTaskSet(options.taskset, taskSetMode);
  if (errors.length) throw new Error(`L4D_TASKSET_INVALID:${errors.join(',')}`);
  const arms = options.arms ?? (options.taskset.status === 'MOCK_ONLY' ? ['A', 'B', 'C'] : L4D_FORMAL_ARMS);
  if (!arms.length) throw new Error('L4D_ARMS_EMPTY');
  if (new Set(arms).size !== arms.length) throw new Error('L4D_ARMS_DUPLICATE');
  if (options.models.length === 0) throw new Error('L4D_MODELS_EMPTY');
  if (new Set(options.models.map(model => model.id)).size !== options.models.length) throw new Error('L4D_MODELS_DUPLICATE');
  for (const model of options.models) {
    if (![model.price.inputCnyPerMTok, model.price.outputCnyPerMTok].every(value => Number.isFinite(value) && value >= 0)) {
      throw new Error('L4D_PRICE_INVALID');
    }
    if (model.price.cachedInputCnyPerMTok !== undefined
      && (!Number.isFinite(model.price.cachedInputCnyPerMTok) || model.price.cachedInputCnyPerMTok < 0)) {
      throw new Error('L4D_PRICE_INVALID');
    }
    if (!model.keyEnv.startsWith('NARRATIVE_KEY_')) throw new Error('L4D_KEY_ENV_INVALID');
    if (!model.provider?.trim()) throw new Error('L4D_PROVIDER_REQUIRED');
    if (model.budget.unlimited && model.budget.maxCny !== null) throw new Error('L4D_PROVIDER_BUDGET_INVALID');
    if (!model.budget.unlimited
      && (model.budget.maxCny === null || !Number.isFinite(model.budget.maxCny) || model.budget.maxCny < 0)) {
      throw new Error('L4D_PROVIDER_BUDGET_INVALID');
    }
    if (model.budget.maxCalls !== null && (!Number.isSafeInteger(model.budget.maxCalls) || model.budget.maxCalls < 0)) {
      throw new Error('L4D_PROVIDER_BUDGET_INVALID');
    }
  }
  if (![options.auditorPrice.inputCnyPerMTok, options.auditorPrice.outputCnyPerMTok].every(value => Number.isFinite(value) && value >= 0)) {
    throw new Error('L4D_PRICE_INVALID');
  }
  if (!/^[0-9a-f]{7,40}$/.test(options.codeCommit)) throw new Error('L4D_CODE_COMMIT_INVALID');
  if (!options.operator.trim()) throw new Error('L4D_OPERATOR_REQUIRED');
  const samples = options.samples ?? 1;
  if (!Number.isSafeInteger(samples) || samples < 1 || samples > 5) throw new Error('L4D_SAMPLES_INVALID');
  if (!Number.isSafeInteger(options.maxOutputTokens) || options.maxOutputTokens < 1 || options.maxOutputTokens > 16_000) throw new Error('L4D_OUTPUT_TOKENS_INVALID');
  if (!options.evaluationAuditorFactory && !options.evaluationReviewerFactory) throw new Error('L4D_EVALUATION_AUDITOR_REQUIRED');
  for (const arm of arms) {
    const config = buildArmConfig(arm);
    if (config.runtimeSemanticAuditor && !options.runtimeAuditorFactory && !options.runtimeReviewerFactory) {
      throw new Error(`L4D_RUNTIME_AUDITOR_REQUIRED:${arm}`);
    }
  }
  if (options.mode === 'long') return runLongExperiment(options, arms);

  const binding = buildBinding(options, arms, samples);
  const journal = await loadOrCreateJournal(options.journalPath, binding, options.now);
  const blindKey = await loadBlindKey(options.blindKeyPath);
  if (journal.status === 'COMPLETE_UNREVIEWED') return { journal, blindKey };
  if (journal.status === 'STOPPED') {
    // A resumed run must explicitly clear a terminal stop; otherwise an operator
    // could read a half-finished journal as complete.
    journal.status = 'RUNNING';
    delete journal.stop;
  }

  const ledger = createLedger(journal, options);
  const recorder = createCallRecorder({
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    price: options.models[0]!.price,
    maxCostCny: remainingCny(options.maxCostCny, journal.costs.generationCny),
    maxCalls: remainingCalls(options.maxGenerationCalls, journal.costs.generationCalls),
    ledger,
    ...(options.sharedSpendLedger ? { sharedSpendLedger: options.sharedSpendLedger } : {}),
    ...(options.now ? { now: options.now } : {}),
  });
  const runtimeAuditRecorder = createCallRecorder({
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    price: options.auditorPrice,
    maxCostCny: remainingCny(options.runtimeAuditBudgetCny, journal.costs.runtimeAuditCny),
    maxCalls: remainingCalls(options.maxRuntimeAuditCalls, journal.costs.runtimeAuditCalls),
    ledger,
    ...(options.sharedSpendLedger ? { sharedSpendLedger: options.sharedSpendLedger } : {}),
    ...(options.now ? { now: options.now } : {}),
  });
  const evaluationRecorder = createCallRecorder({
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    price: options.auditorPrice,
    maxCostCny: remainingCny(options.evaluationAuditBudgetCny, journal.costs.evaluationAuditCny),
    maxCalls: remainingCalls(options.maxEvaluationAuditCalls, journal.costs.evaluationAuditCalls),
    ledger,
    ...(options.sharedSpendLedger ? { sharedSpendLedger: options.sharedSpendLedger } : {}),
    ...(options.now ? { now: options.now } : {}),
  });

  const order = buildOrder(options, arms, samples);
  journal.order = order;
  journal.startedAt = journal.startedAt || nowIso(options.now);
  journal.updatedAt = nowIso(options.now);
  await persist(options.journalPath, journal);
  await persistBlindKey(options.blindKeyPath, blindKey);

  const stop = async (code: string, detail: string | null): Promise<never> => {
    journal.status = 'STOPPED';
    journal.stop = { code, detail, at: nowIso(options.now) };
    journal.updatedAt = nowIso(options.now);
    await persist(options.journalPath, journal);
    throw new Error(code);
  };

  for (const rowId of order) {
    const plan = planFor(rowId, options, arms, samples);
    const existing = journal.rows[rowId];
    if (existing && TERMINAL_SKIP.has(existing.status)) {
      if (!existing.evaluation) await evaluateAndPersist(existing, options, evaluationRecorder, journal, options.journalPath);
      continue;
    }
    if (existing && TERMINAL_STOP.has(existing.status)) {
      await stop(`L4D_ROW_${existing.status}`, `${rowId} cannot be replayed without an explicit operator decision`);
    }
    const row = existing ?? {
      rowId,
      taskId: plan.task.taskId,
      stratum: plan.task.stratum,
      modelId: plan.model.id,
      arm: plan.arm,
      sample: plan.sample,
      sceneIndex: plan.sceneIndex,
      branchId: plan.branchId,
      status: 'PENDING' as const,
    };
    journal.rows[rowId] = row;
    const blind = blindKey[rowId] ?? {
      blindId: randomBytes(12).toString('hex'),
      rowId,
      taskId: row.taskId,
      modelId: row.modelId,
      arm: row.arm,
      sample: row.sample,
      sceneIndex: row.sceneIndex,
      branchId: row.branchId,
    };
    blindKey[rowId] = blind;
    row.blindId = blind.blindId;
    row.status = 'CALLING';
    row.startedAt = nowIso(options.now);
    delete row.error;
    await persistBlindKey(options.blindKeyPath, blindKey);
    await persist(options.journalPath, journal);

    const callStart = recorder.calls.length;
    const runtimeStart = runtimeAuditRecorder.calls.length;
    try {
      const generated = await generateRow(plan, options, recorder, runtimeAuditRecorder);
      assertAuditCalls(runtimeAuditRecorder.calls.slice(runtimeStart));
      row.output = generated.output;
      row.attempts = generated.attempts;
      row.violations = generated.violations;
      row.metrics = generated.metrics;
      row.narrativeState = generated.state;
      row.baselineInput = generated.baselineInput;
      row.promptChars = generated.promptChars;
      row.promptSha256 = generated.promptSha256;
      row.outputChars = generated.output.prose.length;
      row.outputTokens = generated.outputTokens;
      row.servedModel = generated.servedModel;
      row.calls = recorder.calls.slice(callStart);
      row.runtimeCalls = runtimeAuditRecorder.calls.slice(runtimeStart);
      if (generated.memory) row.memory = generated.memory;
      if (generated.memorySnapshot) row.memorySnapshot = generated.memorySnapshot;
      row.status = generated.status;
      row.finishedAt = nowIso(options.now);
      journal.updatedAt = nowIso(options.now);
      recomputeCosts(journal);
      await persist(options.journalPath, journal);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'UNKNOWN';
      const last = recorder.last();
      if (last?.status === 'NOT_SENT') {
        const gateCode = last.error ?? 'L4D_BUDGET_STOP_BEFORE_CALL';
        const stopCode = gateCode.startsWith('L4D_PROVIDER_') ? gateCode : 'L4D_BUDGET_STOP_BEFORE_CALL';
        row.status = 'NOT_SENT';
        row.error = gateCode;
        row.calls = recorder.calls.slice(callStart);
        row.finishedAt = nowIso(options.now);
        await persist(options.journalPath, journal);
        await stop(stopCode, gateCode);
      }
      if (message === 'L4D_MODEL_MISMATCH' || message === 'L4D_MODEL_UNVERIFIED' || message === 'L4D_COST_UNKNOWN' || message === 'L4D_AUDIT_COST_UNKNOWN' || message === 'L4D_PROVIDER_INVALID') {
        row.status = message === 'L4D_MODEL_MISMATCH' ? 'MODEL_MISMATCH'
          : message === 'L4D_MODEL_UNVERIFIED' ? 'MODEL_UNVERIFIED'
            : (message === 'L4D_COST_UNKNOWN' || message === 'L4D_AUDIT_COST_UNKNOWN') ? 'COST_UNKNOWN' : 'PROVIDER_INVALID';
        row.error = message;
        row.calls = recorder.calls.slice(callStart);
        await persist(options.journalPath, journal);
        await stop(message, `${rowId}`);
      }
      if (message === 'PROVIDER_CREDENTIAL_MISSING') {
        row.status = 'NOT_SENT';
        row.error = message;
        row.calls = recorder.calls.slice(callStart);
        row.finishedAt = nowIso(options.now);
        await persist(options.journalPath, journal);
        await stop('L4D_PROVIDER_CREDENTIAL_MISSING', `${rowId}`);
      }
      row.status = 'OUTCOME_UNKNOWN';
      row.error = message;
      row.calls = recorder.calls.slice(callStart);
      row.finishedAt = nowIso(options.now);
      await persist(options.journalPath, journal);
      await stop('L4D_OUTCOME_UNKNOWN', `${rowId}: ${message}`);
    }

    try {
      await evaluateAndPersist(row, options, evaluationRecorder, journal, options.journalPath);
    } catch (error) {
      row.status = 'EVALUATION_FAILED';
      row.error = error instanceof Error ? error.message : 'EVALUATION_FAILED';
      journal.updatedAt = nowIso(options.now);
      recomputeCosts(journal);
      await persist(options.journalPath, journal);
      await stop('L4D_EVALUATION_FAILED', `${rowId}`);
    }
  }

  journal.status = 'COMPLETE_UNREVIEWED';
  journal.updatedAt = nowIso(options.now);
  recomputeCosts(journal);
  await persist(options.journalPath, journal);
  return { journal, blindKey };
}

async function runLongExperiment(options: L4dRunnerOptions, arms: readonly L4dArm[]): Promise<L4dRunResult> {
  const tracks = options.longTracks;
  if (!tracks?.length) throw new Error('L4D_LONG_TRACKS_MISSING');
  for (const track of tracks) {
    if (!/^[a-z0-9][a-z0-9-]{2,63}$/.test(track.trackId)) throw new Error('L4D_LONG_TRACK_ID_INVALID');
    if (!track.tasks.length) throw new Error('L4D_LONG_TRACK_EMPTY');
    for (const [index, task] of track.tasks.entries()) {
      if (task.taskId !== `${track.trackId}-s${index + 1}` && task.scene.sceneId !== `scene_long_${index + 1}`) {
        // The fixture uses scene_long_N; a real long track may use any id, but
        // the sequence must still be complete and ordered.
        if (index > 0 && task.scene.sceneId === track.tasks[index - 1]?.scene.sceneId) throw new Error('L4D_LONG_SCENE_DUPLICATE');
      }
    }
  }
  if (options.samples && options.samples !== 1) throw new Error('L4D_LONG_SAMPLE_UNSUPPORTED');

  const binding = buildBinding(options, arms, 1);
  const journal = await loadOrCreateJournal(options.journalPath, binding, options.now);
  const blindKey = await loadBlindKey(options.blindKeyPath);
  if (journal.status === 'COMPLETE_UNREVIEWED') return { journal, blindKey };
  if (journal.status === 'STOPPED') {
    journal.status = 'RUNNING';
    delete journal.stop;
  }
  const ledger = createLedger(journal, options);
  const recorder = createCallRecorder({
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    price: options.models[0]!.price,
    maxCostCny: remainingCny(options.maxCostCny, journal.costs.generationCny),
    maxCalls: remainingCalls(options.maxGenerationCalls, journal.costs.generationCalls),
    ledger,
    ...(options.sharedSpendLedger ? { sharedSpendLedger: options.sharedSpendLedger } : {}),
    ...(options.now ? { now: options.now } : {}),
  });
  const runtimeAuditRecorder = createCallRecorder({
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    price: options.auditorPrice,
    maxCostCny: remainingCny(options.runtimeAuditBudgetCny, journal.costs.runtimeAuditCny),
    maxCalls: remainingCalls(options.maxRuntimeAuditCalls, journal.costs.runtimeAuditCalls),
    ledger,
    ...(options.sharedSpendLedger ? { sharedSpendLedger: options.sharedSpendLedger } : {}),
    ...(options.now ? { now: options.now } : {}),
  });
  const evaluationRecorder = createCallRecorder({
    ...(options.fetchImpl ? { fetchImpl: options.fetchImpl } : {}),
    price: options.auditorPrice,
    maxCostCny: remainingCny(options.evaluationAuditBudgetCny, journal.costs.evaluationAuditCny),
    maxCalls: remainingCalls(options.maxEvaluationAuditCalls, journal.costs.evaluationAuditCalls),
    ledger,
    ...(options.sharedSpendLedger ? { sharedSpendLedger: options.sharedSpendLedger } : {}),
    ...(options.now ? { now: options.now } : {}),
  });

  const rand = lcg(options.seed ?? JSON.stringify(tracks));
  const trackOrder = [...tracks];
  shuffle(trackOrder, rand);
  const order: string[] = [];
  for (const track of trackOrder) {
    const perScene: string[] = [];
    for (let scene = 1; scene <= track.tasks.length; scene++) {
      const local: string[] = [];
      for (const model of options.models) {
        for (const arm of arms) local.push(`${track.trackId}|${model.id}|${arm}|${scene}|${track.branchId}`);
      }
      shuffle(local, rand);
      perScene.push(...local);
    }
    order.push(...perScene);
  }
  journal.order = order;
  journal.startedAt = journal.startedAt || nowIso(options.now);
  journal.updatedAt = nowIso(options.now);
  await persist(options.journalPath, journal);
  await persistBlindKey(options.blindKeyPath, blindKey);

  const memoryByKey = new Map<string, LiteraryMemory>();
  const priorByKey = new Map<string, { task: L4dTask; prose: string }[]>();
  for (const track of tracks) {
    for (const model of options.models) {
      for (const arm of arms) {
        const key = `${track.trackId}|${model.id}|${arm}|${track.branchId}`;
        const memory = new LiteraryMemory();
        if (track.checkpoint) memory.restore(track.checkpoint);
        memoryByKey.set(key, memory);
        priorByKey.set(key, []);
      }
    }
  }

  // A resumed long run must not restart its branch from an empty memory. The
  // journal carries a private snapshot after every accepted scene, and the
  // latest snapshot is restored before the next scene is generated. A path
  // also reconstructs its short settled-summary channel from prior prose.
  const latestSnapshotScene = new Map<string, number>();
  for (const row of Object.values(journal.rows)) {
    if (!TERMINAL_SKIP.has(row.status)) continue;
    const trackId = row.rowId.split('|')[0];
    const key = `${trackId}|${row.modelId}|${row.arm}|${row.branchId}`;
    const memory = memoryByKey.get(key);
    if (memory && row.memorySnapshot && (!latestSnapshotScene.has(key) || latestSnapshotScene.get(key)! < row.sceneIndex)) {
      memory.restore(row.memorySnapshot);
      latestSnapshotScene.set(key, row.sceneIndex);
    }
  }
  for (const row of Object.values(journal.rows)) {
    if (!TERMINAL_SKIP.has(row.status) || !row.output?.prose.trim()) continue;
    const trackId = row.rowId.split('|')[0];
    const track = tracks.find(entry => entry.trackId === trackId);
    if (!track) continue;
    const key = `${track.trackId}|${row.modelId}|${row.arm}|${row.branchId}`;
    const prior = priorByKey.get(key);
    const task = track.tasks[row.sceneIndex - 1];
    if (prior && task && row.taskId === task.taskId && !prior.some(entry => entry.task.taskId === task.taskId)) {
      prior.push({ task, prose: row.output.prose });
    }
  }
  for (const [key, prior] of priorByKey) {
    const track = tracks.find(entry => entry.trackId === key.split('|')[0]);
    if (!track) continue;
    prior.sort((a, b) => track.tasks.indexOf(a.task) - track.tasks.indexOf(b.task));
  }

  const stop = async (code: string, detail: string | null): Promise<never> => {
    journal.status = 'STOPPED';
    journal.stop = { code, detail, at: nowIso(options.now) };
    journal.updatedAt = nowIso(options.now);
    await persist(options.journalPath, journal);
    throw new Error(code);
  };

  for (const rowId of order) {
    const [trackId, modelId, armText, sceneText, branchId] = rowId.split('|');
    const track = tracks.find(entry => entry.trackId === trackId);
    const model = options.models.find(entry => entry.id === modelId);
    const arm = armText as L4dArm | undefined;
    const sceneIndex = Number(sceneText);
    if (!track || !model || !arm || !arms.includes(arm) || !Number.isSafeInteger(sceneIndex)) throw new Error(`L4D_LONG_PLAN_INVALID:${rowId}`);
    const task = track.tasks[sceneIndex - 1];
    if (!task) throw new Error(`L4D_LONG_SCENE_MISSING:${rowId}`);
    const key = `${track.trackId}|${model.id}|${arm}|${track.branchId}`;
    const memory = memoryByKey.get(key)!;
    const prior = priorByKey.get(key)!;
    const existing = journal.rows[rowId];
    if (existing && TERMINAL_SKIP.has(existing.status)) {
      if (!existing.evaluation) await evaluateAndPersist(existing, options, evaluationRecorder, journal, options.journalPath);
      continue;
    }
    if (existing && TERMINAL_STOP.has(existing.status)) await stop(`L4D_ROW_${existing.status}`, rowId);
    const row: L4dRow = existing ?? {
      rowId,
      taskId: task.taskId,
      stratum: task.stratum,
      modelId: model.id,
      arm,
      sample: 1,
      sceneIndex,
      branchId: branchId ?? track.branchId,
      status: 'PENDING',
    };
    journal.rows[rowId] = row;
    const blind = blindKey[rowId] ?? {
      blindId: randomBytes(12).toString('hex'),
      rowId,
      taskId: task.taskId,
      modelId: model.id,
      arm,
      sample: 1,
      sceneIndex,
      branchId: row.branchId,
    };
    blindKey[rowId] = blind;
    row.blindId = blind.blindId;
    row.status = 'CALLING';
    row.startedAt = nowIso(options.now);
    delete row.error;
    await persistBlindKey(options.blindKeyPath, blindKey);
    await persist(options.journalPath, journal);

    const callStart = recorder.calls.length;
    const runtimeStart = runtimeAuditRecorder.calls.length;
    try {
      const generated = await generateRow(
        { task, model, arm, sample: 1, sceneIndex, branchId: row.branchId },
        options,
        recorder,
        runtimeAuditRecorder,
        { memory, prior },
      );
      assertAuditCalls(runtimeAuditRecorder.calls.slice(runtimeStart));
      row.output = generated.output;
      row.attempts = generated.attempts;
      row.violations = generated.violations;
      row.metrics = generated.metrics;
      row.narrativeState = generated.state;
      row.baselineInput = generated.baselineInput;
      row.promptChars = generated.promptChars;
      row.promptSha256 = generated.promptSha256;
      row.outputChars = generated.output.prose.length;
      row.outputTokens = generated.outputTokens;
      row.servedModel = generated.servedModel;
      row.calls = recorder.calls.slice(callStart);
      row.runtimeCalls = runtimeAuditRecorder.calls.slice(runtimeStart);
      if (generated.memory) row.memory = generated.memory;
      if (generated.memorySnapshot) row.memorySnapshot = generated.memorySnapshot;
      row.status = generated.status;
      row.finishedAt = nowIso(options.now);
      if (!generated.state.actions.length) throw new Error('L4D_LONG_STATE_INVALID');
      if (!buildArmConfig(arm).useEngine) prior.push({ task, prose: generated.output.prose });
      journal.updatedAt = nowIso(options.now);
      recomputeCosts(journal);
      await persist(options.journalPath, journal);
    } catch (error) {
      const message = error instanceof Error ? error.message : 'UNKNOWN';
      const last = recorder.last();
      if (last?.status === 'NOT_SENT') {
        const gateCode = last.error ?? 'L4D_BUDGET_STOP_BEFORE_CALL';
        const stopCode = gateCode.startsWith('L4D_PROVIDER_') ? gateCode : 'L4D_BUDGET_STOP_BEFORE_CALL';
        row.status = 'NOT_SENT';
        row.error = gateCode;
        row.calls = recorder.calls.slice(callStart);
        row.finishedAt = nowIso(options.now);
        await persist(options.journalPath, journal);
        await stop(stopCode, gateCode);
      }
      if (message === 'L4D_MODEL_MISMATCH' || message === 'L4D_MODEL_UNVERIFIED' || message === 'L4D_COST_UNKNOWN' || message === 'L4D_AUDIT_COST_UNKNOWN' || message === 'L4D_PROVIDER_INVALID') {
        row.status = message === 'L4D_MODEL_MISMATCH' ? 'MODEL_MISMATCH'
          : message === 'L4D_MODEL_UNVERIFIED' ? 'MODEL_UNVERIFIED'
            : (message === 'L4D_COST_UNKNOWN' || message === 'L4D_AUDIT_COST_UNKNOWN') ? 'COST_UNKNOWN' : 'PROVIDER_INVALID';
        row.error = message;
        row.calls = recorder.calls.slice(callStart);
        await persist(options.journalPath, journal);
        await stop(message, rowId);
      }
      row.status = 'OUTCOME_UNKNOWN';
      row.error = message;
      row.calls = recorder.calls.slice(callStart);
      row.finishedAt = nowIso(options.now);
      await persist(options.journalPath, journal);
      await stop('L4D_OUTCOME_UNKNOWN', `${rowId}: ${message}`);
    }

    try {
      await evaluateAndPersist(row, options, evaluationRecorder, journal, options.journalPath);
    } catch (error) {
      row.status = 'EVALUATION_FAILED';
      row.error = error instanceof Error ? error.message : 'EVALUATION_FAILED';
      journal.updatedAt = nowIso(options.now);
      recomputeCosts(journal);
      await persist(options.journalPath, journal);
      await stop('L4D_EVALUATION_FAILED', rowId);
    }
  }

  journal.status = 'COMPLETE_UNREVIEWED';
  journal.updatedAt = nowIso(options.now);
  recomputeCosts(journal);
  await persist(options.journalPath, journal);
  return { journal, blindKey };
}

type Plan = {
  task: L4dTask;
  model: L4dModel;
  arm: L4dArm;
  sample: number;
  sceneIndex: number;
  branchId: string;
};

function planFor(rowId: string, options: L4dRunnerOptions, arms: readonly L4dArm[], samples: number): Plan {
  const [taskId, modelId, arm, sampleText, sceneText, branchId] = rowId.split('|');
  const task = options.taskset.tasks.find(row => row.taskId === taskId);
  const model = options.models.find(row => row.id === modelId);
  if (!task || !model || !arm || !arms.includes(arm as L4dArm)) throw new Error(`L4D_PLAN_INVALID:${rowId}`);
  return {
    task,
    model,
    arm: arm as L4dArm,
    sample: Number(sampleText ?? 1),
    sceneIndex: Number(sceneText ?? 0),
    branchId: branchId ?? 'root',
  };
}

function buildOrder(options: L4dRunnerOptions, arms: readonly L4dArm[], samples: number): string[] {
  const seed = options.seed ?? JSON.stringify(options.taskset);
  const rand = lcg(seed);
  const rows: string[] = [];
  for (const task of options.taskset.tasks) {
    const cells: string[] = [];
    for (const model of options.models) {
      for (const arm of arms) {
        for (let sample = 1; sample <= samples; sample++) {
          cells.push(`${task.taskId}|${model.id}|${arm}|${sample}|0|root`);
        }
      }
    }
    shuffle(cells, rand);
    rows.push(...cells);
  }
  return rows;
}

function buildBinding(options: L4dRunnerOptions, arms: readonly L4dArm[], samples: number): Record<string, unknown> {
  return {
    schemaVersion: 'jx-narrative-l4d-binding-v1',
    mode: options.mode,
    tasksetSchema: L4D_TASKSET_SCHEMA,
    tasksetSha256: sha256(JSON.stringify(options.taskset)),
    tasksetStatus: options.taskset.status,
    codeCommit: options.codeCommit,
    operator: options.operator,
    arms: [...arms],
    samples,
    models: options.models.map(model => ({
      id: model.id,
      provider: model.provider,
      budget: model.budget,
      protocol: model.protocol,
      baseUrl: model.baseUrl,
      model: model.model,
      modelVersion: model.modelVersion,
      temperature: model.temperature ?? null,
      topP: model.top_p ?? null,
      reasoning: model.reasoning ?? null,
      thinking: model.thinking ?? null,
      thinkingLevel: model.thinkingLevel ?? null,
      price: model.price,
    })),
    auditor: {
      model: options.auditorModel,
      provider: options.auditorProvider ?? null,
      price: options.auditorPrice,
    },
    maxOutputTokens: options.maxOutputTokens,
    maxPromptChars: options.maxPromptChars ?? 80_000,
    maxCostCny: options.maxCostCny,
    maxTotalCostCny: options.maxTotalCostCny ?? null,
    providerBudgets: options.providerBudgets ?? null,
    maxTotalCalls: options.maxTotalCalls ?? null,
    maxGenerationCalls: options.maxGenerationCalls ?? null,
    maxRuntimeAuditCalls: options.maxRuntimeAuditCalls ?? null,
    maxEvaluationAuditCalls: options.maxEvaluationAuditCalls ?? null,
    runtimeAuditBudgetCny: options.runtimeAuditBudgetCny,
    evaluationAuditBudgetCny: options.evaluationAuditBudgetCny,
    promptTemplateHash: promptTemplateHash(),
    longTracksSha256: options.mode === 'long' ? sha256(JSON.stringify(options.longTracks ?? [])) : null,
  };
}

function promptTemplateHash(): string {
  return sha256([
    'l4d-product-baseline-v1',
    'engine:buildLiteraryPrompt',
    'repair:v1',
    'semantic-auditor:v1',
  ].join('\n'));
}

async function loadOrCreateJournal(path: string, binding: Record<string, unknown>, now?: () => Date): Promise<L4dJournal> {
  try {
    const existing = JSON.parse(await readFile(path, 'utf8')) as L4dJournal;
    if (JSON.stringify(existing.binding) !== JSON.stringify(binding)) throw new Error('L4D_CONFIG_DRIFT');
    return existing;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return {
      schemaVersion: 'jx-narrative-l4d-journal-v1',
      status: 'RUNNING',
      binding,
      startedAt: nowIso(now),
      updatedAt: nowIso(now),
      rows: {},
      order: [],
      costs: {
        generationCny: 0,
        runtimeAuditCny: 0,
        evaluationAuditCny: 0,
        totalCny: 0,
        generationCalls: 0,
        runtimeAuditCalls: 0,
        evaluationAuditCalls: 0,
      },
    };
  }
}

async function loadBlindKey(path: string): Promise<L4dBlindKey> {
  try {
    return JSON.parse(await readFile(path, 'utf8')) as L4dBlindKey;
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    return {};
  }
}

async function persist(path: string, journal: L4dJournal): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(journal, null, 2) + '\n', 'utf8');
}

async function persistBlindKey(path: string, key: L4dBlindKey): Promise<void> {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, JSON.stringify(key, null, 2) + '\n', 'utf8');
}

type GeneratedRow = {
  output: { prose: string; trace: unknown | null; raw?: string | null };
  attempts: NonNullable<L4dRow['attempts']>;
  violations: NonNullable<L4dRow['violations']>;
  metrics: Record<string, unknown>;
  state: NarrativeState;
  baselineInput?: unknown;
  promptChars: number;
  promptSha256: string;
  outputTokens: number | null;
  servedModel: string | null;
  memory?: NonNullable<L4dRow['memory']>;
  memorySnapshot?: NonNullable<L4dRow['memorySnapshot']>;
  status: L4dRowStatus;
};

async function generateRow(
  plan: Plan,
  options: L4dRunnerOptions,
  recorder: CallRecorder,
  runtimeRecorder: CallRecorder,
  context?: { memory?: LiteraryMemory; prior?: readonly { task: L4dTask; prose: string }[] },
): Promise<GeneratedRow> {
  const config = buildArmConfig(plan.arm);
  const baselineCoverageResult = baselineCoverage(plan.task, options.maxOutputTokens);
  if (!baselineCoverageResult.ok) {
    throw new Error(`L4D_BASELINE_UNDERPOWERED:${baselineCoverageResult.missing.join('|')}`);
  }
  const state = projectNarrativeState(plan.task.world, plan.task.scene);
  if (!config.useEngine) {
    recorder.beginPhase('main-generation', plan.model.price, plan.model.provider);
    const baseline = providerAdapter(plan.model, options.env, recorder.fetch);
    const input = buildBaselineRoleInput(withPriorContext(plan.task, context?.prior ?? []), options.maxOutputTokens);
    const output = await baseline(input, new AbortController().signal);
    const call = requireCall(recorder, plan.model);
    return {
      output: { prose: output.text, trace: null, raw: output.text },
      attempts: [{ phase: 'initial', prose: output.text, trace: null, violations: [], outputTokens: output.outputTokens ?? null }],
      violations: [],
      metrics: {},
      state,
      baselineInput: input,
      promptChars: call.requestChars,
      promptSha256: call.requestSha256,
      outputTokens: output.outputTokens ?? call.usage.outputTokens ?? null,
      servedModel: call.servedModel,
      status: 'GENERATED_UNREVIEWED',
    };
  }

  const memory = context?.memory ?? new LiteraryMemory();
  const before = memory.size;
  const provider = createSceneProvider(plan.model, recorder, options.env, plan.model.price);
  const repairer = createRepairer(plan.model, recorder, options.env, options.maxPromptChars ?? 80_000, plan.model.price);
  const runtimeAuditor = config.runtimeSemanticAuditor && options.runtimeAuditorFactory
    ? options.runtimeAuditorFactory({ model: plan.model, arm: plan.arm, recorder: runtimeRecorder })
    : undefined;
  const runtimeReviewer = config.runtimeSemanticAuditor && options.runtimeReviewerFactory
    ? options.runtimeReviewerFactory({ model: plan.model, arm: plan.arm, recorder: runtimeRecorder })
    : undefined;
  const engine = new NarrativeEngine({
    provider,
    repairer,
    ...(runtimeReviewer
      ? { semanticReviewer: runtimeReviewer }
      : runtimeAuditor
        ? { semanticAuditor: wrapAuditor(runtimeAuditor, runtimeRecorder, options.auditorProvider) }
        : {}),
    memory,
    maxOutputTokens: options.maxOutputTokens,
    maxProviderCalls: 2,
    maxPromptChars: options.maxPromptChars ?? 80_000,
    requireTrace: true,
    strictPerson: false,
    strictSystemTokens: false,
    strictActionCues: config.strictActionCues,
    strictActionDirection: config.strictActionDirection,
    strictSemantic: config.strictSemantic,
    director: config.director,
    ...(config.memoryRecall ? { memoryRecall: config.memoryRecall } : {}),
    literaryAudit: config.literaryAudit,
  });
  const result = await engine.write({
    world: plan.task.world,
    scene: plan.task.scene,
  });
  const call = requireCall(recorder, plan.model);
  const status: L4dRowStatus = result.status === 'rejected'
    ? 'REJECTED'
    : result.status === 'repaired' ? 'REPAIRED_UNREVIEWED' : 'GENERATED_UNREVIEWED';
  const memoryAfter = result.status === 'rejected' ? memory.size : (engine.commit(result), memory.size);
  return {
    output: { prose: result.prose, trace: result.trace, raw: result.prose },
    attempts: result.attempts.map(attempt => ({
      phase: attempt.phase,
      prose: attempt.prose,
      trace: attempt.trace,
      violations: attempt.violations,
      outputTokens: attempt.outputTokens,
    })),
    violations: result.violations,
    metrics: (result.metrics ?? {}) as Record<string, unknown>,
    state,
    promptChars: result.prompt.length,
    promptSha256: sha256(result.prompt),
    outputTokens: result.outputTokens ?? call.usage.outputTokens ?? null,
    servedModel: call.servedModel,
    memory: {
      before,
      after: memoryAfter,
      recalled: result.metrics?.recalledSignals ?? 0,
      deferred: result.metrics?.deferredSignals ?? 0,
      mandatoryIds: result.metrics?.recallMandatoryIds ?? [],
      budgetExceeded: result.metrics?.recallBudgetExceeded ?? false,
    },
    ...(result.status === 'rejected' ? {} : { memorySnapshot: memory.snapshot() }),
    status,
  };
}

function withPriorContext(task: L4dTask, prior: readonly { task: L4dTask; prose: string }[]): L4dTask {
  if (prior.length === 0) return task;
  const observations = prior.slice(-6).map(row => ({
    summary: `第${row.task.scene.sceneId}场已结算：${row.prose.slice(0, 180)}`,
    accessibility: 1,
  }));
  return {
    ...task,
    productContext: {
      ...(task.productContext ?? {}),
      npcMemories: [
        ...(task.productContext?.npcMemories ?? []),
        { npcId: 'authorized_state', observations },
      ],
    },
  };
}

function findTask(options: L4dRunnerOptions, taskId: string): L4dTask | undefined {
  return options.taskset.tasks.find(task => task.taskId === taskId)
    ?? options.longTracks?.flatMap(track => track.tasks).find(task => task.taskId === taskId);
}

function createSceneProvider(model: L4dModel, recorder: CallRecorder, env: Record<string, string | undefined>, price: L4dPrice): SceneProvider {
  const transport = createProviderTransport(model, env, recorder.fetch);
  return async input => {
    recorder.beginPhase('main-generation', price, model.provider);
    return transport({ mode: 'legacy', prompt: input.prompt, maxOutputTokens: input.maxOutputTokens }, input.signal ?? new AbortController().signal);
  };
}

function createRepairer(
  model: L4dModel,
  recorder: CallRecorder,
  env: Record<string, string | undefined>,
  maxPromptChars: number,
  price: L4dPrice,
): RepairProvider {
  const transport = createProviderTransport(model, env, recorder.fetch);
  return async input => {
    const prompt = [
      input.prompt,
      '',
      '【上一稿正文】',
      input.prose,
      '',
      '【校验发现的问题】',
      input.violations.map(violation => `· ${violation.code}: ${violation.message}`).join('\n'),
      '',
      '请重写这一场，保留已结算事实、在场关系、玩家行动状态与资源数字；只修复问题，不要新增结算。',
      '仍然按 <prose> 与 <trace> 输出。',
    ].join('\n');
    if (prompt.length > maxPromptChars) throw new Error('L4D_REPAIR_PROMPT_TOO_LARGE');
    recorder.beginPhase('repair', price, model.provider);
    return transport({ mode: 'legacy', prompt, maxOutputTokens: input.maxOutputTokens }, input.signal ?? new AbortController().signal);
  };
}

function wrapAuditor(auditor: SemanticAuditor, recorder: CallRecorder, provider?: string): SemanticAuditor {
  return async input => {
    recorder.beginPhase('runtime-semantic-audit', undefined, provider);
    return auditor(input);
  };
}

function assertAuditCalls(calls: readonly L4dCallRecord[]): void {
  if (calls.some(call => call.status !== 'SENT_OK' || call.costCny === null)) {
    throw new Error('L4D_AUDIT_COST_UNKNOWN');
  }
}

function requireCall(recorder: CallRecorder, model: L4dModel): L4dCallRecord {
  const call = recorder.last();
  if (!call || call.status !== 'SENT_OK') {
    if (call?.status === 'NOT_SENT') throw new Error('L4D_BUDGET_STOP_BEFORE_CALL');
    throw new Error('L4D_PROVIDER_INVALID');
  }
  const verdict = modelVerdict(call.servedModel, model.model, model.modelVersion);
  if (verdict === 'unverifiable') throw new Error('L4D_MODEL_UNVERIFIED');
  if (verdict === 'mismatch') throw new Error('L4D_MODEL_MISMATCH');
  if (call.costCny === null) throw new Error('L4D_COST_UNKNOWN');
  return call;
}

async function evaluateAndPersist(
  row: L4dRow,
  options: L4dRunnerOptions,
  recorder: CallRecorder,
  journal: L4dJournal,
  journalPath: string,
): Promise<void> {
  if (row.evaluation) return;
  if (!row.output) throw new Error('L4D_EVALUATION_NO_OUTPUT');
  const task = findTask(options, row.taskId);
  if (!task) throw new Error('L4D_EVALUATION_TASK_MISSING');
  const state = projectNarrativeState(task.world, task.scene);
  const model = options.models.find(candidate => candidate.id === row.modelId)!;
  recorder.beginPhase('evaluation-audit', undefined, options.auditorProvider);
  const start = recorder.calls.length;
  let claims: readonly SemanticClaim[] = [];
  let r2Claims: readonly R2Claim[] | undefined;
  let r2Diagnostics: R2Diagnostics | undefined;
  let violations: readonly Violation[];
  if (options.evaluationReviewerFactory) {
    const reviewer = options.evaluationReviewerFactory({ model, recorder });
    const review = await reviewer({ state: projectForAuditor(state), prose: row.output.prose });
    claims = [];
    r2Claims = review.claims;
    r2Diagnostics = review.diagnostics;
    violations = review.violations;
  } else {
    const auditor = options.evaluationAuditorFactory!({ model, recorder });
    claims = await auditor({ state: projectForAuditor(state), prose: row.output.prose });
    violations = compareSemanticClaims(claims, {
      prose: row.output.prose,
      state,
      trace: authoritativeTrace(state),
      strict: true,
    });
  }
  const calls = recorder.calls.slice(start);
  if (calls.length === 0) throw new Error('L4D_EVALUATION_NO_CALL');
  if (calls.some(call => call.status !== 'SENT_OK' || call.costCny === null)) throw new Error('L4D_EVALUATION_COST_UNKNOWN');
  const cost = calls.reduce((sum, call) => sum + (call.costCny ?? 0), 0);
  row.evaluation = {
    auditorModel: options.auditorModel,
    claims,
    ...(r2Claims ? { r2Claims } : {}),
    ...(r2Diagnostics ? { r2Diagnostics } : {}),
    violations: violations.map(violation => ({
      code: violation.code,
      severity: violation.severity,
      message: violation.message,
      ...(violation.detail ? { detail: violation.detail } : {}),
    })),
    hardCodes: [...new Set(violations.filter(violation => violation.severity === 'hard').map(violation => violation.code))],
    calls,
    costCny: cost,
  };
  journal.updatedAt = nowIso(options.now);
  recomputeCosts(journal);
  await persist(journalPath, journal);
}

function recomputeCosts(journal: L4dJournal): void {
  const sum = (calls: readonly L4dCallRecord[]) => calls.reduce((total, call) => total + (call.costCny ?? 0), 0);
  let generationCny = 0;
  let runtimeAuditCny = 0;
  let evaluationAuditCny = 0;
  let generationCalls = 0;
  let runtimeAuditCalls = 0;
  let evaluationAuditCalls = 0;
  for (const row of Object.values(journal.rows)) {
    generationCny += sum(row.calls ?? []);
    runtimeAuditCny += sum(row.runtimeCalls ?? []);
    evaluationAuditCny += sum(row.evaluation?.calls ?? []);
    generationCalls += (row.calls ?? []).filter(call => call.status === 'SENT_OK').length;
    runtimeAuditCalls += (row.runtimeCalls ?? []).filter(call => call.status === 'SENT_OK').length;
    evaluationAuditCalls += (row.evaluation?.calls ?? []).filter(call => call.status === 'SENT_OK').length;
  }
  journal.costs = {
    generationCny,
    runtimeAuditCny,
    evaluationAuditCny,
    totalCny: generationCny + runtimeAuditCny + evaluationAuditCny,
    generationCalls,
    runtimeAuditCalls,
    evaluationAuditCalls,
  };
}

function remainingCny(max: number | null, used: number): number | null {
  return max === null ? null : Math.max(0, max - used);
}

function remainingCalls(max: number | null | undefined, used: number): number | null {
  if (max === undefined || max === null) return null;
  return Math.max(0, max - used);
}

function createLedger(journal: L4dJournal, options: L4dRunnerOptions): L4dBudgetLedger {
  const costs = journal.costs;
  const sentCalls = costs.generationCalls + costs.runtimeAuditCalls + costs.evaluationAuditCalls;
  const usage = providerUsageFromJournal(journal, options);
  const providers: Record<string, L4dProviderBudget> = {};
  for (const [provider, limit] of Object.entries(options.providerBudgets ?? {})) {
    providers[provider] = {
      ...limit,
      spentCny: usage[provider]?.costCny ?? 0,
      sentCalls: usage[provider]?.calls ?? 0,
    };
  }
  return {
    spentCny: costs.totalCny,
    sentCalls,
    maxTotalCny: options.maxTotalCostCny ?? null,
    maxCalls: options.maxTotalCalls ?? null,
    providers,
  };
}

function providerUsageFromJournal(
  journal: L4dJournal,
  options: L4dRunnerOptions,
): Record<string, { costCny: number; calls: number }> {
  const usage: Record<string, { costCny: number; calls: number }> = {};
  const add = (provider: string | null | undefined, calls: readonly L4dCallRecord[] | undefined) => {
    if (!provider || !calls) return;
    const bucket = usage[provider] ?? { costCny: 0, calls: 0 };
    for (const call of calls) {
      if (call.status === 'NOT_SENT') continue;
      bucket.calls += 1;
      bucket.costCny += call.costCny ?? 0;
    }
    usage[provider] = bucket;
  };
  for (const row of Object.values(journal.rows)) {
    const model = options.models.find(entry => entry.id === row.modelId);
    for (const call of row.calls ?? []) add(call.provider ?? model?.provider, [call]);
    for (const call of row.runtimeCalls ?? []) add(call.provider ?? options.auditorProvider, [call]);
    for (const call of row.evaluation?.calls ?? []) add(call.provider ?? options.auditorProvider, [call]);
  }
  return usage;
}

function lcg(seed: string): () => number {
  let state = Number.parseInt(sha256(seed).slice(0, 8), 16) >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state;
  };
}

function shuffle<T>(items: T[], rand: () => number): void {
  for (let i = items.length - 1; i > 0; i--) {
    const j = rand() % (i + 1);
    [items[i], items[j]] = [items[j]!, items[i]!];
  }
}

function nowIso(now?: () => Date): string {
  return (now?.() ?? new Date()).toISOString();
}
