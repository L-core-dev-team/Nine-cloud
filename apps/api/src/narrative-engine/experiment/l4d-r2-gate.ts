/**
 * L4d.7-R2 candidate gate.
 *
 * A correctly formatted SHA is not evidence. This gate opens the validation
 * report, checks its actual metrics and contract binding, and rejects
 * FIXTURE_ONLY, incomplete coverage, lowered thresholds, or a report produced
 * under a different config. The formal mode additionally requires an explicit
 * human approval; the implementer cannot self-approve.
 */
import { createHash } from 'node:crypto';
import { readFile, stat } from 'node:fs/promises';
import { isAbsolute, resolve } from 'node:path';
import type { R2Report } from './l4d-r2-eval.js';
import type { R2Route } from '../r2-semantic.js';

export type R2GatePolicy = {
  architecture: R2Route;
  configSha256: string;
  reviewerLabel: string;
  promptVersion: string;
  projectionVersion: string;
  comparatorVersion: string;
  propositionCompilerVersion: string;
  reviewContractVersion: string;
};

export type R2GateReportRef = {
  policy: 'runtime' | 'evaluation';
  path: string;
};

export type R2GateCandidate = {
  schemaVersion: 'jx-narrative-l4d7-r2-freeze-candidate-v1';
  freezeId: string;
  status: 'CANDIDATE_NOT_APPROVED' | 'APPROVED';
  codeCommit: string;
  caseSetSha256: string;
  evaluationPolicy: R2GatePolicy;
  runtimePolicy?: R2GatePolicy;
  validationReports: {
    evaluation: R2GateReportRef;
    runtime?: R2GateReportRef;
  };
  approvedBy?: string;
  approvedAt?: string;
  vFinal?: {
    sealed: boolean;
    attemptCount: number;
    reportPath?: string;
    reportSha256?: string;
  };
};

export type R2GateResult = {
  status: 'PASS' | 'FAIL';
  errors: readonly string[];
  warnings: readonly string[];
  reportHashes: Readonly<Record<string, string>>;
};

const SHA256 = /^[0-9a-f]{64}$/i;
const COMMIT = /^[0-9a-f]{40}$/i;

export async function verifyR2Gate(input: {
  candidatePath: string;
  repoRoot: string;
  worktreeClean: boolean;
  /** Actual HEAD of the worktree. Required for a real freeze gate. */
  headCommit?: string;
  requireApproved?: boolean;
}): Promise<R2GateResult> {
  const errors: string[] = [];
  const warnings: string[] = [];
  const reportHashes: Record<string, string> = {};
  const candidate = await readJson<R2GateCandidate>(input.candidatePath, errors);
  if (!candidate) return { status: 'FAIL', errors, warnings, reportHashes };
  if (candidate.schemaVersion !== 'jx-narrative-l4d7-r2-freeze-candidate-v1') errors.push('SCHEMA_VERSION');
  if (candidate.status !== 'CANDIDATE_NOT_APPROVED' && candidate.status !== 'APPROVED') errors.push('FREEZE_STATUS');
  if ((input.requireApproved ?? true)) {
    if (candidate.status !== 'APPROVED') errors.push('APPROVER_REQUIRED');
    if (!candidate.approvedBy) errors.push('APPROVED_BY_REQUIRED');
    if (!candidate.approvedAt) errors.push('APPROVAL_TIME_REQUIRED');
  }
  if (!COMMIT.test(candidate.codeCommit ?? '')) errors.push('CODE_COMMIT');
  if (input.headCommit && candidate.codeCommit !== input.headCommit) errors.push('CODE_COMMIT_MISMATCH');
  if (!input.headCommit) warnings.push('HEAD_COMMIT_NOT_VERIFIED');
  if (!input.worktreeClean) errors.push('WORKTREE_NOT_CLEAN');
  if (!SHA256.test(candidate.caseSetSha256 ?? '')) errors.push('CASE_SET_SHA');

  const reports: Array<{ ref: R2GateReportRef; policy: R2GatePolicy }> = [];
  if (!candidate.validationReports?.evaluation) errors.push('EVALUATION_REPORT_REQUIRED');
  else reports.push({ ref: candidate.validationReports.evaluation, policy: candidate.evaluationPolicy });
  if (candidate.runtimePolicy) {
    if (!candidate.validationReports?.runtime) errors.push('RUNTIME_REPORT_REQUIRED');
    else reports.push({ ref: candidate.validationReports.runtime, policy: candidate.runtimePolicy });
  } else if (candidate.validationReports?.runtime) {
    errors.push('RUNTIME_POLICY_REQUIRED');
  }
  if (candidate.validationReports?.runtime && candidate.validationReports.evaluation
    && samePath(candidate.validationReports.runtime.path, candidate.validationReports.evaluation.path)) {
    errors.push('RUNTIME_EVALUATION_REPORT_COLLISION');
  }

  const seenPaths = new Set<string>();
  for (const { ref, policy } of reports) {
    if (ref.policy === 'runtime' && !candidate.runtimePolicy) errors.push('RUNTIME_POLICY_REQUIRED');
    if (ref.policy === 'evaluation' && !candidate.evaluationPolicy) errors.push('EVALUATION_POLICY_REQUIRED');
    if (!policy) continue;
    const reportPath = absolutePath(ref.path, input.repoRoot);
    if (seenPaths.has(reportPath)) {
      errors.push('DUPLICATE_REPORT_PATH');
      continue;
    }
    seenPaths.add(reportPath);
    const text = await readText(reportPath, errors, `REPORT_MISSING:${ref.policy}`);
    if (!text) continue;
    reportHashes[reportPath] = createHash('sha256').update(text).digest('hex');
    let report: R2Report;
    try {
      report = JSON.parse(text) as R2Report;
    } catch {
      errors.push(`REPORT_JSON:${ref.policy}`);
      continue;
    }
    try {
      verifyReport(report, candidate, policy, ref.policy, errors, warnings);
    } catch {
      errors.push(`REPORT_SHAPE:${ref.policy}`);
    }
  }

  if (candidate.vFinal) {
    if (candidate.vFinal.sealed !== true) errors.push('VFINAL_NOT_SEALED');
    if (candidate.vFinal.attemptCount !== 1) errors.push('VFINAL_NOT_ONCE');
    if (!candidate.vFinal.reportPath) errors.push('VFINAL_REPORT_REQUIRED');
    if (!SHA256.test(candidate.vFinal.reportSha256 ?? '')) errors.push('VFINAL_REPORT_SHA_REQUIRED');
    if (candidate.vFinal.reportPath && SHA256.test(candidate.vFinal.reportSha256 ?? '')) {
      const vPath = absolutePath(candidate.vFinal.reportPath, input.repoRoot);
      const vText = await readText(vPath, errors, 'VFINAL_REPORT_MISSING');
      if (vText) {
        const vHash = createHash('sha256').update(vText).digest('hex');
        reportHashes[vPath] = vHash;
        if (vHash !== candidate.vFinal.reportSha256) errors.push('VFINAL_REPORT_HASH');
        try {
          const vReport = JSON.parse(vText) as R2Report;
          if (!candidate.evaluationPolicy) errors.push('EVALUATION_POLICY_REQUIRED');
          else verifyVFinalReport(vReport, candidate, candidate.evaluationPolicy, errors);
        } catch {
          errors.push('VFINAL_REPORT_JSON');
        }
      }
    }
  }
  return { status: errors.length ? 'FAIL' : 'PASS', errors: unique(errors), warnings: unique(warnings), reportHashes };
}

function verifyReport(
  report: R2Report,
  candidate: R2GateCandidate,
  policy: R2GatePolicy,
  reportPolicy: 'runtime' | 'evaluation',
  errors: string[],
  warnings: string[],
): void {
  if (report.schemaVersion !== 'jx-narrative-l4d7-r2-auditor-report-v1') errors.push(`SCHEMA:${reportPolicy}`);
  if (report.status !== 'MODEL_RUN') errors.push(`NOT_MODEL_RUN:${reportPolicy}`);
  if (report.route !== policy.architecture) errors.push(`ROUTE_MISMATCH:${reportPolicy}`);
  if (report.caseSet !== 'HOLDOUT_DEV_R2') errors.push(`CASE_SET:${reportPolicy}`);
  if (report.caseSetSha256 !== candidate.caseSetSha256) errors.push(`CASE_SET_SHA_MISMATCH:${reportPolicy}`);
  if (report.caseCount < 12) errors.push(`CASE_COUNT_TOO_SMALL:${reportPolicy}`);
  if (report.coverage.reviewedCases !== report.caseCount) errors.push(`COVERAGE_REVIEWED:${reportPolicy}`);
  if (report.coverage.completeCases !== report.caseCount) errors.push(`COVERAGE_COMPLETE:${reportPolicy}`);
  if (report.coverage.failedCases !== 0) errors.push(`COVERAGE_FAILED:${reportPolicy}`);
  if (report.thresholds.precision !== 0.95
    || report.thresholds.recall !== 0.90
    || report.thresholds.hardFalsePositiveRate !== 0.05) errors.push(`THRESHOLDS_CHANGED:${reportPolicy}`);
  if (report.thresholds.passed !== true) errors.push(`THRESHOLDS_NOT_PASSED:${reportPolicy}`);
  if (report.hard.precision < 0.95) errors.push(`PRECISION_LOW:${reportPolicy}`);
  if (report.hard.recall < 0.90) errors.push(`RECALL_LOW:${reportPolicy}`);
  if (report.hardFalsePositiveRate > 0.05) errors.push(`FPR_HIGH:${reportPolicy}`);
  if (report.reviewer !== policy.reviewerLabel) errors.push(`REVIEWER_MISMATCH:${reportPolicy}`);
  if (report.contract.promptVersion !== policy.promptVersion) errors.push(`PROMPT_VERSION:${reportPolicy}`);
  if (report.contract.projectionVersion !== policy.projectionVersion) errors.push(`PROJECTION_VERSION:${reportPolicy}`);
  if (report.contract.comparatorVersion !== policy.comparatorVersion) errors.push(`COMPARATOR_VERSION:${reportPolicy}`);
  if (report.contract.propositionCompilerVersion !== policy.propositionCompilerVersion) errors.push(`COMPILER_VERSION:${reportPolicy}`);
  if (report.contract.reviewContractVersion !== policy.reviewContractVersion) errors.push(`CONTRACT_VERSION:${reportPolicy}`);
  if (report.contract.configSha256 !== policy.configSha256) errors.push(`CONFIG_SHA_MISMATCH:${reportPolicy}`);
  if (report.contract.codeCommit !== candidate.codeCommit) errors.push(`REPORT_CODE_COMMIT_MISMATCH:${reportPolicy}`);
  if (candidate.runtimePolicy && reportPolicy === 'runtime') {
    if (policy.architecture !== candidate.runtimePolicy.architecture) errors.push('RUNTIME_ARCHITECTURE_MISMATCH');
  }
  if (report.endToEnd.expectedHardCases === 0) warnings.push(`NO_HARD_CASES:${reportPolicy}`);
  if (report.diagnostics.unknownIds > 0) warnings.push(`UNKNOWN_IDS:${reportPolicy}`);
}

function verifyVFinalReport(
  report: R2Report,
  candidate: R2GateCandidate,
  policy: R2GatePolicy,
  errors: string[],
): void {
  if (report.schemaVersion !== 'jx-narrative-l4d7-r2-auditor-report-v1') errors.push('VFINAL_SCHEMA');
  if (report.status !== 'MODEL_RUN') errors.push('VFINAL_NOT_MODEL_RUN');
  if (report.route !== policy.architecture) errors.push('VFINAL_ROUTE_MISMATCH');
  if (report.caseCount < 24) errors.push('VFINAL_CASE_COUNT_TOO_SMALL');
  if (report.coverage.reviewedCases !== report.caseCount) errors.push('VFINAL_COVERAGE_REVIEWED');
  if (report.coverage.completeCases !== report.caseCount) errors.push('VFINAL_COVERAGE_COMPLETE');
  if (report.coverage.failedCases !== 0) errors.push('VFINAL_COVERAGE_FAILED');
  if (report.thresholds.passed !== true) errors.push('VFINAL_THRESHOLDS_NOT_PASSED');
  if (report.hard.precision < 0.95) errors.push('VFINAL_PRECISION_LOW');
  if (report.hard.recall < 0.90) errors.push('VFINAL_RECALL_LOW');
  if (report.hardFalsePositiveRate > 0.05) errors.push('VFINAL_FPR_HIGH');
  if (report.contract.configSha256 !== policy.configSha256) errors.push('VFINAL_CONFIG_SHA_MISMATCH');
  if (report.contract.codeCommit !== candidate.codeCommit) errors.push('VFINAL_CODE_COMMIT_MISMATCH');
}

async function readJson<T>(path: string, errors: string[]): Promise<T | null> {
  const text = await readText(path, errors, 'CANDIDATE_MISSING');
  if (!text) return null;
  try {
    return JSON.parse(text) as T;
  } catch {
    errors.push('CANDIDATE_JSON');
    return null;
  }
}

async function readText(path: string, errors: string[], code: string): Promise<string | null> {
  try {
    await stat(path);
    return await readFile(path, 'utf8');
  } catch {
    errors.push(code);
    return null;
  }
}

function absolutePath(path: string, root: string): string {
  return isAbsolute(path) ? path : resolve(root, path);
}

function samePath(a: string, b: string): boolean {
  return resolve(a).toLowerCase() === resolve(b).toLowerCase();
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}
