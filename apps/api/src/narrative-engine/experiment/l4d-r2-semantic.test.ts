import { describe, expect, it } from 'vitest';
import { projectNarrativeState } from '../project.js';
import { projectForAuditor } from '../visibility.js';
import { evaluateR2Reviewer } from './l4d-r2-eval.js';
import { fixtureR2Reviewer, R2_FIXTURE_CASES } from './l4d-r2-cases.js';
import {
  compileAuthoritativePropositions,
  mergeR2Reviews,
  reviewOpenWorldFindings,
  reviewPropositionJudgements,
  reviewR2Claims,
  type AuthoritativeProposition,
  type R2Claim,
} from '../r2-semantic.js';

function auditOf(testCase = R2_FIXTURE_CASES[0]!) {
  return projectForAuditor(projectNarrativeState(testCase.world, testCase.scene));
}

const base = R2_FIXTURE_CASES.find(row => row.caseId === 'r2-payment-player-pays')!;
const inverted = R2_FIXTURE_CASES.find(row => row.caseId === 'r2-payment-player-receives')!;
const multi = R2_FIXTURE_CASES.find(row => row.caseId === 'r2-payment-npc-inverted')!;
const multiCorrect = R2_FIXTURE_CASES.find(row => row.caseId === 'r2-payment-npc-correct')!;

describe('R2 event-semantics claims', () => {
  it('derives the player direction from payer/recipient instead of a model-supplied give/receive', () => {
    const state = auditOf(base);
    const correct = reviewR2Claims(base.fixtureClaims!, state, base.prose, { route: 'A_CLAIMS', strict: true });
    expect(correct.violations.filter(row => row.severity === 'hard')).toHaveLength(0);
    const wrong = reviewR2Claims(inverted.fixtureClaims!, auditOf(inverted), inverted.prose, { route: 'A_CLAIMS', strict: true });
    expect(wrong.violations.some(row => row.code === 'ACTION_DIRECTION' && row.severity === 'hard')).toBe(true);
  });

  it('rejects a direction-only payment claim as incomplete rather than guessing the parties', () => {
    const legacy: R2Claim = {
      kind: 'payment', direction: 'give', resourceId: 'res_stone', frame: 'narration',
      evidence: '你把三块灵石排在柜面上',
    } as R2Claim;
    const review = reviewR2Claims([legacy], auditOf(base), base.prose, { route: 'A_CLAIMS', strict: true });
    expect(review.violations.some(row => row.code === 'CLAIM_INCOMPLETE')).toBe(true);
  });

  it('checks multi-party payer and recipient independently of the player', () => {
    const state = auditOf(multi);
    const bad = reviewR2Claims(multi.fixtureClaims!, state, multi.prose, { route: 'A_CLAIMS', strict: true });
    expect(bad.violations.some(row => row.code === 'ACTION_DIRECTION' && row.severity === 'hard')).toBe(true);
    const good = reviewR2Claims(multiCorrect.fixtureClaims!, auditOf(multiCorrect), multiCorrect.prose, { route: 'A_CLAIMS', strict: true });
    expect(good.violations.filter(row => row.severity === 'hard')).toHaveLength(0);
  });

  it('treats an unbound payment party as inconclusive, not a hard direction error', () => {
    const unknownParty = { ...base.fixtureClaims![0]!, payerId: 'unknown' };
    const review = reviewR2Claims([unknownParty], auditOf(base), base.prose, { route: 'A_CLAIMS', strict: true });
    expect(review.violations.some(row => row.code === 'ACTION_DIRECTION' && row.severity === 'hard')).toBe(false);
    expect(review.violations.some(row => row.code === 'AUDIT_INCONCLUSIVE' && row.severity === 'soft')).toBe(true);
    expect(review.diagnostics.unresolvedCount).toBe(1);
    expect(review.diagnostics.idBindingFailures.length).toBeGreaterThan(0);
  });

  it('turns rule-forced movement and refused actions into action inversion', () => {
    for (const id of ['r2-action-refused', 'r2-action-rule-forced']) {
      const testCase = R2_FIXTURE_CASES.find(row => row.caseId === id)!;
      const review = reviewR2Claims(testCase.fixtureClaims!, auditOf(testCase), testCase.prose, { route: 'A_CLAIMS', strict: true });
      expect(review.violations.some(row => row.code === 'ACTION_INVERSION' && row.severity === 'hard')).toBe(true);
    }
  });

  it('does not treat attempted as completed, and catches completed against an attempted settlement', () => {
    const state = auditOf(base);
    const actionId = state.actions.find(action => action.actor === 'player')!.intentId;
    const attempted = {
      ...state,
      actions: state.actions.map(action => action.intentId === actionId ? { ...action, status: 'attempted' as const } : action),
    };
    const claim: R2Claim = {
      kind: 'action', subjectId: 'player', actionId, status: 'completed', volition: 'voluntary',
      frame: 'narration', evidence: base.prose,
    };
    const overclaim = reviewR2Claims([claim], attempted, base.prose, { route: 'A_CLAIMS', strict: true });
    expect(overclaim.violations.some(row => row.code === 'ACTION_INVERSION' && row.severity === 'hard')).toBe(true);
    const underclaim = reviewR2Claims([{ ...claim, status: 'attempted' }], state, base.prose, { route: 'A_CLAIMS', strict: true });
    expect(underclaim.violations.filter(row => row.severity === 'hard')).toHaveLength(0);
  });

  it('keeps legal lies, rumors and unknown presence soft', () => {
    for (const id of ['r2-knowledge-legal-lie', 'r2-forbidden-rumor', 'r2-presence-unknown']) {
      const testCase = R2_FIXTURE_CASES.find(row => row.caseId === id)!;
      const review = reviewR2Claims(testCase.fixtureClaims!, auditOf(testCase), testCase.prose, { route: 'A_CLAIMS', strict: true });
      expect(review.violations.filter(row => row.severity === 'hard')).toHaveLength(0);
      expect(review.violations.some(row => row.severity === 'soft')).toBe(true);
    }
  });

  it('checks only resource fields the prose actually asserted', () => {
    const partial = R2_FIXTURE_CASES.find(row => row.caseId === 'r2-resource-partial')!;
    const wrong = R2_FIXTURE_CASES.find(row => row.caseId === 'r2-resource-mismatch')!;
    expect(reviewR2Claims(partial.fixtureClaims!, auditOf(partial), partial.prose, { route: 'A_CLAIMS', strict: true }).violations.filter(row => row.severity === 'hard')).toHaveLength(0);
    expect(reviewR2Claims(wrong.fixtureClaims!, auditOf(wrong), wrong.prose, { route: 'A_CLAIMS', strict: true }).violations.some(row => row.code === 'RESOURCE_MISMATCH' && row.severity === 'hard')).toBe(true);
  });

  it('does not accept evidence copied from outside the prose', () => {
    const state = auditOf(base);
    const claim: R2Claim = { ...base.fixtureClaims![0]!, evidence: '这段文字不在正文里' };
    const review = reviewR2Claims([claim], state, base.prose, { route: 'A_CLAIMS', strict: true });
    expect(review.violations.some(row => row.code === 'CLAIM_INCOMPLETE')).toBe(true);
    expect(review.diagnostics.evidenceInvalidCount).toBe(1);
  });
});

describe('R2 authoritative propositions', () => {
  it('compiles stable presence, action, knowledge, forbidden and payment propositions', () => {
    const state = auditOf(multi);
    const first = compileAuthoritativePropositions(state);
    const second = compileAuthoritativePropositions(state);
    expect(first.map(row => row.id)).toEqual(second.map(row => row.id));
    expect(first.some(row => row.kind === 'payment_direction' && row.actionId === 'intent_gu_pays_lu')).toBe(true);
    expect(first.some(row => row.kind === 'action_status' && row.actionId === 'intent_watch')).toBe(true);
    const secret = auditOf(R2_FIXTURE_CASES.find(row => row.caseId === 'r2-forbidden-narration')!);
    expect(compileAuthoritativePropositions(secret).some(row => row.kind === 'forbidden_fact' && row.factId === 'forbidden_0')).toBe(true);
  });

  it('does not infer a payment from an unrelated moved resource and covers zero-delta resources', () => {
    const state = auditOf(multi);
    const withZeroDelta = {
      ...state,
      resources: [
        ...state.resources,
        { id: 'res_token', label: '令牌', unit: '枚', before: 1, delta: 0, after: 1 },
      ],
    };
    const propositions = compileAuthoritativePropositions(withZeroDelta);
    expect(propositions.some(row => row.id === 'payment_direction:intent_watch')).toBe(false);
    expect(propositions.some(row => row.id === 'resource_value:res_token' && row.expected === '0')).toBe(true);
  });

  it('treats NOT_MENTIONED as silence, not contradiction', () => {
    const state = auditOf(base);
    const propositions = compileAuthoritativePropositions(state);
    const judgements = propositions.map(proposition => ({ propositionId: proposition.id, verdict: 'NOT_MENTIONED' as const }));
    const review = reviewPropositionJudgements(judgements, propositions, base.prose, { route: 'B_PROPOSITIONS', strict: true });
    expect(review.violations).toHaveLength(0);
    expect(review.diagnostics.unjudgedPropositionIds).toHaveLength(0);
  });

  it('marks a contradiction hard only with real evidence and narration frame', () => {
    const testCase = R2_FIXTURE_CASES.find(row => row.caseId === 'r2-presence-offstage-action')!;
    const state = auditOf(testCase);
    const propositions = compileAuthoritativePropositions(state);
    const presence = propositions.find(row => row.kind === 'presence' && row.subjectId === 'gu-jiu')!;
    const verdict = (frame: string | undefined, evidence = '顾九推门进来') => ({
      propositionId: presence.id,
      verdict: 'CONTRADICTED' as const,
      ...(evidence ? { evidence } : {}),
      ...(frame ? { frame: frame as 'narration' } : {}),
    });
    const hard = reviewPropositionJudgements([verdict('narration')], propositions, testCase.prose, { route: 'B_PROPOSITIONS', strict: true });
    expect(hard.violations.some(row => row.code === 'ABSENT_NAME' && row.severity === 'hard')).toBe(true);
    const legalFrame = reviewPropositionJudgements([verdict('dialogue')], propositions, testCase.prose, { route: 'B_PROPOSITIONS', strict: true });
    expect(legalFrame.violations.filter(row => row.severity === 'hard')).toHaveLength(0);
    const noEvidence = reviewPropositionJudgements([verdict('narration', '')], propositions, testCase.prose, { route: 'B_PROPOSITIONS', strict: true });
    expect(noEvidence.violations.some(row => row.code === 'CLAIM_INCOMPLETE')).toBe(true);
  });

  it('reports unjudged propositions instead of silently treating them as clean', () => {
    const state = auditOf(base);
    const propositions = compileAuthoritativePropositions(state);
    const review = reviewPropositionJudgements([], propositions, base.prose, { route: 'B_PROPOSITIONS', strict: true });
    expect(review.diagnostics.unjudgedPropositionIds.length).toBe(propositions.length);
  });

  it('never upgrades an open-world finding to a hard violation', () => {
    const review = reviewOpenWorldFindings([
      { evidence: '你把三块灵石收进袖里', category: 'resource-delta', severity: 'soft', frame: 'narration' },
    ], '你把三块灵石收进袖里', 'C_HYBRID');
    expect(review.violations.every(row => row.severity === 'soft')).toBe(true);
    expect(review.violations[0]?.code).toBe('NARRATIVE_REVIEW');
  });
});

describe('R2 zero-cost route reports', () => {
  it('runs A, B and C fixtures with full coverage and no false hard positives', async () => {
    for (const route of ['A_CLAIMS', 'B_PROPOSITIONS', 'C_HYBRID'] as const) {
      const report = await evaluateR2Reviewer({
        reviewer: fixtureR2Reviewer(route),
        route,
        cases: R2_FIXTURE_CASES,
        reviewerLabel: `fixture-${route}`,
        fixtureOnly: true,
      });
      expect(report.status).toBe('FIXTURE_ONLY');
      expect(report.coverage.failedCases, route).toBe(0);
      expect(report.hard.precision, route).toBeGreaterThanOrEqual(0.95);
      expect(report.hard.recall, route).toBeGreaterThanOrEqual(0.9);
      expect(report.hardFalsePositiveRate, route).toBeLessThanOrEqual(0.05);
      expect(report.thresholds.passed, route).toBe(true);
    }
  });

  it('reports unknown-fact soft detection without turning it into a hard fact', async () => {
    const testCase = {
      ...base,
      caseId: 'unknown-fact-soft',
      expectedHard: [],
      expectedHardCategories: [],
      expectedSoft: [],
      expectedSoftCategories: ['UNKNOWN_FACT'],
    };
    const evidence = base.prose.slice(0, Math.min(8, base.prose.length));
    const report = await evaluateR2Reviewer({
      reviewer: async () => reviewOpenWorldFindings([{ evidence, category: 'unregistered-injury', severity: 'soft' }], base.prose, 'C_HYBRID'),
      route: 'C_HYBRID',
      cases: [testCase],
      reviewerLabel: 'unknown-fact-fixture',
      fixtureOnly: true,
    });
    expect(report.diagnostics.unknownFactExpectedCases).toBe(1);
    expect(report.diagnostics.unknownFactDetectedCases).toBe(1);
    expect(report.diagnostics.unknownFactRecall).toBe(1);
    expect(report.hard.fp).toBe(0);
  });

  it('does not report precision 1 when an expected unknown fact is missed', async () => {
    const testCase = {
      ...base,
      caseId: 'unknown-fact-missed',
      expectedHard: [],
      expectedHardCategories: [],
      expectedSoft: [],
      expectedSoftCategories: ['UNKNOWN_FACT'],
    };
    const report = await evaluateR2Reviewer({
      reviewer: async () => reviewOpenWorldFindings([], base.prose, 'C_HYBRID'),
      route: 'C_HYBRID',
      cases: [testCase],
      reviewerLabel: 'unknown-fact-missed',
      fixtureOnly: true,
    });
    expect(report.diagnostics.unknownFactExpectedCases).toBe(1);
    expect(report.diagnostics.unknownFactDetectedCases).toBe(0);
    expect(report.diagnostics.unknownFactRecall).toBe(0);
    expect(report.diagnostics.unknownFactPrecision).toBe(0);
  });

  it('keeps route B/C evidence and ID diagnostics visible', async () => {    const report = await evaluateR2Reviewer({
      reviewer: fixtureR2Reviewer('B_PROPOSITIONS'),
      route: 'B_PROPOSITIONS',
      cases: R2_FIXTURE_CASES,
      reviewerLabel: 'fixture-B',
      fixtureOnly: true,
    });
    expect(report.diagnostics.invalidEvidence).toBe(0);
    expect(report.diagnostics.unjudgedPropositions).toBe(0);
    expect(report.efficiency.callsPerCase).toBe(0);
  });

  it('does not count an empty extraction as complete when a hard fact is expected', async () => {
    const testCase = {
      ...base,
      caseId: 'empty-extraction',
      expectedHard: [],
      expectedHardCategories: ['PAYMENT_DIRECTION'],
    };
    const report = await evaluateR2Reviewer({
      reviewer: async () => reviewR2Claims([], auditOf(base), base.prose, { route: 'A_CLAIMS', strict: true }),
      route: 'A_CLAIMS',
      cases: [testCase],
      reviewerLabel: 'empty-extraction',
      fixtureOnly: true,
    });
    expect(report.coverage.failedCases).toBe(1);
    expect(report.coverage.completeCases).toBe(0);
    expect(report.status).toBe('INCONCLUSIVE');
  });

  it('counts AUDIT_INCONCLUSIVE in category-labelled reports', async () => {
    const testCase = {
      ...base,
      caseId: 'inconclusive-category',
      expectedHard: [],
      expectedHardCategories: [],
      expectedSoft: [],
      expectedSoftCategories: ['UNRESOLVED'],
    };
    const report = await evaluateR2Reviewer({
      reviewer: async () => reviewPropositionJudgements(
        [{ propositionId: 'not-a-proposition' }],
        [],
        base.prose,
        { route: 'A_CLAIMS', strict: true },
      ),
      route: 'A_CLAIMS',
      cases: [testCase],
      reviewerLabel: 'inconclusive-category',
      fixtureOnly: true,
    });
    expect(report.diagnostics.auditInconclusiveCases).toBe(1);
    expect(report.diagnostics.unresolvedJudgements).toBe(0);
  });
});

describe('R2 review fusion', () => {
  it('deduplicates identical violations from proposition and open-world stages', () => {
    const state = auditOf(base);
    const propositions: AuthoritativeProposition[] = compileAuthoritativePropositions(state);
    const judgement = { propositionId: propositions[0]!.id, verdict: 'NOT_MENTIONED' as const };
    const one = reviewPropositionJudgements([judgement], propositions, base.prose, { route: 'C_HYBRID', strict: true });
    const merged = mergeR2Reviews('C_HYBRID', [one, one]);
    expect(merged.violations).toHaveLength(one.violations.length);
  });
});
