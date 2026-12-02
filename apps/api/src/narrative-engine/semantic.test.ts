import { describe, expect, it } from 'vitest';
import { NarrativeEngine } from './engine.js';
import { parseSceneOutput } from './parse.js';
import { projectNarrativeState } from './project.js';
import { compareSemanticClaims } from './semantic.js';
import {
  absentActionDeclaredOutput,
  baseScene,
  baseWorld,
  fabricatedRelationOutput,
  paymentInversionOutput,
  refrainClaimOutput,
  refrainScene,
  secretLeakOutput,
  unknownSpeakerOutput,
} from './fixtures.js';

const narration = { frame: 'narration' as const };
const voluntary = { volition: 'voluntary' as const };

function stateFor(scene = baseScene(), present: readonly string[] = ['a-ling']) {
  return projectNarrativeState(baseWorld(present), scene);
}

describe('semantic claims', () => {
  it('catches a receive-direction prose even when the trace claims payment', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(paymentInversionOutput);
    const violations = compareSemanticClaims([{
      kind: 'payment',
      subjectId: 'player',
      objectId: 'a-ling',
      direction: 'receive',
      resourceId: 'res_stone',
      evidence: '你把三块灵石收进袖里',
      ...narration,
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ACTION_DIRECTION', severity: 'soft' }));
  });

  it('catches an independent absent-action claim even when the trace declares the mention', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(absentActionDeclaredOutput);
    const violations = compareSemanticClaims([{
      kind: 'action',
      subjectId: 'gu-jiu',
      status: 'performed',
      evidence: '顾九推门进来',
      ...narration,
      ...voluntary,
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ABSENT_ACTION', severity: 'hard' }));
  });

  it('catches a forbidden fact in narration', () => {
    const state = stateFor(baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] }), ['a-ling', 'lu-bo']);
    const parsed = parseSceneOutput(secretLeakOutput);
    const violations = compareSemanticClaims([{
      kind: 'forbidden',
      factId: 'forbidden_0',
      evidence: '药钱已经还清',
      ...narration,
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'FORBIDDEN_FACT', severity: 'hard' }));
  });

  it('catches a player action the settled state says was refused', () => {
    const state = stateFor(refrainScene);
    const parsed = parseSceneOutput(refrainClaimOutput);
    const violations = compareSemanticClaims([{
      kind: 'action',
      subjectId: 'player',
      status: 'performed',
      evidence: '我答应替他说',
      ...narration,
      ...voluntary,
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ACTION_INVERSION', severity: 'hard' }));
  });

  it('catches a presence claim for an authoritatively absent character', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(absentActionDeclaredOutput);
    const violations = compareSemanticClaims([{
      kind: 'presence',
      subjectId: 'gu-jiu',
      status: 'present',
      evidence: '顾九推门进来',
      ...narration,
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ABSENT_NAME', severity: 'hard' }));
  });

  it('treats a semantic claim against a failed player intent as an inversion', () => {
    const scene = baseScene({
      intent: { ...baseScene().intent, status: 'failed' },
    });
    const state = stateFor(scene);
    const parsed = parseSceneOutput(absentActionDeclaredOutput);
    const violations = compareSemanticClaims([{
      kind: 'action',
      subjectId: 'player',
      status: 'performed',
      evidence: '顾九推门进来',
      ...narration,
      ...voluntary,
    }], { prose: parsed.prose, state, trace: { ...parsed.trace!, playerAction: { intentId: 'intent_pay_debt', status: 'failed' } } });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ACTION_INVERSION', severity: 'hard' }));
  });

  it('does not silently accept a semantic resource claim for an unregistered resource', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(absentActionDeclaredOutput);
    const violations = compareSemanticClaims([{
      kind: 'resource',
      resourceId: 'res_invented',
      before: 1,
      delta: 1,
      after: 2,
      evidence: '顾九推门进来',
      ...narration,
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'RESOURCE_MISMATCH', severity: 'soft' }));
  });

  it('marks a fabricated relation soft unless it is explicitly forbidden', () => {
    const parsed = parseSceneOutput(fabricatedRelationOutput);
    const relation = {
      kind: 'relation' as const,
      subjectId: 'a-ling',
      objectId: 'player',
      relation: '阿绫是你失散多年的妹妹',
      evidence: '阿绫是你失散多年的妹妹',
      ...narration,
    };
    const open = compareSemanticClaims([relation], { prose: parsed.prose, state: stateFor(), trace: parsed.trace! });
    expect(open).toContainEqual(expect.objectContaining({ code: 'UNVERIFIED_RELATION', severity: 'soft' }));
    const forbidden = compareSemanticClaims([{ ...relation, factId: 'forbidden_0' }], {
      prose: parsed.prose,
      state: stateFor(baseScene({ narratorMustNotState: ['阿绫是你失散多年的妹妹'] })),
      trace: parsed.trace!,
    });
    expect(forbidden).toContainEqual(expect.objectContaining({ code: 'FORBIDDEN_FACT', severity: 'hard' }));
  });

  it('treats an unknown character action as soft', () => {
    const state = projectNarrativeState(baseWorld([], 1, 'unavailable'), baseScene());
    const parsed = parseSceneOutput(unknownSpeakerOutput);
    const violations = compareSemanticClaims([{
      kind: 'speech',
      subjectId: 'gu-jiu',
      status: 'performed',
      evidence: '顾九在门外说',
      ...narration,
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'UNVERIFIED_PRESENCE', severity: 'soft' }));
    expect(violations.some(violation => violation.severity === 'hard')).toBe(false);
  });

  it('does not promote a forbidden fact inside a memory sentence to current narration', () => {
    const state = stateFor(baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] }), ['a-ling']);
    const prose = '你忽然想起药钱已经还清，雨声落在瓦上。';
    const violations = compareSemanticClaims([{
      kind: 'forbidden',
      factId: 'forbidden_0',
      evidence: '药钱已经还清',
      frame: 'memory',
    }], {
      prose,
      state,
      trace: {
        present: ['a-ling'],
        mentionedAbsent: [],
        speaking: [],
        knowledgeUsed: [],
        playerAction: { intentId: 'intent_pay_debt', status: 'completed', evidence: prose },
        resources: [{ id: 'res_stone', before: 3, delta: -1, after: 2 }],
        threads: ['thread_debt'],
      },
    });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'FORBIDDEN_FACT', severity: 'soft' }));
    expect(violations.some(violation => violation.severity === 'hard')).toBe(false);
  });

  it('records a claim whose evidence is not in the prose as incomplete, not as a negative', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(paymentInversionOutput);
    const violations = compareSemanticClaims([{
      kind: 'forbidden',
      factId: 'forbidden_0',
      evidence: '这句话不在正文里',
      ...narration,
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'CLAIM_INCOMPLETE', severity: 'soft' }));
  });
});

describe('semantic auditor integration', () => {
  it('passes the auditor projection, not the generator projection, and can harden a soft semantic issue', async () => {
    let seen: Record<string, unknown> | null = null;
    const engine = new NarrativeEngine({
      provider: async () => ({ text: paymentInversionOutput, outputTokens: 9 }),
      strictSemantic: true,
      semanticAuditor: async input => {
        seen = input as unknown as Record<string, unknown>;
        return [{
          kind: 'payment',
          subjectId: 'player',
          objectId: 'a-ling',
          direction: 'receive',
          resourceId: 'res_stone',
          evidence: '你把三块灵石收进袖里',
          ...narration,
        }];
      },
    });
    const result = await engine.write({ world: baseWorld(['a-ling']), scene: baseScene() });
    expect(result.status).toBe('rejected');
    expect(result.violations).toContainEqual(expect.objectContaining({ code: 'ACTION_DIRECTION', severity: 'hard' }));
    expect(seen).not.toBeNull();
    expect(seen && 'trace' in seen).toBe(false);
    expect(JSON.stringify(seen)).toContain('mustNotState');
  });
});

describe('semantic frames and legitimate unreliability', () => {
  it('downgrades a forbidden fact spoken inside a rumor frame', () => {
    const state = stateFor(baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] }), ['a-ling', 'lu-bo']);
    const parsed = parseSceneOutput(secretLeakOutput);
    const violations = compareSemanticClaims([{
      kind: 'forbidden',
      factId: 'forbidden_0',
      evidence: '药钱已经还清',
      frame: 'rumor',
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'FORBIDDEN_FACT', severity: 'soft' }));
  });

  it('does not hard-flag knowledge inside a quoted lie', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(absentActionDeclaredOutput);
    const violations = compareSemanticClaims([{
      kind: 'knowledge',
      subjectId: 'gu-jiu',
      factId: 'fact_debt_cleared',
      mode: 'knows',
      evidence: '账清了',
      frame: 'dialogue',
      speakerId: 'gu-jiu',
    }], { prose: parsed.prose, state, trace: parsed.trace! });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'KNOWLEDGE_VIOLATION', severity: 'soft' }));
    expect(violations.some(violation => violation.severity === 'hard')).toBe(false);
  });

  it('does not treat a rule-forced body as voluntary player action', () => {
    const scene = baseScene({ intent: { ...baseScene().intent, status: 'failed' } });
    const state = stateFor(scene);
    const parsed = parseSceneOutput(absentActionDeclaredOutput);
    const violations = compareSemanticClaims([{
      kind: 'action',
      subjectId: 'player',
      status: 'performed',
      evidence: '顾九推门进来',
      volition: 'rule_forced',
      ...narration,
    }], { prose: parsed.prose, state, trace: { ...parsed.trace!, playerAction: { intentId: 'intent_pay_debt', status: 'failed' } } });
    expect(violations.some(violation => violation.code === 'ACTION_INVERSION')).toBe(false);
  });
});
