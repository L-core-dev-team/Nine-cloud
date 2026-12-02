import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  MOCK_AUDITOR_CONFIG,
  MOCK_MODELS,
  MOCK_PRICE,
  buildMockLongTrack,
  buildMockTaskSet,
  mockFetch,
} from './l4d-mock.js';
import { runL4dExperiment } from './l4d-runner.js';
import { createModelSemanticAuditor } from './l4d-semantic-auditor.js';
import { evaluateSemanticAuditor } from './l4d-auditor-eval.js';
import { L4D_AUDITOR_CASES, fixtureAuditorFor } from './l4d-auditor-cases.js';
import { buildPacket, freezeScores, unblind, writePacket } from './l4d-packet.js';
import { paymentInversionOutput, validOutput } from '../fixtures.js';

const dirs: string[] = [];
async function tempDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), 'jx-l4d-test-'));
  dirs.push(dir);
  return dir;
}
afterEach(async () => {
  await Promise.all(dirs.splice(0).map(dir => rm(dir, { recursive: true, force: true })));
});

const env = { NARRATIVE_KEY_L4D_MOCK: 'mock-generation-key', NARRATIVE_KEY_L4D_AUDITOR: 'mock-auditor-key' };

function common(dir: string): Parameters<typeof runL4dExperiment>[0] {
  return {
    mode: 'main',
    taskSetMode: 'mock',
    taskset: buildMockTaskSet(),
    models: MOCK_MODELS,
    arms: ['A', 'B', 'C'],
    samples: 1,
    env,
    journalPath: join(dir, 'journal.json'),
    blindKeyPath: join(dir, 'blind.json'),
    maxOutputTokens: 700,
    maxCostCny: 0,
    maxTotalCostCny: 0,
    providerBudgets: {
      'mock-strong': { maxCny: 1000, maxCalls: null, unlimited: false },
      'mock-cheap': { maxCny: 1000, maxCalls: null, unlimited: false },
      'mock-auditor': { maxCny: 1000, maxCalls: null, unlimited: false },
    },
    runtimeAuditBudgetCny: 0,
    evaluationAuditBudgetCny: 0,
    codeCommit: '164b648',
    operator: 'test',
    auditorModel: MOCK_AUDITOR_CONFIG.modelVersion,
    auditorPrice: MOCK_PRICE,
    auditorProvider: 'mock-auditor',
    fetchImpl: mockFetch,
    runtimeAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: MOCK_AUDITOR_CONFIG, env, recorder }),
    evaluationAuditorFactory: ({ recorder }) => createModelSemanticAuditor({ config: MOCK_AUDITOR_CONFIG, env, recorder }),
  };
}

describe('L4d experiment runner', () => {
  it('runs A/B/C main fixture with complete recording and no envelope leakage', async () => {
    const dir = await tempDir();
    const result = await runL4dExperiment(common(dir));
    expect(result.journal.status).toBe('COMPLETE_UNREVIEWED');
    const rows = Object.values(result.journal.rows);
    expect(rows).toHaveLength(48);
    expect(rows.filter(row => row.arm === 'A').every(row => row.output?.trace === null)).toBe(true);
    expect(rows.filter(row => row.arm === 'B' || row.arm === 'C').every(row => row.output?.trace !== null)).toBe(true);
    expect(rows.every(row => row.attempts && row.attempts.length === 1)).toBe(true);
    expect(rows.every(row => !row.output!.prose.includes('<prose>'))).toBe(true);
    expect(result.journal.costs.generationCalls).toBe(48);
    expect(result.journal.costs.runtimeAuditCalls).toBe(32);
    expect(result.journal.costs.evaluationAuditCalls).toBe(48);
    expect(Object.keys(result.blindKey)).toHaveLength(48);

    const packet = buildPacket({ journal: result.journal, blindKey: result.blindKey, salt: 'test-salt' });
    expect(packet.leaks).toEqual([]);
    expect(packet.packet.units).toHaveLength(8);
    expect(packet.packet.units.every(unit => unit.variants.length === 6)).toBe(true);
  });

  it('records initial and repaired prose when the first attempt has a hard violation', async () => {
    const dir = await tempDir();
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
    const result = await runL4dExperiment({
      ...common(dir),
      models: MOCK_MODELS.slice(0, 1),
      arms: ['B'],
      fetchImpl: repairFetch,
    });
    const row = Object.values(result.journal.rows)[0]!;
    expect(row.status).toBe('REPAIRED_UNREVIEWED');
    expect(row.attempts).toHaveLength(2);
    expect(row.attempts![0]!.violations.some(violation => violation.code === 'ACTION_DIRECTION')).toBe(true);
    expect(row.attempts![1]!.violations).toEqual([]);
    expect(row.calls).toHaveLength(2);
  });

  it('restores the branch memory after a long-run interruption', async () => {
    const dir = await tempDir();
    const long = {
      ...common(dir),
      mode: 'long' as const,
      models: MOCK_MODELS.slice(0, 1),
      arms: ['B'] as const,
      longTracks: [buildMockLongTrack(12)],
    };
    await runL4dExperiment(long);
    const journal = JSON.parse(await readFile(long.journalPath, 'utf8')) as {
      status: string;
      order: string[];
      rows: Record<string, { sceneIndex: number }>;
    };
    for (const [rowId, row] of Object.entries(journal.rows)) if (row.sceneIndex > 6) delete journal.rows[rowId];
    journal.order = journal.order.filter(rowId => journal.rows[rowId]);
    journal.status = 'RUNNING';
    await writeFile(long.journalPath, JSON.stringify(journal, null, 2));
    const resumed = await runL4dExperiment(long);
    const rows = Object.values(resumed.journal.rows).sort((a, b) => a.sceneIndex - b.sceneIndex);
    expect(rows.find(row => row.sceneIndex === 7)?.memory?.before).toBe(6);
    expect(rows.find(row => row.sceneIndex === 12)?.memory?.after).toBe(12);
  });

  it('stops before a call that would exceed the budget', async () => {
    const dir = await tempDir();
    const priced = { ...MOCK_MODELS[0]!, price: { ...MOCK_PRICE, inputCnyPerMTok: 1, outputCnyPerMTok: 1 } };
    await expect(runL4dExperiment({
      ...common(dir),
      models: [priced],
      arms: ['A'],
      maxCostCny: 0,
    })).rejects.toThrow('L4D_BUDGET_STOP_BEFORE_CALL');
    const journal = JSON.parse(await readFile(join(dir, 'journal.json'), 'utf8')) as { rows: Record<string, { status: string; calls: unknown[] }> };
    expect(Object.values(journal.rows)[0]?.status).toBe('NOT_SENT');
    expect(Object.values(journal.rows)[0]?.calls).toHaveLength(1);
  });

  it('stops as NOT_SENT when a provider credential is missing', async () => {
    const dir = await tempDir();
    const fetchSpy = vi.fn(mockFetch);
    await expect(runL4dExperiment({
      ...common(dir),
      env: { NARRATIVE_KEY_L4D_AUDITOR: 'mock-auditor-key' },
      maxCostCny: 1,
      maxTotalCostCny: 1,
      fetchImpl: fetchSpy,
      arms: ['A'],
    })).rejects.toThrow('L4D_PROVIDER_CREDENTIAL_MISSING');
    const journal = JSON.parse(await readFile(join(dir, 'journal.json'), 'utf8')) as { rows: Record<string, { status: string; calls: unknown[] }> };
    const row = Object.values(journal.rows)[0];
    expect(row?.status).toBe('NOT_SENT');
    expect(row?.calls).toHaveLength(0);
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('rejects a non-finite price before any network call', async () => {
    const dir = await tempDir();
    const priced = { ...MOCK_MODELS[0]!, price: { ...MOCK_PRICE, inputCnyPerMTok: Number.NaN } };
    await expect(runL4dExperiment({ ...common(dir), models: [priced], arms: ['A'] }))
      .rejects.toThrow('L4D_PRICE_INVALID');
  });

  it('uses the versioned auditor projection in the formal evaluation path', async () => {
    const dir = await tempDir();
    let seen: { projectionVersion?: string; narrator?: { mustNotState?: unknown } } | null = null;
    const result = await runL4dExperiment({
      ...common(dir),
      models: MOCK_MODELS.slice(0, 1),
      arms: ['B'],
      evaluationAuditorFactory: ({ recorder }) => {
        const auditor = createModelSemanticAuditor({ config: MOCK_AUDITOR_CONFIG, env, recorder });
        return async input => {
          seen = input.state as unknown as typeof seen;
          return auditor(input);
        };
      },
    });
    expect(result.journal.status).toBe('COMPLETE_UNREVIEWED');
    expect(seen?.projectionVersion).toBe('l4d7-semantic-audit-projection-v1');
    expect(seen?.narrator?.mustNotState).toBeDefined();
  });

  it('passes the frozen fixture through the auditor metrics', async () => {
    const report = await evaluateSemanticAuditor({
      auditor: fixtureAuditorFor(),
      cases: L4D_AUDITOR_CASES,
      auditorLabel: 'fixture-oracle',
      fixtureOnly: true,
    });
    expect(report.caseCount).toBe(24);
    expect(report.hard).toMatchObject({ tp: 9, fp: 0, fn: 0 });
    expect(report.hardFalsePositiveRate).toBe(0);
    expect(report.thresholds.passed).toBe(true);
  });

  it('rejects a score file changed after the freeze', async () => {
    const dir = await tempDir();
    const result = await runL4dExperiment(common(dir));
    const packet = buildPacket({ journal: result.journal, blindKey: result.blindKey, salt: 'freeze-test' });
    const packetPath = join(dir, 'packet.json');
    const mapPath = join(dir, 'map.json');
    const lockPath = join(dir, 'lock.json');
    const openedPath = join(dir, 'opened.json');
    await writePacket({ packet: packet.packet, map: packet.map, packetPath, mapPath, repoRoot: process.cwd() });
    const scores = packet.packet.units.flatMap(unit => unit.variants.map(variant => ({ unitId: unit.unitId, label: variant.label, literary: 3 })));
    const reviewerPaths = [join(dir, 'r1.json'), join(dir, 'r2.json')];
    for (const [index, file] of reviewerPaths.entries()) {
      await writeFile(file, JSON.stringify({ reviewerId: `r${index + 1}`, scores }));
    }
    await freezeScores({
      packetPath,
      reviewerFiles: reviewerPaths.map((file, index) => ({ reviewerId: `r${index + 1}`, file })),
      outPath: lockPath,
      repoRoot: process.cwd(),
    });
    await writeFile(reviewerPaths[0]!, JSON.stringify({ reviewerId: 'r1', scores: [{ ...scores[0]!, literary: 4 }] }));
    await expect(unblind({ packetPath, mapPath, blindKeyPath: join(dir, 'blind.json'), lockPath, outPath: openedPath, repoRoot: process.cwd() }))
      .rejects.toThrow('L4D_SCORE_FILE_CHANGED');
  });
});
