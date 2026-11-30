/**
 * Formal-run gate. It is deliberately pure: CLI code gathers actual hashes and
 * git state, then this module decides whether the first network request may be
 * sent. A document saying "frozen" is not accepted.
 */
import type { L4dModel } from './l4d-runner.js';
import type { L4dPrice } from './l4d-recording.js';

export const L4D_FORMAL_RUNNER_SOURCES = [
  'apps/api/src/narrative-engine/prompt.ts',
  'apps/api/src/narrative-engine/semantic.ts',
  'apps/api/src/narrative-engine/engine.ts',
  'apps/api/src/narrative-engine/experiment/l4d-contract.ts',
  'apps/api/src/narrative-engine/experiment/l4d-recording.ts',
  'apps/api/src/narrative-engine/experiment/l4d-runner.ts',
  'apps/api/src/narrative-engine/experiment/l4d-freeze.ts',
  'apps/api/src/narrative-engine/experiment/l4d-gate.ts',
  'apps/api/src/narrative-engine/experiment/l4d-semantic-auditor.ts',
] as const;

export type L4dFormalMode = 'PILOT' | 'MAIN' | 'LONG_TRACKS';
export type L4dFormalKind = 'RESERVE_3' | 'FORMAL_24' | 'LONG_TRACKS';

export type L4dFreezeModel = {
  slot: 'M1' | 'M2';
  id: string;
  family: string;
  protocol: string;
  baseUrl: string;
  keyEnv: string;
  model: string;
  modelVersion: string;
  servedModel: string;
  temperature: number | null;
  topP: number | null;
  price: L4dPrice;
};

export type L4dFreezeAuditor = {
  model: string;
  modelVersion: string;
  family: string;
  protocol: string;
  baseUrl: string;
  keyEnv: string;
  maxOutputTokens: number;
  price: L4dPrice;
  independentBilling: true;
  separateCredential: true;
};

export type L4dFormalFreeze = {
  schemaVersion: 'jx-narrative-l4d-freeze-v2';
  status: 'FROZEN_BEFORE_LIVE';
  freezeId: string;
  frozenAt: string;
  operator: string;
  approvedBy: string;
  approvedAt: string;
  runMode: L4dFormalMode;
  experimentKind: L4dFormalKind;
  tasksetId: string;
  tasksetFileSha256: string;
  tasksetCanonicalSha256: string;
  tasksetManifestSha256: string;
  tasksetTaskCount: number;
  tasksetDisclosure: 'PRIVATE';
  adoptionEligible: boolean;
  code: {
    commit: string;
    branch: string;
    worktreeCleanRequired: true;
    promptTemplatePath: string;
    promptTemplateSha256: string;
    runnerSourcePaths: readonly string[];
    runnerSourceSha256: string;
  };
  preregistration: { path: string; sha256: string; version: string };
  models: readonly L4dFreezeModel[];
  auditor: L4dFreezeAuditor;
  arms: readonly string[];
  samples: number;
  seed: number;
  maxOutputTokens: number;
  maxPromptChars: number;
  budget: {
    currency: 'CNY';
    totalCny: number;
    generationCny: number;
    runtimeAuditCny: number;
    evaluationAuditCny: number;
    maxCalls: { total: number; generation: number; runtimeAudit: number; evaluationAudit: number };
  };
  plan: { mainGenerations: number; maxRepairs: number; runtimeAuditCallsEstimate: number; evaluationAuditCalls: number };
  auditorValidation: {
    vdevSha256: string;
    vdevCases: 12;
    vfinalSha256: string;
    vfinalCases: 12;
    vfinalSealed: true;
    access: 'DEV_THEN_SEALED_FINAL';
  };
  note: string;
};

export type L4dFormalActual = {
  runMode: L4dFormalMode;
  experimentKind: L4dFormalKind;
  codeCommit: string;
  branch: string;
  worktreeClean: boolean;
  tasksetFileSha256: string;
  tasksetCanonicalSha256: string;
  tasksetManifestSha256: string;
  tasksetTaskCount: number;
  preregistrationSha256: string;
  promptTemplateSha256: string;
  runnerSourceSha256: string;
  models: readonly L4dFreezeModel[];
  auditor: L4dFreezeAuditor;
  arms: readonly string[];
  samples: number;
  seed: number;
  maxOutputTokens: number;
  maxPromptChars: number;
  budget: L4dFormalFreeze['budget'];
  vdevSha256: string;
  vfinalSha256: string;
};

const HEX64 = /^[0-9a-f]{64}$/;
const HEX40 = /^[0-9a-f]{40}$/;

function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') {
    return `{${Object.keys(value as Record<string, unknown>).sort().map(key => `${JSON.stringify(key)}:${canonical((value as Record<string, unknown>)[key])}`).join(',')}}`;
  }
  return JSON.stringify(value);
}

function sameJson(a: unknown, b: unknown): boolean {
  return canonical(a) === canonical(b);
}

function freezeModelFromModel(model: L4dModel, slot: 'M1' | 'M2', family: string, servedModel: string): L4dFreezeModel {
  return {
    slot,
    id: model.id,
    family,
    protocol: model.protocol,
    baseUrl: model.baseUrl,
    keyEnv: model.keyEnv,
    model: model.model,
    modelVersion: model.modelVersion,
    servedModel,
    temperature: model.temperature ?? null,
    topP: model.top_p ?? null,
    price: { ...model.price },
  };
}

export function actualModelRow(input: {
  model: L4dModel;
  slot: 'M1' | 'M2';
  family: string;
  servedModel: string;
}): L4dFreezeModel {
  return freezeModelFromModel(input.model, input.slot, input.family, input.servedModel);
}

export function verifyFormalFreeze(freeze: L4dFormalFreeze, actual: L4dFormalActual): string[] {
  const errors: string[] = [];
  if (freeze.schemaVersion !== 'jx-narrative-l4d-freeze-v2') errors.push('FREEZE_SCHEMA');
  if (freeze.status !== 'FROZEN_BEFORE_LIVE') errors.push('FREEZE_STATUS');
  if (!freeze.freezeId.trim()) errors.push('FREEZE_ID');
  if (!freeze.approvedBy.trim()) errors.push('APPROVER_REQUIRED');
  if (!freeze.approvedAt.trim()) errors.push('APPROVAL_TIME_REQUIRED');
  if (freeze.approvedBy === freeze.operator) errors.push('APPROVER_MUST_BE_INDEPENDENT');
  if (freeze.runMode !== actual.runMode) errors.push('RUN_MODE');
  if (freeze.experimentKind !== actual.experimentKind) errors.push('EXPERIMENT_KIND');
  if (freeze.tasksetDisclosure !== 'PRIVATE') errors.push('TASKSET_NOT_PRIVATE');
  if (!HEX64.test(freeze.tasksetFileSha256) || freeze.tasksetFileSha256 !== actual.tasksetFileSha256) errors.push('TASKSET_FILE_SHA');
  if (!HEX64.test(freeze.tasksetCanonicalSha256) || freeze.tasksetCanonicalSha256 !== actual.tasksetCanonicalSha256) errors.push('TASKSET_CANONICAL_SHA');
  if (!HEX64.test(freeze.tasksetManifestSha256) || freeze.tasksetManifestSha256 !== actual.tasksetManifestSha256) errors.push('TASKSET_MANIFEST_SHA');
  if (freeze.tasksetTaskCount !== actual.tasksetTaskCount) errors.push('TASKSET_TASK_COUNT');
  if (freeze.experimentKind === 'FORMAL_24' && actual.tasksetTaskCount !== 24) errors.push('FORMAL_TASK_COUNT');
  if (freeze.experimentKind === 'RESERVE_3' && actual.tasksetTaskCount !== 3) errors.push('PILOT_TASK_COUNT');
  if (freeze.experimentKind === 'FORMAL_24' && freeze.adoptionEligible !== true) errors.push('FORMAL_NOT_ADOPTION_ELIGIBLE');
  if (freeze.experimentKind === 'RESERVE_3' && freeze.adoptionEligible !== false) errors.push('PILOT_ADOPTION_FLAG');
  if (!HEX40.test(freeze.code.commit) || freeze.code.commit !== actual.codeCommit) errors.push('CODE_COMMIT');
  if (freeze.code.branch !== actual.branch) errors.push('CODE_BRANCH');
  if (freeze.code.worktreeCleanRequired !== true || actual.worktreeClean !== true) errors.push('WORKTREE_NOT_CLEAN');
  if (freeze.code.promptTemplatePath !== 'apps/api/src/narrative-engine/prompt.ts') errors.push('PROMPT_PATH');
  if (freeze.code.promptTemplateSha256 !== actual.promptTemplateSha256) errors.push('PROMPT_SHA');
  if (!sameJson(freeze.code.runnerSourcePaths, L4D_FORMAL_RUNNER_SOURCES)) errors.push('RUNNER_SOURCE_LIST');
  if (!HEX64.test(freeze.code.runnerSourceSha256) || freeze.code.runnerSourceSha256 !== actual.runnerSourceSha256) errors.push('RUNNER_SOURCE_SHA');
  if (freeze.preregistration.path !== 'docs/research/jx-narrative-l4d/L4D-PREREGISTRATION.md') errors.push('PREREG_PATH');
  if (freeze.preregistration.sha256 !== actual.preregistrationSha256) errors.push('PREREG_SHA');
  if (!freeze.preregistration.version.trim()) errors.push('PREREG_VERSION');
  if (freeze.models.length !== 2) errors.push('MODEL_COUNT');
  if (!sameJson(freeze.models, actual.models)) errors.push('MODEL_CONFIG');
  const families = new Set(freeze.models.map(model => model.family));
  if (families.size !== freeze.models.length) errors.push('MODEL_FAMILIES_NOT_DISTINCT');
  if (!freeze.auditor.family.trim() || families.has(freeze.auditor.family)) errors.push('AUDITOR_NOT_INDEPENDENT_FAMILY');
  if (freeze.auditor.independentBilling !== true || freeze.auditor.separateCredential !== true) errors.push('AUDITOR_BILLING_SEPARATION');
  if (!sameJson(freeze.auditor, actual.auditor)) errors.push('AUDITOR_CONFIG');
  if (!sameJson(freeze.arms, actual.arms)) errors.push('ARMS');
  if (new Set(freeze.arms).size !== freeze.arms.length) errors.push('ARMS_DUPLICATE');
  if (freeze.samples !== actual.samples) errors.push('SAMPLES');
  if (!Number.isSafeInteger(freeze.seed) || freeze.seed < 0 || freeze.seed !== actual.seed) errors.push('SEED');
  if (freeze.maxOutputTokens !== actual.maxOutputTokens) errors.push('MAX_OUTPUT_TOKENS');
  if (freeze.maxPromptChars !== actual.maxPromptChars) errors.push('MAX_PROMPT_CHARS');
  if (!sameJson(freeze.budget, actual.budget)) errors.push('BUDGET');
  if (!(freeze.budget.totalCny > 0)) errors.push('TOTAL_BUDGET_REQUIRED');
  for (const key of ['generationCny', 'runtimeAuditCny', 'evaluationAuditCny'] as const) {
    if (!(freeze.budget[key] >= 0) || freeze.budget[key] > freeze.budget.totalCny) errors.push(`PHASE_BUDGET:${key}`);
  }
  if (!Number.isSafeInteger(freeze.budget.maxCalls.total) || freeze.budget.maxCalls.total < 1) errors.push('MAX_CALLS_TOTAL');
  const plannedCalls = freeze.plan.mainGenerations + freeze.plan.maxRepairs + freeze.plan.runtimeAuditCallsEstimate + freeze.plan.evaluationAuditCalls;
  if (freeze.experimentKind !== 'LONG_TRACKS'
    && freeze.plan.mainGenerations !== actual.tasksetTaskCount * freeze.models.length * freeze.arms.length * freeze.samples) errors.push('PLAN_GENERATIONS');
  if (freeze.experimentKind === 'LONG_TRACKS' && freeze.plan.mainGenerations < 1) errors.push('LONG_PLAN_GENERATIONS');
  if (freeze.plan.maxRepairs > freeze.plan.mainGenerations) errors.push('PLAN_REPAIRS');
  if (freeze.budget.maxCalls.total < plannedCalls) errors.push('MAX_CALLS_BELOW_PLAN');
  if (freeze.auditorValidation.vdevCases !== 12 || !HEX64.test(freeze.auditorValidation.vdevSha256) || freeze.auditorValidation.vdevSha256 !== actual.vdevSha256) errors.push('VDEV');
  if (freeze.auditorValidation.vfinalCases !== 12 || !HEX64.test(freeze.auditorValidation.vfinalSha256) || freeze.auditorValidation.vfinalSha256 !== actual.vfinalSha256) errors.push('VFINAL');
  if (freeze.auditorValidation.vfinalSealed !== true) errors.push('VFINAL_NOT_SEALED');
  if (freeze.auditorValidation.access !== 'DEV_THEN_SEALED_FINAL') errors.push('AUDITOR_ACCESS_MODE');
  if (freeze.auditorValidation.vdevSha256 === freeze.auditorValidation.vfinalSha256) errors.push('VDEV_VFINAL_SAME');
  return errors;
}
