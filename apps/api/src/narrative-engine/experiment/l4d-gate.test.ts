import { describe, expect, it, vi } from 'vitest';
import { runL4dExperiment } from './l4d-runner.js';
import { L4D_FORMAL_RUNNER_SOURCES, verifyFormalFreeze, type L4dFormalActual, type L4dFormalFreeze, type L4dFreezeModel } from './l4d-gate.js';
import { MOCK_AUDITOR_CONFIG, MOCK_MODELS, MOCK_PRICE, buildMockTaskSet, mockFetch } from './l4d-mock.js';
import { mkdtemp } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const H = (char: string) => char.repeat(64);
const price = { inputCnyPerMTok: 1, outputCnyPerMTok: 2, sourceUrl: 'https://example.invalid/pricing', verifiedOn: '2026-11-30' };
const providerBudget = (maxCny: number | null, unlimited: boolean) => ({ maxCny, maxCalls: null, unlimited });

function model(slot: 'M1' | 'M2', id: string, family: string): L4dFreezeModel {
  return {
    slot, id, family, provider: slot === 'M1' ? 'openai' : 'deepseek',
    budget: slot === 'M1' ? providerBudget(5, false) : providerBudget(null, true),
    protocol: 'openai-chat', baseUrl: 'https://example.invalid/v1', keyEnv: `NARRATIVE_KEY_TEST_${slot}`,
    model: id, modelVersion: `${id}-20261130`, servedModel: `${id}-20261130`, temperature: 0.7, topP: 0.9, price,
  };
}

function fixture(): { freeze: L4dFormalFreeze; actual: L4dFormalActual } {
  const models = [model('M1', 'strong-model', 'family-a'), model('M2', 'cheap-model', 'family-b')];
  const auditor = {
    model: 'auditor-model', modelVersion: 'auditor-model-20261130', family: 'family-c', provider: 'google',
    budget: providerBudget(5, false), protocol: 'gemini-content',
    baseUrl: 'https://example.invalid/v1beta', keyEnv: 'NARRATIVE_KEY_TEST_AUD', maxOutputTokens: 800,
    temperature: 0, topP: null,
    price,
    independentBilling: true as const, separateCredential: true as const,
  };
  const budget = {
    currency: 'CNY' as const, totalCny: null, totalUnlimited: true, generationCny: null, runtimeAuditCny: 2, evaluationAuditCny: 3,
    providers: { openai: providerBudget(5, false), deepseek: providerBudget(null, true), google: providerBudget(5, false) },
    maxCalls: { total: 100, generation: 36, runtimeAudit: 24, evaluationAudit: 36 },
  };
  const freeze: L4dFormalFreeze = {
    schemaVersion: 'jx-narrative-l4d-freeze-v3', status: 'FROZEN_BEFORE_LIVE', freezeId: 'fixture-freeze',
    frozenAt: '2026-11-30T00:00:00.000Z', operator: 'operator', approvedBy: 'approver', approvedAt: '2026-11-30T00:00:00.000Z',
    runMode: 'PILOT', experimentKind: 'RESERVE_3', tasksetId: 'fixture', tasksetFileSha256: H('1'),
    tasksetCanonicalSha256: H('2'), tasksetManifestSha256: H('3'), tasksetTaskCount: 3,
    tasksetDisclosure: 'PRIVATE', adoptionEligible: false,
    code: {
      commit: 'a'.repeat(40), branch: 'narrative/jx-narrative-l4d', worktreeCleanRequired: true,
      promptTemplatePath: 'apps/api/src/narrative-engine/prompt.ts', promptTemplateSha256: H('4'),
      runnerSourcePaths: L4D_FORMAL_RUNNER_SOURCES, runnerSourceSha256: H('5'),
    },
    preregistration: { path: 'docs/research/jx-narrative-l4d/L4D-PREREGISTRATION.md', sha256: H('6'), version: 'L4D-PREREG-v3' },
    models, auditor, arms: ['A', 'B', 'C'], samples: 1, seed: 20261130, maxOutputTokens: 1800, maxPromptChars: 80000,
    budget,
    plan: { mainGenerations: 18, maxRepairs: 18, runtimeAuditCallsEstimate: 12, evaluationAuditCalls: 18 },
    auditorValidation: { vdevSha256: H('7'), vdevCases: 12, vfinalSha256: H('8'), vfinalCases: 12, vfinalSealed: true, access: 'DEV_THEN_SEALED_FINAL' },
    note: 'fixture',
  };
  const actual: L4dFormalActual = {
    runMode: freeze.runMode, experimentKind: freeze.experimentKind, codeCommit: freeze.code.commit, branch: freeze.code.branch,
    worktreeClean: true, tasksetFileSha256: freeze.tasksetFileSha256, tasksetCanonicalSha256: freeze.tasksetCanonicalSha256,
    tasksetManifestSha256: freeze.tasksetManifestSha256, tasksetTaskCount: freeze.tasksetTaskCount,
    preregistrationSha256: freeze.preregistration.sha256, promptTemplateSha256: freeze.code.promptTemplateSha256,
    runnerSourceSha256: freeze.code.runnerSourceSha256, models, auditor, arms: freeze.arms, samples: freeze.samples, seed: freeze.seed,
    maxOutputTokens: freeze.maxOutputTokens, maxPromptChars: freeze.maxPromptChars, budget,
    vdevSha256: freeze.auditorValidation.vdevSha256, vfinalSha256: freeze.auditorValidation.vfinalSha256,
  };
  return { freeze, actual };
}

describe('L4d formal freeze gate', () => {
  it('accepts the complete fixture', () => {
    const { freeze, actual } = fixture();
    expect(verifyFormalFreeze(freeze, actual)).toEqual([]);
  });

  it.each([
    ['code drift', (f: L4dFormalFreeze, a: L4dFormalActual) => { a.codeCommit = 'b'.repeat(40); }, 'CODE_COMMIT'],
    ['branch drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.branch = 'main'; }, 'CODE_BRANCH'],
    ['run mode drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.runMode = 'MAIN'; }, 'RUN_MODE'],
    ['dirty worktree', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.worktreeClean = false; }, 'WORKTREE_NOT_CLEAN'],
    ['taskset drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.tasksetFileSha256 = H('9'); }, 'TASKSET_FILE_SHA'],
    ['taskset manifest drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.tasksetManifestSha256 = H('9'); }, 'TASKSET_MANIFEST_SHA'],
    ['prereg drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.preregistrationSha256 = H('9'); }, 'PREREG_SHA'],
    ['prompt drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.promptTemplateSha256 = H('9'); }, 'PROMPT_SHA'],
    ['runner drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.runnerSourceSha256 = H('9'); }, 'RUNNER_SOURCE_SHA'],
    ['model drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.models = [a.models[0]!, { ...a.models[1]!, temperature: 0.1 }]; }, 'MODEL_CONFIG'],
    ['auditor sampling drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.auditor = { ...a.auditor, temperature: 0.2 }; }, 'AUDITOR_CONFIG'],
    ['budget drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.budget = { ...a.budget, totalCny: 11 }; }, 'BUDGET'],
    ['seed drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.seed = 1; }, 'SEED'],
    ['arm drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.arms = ['A', 'B']; }, 'ARMS'],
    ['V-final drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.vfinalSha256 = H('9'); }, 'VFINAL'],
    ['V-dev drift', (_f: L4dFormalFreeze, a: L4dFormalActual) => { a.vdevSha256 = H('9'); }, 'VDEV'],
    ['plan drift', (f: L4dFormalFreeze) => { f.plan.mainGenerations = 17; }, 'PLAN_GENERATIONS'],
    ['same approver', (f: L4dFormalFreeze) => { f.approvedBy = f.operator; }, 'APPROVER_MUST_BE_INDEPENDENT'],
    ['M2 not unlimited', (f: L4dFormalFreeze) => { f.models[1] = { ...f.models[1]!, budget: providerBudget(5, false) }; }, 'M2_BUDGET_INVALID'],
    ['M1 cap over five', (f: L4dFormalFreeze) => { f.models[0] = { ...f.models[0]!, budget: providerBudget(6, false) }; }, 'M1_BUDGET_INVALID'],
    ['auditor cap over five', (f: L4dFormalFreeze) => { f.auditor = { ...f.auditor, budget: providerBudget(6, false) }; }, 'AUDITOR_BUDGET_INVALID'],
    ['auditor phase sum over cap', (f: L4dFormalFreeze, a: L4dFormalActual) => { const b = { ...f.budget, runtimeAuditCny: 3, evaluationAuditCny: 3 }; f.budget = b; a.budget = b; }, 'PROVIDER_BUDGET_PHASE_SUM'],
    ['provider budget count', (f: L4dFormalFreeze) => { f.budget.providers = { openai: providerBudget(5, false), deepseek: providerBudget(null, true) }; }, 'PROVIDER_BUDGET_COUNT'],
  ])('rejects %s', (_name, mutate, code) => {
    const { freeze, actual } = fixture();
    mutate(freeze, actual);
    expect(verifyFormalFreeze(freeze, actual)).toContain(code);
  });

  it('rejects an auditor from the same family as a generator', () => {
    const { freeze, actual } = fixture();
    const same = { ...freeze.auditor, family: freeze.models[0]!.family };
    freeze.auditor = same;
    actual.auditor = same;
    expect(verifyFormalFreeze(freeze, actual)).toContain('AUDITOR_NOT_INDEPENDENT_FAMILY');
  });

  it('rejects before the first network request when the gate fails', async () => {
    const dir = await mkdtemp(join(tmpdir(), 'l4d-gate-'));
    const fetchSpy = vi.fn(mockFetch);
    await expect(runL4dExperiment({
      mode: 'main', taskSetMode: 'formal', taskset: buildMockTaskSet(), models: MOCK_MODELS, arms: ['A'], samples: 1,
      env: { NARRATIVE_KEY_L4D_MOCK: 'mock', NARRATIVE_KEY_L4D_AUDITOR: 'mock' },
      journalPath: join(dir, 'journal.json'), blindKeyPath: join(dir, 'blind.json'),
      maxOutputTokens: 900, maxCostCny: 0, runtimeAuditBudgetCny: 0, evaluationAuditBudgetCny: 0,
      codeCommit: 'a'.repeat(40), operator: 'operator', auditorModel: MOCK_AUDITOR_CONFIG.modelVersion,
      auditorPrice: MOCK_PRICE, fetchImpl: fetchSpy,
      formalGate: () => ['SYNTHETIC_GATE_FAILURE'],
    })).rejects.toThrow('L4D_FORMAL_GATE_REJECTED:SYNTHETIC_GATE_FAILURE');
    expect(fetchSpy).not.toHaveBeenCalled();
  });
});
