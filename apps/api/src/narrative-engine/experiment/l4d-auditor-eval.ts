/**
 * L4d semantic-auditor validation metrics.
 *
 * Hard factual violations are the primary metric. Soft advisories on legal
 * epistemic frames are reported separately: they are useful review signals,
 * not evidence that the auditor found a world-state contradiction.
 *
 * A failed or malformed auditor response is an engineering failure, not a
 * negative literary judgement. It is excluded from TP/FP/FN and makes the whole
 * report INCONCLUSIVE; the thresholds cannot pass with incomplete coverage.
 */
import { projectNarrativeState } from '../project.js';
import { projectForAuditor, SEMANTIC_AUDIT_PROJECTION_VERSION } from '../visibility.js';
import { compareSemanticClaims, SEMANTIC_COMPARATOR_VERSION, type SemanticAuditor } from '../semantic.js';
import { SEMANTIC_AUDITOR_PROMPT_VERSION } from './l4d-semantic-auditor.js';
import { authoritativeTrace } from './l4d-contract.js';
import type { L4dAuditorCase } from './l4d-auditor-cases.js';

export type L4dAuditorCaseResult = {
  caseId: string;
  category: string;
  evaluated: boolean;
  claims: number;
  actualHard: readonly string[];
  actualSoft: readonly string[];
  expectedHard: readonly string[];
  expectedSoft: readonly string[];
  hardTp: readonly string[];
  hardFp: readonly string[];
  hardFn: readonly string[];
  hardFalsePositive: boolean;
  anyFlagFalsePositive: boolean;
  error: string | null;
};

export type L4dAuditorReport = {
  schemaVersion: 'jx-narrative-l4d-auditor-report-v1';
  status: 'FIXTURE_ONLY' | 'MODEL_RUN' | 'INCONCLUSIVE';
  auditor: string;
  auditorContract: {
    projectionVersion: string;
    promptVersion: string;
    comparatorVersion: string;
  };
  caseSet: 'BUILTIN_FIXTURE' | 'HOLDOUT_DEV' | 'HOLDOUT_FINAL';
  caseSetSha256: string | null;
  caseCount: number;
  coverage: {
    evaluatedCases: number;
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
  thresholds: { precision: number; recall: number; hardFalsePositiveRate: number; passed: boolean };
  uncertainty: string;
  categories: Record<string, { cases: number; hardTp: number; hardFp: number; hardFn: number }>;
  cases: readonly L4dAuditorCaseResult[];
};

export async function evaluateSemanticAuditor(input: {
  auditor: SemanticAuditor;
  cases: readonly L4dAuditorCase[];
  auditorLabel: string;
  fixtureOnly: boolean;
  caseSet?: L4dAuditorReport['caseSet'];
  caseSetSha256?: string | null;
  contract?: L4dAuditorReport['auditorContract'];
}): Promise<L4dAuditorReport> {
  const results: L4dAuditorCaseResult[] = [];
  for (const testCase of input.cases) {
    try {
      const state = projectNarrativeState(testCase.world, testCase.scene);
      const claims = await input.auditor({ state: projectForAuditor(state), prose: testCase.prose });
      const violations = compareSemanticClaims(claims, {
        prose: testCase.prose,
        state,
        trace: authoritativeTrace(state),
        strict: true,
      });
      const actualHard: string[] = unique(violations.filter(row => row.severity === 'hard').map(row => String(row.code)));
      const actualSoft: string[] = unique(violations.filter(row => row.severity === 'soft').map(row => String(row.code)));
      const expectedHard = unique(testCase.expectedHard);
      const expectedSoft = unique(testCase.expectedSoft ?? []);
      const hardTp = expectedHard.filter(code => actualHard.includes(code));
      const hardFp = actualHard.filter(code => !expectedHard.includes(code));
      const hardFn = expectedHard.filter(code => !actualHard.includes(code));
      results.push({
        caseId: testCase.caseId,
        category: testCase.category,
        evaluated: true,
        claims: claims.length,
        actualHard,
        actualSoft,
        expectedHard,
        expectedSoft,
        hardTp,
        hardFp,
        hardFn,
        hardFalsePositive: expectedHard.length === 0 && actualHard.length > 0,
        anyFlagFalsePositive: expectedHard.length === 0 && expectedSoft.length === 0 && (actualHard.length + actualSoft.length) > 0,
        error: null,
      });
    } catch (error) {
      results.push({
        caseId: testCase.caseId,
        category: testCase.category,
        evaluated: false,
        claims: 0,
        actualHard: [],
        actualSoft: [],
        expectedHard: unique(testCase.expectedHard),
        expectedSoft: unique(testCase.expectedSoft ?? []),
        hardTp: [],
        hardFp: [],
        hardFn: [],
        hardFalsePositive: false,
        anyFlagFalsePositive: false,
        error: error instanceof Error ? error.message : 'AUDITOR_ERROR',
      });
    }
  }

  const evaluated = results.filter(row => row.evaluated);
  const failed = results.filter(row => !row.evaluated);
  const tp = evaluated.reduce((sum, row) => sum + row.hardTp.length, 0);
  const fp = evaluated.reduce((sum, row) => sum + row.hardFp.length, 0);
  const fn = evaluated.reduce((sum, row) => sum + row.hardFn.length, 0);
  const presoft = evaluated.reduce((sum, row) => sum + row.expectedSoft.filter(code => row.actualSoft.includes(code)).length, 0);
  const softFp = evaluated.reduce((sum, row) => sum + row.actualSoft.filter(code => !row.expectedSoft.includes(code)).length, 0);
  const softFn = evaluated.reduce((sum, row) => sum + row.expectedSoft.filter(code => !row.actualSoft.includes(code)).length, 0);
  const legitimate = evaluated.filter(row => row.expectedHard.length === 0);
  const legitimateWithSoft = legitimate.filter(row => row.expectedSoft.length === 0);
  const hardFalsePositiveRate = legitimate.length ? legitimate.filter(row => row.hardFalsePositive).length / legitimate.length : 0;
  const anyFlagFalsePositiveRate = legitimateWithSoft.length
    ? legitimateWithSoft.filter(row => row.anyFlagFalsePositive).length / legitimateWithSoft.length
    : 0;
  const precision = tp + fp === 0 ? 1 : tp / (tp + fp);
  const recall = tp + fn === 0 ? 1 : tp / (tp + fn);
  const f1 = precision + recall === 0 ? 0 : 2 * precision * recall / (precision + recall);
  const categories: L4dAuditorReport['categories'] = {};
  for (const row of evaluated) {
    const bucket = categories[row.category] ?? { cases: 0, hardTp: 0, hardFp: 0, hardFn: 0 };
    bucket.cases += 1;
    bucket.hardTp += row.hardTp.length;
    bucket.hardFp += row.hardFp.length;
    bucket.hardFn += row.hardFn.length;
    categories[row.category] = bucket;
  }
  const thresholds = { precision: 0.95, recall: 0.9, hardFalsePositiveRate: 0.05 };
  const coverageComplete = failed.length === 0 && evaluated.length === results.length;
  return {
    schemaVersion: 'jx-narrative-l4d-auditor-report-v1',
    status: !coverageComplete ? 'INCONCLUSIVE' : input.fixtureOnly ? 'FIXTURE_ONLY' : 'MODEL_RUN',
    auditor: input.auditorLabel,
    auditorContract: input.contract ?? {
      projectionVersion: SEMANTIC_AUDIT_PROJECTION_VERSION,
      promptVersion: SEMANTIC_AUDITOR_PROMPT_VERSION,
      comparatorVersion: SEMANTIC_COMPARATOR_VERSION,
    },
    caseSet: input.caseSet ?? 'BUILTIN_FIXTURE',
    caseSetSha256: input.caseSetSha256 ?? null,
    caseCount: results.length,
    coverage: {
      evaluatedCases: evaluated.length,
      failedCases: failed.length,
      expectedHardCases: evaluated.filter(row => row.expectedHard.length > 0).length,
      legitimateCases: legitimate.length,
      hardFpDenominator: legitimate.length,
      hardFnDenominator: evaluated.filter(row => row.expectedHard.length > 0).length,
    },
    hard: { tp, fp, fn, precision, recall, f1 },
    soft: { tp: presoft, fp: softFp, fn: softFn },
    hardFalsePositiveRate,
    anyFlagFalsePositiveRate,
    thresholds: {
      ...thresholds,
      passed: coverageComplete
        && precision >= thresholds.precision
        && recall >= thresholds.recall
        && hardFalsePositiveRate <= thresholds.hardFalsePositiveRate,
    },
    uncertainty: '12-case validation is a screening check, not a precise estimate; report the exact case count and do not claim confidence beyond this sample.',
    categories,
    cases: results,
  };
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}
