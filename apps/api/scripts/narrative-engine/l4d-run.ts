/**
 * L4d experiment CLI.
 *
 * Mock mode is zero-cost and writes into the repository evidence folder.
 * Formal mode requires a private taskset, explicit model and auditor configs,
 * an external output directory and a positive budget. It never retries.
 */
import { mkdir, readFile } from 'node:fs/promises';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { runL4dExperiment, type L4dLongTrack, type L4dModel } from '../../src/narrative-engine/experiment/l4d-runner.js';
import { createModelSemanticAuditor, type L4dAuditorConfig } from '../../src/narrative-engine/experiment/l4d-semantic-auditor.js';
import { MOCK_AUDITOR_CONFIG, MOCK_MODELS, MOCK_PRICE, buildMockLongTrack, buildMockTaskSet, mockFetch } from '../../src/narrative-engine/experiment/l4d-mock.js';
import type { L4dTaskSet } from '../../src/narrative-engine/experiment/l4d-contract.js';
import type { L4dPrice } from '../../src/narrative-engine/experiment/l4d-recording.js';
import { assertOutsideRepo } from '../../src/narrative-engine/experiment/l4d-packet.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const argv = process.argv.slice(2);
const value = (name: string) => {
  const index = argv.indexOf(`--${name}`);
  return index >= 0 ? argv[index + 1] : undefined;
};
const flag = (name: string) => argv.includes(`--${name}`);
const mock = flag('mock');
const mode = (value('mode') ?? 'main') as 'main' | 'long';
if (mode !== 'main' && mode !== 'long') throw new Error('L4D_MODE_INVALID');

const taskset: L4dTaskSet = mock
  ? buildMockTaskSet()
  : JSON.parse(await readFile(required('taskset'), 'utf8')) as L4dTaskSet;
const models: readonly L4dModel[] = mock
  ? MOCK_MODELS
  : JSON.parse(await readFile(required('models'), 'utf8')) as L4dModel[];
const auditorRaw: L4dAuditorConfig & { price?: L4dPrice } = mock
  ? { ...MOCK_AUDITOR_CONFIG, price: MOCK_PRICE }
  : JSON.parse(await readFile(required('auditor-config'), 'utf8')) as L4dAuditorConfig & { price?: L4dPrice };
if (!auditorRaw.price) throw new Error('L4D_AUDITOR_PRICE_REQUIRED');
const outDir = mock
  ? resolve(repoRoot, value('out') ?? 'docs/research/jx-narrative-l4d/evidence/cli')
  : assertOutsideRepo(required('out'), repoRoot);
await mkdir(outDir, { recursive: true });

const arms = (value('arms') ?? (mock ? 'A,B,C' : 'A,B,C')).split(',').map(arm => arm.trim()).filter(Boolean);
const longTracks: L4dLongTrack[] | undefined = mode === 'long'
  ? mock
    ? [buildMockLongTrack(Number(value('scenes') ?? '12'))]
    : JSON.parse(await readFile(required('long-tracks'), 'utf8')) as L4dLongTrack[]
  : undefined;

const env = mock
  ? { ...process.env, NARRATIVE_KEY_L4D_MOCK: 'mock-generation-key', NARRATIVE_KEY_L4D_AUDITOR: 'mock-auditor-key' }
  : process.env;
const result = await runL4dExperiment({
  mode,
  taskSetMode: mock ? 'mock' : 'formal',
  taskset,
  models,
  arms,
  samples: Number(value('samples') ?? '1'),
  env,
  journalPath: join(outDir, 'journal.json'),
  blindKeyPath: join(outDir, 'blind-key.json'),
  maxOutputTokens: Number(value('max-output') ?? '900'),
  maxPromptChars: Number(value('max-prompt') ?? '80000'),
  maxCostCny: mock ? 0 : NumberRequired('max-cost'),
  runtimeAuditBudgetCny: mock ? 0 : NumberRequired('runtime-audit-budget'),
  evaluationAuditBudgetCny: mock ? 0 : NumberRequired('evaluation-audit-budget'),
  codeCommit: value('commit') ?? '0000000',
  operator: value('operator') ?? (mock ? 'mock-rehearsal' : ''),
  seed: value('seed'),
  fetchImpl: mock ? mockFetch : undefined,
  auditorModel: auditorRaw.modelVersion,
  auditorPrice: auditorRaw.price,
  runtimeAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: auditorRaw, env, recorder }),
  evaluationAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: auditorRaw, env, recorder }),
  ...(longTracks ? { longTracks } : {}),
});
console.log(JSON.stringify({
  status: result.journal.status,
  mode,
  rows: Object.keys(result.journal.rows).length,
  costs: result.journal.costs,
  outDir,
}, null, 2));

function required(name: string): string {
  const found = value(name);
  if (!found) throw new Error(`L4D_ARG_REQUIRED:${name}`);
  return found;
}
function NumberRequired(name: string): number {
  const valueText = required(name);
  const parsed = Number(valueText);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error(`L4D_ARG_NUMBER_INVALID:${name}`);
  return parsed;
}
