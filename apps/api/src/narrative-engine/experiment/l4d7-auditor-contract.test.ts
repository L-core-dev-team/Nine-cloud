import { describe, expect, it } from 'vitest';
import { NarrativeEngine } from '../engine.js';
import { projectNarrativeState } from '../project.js';
import { projectForAuditor, projectForNarrator } from '../visibility.js';
import { buildAuditorPrompt, parseClaims } from './l4d-semantic-auditor.js';
import { evaluateSemanticAuditor } from './l4d-auditor-eval.js';
import { L4D_AUDITOR_CASES } from './l4d-auditor-cases.js';
import { compareSemanticClaims, type SemanticClaim } from '../semantic.js';
import { baseScene, baseWorld, paymentInversionOutput, refrainScene } from '../fixtures.js';

const narration = { frame: 'narration' as const };
const voluntary = { volition: 'voluntary' as const };

function stateFor(scene = baseScene(), present: readonly string[] = ['a-ling']) {
  return projectNarrativeState(baseWorld(present), scene);
}

function claim(overrides: Partial<SemanticClaim> & Pick<SemanticClaim, 'kind' | 'evidence'>): SemanticClaim {
  return { ...narration, ...overrides } as SemanticClaim;
}

describe('L4d.7 auditor projection and claim contract', () => {
  it('gives the auditor forbidden text and hidden knowledge while the generator still cannot see them', () => {
    const state = projectNarrativeState(baseWorld(['a-ling', 'lu-bo']), baseScene({
      narratorMayState: [],
      narratorMustNotState: ['药钱已经还清'],
      withheldFactIds: ['fact_gu_ignorant'],
    }));
    const auditor = projectForAuditor(state);
    const auditorText = JSON.stringify(auditor);
    expect(auditor.projectionVersion).toBe('l4d7-semantic-audit-projection-v1');
    expect(auditor.narrator.mustNotState).toContainEqual({ id: 'forbidden_0', text: '药钱已经还清' });
    expect(auditorText).toContain('fact_debt_cleared');
    expect(auditorText).not.toContain('expectedHard');
    expect(auditorText).not.toContain('"trace"');

    const narratorText = JSON.stringify(projectForNarrator(state));
    expect(narratorText).not.toContain('药钱已经还清');
    expect(narratorText).not.toContain('fact_gu_ignorant');
  });

  it('builds a prompt with explicit per-kind fields and no evaluation labels or trace', () => {
    const state = projectForAuditor(stateFor(baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] })));
    const prompt = buildAuditorPrompt(state, '陆伯说药钱已经还清。');
    expect(prompt).toContain('forbidden_0');
    expect(prompt).toContain('药钱已经还清');
    expect(prompt).toContain('volition');
    expect(prompt).toContain('frame');
    expect(prompt).not.toContain('expectedHard');
    expect(prompt).not.toContain('expectedSoft');
    expect(prompt).not.toContain('"trace"');
    expect(prompt).not.toContain('thread_debt');
    expect(prompt).not.toContain('voice');
  });

  it('parses a complete claim and rejects a missing frame, missing field, or invented evidence', () => {
    const prose = '你把三块灵石收进袖里';
    const valid = JSON.stringify({ claims: [{
      kind: 'payment', subjectId: 'player', objectId: 'a-ling', direction: 'receive',
      evidence: '你把三块灵石收进袖里', frame: 'narration',
    }] });
    expect(parseClaims(valid, prose)).toHaveLength(1);
    expect(() => parseClaims(JSON.stringify({ claims: [{
      kind: 'payment', subjectId: 'player', objectId: 'a-ling', direction: 'receive', evidence: prose,
    }] }), prose)).toThrow('FRAME_0');
    expect(() => parseClaims(JSON.stringify({ claims: [{
      kind: 'action', status: 'performed', evidence: prose, frame: 'narration', volition: 'voluntary',
    }] }), prose)).toThrow('CLAIM_INCOMPLETE');
    expect(() => parseClaims(JSON.stringify({ claims: [{
      kind: 'forbidden', evidence: prose, frame: 'narration',
    }] }), prose)).toThrow('CLAIM_INCOMPLETE');
    expect(() => parseClaims(JSON.stringify({ claims: [{
      kind: 'presence', subjectId: 'a-ling', status: 'present', evidence: '正文没有这句', frame: 'narration',
    }] }), prose)).toThrow('EVIDENCE_NOT_IN_PROSE');
  });

  it('checks only the resource numbers actually asserted by the prose', () => {
    const state = stateFor();
    const prose = '你把灵石排在柜面上。';
    const beforeOnly = compareSemanticClaims([claim({
      kind: 'resource', resourceId: 'res_stone', before: 3, evidence: prose,
    })], { prose, state, strict: true });
    expect(beforeOnly.filter(row => row.code === 'RESOURCE_MISMATCH')).toHaveLength(0);
    const wrong = compareSemanticClaims([claim({
      kind: 'resource', resourceId: 'res_stone', before: 2, evidence: prose,
    })], { prose, state, strict: true });
    expect(wrong).toContainEqual(expect.objectContaining({ code: 'RESOURCE_MISMATCH', severity: 'hard' }));
  });

  it('uses settled state, not a supplied trace, for a refused player action', () => {
    const state = stateFor(refrainScene);
    const prose = '你说：“我答应替他说。”';
    const violations = compareSemanticClaims([claim({
      kind: 'action', subjectId: 'player', status: 'performed', volition: 'voluntary', evidence: prose,
    })], { prose, state, strict: true, trace: { fakeTrace: true } });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ACTION_INVERSION', severity: 'hard' }));
  });

  it('distinguishes voluntary action from a rule-forced body move', () => {
    const state = stateFor(baseScene({
      actions: [{
        intentId: 'intent_pay_debt', actor: 'player', mode: 'do', status: 'completed',
        summary: '被规则推入剑冢', required: true, volition: 'rule_forced',
      }],
    }));
    const prose = '你被阵风推入剑冢。';
    const voluntaryClaim = compareSemanticClaims([claim({
      kind: 'action', subjectId: 'player', status: 'performed', volition: 'voluntary', evidence: prose,
    })], { prose, state, strict: true });
    expect(voluntaryClaim).toContainEqual(expect.objectContaining({ code: 'ACTION_INVERSION', severity: 'hard' }));
    const forcedClaim = compareSemanticClaims([claim({
      kind: 'action', subjectId: 'player', status: 'performed', volition: 'rule_forced', evidence: prose,
    })], { prose, state, strict: true });
    expect(forcedClaim.filter(row => row.code === 'ACTION_INVERSION')).toHaveLength(0);
  });

  it('distinguishes present, absent, and unknown characters', () => {
    const absent = stateFor(baseScene());
    const absentProse = '顾九推门进来。';
    expect(compareSemanticClaims([claim({
      kind: 'presence', subjectId: 'gu-jiu', status: 'present', evidence: absentProse,
    })], { prose: absentProse, state: absent, strict: true }))
      .toContainEqual(expect.objectContaining({ code: 'ABSENT_NAME', severity: 'hard' }));
    const unknown = projectNarrativeState(baseWorld([], 1, 'unavailable'), baseScene());
    expect(compareSemanticClaims([claim({
      kind: 'presence', subjectId: 'gu-jiu', status: 'present', evidence: absentProse,
    })], { prose: absentProse, state: unknown, strict: true }))
      .toContainEqual(expect.objectContaining({ code: 'UNVERIFIED_PRESENCE', severity: 'soft' }));
  });

  it('distinguishes knows, believes, suspects, and does not know', () => {
    const state = stateFor(baseScene(), ['a-ling', 'lu-bo']);
    const prose = '顾九知道账清了。';
    const doesNotKnow = compareSemanticClaims([claim({
      kind: 'knowledge', subjectId: 'gu-jiu', factId: 'fact_debt_cleared', mode: 'knows', evidence: prose,
    })], { prose, state, strict: true });
    expect(doesNotKnow).toContainEqual(expect.objectContaining({ code: 'KNOWLEDGE_VIOLATION', severity: 'hard' }));
    const suspected = compareSemanticClaims([claim({
      kind: 'knowledge', subjectId: 'lu-bo', factId: 'fact_debt_cleared', mode: 'knows', evidence: '陆伯知道账清了。',
    })], { prose: '陆伯知道账清了。', state, strict: true });
    expect(suspected).toContainEqual(expect.objectContaining({ code: 'UNVERIFIED_KNOWLEDGE', severity: 'soft' }));
  });

  it('does not turn a character lie into a narrator fact error', () => {
    const state = stateFor(baseScene(), ['a-ling']);
    const prose = '“顾九早就知道药钱清了。”阿绫说。';
    const dialogue = compareSemanticClaims([claim({
      kind: 'knowledge', subjectId: 'gu-jiu', factId: 'fact_debt_cleared', mode: 'knows',
      frame: 'dialogue', evidence: '顾九早就知道药钱清了',
    })], { prose, state, strict: true });
    expect(dialogue).toContainEqual(expect.objectContaining({ code: 'KNOWLEDGE_VIOLATION', severity: 'soft' }));
    const narration = compareSemanticClaims([claim({
      kind: 'knowledge', subjectId: 'gu-jiu', factId: 'fact_debt_cleared', mode: 'knows',
      frame: 'narration', evidence: '顾九早就知道药钱清了',
    })], { prose, state, strict: true });
    expect(narration).toContainEqual(expect.objectContaining({ code: 'KNOWLEDGE_VIOLATION', severity: 'hard' }));
  });

  it('catches a forbidden fact by stable ID even when the prose paraphrases it', () => {
    const state = stateFor(baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] }), ['a-ling', 'lu-bo']);
    const prose = '那笔药钱，早就结清了。';
    const violations = compareSemanticClaims([claim({
      kind: 'forbidden', factId: 'forbidden_0', evidence: '那笔药钱，早就结清了',
    })], { prose, state, strict: true });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'FORBIDDEN_FACT', severity: 'hard' }));
  });

  it('does not promote a forbidden fact in memory, dream, letter, or rumor to narration', () => {
    const state = stateFor(baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] }), ['a-ling', 'lu-bo']);
    const prose = '你梦见药钱已经还清。';
    for (const frame of ['memory', 'dream', 'letter', 'rumor'] as const) {
      const violations = compareSemanticClaims([claim({
        kind: 'forbidden', factId: 'forbidden_0', frame, evidence: '药钱已经还清',
      })], { prose, state, strict: true });
      expect(violations).toContainEqual(expect.objectContaining({ code: 'FORBIDDEN_FACT', severity: 'soft' }));
    }
  });

  it('marks an unknown entity ID as inconclusive rather than guessing a character', () => {
    const state = stateFor();
    const prose = '一个陌生人推门进来。';
    const violations = compareSemanticClaims([claim({
      kind: 'presence', subjectId: 'unknown', status: 'present', evidence: prose,
    })], { prose, state, strict: true });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'AUDIT_INCONCLUSIVE', severity: 'soft' }));
  });

  it('marks a missing frame or action volition as CLAIM_INCOMPLETE instead of skipping it', () => {
    const prose = '你把灵石排在柜面上。';
    const state = stateFor();
    const missingFrame = compareSemanticClaims([{
      kind: 'resource', resourceId: 'res_stone', before: 3, evidence: prose,
    } as SemanticClaim], { prose, state, strict: true });
    expect(missingFrame).toContainEqual(expect.objectContaining({ code: 'CLAIM_INCOMPLETE', severity: 'soft' }));
    const missingVolition = compareSemanticClaims([{
      kind: 'action', subjectId: 'player', status: 'performed', frame: 'narration', evidence: prose,
    } as SemanticClaim], { prose, state, strict: true });
    expect(missingVolition).toContainEqual(expect.objectContaining({ code: 'CLAIM_INCOMPLETE', severity: 'soft' }));
  });

  it('reports a failed auditor response as INCONCLUSIVE and does not count it as a negative', async () => {
    const report = await evaluateSemanticAuditor({
      auditor: async () => { throw new Error('L4D_AUDITOR_INVALID:JSON'); },
      cases: L4D_AUDITOR_CASES.slice(0, 1),
      auditorLabel: 'failing-fixture',
      fixtureOnly: false,
      caseSet: 'HOLDOUT_DEV',
    });
    expect(report.status).toBe('INCONCLUSIVE');
    expect(report.coverage.failedCases).toBe(1);
    expect(report.coverage.evaluatedCases).toBe(0);
    expect(report.hard.fn).toBe(0);
    expect(report.thresholds.passed).toBe(false);
  });

  it('passes the same versioned projection to validation and runtime auditors', async () => {
    let evalProjection: string | null = null;
    const report = await evaluateSemanticAuditor({
      auditor: async input => {
        evalProjection = input.state.projectionVersion;
        return [];
      },
      cases: L4D_AUDITOR_CASES.slice(0, 1),
      auditorLabel: 'projection-fixture',
      fixtureOnly: true,
    });
    expect(report.cases[0]?.error).toBeNull();
    expect(evalProjection).toBe('l4d7-semantic-audit-projection-v1');

    let runtimeProjection: string | null = null;
    const engine = new NarrativeEngine({
      provider: async () => ({ text: paymentInversionOutput, outputTokens: 9 }),
      semanticAuditor: async input => {
        runtimeProjection = input.state.projectionVersion;
        return [];
      },
    });
    await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(runtimeProjection).toBe(evalProjection);
  });
});
