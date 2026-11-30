/**
 * L4d semantic-auditor validation CLI.
 *
 * Default is the repository's zero-cost oracle fixture. `--cases` switches to
 * the independent GLM 5.4 V-dev or V-final set. The auditor never receives
 * expected labels; only the evaluator reads them. V-final additionally requires
 * `--sealed` and a one-shot receipt, so it cannot be reused as a tuning set.
 */
import { access, mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectNarrativeState } from '../../src/narrative-engine/project.js';
import { sha256 } from '../../src/narrative-engine/experiment/l4d-contract.js';
import { createCallRecorder, type CallRecorder, type L4dPrice } from '../../src/narrative-engine/experiment/l4d-recording.js';
import type { SemanticAuditor } from '../../src/narrative-engine/semantic.js';
import { createModelSemanticAuditor, type L4dAuditorConfig } from '../../src/narrative-engine/experiment/l4d-semantic-auditor.js';
import { evaluateSemanticAuditor } from '../../src/narrative-engine/experiment/l4d-auditor-eval.js';
import { L4D_AUDITOR_CASES, fixtureAuditorFor } from '../../src/narrative-engine/experiment/l4d-auditor-cases.js';
import { freezeAuditorValidation, verifyAuditorFreeze, writeAuditorFreeze } from '../../src/narrative-engine/experiment/l4d-auditor-freeze.js';
import { convertHoldoutAuditorCases } from '../../src/narrative-engine/experiment/l4d-holdout.js';
import { assertOutsideRepo } from '../../src/narrative-engine/experiment/l4d-packet.js';
import { openSpendLedger } from '../../src/narrative-engine/experiment/l4d-spend-ledger.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};

const casesPathRaw = value('cases');
const casesPath = casesPathRaw ? assertOutsideRepo(casesPathRaw, repoRoot) : undefined;
const subset = value('subset') as 'dev' | 'final' | undefined;
if (casesPath && subset !== 'dev' && subset !== 'final') throw new Error('L4D_AUDITOR_SUBSET_REQUIRED');
if (subset === 'final' && !flag('sealed')) throw new Error('L4D_AUDITOR_FINAL_SEALED_REQUIRED');
if (!casesPath && (subset || flag('sealed'))) throw new Error('L4D_AUDITOR_CASES_REQUIRED');

const outPath = value('out')
  ? resolve(repoRoot, value('out')!)
  : resolve(repoRoot, 'docs/research/jx-narrative-l4d/evidence/auditor-fixture-report.json');
if (casesPath) assertOutsideRepo(outPath, repoRoot);
const freezePath = value('freeze') ? resolve(repoRoot, value('freeze')!) : undefined;
if (freezePath && casesPath) throw new Error('L4D_AUDITOR_FREEZE_BUILTIN_ONLY');
if (freezePath) {
  if (flag('verify')) {
    const drift = await verifyAuditorFreeze({ freezePath, cases: L4D_AUDITOR_CASES });
    if (drift.length) throw new Error(`L4D_AUDITOR_FREEZE_DRIFT:${drift.join(',')}`);
    console.log(JSON.stringify({ status: 'AUDITOR_FREEZE_VERIFIED', caseCount: L4D_AUDITOR_CASES.length }, null, 2));
    process.exit(0);
  }
  await writeAuditorFreeze({ freeze: freezeAuditorValidation({ cases: L4D_AUDITOR_CASES }), outPath: freezePath });
  console.log(JSON.stringify({ status: 'AUDITOR_FREEZE_WRITTEN', freezePath }, null, 2));
  process.exit(0);
}

let sealReceiptPath: string | undefined;
let caseText = '';
let caseSet: 'BUILTIN_FIXTURE' | 'HOLDOUT_DEV' | 'HOLDOUT_FINAL' = 'BUILTIN_FIXTURE';
let cases = L4D_AUDITOR_CASES;
if (casesPath) {
  caseText = await readFile(casesPath, 'utf8');
  const raw = JSON.parse(caseText) as Record<string, unknown>[];
  if (!Array.isArray(raw)) throw new Error('L4D_AUDITOR_CASES_NOT_ARRAY');
  cases = convertHoldoutAuditorCases({ cases: raw, subset: subset! });
  caseSet = subset === 'final' ? 'HOLDOUT_FINAL' : 'HOLDOUT_DEV';
  for (const testCase of cases) {
    try {
      projectNarrativeState(testCase.world, testCase.scene);
    } catch (error) {
      throw new Error(`L4D_AUDITOR_CASE_PROJECTION:${testCase.caseId}:${error instanceof Error ? error.message : 'INVALID'}`);
    }
  }
  if (subset === 'final') {
    sealReceiptPath = assertOutsideRepo(requiredValue('seal-receipt'), repoRoot);
    if (await access(sealReceiptPath).then(() => true, () => false)) throw new Error('L4D_FINAL_AUDIT_ALREADY_RUN');
  }
}

let auditor: SemanticAuditor;
let label = 'fixture-oracle';
let recorder: CallRecorder | null = null;
let budget: number | null = null;
if (flag('live')) {
  const configPath = value('config');
  if (!configPath) throw new Error('L4D_AUDITOR_CONFIG_REQUIRED');
  const raw = JSON.parse(await readFile(resolve(repoRoot, configPath), 'utf8')) as L4dAuditorConfig & { price?: L4dPrice };
  if (!raw.price) throw new Error('L4D_AUDITOR_PRICE_REQUIRED');
  const maxCost = Number(value('max-cost') ?? '0');
  if (!Number.isFinite(maxCost) || maxCost <= 0) throw new Error('L4D_AUDITOR_BUDGET_REQUIRED');
  if (!raw.provider || !raw.budget) throw new Error('L4D_AUDITOR_PROVIDER_BUDGET_REQUIRED');
  const spendLedgerPath = value('spend-ledger');
  if (!spendLedgerPath) throw new Error('L4D_SPEND_LEDGER_REQUIRED');
  const sharedSpendLedger = await openSpendLedger(assertOutsideRepo(spendLedgerPath, repoRoot));
  recorder = createCallRecorder({
    price: raw.price,
    maxCostCny: maxCost,
    provider: raw.provider,
    ledger: {
      spentCny: 0,
      sentCalls: 0,
      maxTotalCny: maxCost,
      maxCalls: null,
      providers: {
        [raw.provider]: {
          ...raw.budget,
          spentCny: 0,
          sentCalls: 0,
        },
      },
    },
    sharedSpendLedger,
    now: () => new Date(),
  });
  budget = maxCost;
  auditor = createModelSemanticAuditor({ config: raw, env: process.env, recorder });
  label = `${raw.modelVersion}@${raw.protocol}`;
} else {
  auditor = fixtureAuditorFor();
}

const report = await evaluateSemanticAuditor({
  auditor,
  cases,
  auditorLabel: label,
  fixtureOnly: !flag('live'),
  caseSet,
  caseSetSha256: casesPath ? sha256(caseText) : null,
});
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
if (recorder) {
  await writeFile(outPath.replace(/\.json$/, '-calls.json'), JSON.stringify(recorder.calls, null, 2) + '\n', 'utf8');
}
if (sealReceiptPath) {
  const reportText = await readFile(outPath, 'utf8');
  const receipt = {
    schemaVersion: 'jx-narrative-l4d-final-audit-seal-v1',
    status: 'FINAL_AUDIT_RUN_ONCE',
    caseSet: 'HOLDOUT_FINAL',
    caseSetSha256: sha256(caseText),
    caseCount: cases.length,
    auditor: label,
    reportSha256: sha256(reportText),
    reportPath: outPath,
    runAt: new Date().toISOString(),
    note: 'One-shot final audit. Labels are read only by the evaluator, never sent to the auditor.',
  };
  await writeFile(sealReceiptPath, JSON.stringify(receipt, null, 2) + '\n', { encoding: 'utf8', flag: 'wx' });
}
console.log(JSON.stringify({
  status: report.status,
  caseSet: report.caseSet,
  caseSetSha256: report.caseSetSha256,
  outPath,
  caseCount: report.caseCount,
  hard: report.hard,
  hardFalsePositiveRate: report.hardFalsePositiveRate,
  anyFlagFalsePositiveRate: report.anyFlagFalsePositiveRate,
  passed: report.thresholds.passed,
  budget,
}, null, 2));
if (!report.thresholds.passed) process.exitCode = 2;

function requiredValue(name: string): string {
  const found = value(name);
  if (!found) throw new Error(`L4D_ARG_REQUIRED:${name}`);
  return found;
}
