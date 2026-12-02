/**
 * L4d.7-R2 validation CLI.
 *
 * Zero-cost default: repository R2 fixtures. Real model calls are allowed only
 * with `--live`, an external config, an explicit per-run cost cap and the shared
 * spend ledger. This CLI never invokes V-final and never seals a candidate.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { execFileSync } from 'node:child_process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { projectNarrativeState } from '../../src/narrative-engine/project.js';
import { sha256 } from '../../src/narrative-engine/experiment/l4d-contract.js';
import { createCallRecorder, type CallRecorder, type L4dPrice } from '../../src/narrative-engine/experiment/l4d-recording.js';
import { openSpendLedger } from '../../src/narrative-engine/experiment/l4d-spend-ledger.js';
import { assertOutsideRepo } from '../../src/narrative-engine/experiment/l4d-packet.js';
import { evaluateR2Reviewer, type R2Case } from '../../src/narrative-engine/experiment/l4d-r2-eval.js';
import { evidenceReportConsistency, writeR2EvidenceBundle } from '../../src/narrative-engine/experiment/l4d-r2-evidence.js';
import { R2_FIXTURE_CASES, fixtureR2Reviewer } from '../../src/narrative-engine/experiment/l4d-r2-cases.js';
import {
  createR2Reviewer,
  effectiveR2ConfigSha256,
  promptVersionFor,
  type R2Architecture,
  type R2ModelConfig,
} from '../../src/narrative-engine/experiment/l4d-r2-reviewer.js';
import type { R2Route } from '../../src/narrative-engine/r2-semantic.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
let codeCommit: string | undefined;
try {
  codeCommit = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: repoRoot, encoding: 'utf8' }).trim();
} catch {
  codeCommit = undefined;
}
const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const routeArg = value('route') ?? 'hybrid';
const architecture: R2Architecture = routeArg === 'A' || routeArg === 'claims'
  ? 'A_CLAIMS'
  : routeArg === 'B' || routeArg === 'propositions'
    ? 'B_PROPOSITIONS'
    : routeArg === 'C' || routeArg === 'hybrid'
      ? 'C_HYBRID'
      : (() => { throw new Error(`L4D_R2_ROUTE_INVALID:${routeArg}`); })();
const route: R2Route = architecture;

const casesPathRaw = value('cases');
const casesPath = casesPathRaw ? assertOutsideRepo(casesPathRaw, repoRoot) : undefined;
const outPath = value('out')
  ? resolve(repoRoot, value('out')!)
  : resolve(repoRoot, `docs/research/jx-narrative-l4d/evidence/l4d7-r2-${architecture === 'A_CLAIMS' ? 'a' : architecture === 'B_PROPOSITIONS' ? 'b' : 'c'}-fixture-report.json`);
if (casesPath) assertOutsideRepo(outPath, repoRoot);

let caseText = '';
let cases: readonly R2Case[] = R2_FIXTURE_CASES;
let caseSet: 'BUILTIN_R2_FIXTURE' | 'HOLDOUT_DEV_R2' = 'BUILTIN_R2_FIXTURE';
if (casesPath) {
  caseText = await readFile(casesPath, 'utf8');
  const raw = JSON.parse(caseText) as R2Case[];
  if (!Array.isArray(raw) || raw.length === 0) throw new Error('L4D_R2_CASES_NOT_ARRAY');
  cases = raw;
  caseSet = 'HOLDOUT_DEV_R2';
  for (const testCase of cases) {
    try {
      projectNarrativeState(testCase.world, testCase.scene);
    } catch (error) {
      throw new Error(`L4D_R2_CASE_PROJECTION:${testCase.caseId}:${error instanceof Error ? error.message : 'INVALID'}`);
    }
  }
}

let recorder: CallRecorder | null = null;
let label = `fixture-${route}`;
let reviewer;
let budget: number | null = null;
let configSha: string | undefined;
if (flag('live')) {
  const configPath = value('config');
  if (!configPath) throw new Error('L4D_R2_CONFIG_REQUIRED');
  if (!casesPath) throw new Error('L4D_R2_LIVE_REQUIRES_CASES');
  assertOutsideRepo(outPath, repoRoot);
  type Candidate = R2ModelConfig & { price?: L4dPrice };
  const document = JSON.parse(await readFile(resolve(repoRoot, configPath), 'utf8')) as Candidate | { auditor: Candidate };
  const raw = 'auditor' in document ? document.auditor : document;
  if (!raw.price) throw new Error('L4D_R2_PRICE_REQUIRED');
  const maxCost = Number(value('max-cost') ?? '0');
  if (!Number.isFinite(maxCost) || maxCost <= 0) throw new Error('L4D_R2_BUDGET_REQUIRED');
  if (!raw.provider || !raw.budget) throw new Error('L4D_R2_PROVIDER_BUDGET_REQUIRED');
  const spendLedgerPath = value('spend-ledger');
  if (!spendLedgerPath) throw new Error('L4D_R2_SPEND_LEDGER_REQUIRED');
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
        [raw.provider]: { ...raw.budget, spentCny: 0, sentCalls: 0 },
      },
    },
    sharedSpendLedger,
    now: () => new Date(),
  });
  budget = maxCost;
  reviewer = createR2Reviewer(architecture, {
    config: { ...raw, auditRole: 'validation' },
    env: process.env,
    recorder,
  });
  label = `${raw.modelVersion}@${raw.protocol}/${architecture}`;
  configSha = effectiveR2ConfigSha256({ ...raw, auditRole: 'validation' }, architecture);
} else {
  reviewer = fixtureR2Reviewer(route);
}

const callsPath = outPath.replace(/\.json$/i, '') + '-calls.json';
const report = await evaluateR2Reviewer({
  reviewer,
  route,
  cases,
  reviewerLabel: label,
  fixtureOnly: !flag('live'),
  caseSet,
  caseSetSha256: casesPath ? sha256(caseText) : null,
  ...(recorder ? { recorder } : {}),
  contract: {
    promptVersion: promptVersionFor(architecture),
    ...(codeCommit ? { codeCommit } : {}),
    ...(configSha ? { configSha256: configSha } : {}),
  },
});
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', { encoding: 'utf8', flag: 'w' });
if (recorder) {
  if (recorder.calls.length === 0) throw new Error('L4D_R2_LIVE_NO_CALLS');
  evidenceReportConsistency(report, recorder.calls);
  const evidencePath = outPath.replace(/\.json$/i, '') + '-evidence.json';
  await writeR2EvidenceBundle({ path: evidencePath, report, calls: recorder.calls });
  await writeFile(callsPath, JSON.stringify(recorder.calls, null, 2) + '\n', { encoding: 'utf8', flag: 'w' });
}
console.log(JSON.stringify({
  status: report.status,
  route: report.route,
  caseSet: report.caseSet,
  caseSetSha256: report.caseSetSha256,
  outPath,
  caseCount: report.caseCount,
  coverage: report.coverage,
  hard: report.hard,
  hardFalsePositiveRate: report.hardFalsePositiveRate,
  endToEnd: report.endToEnd,
  diagnostics: report.diagnostics,
  efficiency: report.efficiency,
  passed: report.thresholds.passed,
  budget,
}, null, 2));
if (!report.thresholds.passed) process.exitCode = 2;
