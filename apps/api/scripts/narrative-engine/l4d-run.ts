/**
 * L4d experiment CLI.
 *
 * Mock mode is zero-cost. Formal/pilot/long mode requires a frozen v4 manifest,
 * an externally pinned freeze SHA, a manifest, V-dev/V-final hashes, explicit
 * budgets and a clean worktree. The gate runs before any provider transport.
 */
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { sha256, type L4dTaskSet } from '../../src/narrative-engine/experiment/l4d-contract.js';
import { runL4dExperiment, type L4dLongTrack, type L4dModel } from '../../src/narrative-engine/experiment/l4d-runner.js';
import { createModelSemanticAuditor, type L4dAuditorConfig } from '../../src/narrative-engine/experiment/l4d-semantic-auditor.js';
import { auditorBindingFor } from '../../src/narrative-engine/experiment/l4d-auditor-contract.js';
import { MOCK_AUDITOR_CONFIG, MOCK_MODELS, MOCK_PRICE, buildMockLongTrack, buildMockTaskSet, mockFetch } from '../../src/narrative-engine/experiment/l4d-mock.js';
import type { L4dPrice } from '../../src/narrative-engine/experiment/l4d-recording.js';
import { assertOutsideRepo } from '../../src/narrative-engine/experiment/l4d-packet.js';
import { openSpendLedger, type L4dSpendCaps } from '../../src/narrative-engine/experiment/l4d-spend-ledger.js';
import {
  L4D_FORMAL_RUNNER_SOURCES,
  actualModelRow,
  verifyFormalFreeze,
  type L4dFormalActual,
  type L4dFormalFreeze,
  type L4dFormalKind,
  type L4dFormalMode,
  type L4dFreezeAuditor,
  type L4dFreezeModel,
  type L4dFreezeProviderBudget,
} from '../../src/narrative-engine/experiment/l4d-gate.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const flag = (name: string) => argv.includes(`--${name}`);
const mock = flag('mock');
const modeArg = value('mode') ?? 'main';
if (!['main', 'pilot', 'long'].includes(modeArg)) throw new Error('L4D_MODE_INVALID');
const runnerMode = modeArg === 'long' ? 'long' : 'main';
const formalMode: L4dFormalMode = mock ? 'PILOT' : modeArg === 'pilot' ? 'PILOT' : modeArg === 'long' ? 'LONG_TRACKS' : 'MAIN';
const experimentKind: L4dFormalKind = mock ? 'RESERVE_3' : modeArg === 'pilot' ? 'RESERVE_3' : modeArg === 'long' ? 'LONG_TRACKS' : 'FORMAL_24';

if (mock) {
  await runMock();
} else {
  await runFormal();
}

async function runMock(): Promise<void> {
  const taskset = buildMockTaskSet();
  const outDir = resolve(repoRoot, value('out') ?? 'docs/research/jx-narrative-l4d/evidence/cli');
  await mkdir(outDir, { recursive: true });
  const result = await runL4dExperiment({
    mode: runnerMode,
    taskSetMode: 'mock',
    taskset,
    models: MOCK_MODELS,
    arms: (value('arms') ?? 'A,B,C').split(',').map(arm => arm.trim()).filter(Boolean),
    samples: Number(value('samples') ?? '1'),
    env: { ...process.env, NARRATIVE_KEY_L4D_MOCK: 'mock-generation-key', NARRATIVE_KEY_L4D_AUDITOR: 'mock-auditor-key' },
    journalPath: join(outDir, 'journal.json'),
    blindKeyPath: join(outDir, 'blind-key.json'),
    maxOutputTokens: Number(value('max-output') ?? '900'),
    maxPromptChars: Number(value('max-prompt') ?? '80000'),
    maxCostCny: 0,
    maxTotalCostCny: 0,
    providerBudgets: {
      'mock-strong': { maxCny: 1000, maxCalls: null, unlimited: false },
      'mock-cheap': { maxCny: 1000, maxCalls: null, unlimited: false },
      'mock-auditor': { maxCny: 1000, maxCalls: null, unlimited: false },
    },
    maxTotalCalls: null,
    runtimeAuditBudgetCny: 0,
    evaluationAuditBudgetCny: 0,
    codeCommit: value('commit') ?? '0000000',
    operator: value('operator') ?? 'mock-rehearsal',
    seed: value('seed'),
    fetchImpl: mockFetch,
    auditorModel: MOCK_AUDITOR_CONFIG.modelVersion,
    auditorPrice: MOCK_PRICE,
    auditorProvider: 'mock-auditor',
    runtimeAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: MOCK_AUDITOR_CONFIG, env: { ...process.env, NARRATIVE_KEY_L4D_MOCK: 'mock-auditor-key', NARRATIVE_KEY_L4D_AUDITOR: 'mock-auditor-key' }, recorder }),
    evaluationAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: MOCK_AUDITOR_CONFIG, env: { ...process.env, NARRATIVE_KEY_L4D_MOCK: 'mock-auditor-key', NARRATIVE_KEY_L4D_AUDITOR: 'mock-auditor-key' }, recorder }),
    ...(runnerMode === 'long' ? { longTracks: [buildMockLongTrack(Number(value('scenes') ?? '12'))] } : {}),
  });
  console.log(JSON.stringify({ status: result.journal.status, mode: modeArg, rows: Object.keys(result.journal.rows).length, costs: result.journal.costs, outDir }, null, 2));
}

async function runFormal(): Promise<void> {
  const freezePath = resolve(required('freeze'));
  const freezeText = await readFile(freezePath, 'utf8');
  const freezeSha = required('freeze-sha');
  if (sha256(freezeText) !== freezeSha) throw new Error('L4D_FREEZE_FILE_SHA_MISMATCH');
  const freeze = JSON.parse(freezeText) as L4dFormalFreeze;
  if (freeze.runMode !== formalMode) throw new Error(`L4D_FREEZE_RUN_MODE:${freeze.runMode}/${formalMode}`);
  if (freeze.experimentKind !== experimentKind) throw new Error(`L4D_FREEZE_EXPERIMENT_KIND:${freeze.experimentKind}/${experimentKind}`);

  const tasksetPath = assertOutsideRepo(required('taskset'), repoRoot);
  const manifestPath = assertOutsideRepo(required('taskset-manifest'), repoRoot);
  const tasksetText = await readFile(tasksetPath, 'utf8');
  const taskset = JSON.parse(tasksetText) as L4dTaskSet;
  const tasksetSha = sha256(tasksetText);
  const canonicalSha = sha256(JSON.stringify(taskset));
  const manifestSha = await fileSha(manifestPath);
  const modelsDocument = JSON.parse(await readFile(resolve(repoRoot, required('models')), 'utf8')) as
    | (L4dModel & { family: string; servedModel: string })[]
    | { models: (L4dModel & { family: string; servedModel: string })[]; auditor?: L4dAuditorConfig & { price?: L4dPrice; family: string; provider: string; budget: L4dFreezeProviderBudget } };
  const modelsRaw = Array.isArray(modelsDocument) ? modelsDocument : modelsDocument.models;
  const auditorDocument = JSON.parse(await readFile(resolve(repoRoot, required('auditor-config')), 'utf8')) as
    | (L4dAuditorConfig & Partial<L4dFreezeAuditor> & { price?: L4dPrice })
    | { auditor: L4dAuditorConfig & Partial<L4dFreezeAuditor> & { price?: L4dPrice } };
  const auditorRaw = ('auditor' in auditorDocument ? auditorDocument.auditor : auditorDocument) as
    L4dAuditorConfig & Partial<L4dFreezeAuditor> & { price?: L4dPrice };
  if (!auditorRaw.price) throw new Error('L4D_AUDITOR_PRICE_REQUIRED');
  if (!auditorRaw.family?.trim()) throw new Error('L4D_AUDITOR_FAMILY_REQUIRED');
  if (!auditorRaw.provider?.trim()) throw new Error('L4D_AUDITOR_PROVIDER_REQUIRED');
  if (!auditorRaw.budget) throw new Error('L4D_AUDITOR_BUDGET_REQUIRED');
  for (const key of ['independenceMode', 'independenceVersion', 'credentialSeparation'] as const) {
    if (!auditorRaw[key]) throw new Error(`L4D_AUDITOR_INDEPENDENCE_REQUIRED:${key}`);
  }
  if (typeof auditorRaw.independentBilling !== 'boolean' || typeof auditorRaw.separateCredential !== 'boolean') {
    throw new Error('L4D_AUDITOR_BILLING_DECLARATION_REQUIRED');
  }
  if (!Array.isArray(modelsRaw) || modelsRaw.length !== 2) throw new Error('L4D_MODEL_COUNT');
  for (const model of modelsRaw) {
    if (!model.provider?.trim()) throw new Error('L4D_MODEL_PROVIDER_REQUIRED');
    if (!model.budget) throw new Error('L4D_MODEL_BUDGET_REQUIRED');
  }
  const models = modelsRaw.map((model, index) => actualModelRow({ model, slot: index === 0 ? 'M1' : 'M2', family: model.family, servedModel: model.servedModel }));
  const auditor: L4dFreezeAuditor = {
    model: auditorRaw.model,
    modelVersion: auditorRaw.modelVersion,
    family: auditorRaw.family!,
    provider: auditorRaw.provider!,
    budget: auditorRaw.budget!,
    protocol: auditorRaw.protocol,
    baseUrl: auditorRaw.baseUrl,
    keyEnv: auditorRaw.keyEnv,
    maxOutputTokens: auditorRaw.maxOutputTokens,
    temperature: auditorRaw.temperature ?? null,
    topP: auditorRaw.top_p ?? auditorRaw.topP ?? null,
    ...(auditorRaw.reasoning ? { reasoning: auditorRaw.reasoning } : {}),
    ...(auditorRaw.thinking ? { thinking: auditorRaw.thinking } : {}),
    ...(auditorRaw.thinkingLevel ? { thinkingLevel: auditorRaw.thinkingLevel } : {}),
    ...(auditorRaw.responseFormat ? { responseFormat: auditorRaw.responseFormat } : {}),
    ...(auditorRaw.maxTokensField ? { maxTokensField: auditorRaw.maxTokensField } : {}),
    price: normalizePrice(auditorRaw.price!),
    independenceMode: auditorRaw.independenceMode!,
    independenceVersion: auditorRaw.independenceVersion!,
    logicalClientIsolation: true,
    roleLedgerId: auditorRaw.roleLedgerId ?? 'auditor',
    credentialSeparation: auditorRaw.credentialSeparation!,
    ...(auditorRaw.credentialSharedWith ? { credentialSharedWith: auditorRaw.credentialSharedWith } : {}),
    independentBilling: auditorRaw.independentBilling!,
    separateCredential: auditorRaw.separateCredential!,
    ...(auditorRaw.authorization ? { authorization: auditorRaw.authorization } : {}),
    ...(auditorRaw.externalFactReview ? { externalFactReview: auditorRaw.externalFactReview } : {}),
  };
  const providerBudgets: Record<string, L4dFreezeProviderBudget> = {};
  const setProviderBudget = (provider: string, next: L4dFreezeProviderBudget): void => {
    const prior = providerBudgets[provider];
    if (prior && JSON.stringify(prior) !== JSON.stringify(next)) {
      throw new Error(`L4D_PROVIDER_BUDGET_CONFLICT:${provider}`);
    }
    providerBudgets[provider] = next;
  };
  for (const model of models) setProviderBudget(model.provider, model.budget);
  setProviderBudget(auditor.provider, auditor.budget);
  if (!providerBudgets.google) {
    const googleCap = Number(value('google-budget') ?? '5');
    const googleCallsRaw = value('google-calls');
    if (!Number.isFinite(googleCap) || googleCap <= 0 || googleCap > 5) throw new Error('L4D_GOOGLE_BUDGET_INVALID');
    setProviderBudget('google', {
      maxCny: googleCap,
      maxCalls: googleCallsRaw === undefined ? null : Number(googleCallsRaw),
      unlimited: false,
    });
  }

  const seed = parseInteger('seed');
  const samples = parseInteger('samples', 1);
  const maxOutputTokens = parseInteger('max-output');
  const maxPromptChars = parseInteger('max-prompt');
  const budget = {
    currency: 'CNY' as const,
    totalCny: parseMoneyOrUnlimited('max-cost'),
    totalUnlimited: required('max-cost') === 'UNLIMITED',
    generationCny: parseOptionalMoneyOrUnlimited('generation-budget'),
    runtimeAuditCny: parseOptionalMoneyOrUnlimited('runtime-audit-budget'),
    evaluationAuditCny: parseOptionalMoneyOrUnlimited('evaluation-audit-budget'),
    providers: providerBudgets,
    maxCalls: {
      total: parseInteger('max-calls'),
      generation: parseInteger('generation-calls'),
      runtimeAudit: parseInteger('runtime-audit-calls'),
      evaluationAudit: parseInteger('evaluation-audit-calls'),
    },
  };
  const vdevSha256 = await fileSha(assertOutsideRepo(required('vdev'), repoRoot));
  const vfinalSha256 = await fileSha(assertOutsideRepo(required('vfinal'), repoRoot));
  const spendCaps: L4dSpendCaps = {
    currency: 'CNY',
    totalCny: budget.totalCny,
    totalUnlimited: budget.totalUnlimited,
    providers: Object.fromEntries(Object.entries(budget.providers).map(([provider, entry]) => [
      provider,
      { maxCny: entry.maxCny, unlimited: entry.unlimited },
    ])),
  };
  const sharedSpendLedger = await openSpendLedger(assertOutsideRepo(required('spend-ledger'), repoRoot), spendCaps);
  const validationReportPath = value('auditor-validation-report');
  const auditorValidationReportSha256 = validationReportPath
    ? await fileSha(assertOutsideRepo(validationReportPath, repoRoot))
    : null;
  const actual: L4dFormalActual = {
    runMode: formalMode,
    experimentKind,
    codeCommit: git(['rev-parse', 'HEAD']),
    branch: git(['rev-parse', '--abbrev-ref', 'HEAD']),
    worktreeClean: git(['status', '--porcelain']).trim() === '',
    tasksetFileSha256: tasksetSha,
    tasksetCanonicalSha256: canonicalSha,
    tasksetManifestSha256: manifestSha,
    tasksetTaskCount: taskset.tasks.length,
    preregistrationSha256: await fileSha(resolve(repoRoot, freeze.preregistration.path)),
    promptTemplateSha256: await fileSha(resolve(repoRoot, freeze.code.promptTemplatePath)),
    runnerSourceSha256: await runnerSourceSha(),
    models,
    auditor,
    auditorBinding: auditorBindingFor(auditorRaw, { validationReportSha256: auditorValidationReportSha256 }),
    arms: (value('arms') ?? 'A,B,C').split(',').map(arm => arm.trim()).filter(Boolean),
    samples,
    seed,
    maxOutputTokens,
    maxPromptChars,
    budget,
    vdevSha256,
    vfinalSha256,
    evidenceTier: auditor.independenceMode === 'SAME_FAMILY_WITH_EXTERNAL_FACT_REVIEW'
      ? 'SAME_FAMILY_SEMANTIC_PLUS_EXTERNAL_FACT_REVIEW'
      : 'CROSS_FAMILY_INDEPENDENT',
    adoptionCondition: auditor.independenceMode === 'SAME_FAMILY_WITH_EXTERNAL_FACT_REVIEW'
      ? 'EXTERNAL_FACT_REVIEW_REQUIRED'
      : 'NONE',
  };
  const gateErrors = verifyFormalFreeze(freeze, actual);
  if (gateErrors.length) throw new Error(`L4D_FORMAL_GATE_REJECTED:${gateErrors.join(',')}`);
  if (value('dry-run') === 'true') {
    console.log(JSON.stringify({ status: 'FORMAL_GATE_PASSED', gateErrors: [], freezeSha, outDir: null }, null, 2));
    return;
  }

  const outDir = assertOutsideRepo(required('out'), repoRoot);
  await mkdir(outDir, { recursive: true });
  const longTracks: L4dLongTrack[] | undefined = runnerMode === 'long'
    ? JSON.parse(await readFile(assertOutsideRepo(required('long-tracks'), repoRoot), 'utf8')) as L4dLongTrack[]
    : undefined;
  const result = await runL4dExperiment({
    mode: runnerMode,
    taskSetMode: modeArg === 'pilot' ? 'pilot' : 'formal',
    taskset,
    models: modelsRaw,
    arms: actual.arms,
    samples,
    env: process.env,
    journalPath: join(outDir, 'journal.json'),
    blindKeyPath: join(outDir, 'blind-key.json'),
    maxOutputTokens,
    maxPromptChars,
    maxCostCny: budget.generationCny,
    maxTotalCostCny: budget.totalCny,
    providerBudgets,
    maxTotalCalls: budget.maxCalls.total,
    maxGenerationCalls: budget.maxCalls.generation,
    maxRuntimeAuditCalls: budget.maxCalls.runtimeAudit,
    maxEvaluationAuditCalls: budget.maxCalls.evaluationAudit,
    runtimeAuditBudgetCny: budget.runtimeAuditCny,
    evaluationAuditBudgetCny: budget.evaluationAuditCny,
    codeCommit: actual.codeCommit,
    operator: freeze.operator,
    seed: String(seed),
    auditorModel: auditor.modelVersion,
    auditorPrice: auditor.price,
    auditorProvider: auditor.provider,
    formalGate: () => gateErrors,
    sharedSpendLedger,
    runtimeAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: { ...auditorRaw, auditRole: 'runtime' }, env: process.env, recorder }),
    evaluationAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: { ...auditorRaw, auditRole: 'evaluation' }, env: process.env, recorder }),
    ...(longTracks ? { longTracks } : {}),
  });
  console.log(JSON.stringify({ status: result.journal.status, mode: modeArg, rows: Object.keys(result.journal.rows).length, costs: result.journal.costs, outDir, freezeSha, gateErrors: [] }, null, 2));
}

function required(name: string): string {
  const found = value(name);
  if (!found) throw new Error(`L4D_ARG_REQUIRED:${name}`);
  return found;
}
function parseInteger(name: string, fallback?: number): number {
  const text = value(name) ?? (fallback === undefined ? undefined : String(fallback));
  if (text === undefined) throw new Error(`L4D_ARG_REQUIRED:${name}`);
  const parsed = Number(text);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error(`L4D_ARG_INTEGER_INVALID:${name}`);
  return parsed;
}
function parseMoneyOrUnlimited(name: string): number | null {
  const raw = required(name);
  if (raw === 'UNLIMITED') return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`L4D_ARG_MONEY_INVALID:${name}`);
  return parsed;
}
function parseOptionalMoneyOrUnlimited(name: string): number | null {
  const raw = value(name);
  if (raw === undefined) return null;
  if (raw === 'UNLIMITED') return null;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) throw new Error(`L4D_ARG_MONEY_INVALID:${name}`);
  return parsed;
}
function normalizePrice(price: L4dPrice): L4dPrice {
  return {
    inputCnyPerMTok: price.inputCnyPerMTok,
    outputCnyPerMTok: price.outputCnyPerMTok,
    ...(price.cachedInputCnyPerMTok === undefined ? {} : { cachedInputCnyPerMTok: price.cachedInputCnyPerMTok }),
    sourceUrl: price.sourceUrl,
    verifiedOn: price.verifiedOn,
  };
}
async function fileSha(path: string): Promise<string> {
  return createHash('sha256').update(await readFile(path)).digest('hex');
}
async function runnerSourceSha(): Promise<string> {
  const rows: string[] = [];
  for (const path of L4D_FORMAL_RUNNER_SOURCES) rows.push(`${path}:${await fileSha(resolve(repoRoot, path))}`);
  return sha256(rows.join('\n'));
}
function git(args: string[]): string {
  return execFileSync('git', args, { cwd: repoRoot, encoding: 'utf8' }).trim();
}
