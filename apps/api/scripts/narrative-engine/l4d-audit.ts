/**
 * L4d semantic-auditor validation CLI.
 *
 * Default is the zero-cost oracle fixture. A model run requires an explicit
 * `--live`, a separate credential and a pre-call budget gate; no key is written
 * to the report.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createCallRecorder, type CallRecorder, type L4dPrice } from '../../src/narrative-engine/experiment/l4d-recording.js';
import type { SemanticAuditor } from '../../src/narrative-engine/semantic.js';
import { createModelSemanticAuditor, type L4dAuditorConfig } from '../../src/narrative-engine/experiment/l4d-semantic-auditor.js';
import { evaluateSemanticAuditor } from '../../src/narrative-engine/experiment/l4d-auditor-eval.js';
import { L4D_AUDITOR_CASES, fixtureAuditorFor } from '../../src/narrative-engine/experiment/l4d-auditor-cases.js';
import { freezeAuditorValidation, verifyAuditorFreeze, writeAuditorFreeze } from '../../src/narrative-engine/experiment/l4d-auditor-freeze.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const flag = (name: string) => argv.includes(`--${name}`);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};

const outPath = value('out')
  ? resolve(repoRoot, value('out')!)
  : resolve(repoRoot, 'docs/research/jx-narrative-l4d/evidence/auditor-fixture-report.json');
const freezePath = value('freeze') ? resolve(repoRoot, value('freeze')!) : undefined;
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
  recorder = createCallRecorder({
    price: raw.price,
    maxCostCny: maxCost,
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
  cases: L4D_AUDITOR_CASES,
  auditorLabel: label,
  fixtureOnly: !flag('live'),
});
await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(report, null, 2) + '\n', 'utf8');
if (recorder) {
  await writeFile(outPath.replace(/\.json$/, '-calls.json'), JSON.stringify(recorder.calls, null, 2) + '\n', 'utf8');
}
console.log(JSON.stringify({
  status: report.status,
  outPath,
  caseCount: report.caseCount,
  hard: report.hard,
  hardFalsePositiveRate: report.hardFalsePositiveRate,
  anyFlagFalsePositiveRate: report.anyFlagFalsePositiveRate,
  passed: report.thresholds.passed,
  budget,
}, null, 2));
if (!report.thresholds.passed) process.exitCode = 2;
