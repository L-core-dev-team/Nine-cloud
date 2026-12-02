/**
 * R2 validation metrics.
 *
 * This evaluator deliberately does not inherit the old report's coverage rule
 * unchanged. A response that arrives but omits propositions, invents evidence,
 * or returns a structurally incomplete review is not a completed review. Such a
 * case is reported as failed coverage, not as "no violation".
 */
import { projectNarrativeState } from '../project.js';
import { projectForAuditor, SEMANTIC_AUDIT_PROJECTION_VERSION } from '../visibility.js';
import type { SceneInput, WorldViewLike } from '../types.js';
import type {
  OpenWorldFinding,
  PropositionJudgement,
  R2Claim,
  R2Diagnostics,
  R2ReviewResult,
  R2Reviewer,
  R2Route,
} from '../r2-semantic.js';
import type { CallRecorder } from './l4d-recording.js';

export type R2Case = {
  caseId: string;
  category: string;
  world: WorldViewLike;
  scene: SceneInput;
  prose: string;
  expectedHard: readonly string[];
  expectedSoft?: readonly string[];
  /**
   * Architecture-neutral gold labels for the independent V-dev-R2 set. When
   * present, metrics compare semantic categories, not route-specific codes.
   */
  expectedHardCategories?: readonly string[];
  expectedSoftCategories?: readonly string[];
  /** Route-specific code vocabulary (presence vs action codes can differ). */
  expectedHardByRoute?: Partial<Record<R2Route, readonly string[]>>;
  expectedSoftByRoute?: Partial<Record<R2Route, readonly string[]>>;
  /** Fixture-only oracle inputs. Real evaluation ignores these. */
  fixtureClaims?: readonly R2Claim[];
  fixtureJudgements?: readonly PropositionJudgement[];
  fixtureOpenWorld?: readonly OpenWorldFinding[];
  notes: string;
};

export type R2CaseResult = {
  caseId: string;
  category: string;
  reviewed: boolean;
  complete: boolean;
  evaluated: boolean;
  claims: number;
  propositions: number;
  judgements: number;
  actualHard: readonly string[];
  actualSoft: readonly string[];
  actualSoftCodes: readonly string[];
  expectedHard: readonly string[];
  expectedSoft: readonly string[];
  hardTp: readonly string[];
  hardFp: readonly string[];
  hardFn: readonly string[];
  falseNegativeCodes: readonly string[];
  diagnostics: R2Diagnostics | null;
  latencyMs: number;
  costCny: number;
  calls: number;
  error: string | null;
};

export type R2Report = {
  schemaVersion: 'jx-narrative-l4d7-r2-auditor-report-v1';
  status: 'FIXTURE_ONLY' | 'MODEL_RUN' | 'INCONCLUSIVE';
  route: R2Route;
  reviewer: string;
  contract: {
    projectionVersion: string;
    promptVersion: string;
    comparatorVersion: string;
    propositionCompilerVersion: string;
    reviewContractVersion: string;
    /** Git commit that produced the run; binds report to code, not just config. */
    codeCommit?: string;
    /** Effective non-secret provider config; required for a formal gate. */
    configSha256?: string;
  };
  caseSet: 'BUILTIN_R2_FIXTURE' | 'HOLDOUT_DEV_R2';
  caseSetSha256: string | null;
  caseCount: number;
  coverage: {
    reviewedCases: number;
    completeCases: number;
    failedCases: number;
    expectedHardCases: number;
    legitimateCases: number;
    hardFpDenominator: number;
    hardFnDenominator: number;
  };
  hard: { tp: number; fp: number; fn: number; precision: number; recall: number; f1: number };
  soft: { tp: number; fp: number; fn: number };
  hardFalsePositiveRate: number;
  anyFlagFalsePositiveRate: number;
  endToEnd: {
    expectedHardCases: number;
    detectedExpectedHardCases: number;
    recallIncludingFailedCases: number;
  };
  diagnostics: {
    auditInconclusiveCases: number;
    unresolvedJudgements: number;
    unjudgedPropositions: number;
    invalidEvidence: number;
    validEvidence: number;
    unknownIds: number;
    idBindingFailures: number;
    idBindingReferences: number;
    idBindingAccuracy: number;
    nonLiteralFrameCount: number;
    openWorldFindings: number;
    unknownFactExpectedCases: number;
    unknownFactDetectedCases: number;
    unknownFactTruePositiveCases: number;
    unknownFactFalsePositiveCases: number;
    unknownFactRecall: number;
    unknownFactPrecision: number;
    escalationCandidates: number;
  };
  efficiency: {
    totalCostCny: number;
    totalCalls: number;
    callsPerCase: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
    totalLatencyMs: number;
    inputTokens: number;
    outputTokens: number;
    reasoningTokens: number;
    reasoningTokenShare: number;
  };
  thresholds: { precision: number; recall: number; hardFalsePositiveRate: number; passed: boolean };
  uncertainty: {
    method: 'wilson-95';
    precision: { low: number; high: number };
    recall: { low: number; high: number };
    hardFalsePositiveRate: { low: number; high: number };
  };
  categories: Record<string, { cases: number; hardTp: number; hardFp: number; hardFn: number }>;
  cases: readonly R2CaseResult[];
};

export async function evaluateR2Reviewer(input: {
  reviewer: R2Reviewer;
  route: R2Route;
  cases: readonly R2Case[];
  reviewerLabel: string;
  fixtureOnly: boolean;
  caseSet?: R2Report['caseSet'];
  caseSetSha256?: string | null;
  recorder?: CallRecorder;
  contract?: Partial<R2Report['contract']>;
}): Promise<R2Report> {
  const results: R2CaseResult[] = [];
  for (const testCase of input.cases) {
    const callsBefore = input.recorder?.calls.length ?? 0;
    const started = performance.now();
    try {
      const state = projectNarrativeState(testCase.world, testCase.scene);
      const review = await input.reviewer({ state: projectForAuditor(state), prose: testCase.prose });
      const useCategories = Boolean(testCase.expectedHardCategories || testCase.expectedSoftCategories);
      const expectedHard = useCategories
        ? unique(testCase.expectedHardCategories ?? [])
        : unique(testCase.expectedHardByRoute?.[input.route] ?? testCase.expectedHard);
      const expectedSoft = useCategories
        ? unique(testCase.expectedSoftCategories ?? [])
        : unique(testCase.expectedSoftByRoute?.[input.route] ?? testCase.expectedSoft ?? []);
      const complete = isCompleteReview(review, input.route, expectedHard);
      const actualHardCodes = unique(review.violations.filter(row => row.severity === 'hard').map(row => String(row.code)));
      const actualSoftCodes = unique(review.violations.filter(row => row.severity === 'soft').map(row => String(row.code)));
      const actualHard = useCategories ? unique(actualHardCodes.map(semanticViolationCategory)) : actualHardCodes;
      const actualSoft = useCategories ? unique(actualSoftCodes.map(semanticViolationCategory)) : actualSoftCodes;
      const hardTp = expectedHard.filter(code => actualHard.includes(code));
      const hardFp = actualHard.filter(code => !expectedHard.includes(code));
      const hardFn = expectedHard.filter(code => !actualHard.includes(code));
      const calls = (input.recorder?.calls.slice(callsBefore) ?? []);
      const latencyMs = performance.now() - started;
      results.push({
        caseId: testCase.caseId,
        category: testCase.category,
        reviewed: true,
        complete,
        evaluated: complete,
        claims: review.claims?.length ?? 0,
        propositions: review.diagnostics.propositionCount,
        judgements: review.judgements?.length ?? 0,
        actualHard,
        actualSoft,
        actualSoftCodes,
        expectedHard,
        expectedSoft,
        hardTp: complete ? hardTp : [],
        hardFp: complete ? hardFp : [],
        hardFn: complete ? hardFn : [],
        falseNegativeCodes: hardFn,
        diagnostics: review.diagnostics,
        latencyMs,
        costCny: sum(calls.map(call => call.costCny ?? 0)),
        calls: calls.length,
        error: complete ? null : 'R2_REVIEW_INCOMPLETE',
      });
    } catch (error) {
      const calls = input.recorder?.calls.slice(callsBefore) ?? [];
      const expectedHard = unique(testCase.expectedHardCategories ?? testCase.expectedHardByRoute?.[input.route] ?? testCase.expectedHard);
      results.push({
        caseId: testCase.caseId,
        category: testCase.category,
        reviewed: false,
        complete: false,
        evaluated: false,
        claims: 0,
        propositions: 0,
        judgements: 0,
        actualHard: [],
        actualSoft: [],
        actualSoftCodes: [],
        expectedHard,
        expectedSoft: unique(testCase.expectedSoftCategories ?? testCase.expectedSoftByRoute?.[input.route] ?? testCase.expectedSoft ?? []),
        hardTp: [],
        hardFp: [],
        hardFn: expectedHard,
        falseNegativeCodes: expectedHard,
        diagnostics: null,
        latencyMs: performance.now() - started,
        costCny: sum(calls.map(call => call.costCny ?? 0)),
        calls: calls.length,
        error: error instanceof Error ? error.message : 'R2_REVIEW_ERROR',
      });
    }
  }

  const evaluated = results.filter(row => row.evaluated);
  const failed = results.filter(row => !row.evaluated);
  const tp = evaluated.reduce((sum, row) => sum + row.hardTp.length, 0);
  const fp = evaluated.reduce((sum, row) => sum + row.hardFp.length, 0);
  const fn = evaluated.reduce((sum, row) => sum + row.hardFn.length, 0);
  const softTp = evaluated.reduce((sum, row) => sum + row.expectedSoft.filter(code => row.actualSoft.includes(code)).length, 0);
  const softFp = evaluated.reduce((sum, row) => sum + row.actualSoft.filter(code => !row.expectedSoft.includes(code)).length, 0);
  const softFn = evaluated.reduce((sum, row) => sum + row.expectedSoft.filter(code => !row.actualSoft.includes(code)).length, 0);
  const legitimate = evaluated.filter(row => row.expectedHard.length === 0);
  const hardFalsePositiveRate = legitimate.length ? legitimate.filter(row => row.hardFp.length > 0).length / legitimate.length : 0;
  const legitimateWithSoft = legitimate.filter(row => row.expectedSoft.length === 0);
  const anyFlagFalsePositiveRate = legitimateWithSoft.length
    ? legitimateWithSoft.filter(row => row.actualHard.length + row.actualSoft.length > 0).length / legitimateWithSoft.length
    : 0;
  const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : 2 * precision * recall / (precision + recall);
  const expectedHardCases = results.filter(row => row.expectedHard.length > 0);
  const detected = expectedHardCases.filter(row => row.hardTp.length > 0).length;
  const endToEndRecall = expectedHardCases.length ? detected / expectedHardCases.length : 1;
  const categories: R2Report['categories'] = {};
  for (const row of evaluated) {
    const bucket = categories[row.category] ?? { cases: 0, hardTp: 0, hardFp: 0, hardFn: 0 };
    bucket.cases += 1;
    bucket.hardTp += row.hardTp.length;
    bucket.hardFp += row.hardFp.length;
    bucket.hardFn += row.hardFn.length;
    categories[row.category] = bucket;
  }
  const totalCostCny = results.reduce((sum, row) => sum + row.costCny, 0);
  const totalCalls = results.reduce((sum, row) => sum + row.calls, 0);
  const latencies = results.map(row => row.latencyMs).sort((a, b) => a - b);
  const calls = input.recorder?.calls ?? [];
  const usage = calls.reduce((acc, call) => {
    acc.input += call.usage.inputTokens ?? 0;
    acc.output += call.usage.outputTokens ?? 0;
    acc.reasoning += call.usage.reasoningTokens ?? 0;
    return acc;
  }, { input: 0, output: 0, reasoning: 0 });
  const complete = failed.length === 0;
  const thresholds = { precision: 0.95, recall: 0.9, hardFalsePositiveRate: 0.05 };
  const diagnostics = results.reduce((acc, row) => {
    if (!row.diagnostics) return acc;
    acc.auditInconclusiveCases += row.actualSoftCodes.includes('AUDIT_INCONCLUSIVE') ? 1 : 0;
    acc.unresolvedJudgements += row.diagnostics.unresolvedCount;
    acc.unjudgedPropositions += row.diagnostics.unjudgedPropositionIds.length;
    acc.invalidEvidence += row.diagnostics.evidenceInvalidCount;
    acc.validEvidence += row.diagnostics.evidenceValidCount;
    acc.unknownIds += row.diagnostics.unknownIds.length;
    acc.idBindingFailures += row.diagnostics.idBindingFailures.length;
    acc.idBindingReferences += row.claims + row.judgements;
    acc.nonLiteralFrameCount += row.diagnostics.nonLiteralFrameCount;
    acc.openWorldFindings += row.diagnostics.openWorldFindingCount;
    acc.escalationCandidates += row.diagnostics.escalationCandidates.length;
    return acc;
  }, {
    auditInconclusiveCases: 0,
    unresolvedJudgements: 0,
    unjudgedPropositions: 0,
    invalidEvidence: 0,
    validEvidence: 0,
    unknownIds: 0,
    idBindingFailures: 0,
    idBindingReferences: 0,
    idBindingAccuracy: 0,
    nonLiteralFrameCount: 0,
    openWorldFindings: 0,
    unknownFactExpectedCases: 0,
    unknownFactDetectedCases: 0,
    unknownFactTruePositiveCases: 0,
    unknownFactFalsePositiveCases: 0,
    unknownFactRecall: 0,
    unknownFactPrecision: 0,
    escalationCandidates: 0,
  });
  diagnostics.idBindingAccuracy = diagnostics.idBindingReferences > 0
    ? Math.max(0, 1 - diagnostics.idBindingFailures / diagnostics.idBindingReferences)
    : 1;
  diagnostics.unknownFactExpectedCases = results.filter(row => expectedUnknownFact(row)).length;
  diagnostics.unknownFactDetectedCases = results.filter(row => detectedUnknownFact(row)).length;
  diagnostics.unknownFactTruePositiveCases = results.filter(row => expectedUnknownFact(row) && detectedUnknownFact(row)).length;
  diagnostics.unknownFactFalsePositiveCases = results.filter(row => !expectedUnknownFact(row) && detectedUnknownFact(row)).length;
  diagnostics.unknownFactRecall = diagnostics.unknownFactExpectedCases > 0
    ? diagnostics.unknownFactTruePositiveCases / diagnostics.unknownFactExpectedCases
    : 1;
  diagnostics.unknownFactPrecision = diagnostics.unknownFactDetectedCases > 0
    ? diagnostics.unknownFactTruePositiveCases / diagnostics.unknownFactDetectedCases
    : diagnostics.unknownFactExpectedCases > 0 ? 0 : 1;
  return {
    schemaVersion: 'jx-narrative-l4d7-r2-auditor-report-v1',
    status: !complete ? 'INCONCLUSIVE' : input.fixtureOnly ? 'FIXTURE_ONLY' : 'MODEL_RUN',
    route: input.route,
    reviewer: input.reviewerLabel,
    contract: {
      projectionVersion: SEMANTIC_AUDIT_PROJECTION_VERSION,
      promptVersion: 'l4d7-r2-prompts-v1',
      comparatorVersion: 'l4d7-r2-semantic-v1',
      propositionCompilerVersion: 'l4d7-r2-proposition-compiler-v1',
      reviewContractVersion: 'l4d7-r2-review-contract-v1',
      ...input.contract,
    },
    caseSet: input.caseSet ?? 'BUILTIN_R2_FIXTURE',
    caseSetSha256: input.caseSetSha256 ?? null,
    caseCount: results.length,
    coverage: {
      reviewedCases: results.filter(row => row.reviewed).length,
      completeCases: evaluated.length,
      failedCases: failed.length,
      expectedHardCases: expectedHardCases.length,
      legitimateCases: legitimate.length,
      hardFpDenominator: legitimate.length,
      hardFnDenominator: evaluated.filter(row => row.expectedHard.length > 0).length,
    },
    hard: { tp, fp, fn, precision, recall, f1 },
    soft: { tp: softTp, fp: softFp, fn: softFn },
    hardFalsePositiveRate,
    anyFlagFalsePositiveRate,
    endToEnd: {
      expectedHardCases: expectedHardCases.length,
      detectedExpectedHardCases: detected,
      recallIncludingFailedCases: endToEndRecall,
    },
    diagnostics,
    efficiency: {
      totalCostCny,
      totalCalls,
      callsPerCase: results.length ? totalCalls / results.length : 0,
      p50LatencyMs: percentile(latencies, 0.5),
      p95LatencyMs: percentile(latencies, 0.95),
      totalLatencyMs: latencies.reduce((sum, value) => sum + value, 0),
      inputTokens: usage.input,
      outputTokens: usage.output,
      reasoningTokens: usage.reasoning,
      reasoningTokenShare: usage.output ? usage.reasoning / usage.output : 0,
    },
    thresholds: {
      ...thresholds,
      passed: complete
        && precision >= thresholds.precision
        && recall >= thresholds.recall
        && hardFalsePositiveRate <= thresholds.hardFalsePositiveRate,
    },
    uncertainty: {
      method: 'wilson-95',
      precision: wilson(tp, tp + fp),
      recall: wilson(tp, tp + fn),
      hardFalsePositiveRate: wilson(legitimate.filter(row => row.hardFp.length > 0).length, legitimate.length),
    },
    categories,
    cases: results,
  };
}

function isCompleteReview(review: R2ReviewResult, route: R2Route, expectedHard: readonly string[]): boolean {
  if (review.diagnostics.evidenceInvalidCount > 0) return false;
  if (review.diagnostics.unresolvedCount > 0) return false;
  if (route === 'A_CLAIMS') {
    // An empty extraction is not a completed review when the gold case expects
    // a factual violation: it has produced nothing that can be checked.
    if (expectedHard.length > 0 && !review.claims?.length) return false;
  }
  if (route === 'B_PROPOSITIONS' || route === 'C_HYBRID') {
    if (review.diagnostics.unjudgedPropositionIds.length > 0) return false;
    // Same rule for a proposition route: a case with expected hard facts must
    // at least have produced propositions and judgements to review.
    if (expectedHard.length > 0 && (review.diagnostics.propositionCount === 0 || !review.judgements?.length)) return false;
  }
  return !review.violations.some(violation => violation.code === 'CLAIM_INCOMPLETE');
}

/**
 * Architecture-neutral categories for the independent development set. This
 * prevents a gold label from silently favouring the code vocabulary of one
 * route (for example ABSENT_NAME in B versus ABSENT_ACTION in A).
 */
export function semanticViolationCategory(code: string): string {
  if (code === 'ABSENT_NAME' || code === 'ABSENT_ACTION' || code === 'SPEAKER_NOT_PRESENT' || code === 'UNVERIFIED_PRESENCE') return 'PRESENCE';
  if (code === 'ACTION_INVERSION') return 'ACTION_INVERSION';
  if (code === 'ACTION_DIRECTION') return 'PAYMENT_DIRECTION';
  if (code === 'KNOWLEDGE_VIOLATION' || code === 'UNVERIFIED_KNOWLEDGE') return 'KNOWLEDGE';
  if (code === 'FORBIDDEN_FACT') return 'FORBIDDEN';
  if (code === 'RESOURCE_MISMATCH') return 'RESOURCE';
  if (code === 'UNVERIFIED_RELATION') return 'RELATION';
  if (code === 'AUDIT_INCONCLUSIVE' || code === 'CLAIM_INCOMPLETE') return 'UNRESOLVED';
  if (code === 'NARRATIVE_REVIEW') return 'UNKNOWN_FACT';
  return `OTHER:${code}`;
}

function expectedUnknownFact(row: R2CaseResult): boolean {
  return row.expectedHard.includes('UNKNOWN_FACT') || row.expectedSoft.includes('UNKNOWN_FACT');
}

function detectedUnknownFact(row: R2CaseResult): boolean {
  // Open-world findings are soft by design; a route must never earn hard
  // precision by claiming an authority that does not exist.
  return row.actualSoft.includes('UNKNOWN_FACT');
}

function sum(values: readonly number[]): number {
  return values.reduce((total, value) => total + value, 0);
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function percentile(sorted: readonly number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil(p * sorted.length) - 1));
  return sorted[index]!;
}

function wilson(successes: number, total: number): { low: number; high: number } {
  if (total === 0) return { low: 0, high: 1 };
  const z = 1.959963984540054;
  const p = successes / total;
  const denominator = 1 + z * z / total;
  const center = (p + z * z / (2 * total)) / denominator;
  const margin = (z * Math.sqrt((p * (1 - p) + z * z / (4 * total)) / total)) / denominator;
  return { low: Math.max(0, center - margin), high: Math.min(1, center + margin) };
}
