import { execSync } from 'node:child_process';
import { mkdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createModelSemanticAuditor } from '../../src/narrative-engine/experiment/l4d-semantic-auditor.js';
import { MOCK_AUDITOR_CONFIG, MOCK_MODELS, MOCK_PRICE, buildMockLongTrack, buildMockTaskSet, mockFetch } from '../../src/narrative-engine/experiment/l4d-mock.js';
import { paymentInversionOutput, validOutput } from '../../src/narrative-engine/fixtures.js';
import { runL4dExperiment } from '../../src/narrative-engine/experiment/l4d-runner.js';
import { evaluateSemanticAuditor } from '../../src/narrative-engine/experiment/l4d-auditor-eval.js';
import { L4D_AUDITOR_CASES, fixtureAuditorFor } from '../../src/narrative-engine/experiment/l4d-auditor-cases.js';
import { buildPacket, freezeScores, unblind, writePacket } from '../../src/narrative-engine/experiment/l4d-packet.js';

const repoRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
const evidenceDir = join(repoRoot, 'docs/research/jx-narrative-l4d/evidence/rehearsal');
const privateDir = join(tmpdir(), 'jx-l4d-rehearsal-private');
const codeCommit = execSync('git rev-parse HEAD', { cwd: repoRoot, encoding: 'utf8' }).trim();
const env = {
  NARRATIVE_KEY_L4D_MOCK: 'mock-generation-key',
  NARRATIVE_KEY_L4D_AUDITOR: 'mock-auditor-key',
};

await rm(evidenceDir, { recursive: true, force: true });
await rm(privateDir, { recursive: true, force: true });
await mkdir(evidenceDir, { recursive: true });
await mkdir(privateDir, { recursive: true });

const taskset = buildMockTaskSet();
const main = await runL4dExperiment({
  mode: 'main',
  taskSetMode: 'mock',
  taskset,
  models: MOCK_MODELS,
  arms: ['A', 'B', 'C'],
  samples: 1,
  env,
  journalPath: join(privateDir, 'main-journal.json'),
  blindKeyPath: join(privateDir, 'main-blind.json'),
  maxOutputTokens: 700,
  maxCostCny: 0,
  runtimeAuditBudgetCny: 0,
  evaluationAuditBudgetCny: 0,
  codeCommit,
  operator: 'l4d-rehearsal-fixture',
  auditorModel: MOCK_AUDITOR_CONFIG.modelVersion,
  auditorPrice: MOCK_PRICE,
  fetchImpl: mockFetch,
  runtimeAuditorFactory: ({ recorder }) => createModelSemanticAuditor({
    config: MOCK_AUDITOR_CONFIG,
    env,
    recorder,
  }),
  evaluationAuditorFactory: ({ recorder }) => createModelSemanticAuditor({
    config: MOCK_AUDITOR_CONFIG,
    env,
    recorder,
  }),
});
const packet = buildPacket({ journal: main.journal, blindKey: main.blindKey, salt: 'l4d-rehearsal-salt' });
if (packet.leaks.length) throw new Error(`L4D_PACKET_LEAK:${packet.leaks.join(',')}`);
const packetPath = join(evidenceDir, 'packet.json');
const mapPath = join(privateDir, 'packet-map.json');
const lockPath = join(privateDir, 'score-lock.json');
const openedPath = join(privateDir, 'unblinded.json');
const packetWrite = await writePacket({ packet: packet.packet, map: packet.map, packetPath, mapPath, repoRoot });
const fixtureScores = packet.packet.units.flatMap(unit => unit.variants.map(variant => ({
  unitId: unit.unitId,
  label: variant.label,
  literary: 3,
})));
const reviewerPaths = [join(privateDir, 'reviewer-1.json'), join(privateDir, 'reviewer-2.json')];
for (const [index, reviewerPath] of reviewerPaths.entries()) {
  await writeFile(reviewerPath, JSON.stringify({ reviewerId: `fixture-reviewer-${index + 1}`, scores: fixtureScores }, null, 2));
}
const scoreLock = await freezeScores({
  packetPath,
  reviewerFiles: reviewerPaths.map((file, index) => ({ reviewerId: `fixture-reviewer-${index + 1}`, file })),
  outPath: lockPath,
  repoRoot,
});
await unblind({ packetPath, mapPath, blindKeyPath: join(privateDir, 'main-blind.json'), lockPath, outPath: openedPath, repoRoot });

const repairFetch: typeof fetch = async (_input, init) => {
  const raw = typeof init?.body === 'string' ? init.body : '{}';
  const body = JSON.parse(raw) as Record<string, unknown>;
  const text = raw.includes('独立语义审计器')
    ? '{"claims":[]}'
    : raw.includes('【上一稿正文】') ? validOutput : paymentInversionOutput;
  return new Response(JSON.stringify({
    model: body.model,
    choices: [{ message: { content: text }, finish_reason: 'stop' }],
    usage: { prompt_tokens: 100, completion_tokens: 50, total_tokens: 150 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
};
const repairDrill = await runL4dExperiment({
  mode: 'main',
  taskSetMode: 'mock',
  taskset,
  models: MOCK_MODELS.slice(0, 1),
  arms: ['B'],
  samples: 1,
  env,
  journalPath: join(privateDir, 'repair-drill-journal.json'),
  blindKeyPath: join(privateDir, 'repair-drill-blind.json'),
  maxOutputTokens: 700,
  maxCostCny: 0,
  runtimeAuditBudgetCny: 0,
  evaluationAuditBudgetCny: 0,
  codeCommit,
  operator: 'l4d-rehearsal-fixture',
  auditorModel: MOCK_AUDITOR_CONFIG.modelVersion,
  auditorPrice: MOCK_PRICE,
  fetchImpl: repairFetch,
  runtimeAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: MOCK_AUDITOR_CONFIG, env, recorder }),
  evaluationAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: MOCK_AUDITOR_CONFIG, env, recorder }),
});
const repairRow = Object.values(repairDrill.journal.rows)[0]!;

const auditorReport = await evaluateSemanticAuditor({
  auditor: fixtureAuditorFor(),
  cases: L4D_AUDITOR_CASES,
  auditorLabel: 'fixture-oracle',
  fixtureOnly: true,
});

const longRuns = [];
for (const scenes of [12, 80, 120]) {
  const result = await runL4dExperiment({
    mode: 'long',
    taskSetMode: 'mock',
    taskset,
    models: MOCK_MODELS.slice(0, 1),
    arms: ['A', 'B', 'C'],
    samples: 1,
    env,
    journalPath: join(privateDir, `long-${scenes}-journal.json`),
    blindKeyPath: join(privateDir, `long-${scenes}-blind.json`),
    maxOutputTokens: 700,
    maxCostCny: 0,
    runtimeAuditBudgetCny: 0,
    evaluationAuditBudgetCny: 0,
    codeCommit,
    operator: 'l4d-rehearsal-fixture',
    auditorModel: MOCK_AUDITOR_CONFIG.modelVersion,
    auditorPrice: MOCK_PRICE,
    fetchImpl: mockFetch,
    runtimeAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: MOCK_AUDITOR_CONFIG, env, recorder }),
    evaluationAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: MOCK_AUDITOR_CONFIG, env, recorder }),
    longTracks: [buildMockLongTrack(scenes)],
  });
  longRuns.push({
    scenes,
    status: result.journal.status,
    rows: Object.keys(result.journal.rows).length,
    memorySizes: [...new Set(Object.values(result.journal.rows).map(row => row.memory?.after ?? null))],
    maxPromptChars: Math.max(...Object.values(result.journal.rows).map(row => row.promptChars ?? 0)),
  });
}
await writeFile(join(evidenceDir, 'long-summary.json'), JSON.stringify(longRuns, null, 2) + '\n', 'utf8');

const summary = {
  main: {
    status: main.journal.status,
    rows: Object.keys(main.journal.rows).length,
    costs: main.journal.costs,
    packetUnits: packet.packet.units.length,
    packetLeaks: packet.leaks,
    packetSha256: packetWrite.packetSha256,
    scoreReviewers: scoreLock.reviewers.length,
  },
  longRuns: longRuns.map(row => ({
    scenes: row.scenes,
    status: row.status,
    rows: row.rows,
    maxPromptChars: row.maxPromptChars,
  })),
  repairDrill: {
    status: repairRow.status,
    attempts: repairRow.attempts?.length ?? 0,
    initialHard: repairRow.attempts?.[0]?.violations.filter(row => row.severity === 'hard').map(row => row.code) ?? [],
    repairHard: repairRow.attempts?.[1]?.violations.filter(row => row.severity === 'hard').map(row => row.code) ?? [],
    generationCalls: repairRow.calls?.length ?? 0,
  },
  auditor: {
    status: auditorReport.status,
    hard: auditorReport.hard,
    hardFalsePositiveRate: auditorReport.hardFalsePositiveRate,
    passed: auditorReport.thresholds.passed,
  },
  note: 'Fixture-only rehearsal. Full journals, blind maps and unblinded scores stay outside the repository.',
};
await writeFile(join(evidenceDir, 'rehearsal-summary.json'), JSON.stringify(summary, null, 2) + '\n', 'utf8');
console.log(JSON.stringify(summary, null, 2));

