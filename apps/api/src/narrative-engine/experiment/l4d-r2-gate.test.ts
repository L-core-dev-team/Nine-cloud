import { createHash } from 'node:crypto';
import { mkdtemp, readFile, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { verifyR2Gate, type R2GateCandidate, type R2GatePolicy } from './l4d-r2-gate.js';
import type { R2Report } from './l4d-r2-eval.js';

const sha = (char: string) => char.repeat(64);
const policy: R2GatePolicy = {
  architecture: 'B_PROPOSITIONS',
  configSha256: sha('c'),
  reviewerLabel: 'model@openai-chat/B_PROPOSITIONS',
  promptVersion: 'l4d7-r2-prompts-v1',
  projectionVersion: 'l4d7-semantic-audit-projection-v1',
  comparatorVersion: 'l4d7-r2-semantic-v1',
  propositionCompilerVersion: 'l4d7-r2-proposition-compiler-v1',
  reviewContractVersion: 'l4d7-r2-review-contract-v1',
};

function report(overrides: Partial<R2Report> = {}): R2Report {
  return {
    schemaVersion: 'jx-narrative-l4d7-r2-auditor-report-v1',
    status: 'MODEL_RUN',
    route: 'B_PROPOSITIONS',
    reviewer: policy.reviewerLabel,
    contract: { ...policy, codeCommit: 'b'.repeat(40) },
    caseSet: 'HOLDOUT_DEV_R2',
    caseSetSha256: sha('a'),
    caseCount: 12,
    coverage: { reviewedCases: 12, completeCases: 12, failedCases: 0, expectedHardCases: 7, legitimateCases: 5, hardFpDenominator: 5, hardFnDenominator: 7 },
    hard: { tp: 10, fp: 0, fn: 0, precision: 1, recall: 1, f1: 1 },
    soft: { tp: 0, fp: 0, fn: 0 },
    hardFalsePositiveRate: 0,
    anyFlagFalsePositiveRate: 0,
    endToEnd: { expectedHardCases: 7, detectedExpectedHardCases: 7, recallIncludingFailedCases: 1 },
    diagnostics: { auditInconclusiveCases: 0, unresolvedJudgements: 0, unjudgedPropositions: 0, invalidEvidence: 0, validEvidence: 0, unknownIds: 0, idBindingFailures: 0, idBindingReferences: 0, idBindingAccuracy: 1, nonLiteralFrameCount: 0, openWorldFindings: 0, unknownFactExpectedCases: 0, unknownFactDetectedCases: 0, unknownFactTruePositiveCases: 0, unknownFactFalsePositiveCases: 0, unknownFactRecall: 1, unknownFactPrecision: 1, escalationCandidates: 0 },
    efficiency: { totalCostCny: 1, totalCalls: 12, callsPerCase: 1, p50LatencyMs: 10, p95LatencyMs: 20, totalLatencyMs: 120, inputTokens: 1, outputTokens: 1, reasoningTokens: 0, reasoningTokenShare: 0 },
    thresholds: { precision: 0.95, recall: 0.9, hardFalsePositiveRate: 0.05, passed: true },
    uncertainty: { method: 'wilson-95', precision: { low: 0.5, high: 1 }, recall: { low: 0.5, high: 1 }, hardFalsePositiveRate: { low: 0, high: 0.5 } },
    categories: {},
    cases: [],
    ...overrides,
  };
}

async function fixture(overrides: {
  report?: Partial<R2Report>;
  candidate?: Partial<R2GateCandidate>;
} = {}) {
  const dir = await mkdtemp(join(tmpdir(), 'l4d-r2-gate-'));
  const reportPath = join(dir, 'report.json');
  await writeFile(reportPath, JSON.stringify(report(overrides.report), null, 2));
  const candidate: R2GateCandidate = {
    schemaVersion: 'jx-narrative-l4d7-r2-freeze-candidate-v1',
    freezeId: 'l4d7-r2-test',
    status: 'APPROVED',
    codeCommit: 'b'.repeat(40),
    caseSetSha256: sha('a'),
    evaluationPolicy: policy,
    validationReports: { evaluation: { policy: 'evaluation', path: reportPath } },
    approvedBy: 'owner',
    approvedAt: '2026-12-02T00:00:00Z',
    ...overrides.candidate,
  };
  const candidatePath = join(dir, 'candidate.json');
  await writeFile(candidatePath, JSON.stringify(candidate, null, 2));
  return { dir, candidatePath, reportPath };
}

describe('R2 candidate gate', () => {
  it('passes only when the actual report is a complete model run under the bound config', async () => {
    const { candidatePath } = await fixture();
    const result = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true });
    expect(result.errors).toEqual([]);
    expect(result.status).toBe('PASS');
    expect(Object.keys(result.reportHashes)).toHaveLength(1);
  });

  it('rejects fixture-only and incomplete coverage', async () => {
    for (const [label, override] of [
      ['fixture', { status: 'FIXTURE_ONLY' as const }],
      ['coverage', { coverage: { reviewedCases: 11, completeCases: 11, failedCases: 1, expectedHardCases: 7, legitimateCases: 5, hardFpDenominator: 5, hardFnDenominator: 7 } }],
    ] as const) {
      const { candidatePath } = await fixture({ report: override as Partial<R2Report> });
      const result = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true });
      expect(result.status, label).toBe('FAIL');
      expect(result.errors.some(error => error.startsWith(label === 'fixture' ? 'NOT_MODEL_RUN' : 'COVERAGE_')), label).toBe(true);
    }
  });

  it('rejects lowered thresholds instead of trusting passed=true', async () => {
    const { candidatePath } = await fixture({ report: { thresholds: { precision: 0.5, recall: 0.5, hardFalsePositiveRate: 0.5, passed: true } } });
    const result = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true });
    expect(result.errors).toContain('THRESHOLDS_CHANGED:evaluation');
  });

  it('rejects a config or case-set drift', async () => {
    const { candidatePath } = await fixture({ report: { caseSetSha256: sha('d') } });
    const result = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true });
    expect(result.errors).toContain('CASE_SET_SHA_MISMATCH:evaluation');
    const drift = await fixture({ candidate: { evaluationPolicy: { ...policy, configSha256: sha('e') } } });
    const driftResult = await verifyR2Gate({ candidatePath: drift.candidatePath, repoRoot: '/', worktreeClean: true });
    expect(driftResult.errors).toContain('CONFIG_SHA_MISMATCH:evaluation');
  });

  it('requires an explicit human approval and a clean worktree in formal mode', async () => {
    const { candidatePath } = await fixture({ candidate: { status: 'CANDIDATE_NOT_APPROVED', approvedBy: '', approvedAt: '' } });
    const result = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: false });
    expect(result.errors).toEqual(expect.arrayContaining(['APPROVER_REQUIRED', 'APPROVED_BY_REQUIRED', 'APPROVAL_TIME_REQUIRED', 'WORKTREE_NOT_CLEAN']));
    const candidateOnly = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true, requireApproved: false });
    expect(candidateOnly.errors).not.toContain('APPROVER_REQUIRED');
  });

  it('binds candidate and report to the actual HEAD commit', async () => {
    const { candidatePath } = await fixture();
    const result = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true, headCommit: 'd'.repeat(40) });
    expect(result.errors).toContain('CODE_COMMIT_MISMATCH');
    const reportDrift = await fixture({ report: { contract: { ...policy, configSha256: sha('c'), codeCommit: 'e'.repeat(40) } } });
    const drift = await verifyR2Gate({ candidatePath: reportDrift.candidatePath, repoRoot: '/', worktreeClean: true });
    expect(drift.errors).toContain('REPORT_CODE_COMMIT_MISMATCH:evaluation');
  });

  it('requires a separate runtime report when a runtime policy is declared', async () => {
    const { candidatePath } = await fixture({ candidate: { runtimePolicy: { ...policy, architecture: 'C_HYBRID' } } });
    const result = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true });
    expect(result.errors).toContain('RUNTIME_REPORT_REQUIRED');
  });

  it('rejects a missing report file rather than accepting a SHA string', async () => {
    const { candidatePath, reportPath } = await fixture();
    const candidate = JSON.parse(await import('node:fs/promises').then(fs => fs.readFile(candidatePath, 'utf8'))) as R2GateCandidate;
    candidate.validationReports.evaluation.path = reportPath.replace(/report\.json$/, 'missing.json');
    await writeFile(candidatePath, JSON.stringify(candidate));
    const result = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true });
    expect(result.errors).toContain('REPORT_MISSING:evaluation');
  });

  it('verifies the real V-final report bytes, one-time seal and pass evidence', async () => {
    const { dir, candidatePath } = await fixture();
    const vPath = join(dir, 'vfinal.json');
    const vText = JSON.stringify(report({
      caseCount: 24,
      coverage: { reviewedCases: 24, completeCases: 24, failedCases: 0, expectedHardCases: 14, legitimateCases: 10, hardFpDenominator: 10, hardFnDenominator: 14 },
    }), null, 2);
    await writeFile(vPath, vText);
    const hash = createHash('sha256').update(vText).digest('hex');
    const candidate = JSON.parse(await readFile(candidatePath, 'utf8')) as R2GateCandidate;
    candidate.vFinal = { sealed: true, attemptCount: 1, reportPath: vPath, reportSha256: hash };
    await writeFile(candidatePath, JSON.stringify(candidate, null, 2));
    const ok = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true });
    expect(ok.status).toBe('PASS');

    candidate.vFinal.attemptCount = 2;
    await writeFile(candidatePath, JSON.stringify(candidate, null, 2));
    const twice = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true });
    expect(twice.errors).toContain('VFINAL_NOT_ONCE');

    candidate.vFinal.attemptCount = 1;
    candidate.vFinal.reportSha256 = sha('f');
    await writeFile(candidatePath, JSON.stringify(candidate, null, 2));
    const tampered = await verifyR2Gate({ candidatePath, repoRoot: '/', worktreeClean: true });
    expect(tampered.errors).toContain('VFINAL_REPORT_HASH');
  });
});
