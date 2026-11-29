import { describe, expect, it } from 'vitest';
import { parseSceneOutput } from './parse.js';
import { projectNarrativeState } from './project.js';
import { hasHardViolation, stripDialogue, validateScene } from './validate.js';
import {
  absentActionDeclaredOutput,
  absentViolationOutput,
  actionViolationOutput,
  baseScene,
  baseWorld,
  fabricatedRelationOutput,
  knowledgeViolationOutput,
  paymentInversionOutput,
  personDriftOutput,
  refrainClaimOutput,
  refrainScene,
  resourceViolationOutput,
  secretLeakOutput,
  unknownSpeakerOutput,
  validOutput,
} from './fixtures.js';

function stateFor(scene = baseScene(), present: readonly string[] = ['a-ling']) {
  return projectNarrativeState(baseWorld(present), scene);
}

describe('validateScene', () => {
  it('accepts the valid scene without hard violations', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(validOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(hasHardViolation(violations)).toBe(false);
    expect(violations.map(violation => violation.code)).not.toContain('ABSENT_NAME');
  });

  it('does not turn an absent person’s possession into an absent action', () => {
    const state = stateFor();
    const violations = validateScene(state, '<prose>桌上放着顾九的信。</prose>', {
      present: ['a-ling'], mentionedAbsent: [], speaking: [],
      knowledgeUsed: [], playerAction: { intentId: 'intent_pay_debt', status: 'completed' },
      resources: [], threads: ['thread_debt'],
    });
    expect(violations.find(v => v.code === 'ABSENT_ACTION')).toBeUndefined();
    expect(violations.find(v => v.code === 'ABSENT_NAME')?.severity).toBe('soft');
  });

  it('does not mistake the adverb 的确 for a possessive reference', () => {
    const state = stateFor();
    const violations = validateScene(state, '<prose>顾九的确推门进来。</prose>', {
      present: ['a-ling'], mentionedAbsent: [], speaking: [],
      knowledgeUsed: [], playerAction: { intentId: 'intent_pay_debt', status: 'completed' },
      resources: [], threads: ['thread_debt'],
    });
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ABSENT_ACTION', detail: 'gu-jiu', severity: 'hard' }));
  });

  it('catches an absent character walking into the scene', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(absentViolationOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ABSENT_NAME', detail: 'gu-jiu', severity: 'hard' }));
    expect(violations).toContainEqual(expect.objectContaining({ code: 'SPEAKER_NOT_PRESENT', detail: 'gu-jiu' }));
  });

  it('catches a character knowing what the ledger explicitly denies', () => {
    const state = stateFor(baseScene(), ['lu-bo']);
    const parsed = parseSceneOutput(knowledgeViolationOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'KNOWLEDGE_VIOLATION', severity: 'hard' }));
  });

  it('catches a negative intent turned into a promise', () => {
    const state = stateFor(refrainScene);
    const parsed = parseSceneOutput(actionViolationOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ACTION_INVERSION', severity: 'hard' }));
  });

  it('catches a resource line that contradicts the settled arithmetic', () => {
    const state = stateFor(baseScene(), ['lu-bo']);
    const parsed = parseSceneOutput(resourceViolationOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'RESOURCE_MISMATCH', severity: 'hard' }));
  });

  it('catches an absent character acting even when the trace declares the mention', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(absentActionDeclaredOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ABSENT_ACTION', detail: 'gu-jiu', severity: 'hard' }));
    expect(violations).toContainEqual(expect.objectContaining({ code: 'SPEAKER_NOT_PRESENT', detail: 'gu-jiu' }));
  });

  it('catches a forbidden fact written into narration', () => {
    const scene = baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] });
    const state = stateFor(scene, ['a-ling', 'lu-bo']);
    const parsed = parseSceneOutput(secretLeakOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'FORBIDDEN_FACT', severity: 'hard' }));
  });

  it('does not hard-flag a shopkeeper receiving when the player is paying', () => {
    const state = stateFor();
    const violations = validateScene(state, '<prose>掌柜把三块灵石收进抽屉，你转身出门。</prose>', {
      present: ['a-ling'], mentionedAbsent: [], speaking: [],
      knowledgeUsed: [], playerAction: { intentId: 'intent_pay_debt', status: 'completed', evidence: '你转身出门' },
      resources: [{ id: 'res_stone', before: 3, delta: -1, after: 2 }], threads: ['thread_debt'],
    });
    expect(violations.find(v => v.code === 'ACTION_DIRECTION')?.severity).not.toBe('hard');
  });

  it('flags explicit payment/receipt inversion as hard, and honors strict mode', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(paymentInversionOutput);
    const hard = validateScene(state, parsed.prose, parsed.trace);
    expect(hard).toContainEqual(expect.objectContaining({ code: 'ACTION_DIRECTION', severity: 'hard' }));
    const strict = validateScene(state, parsed.prose, parsed.trace, { strictActionDirection: true });
    expect(strict).toContainEqual(expect.objectContaining({ code: 'ACTION_DIRECTION', severity: 'hard' }));
  });

  it('catches a player promise that contradicts a refused intent even when trace says refused', () => {
    const state = stateFor(refrainScene);
    const parsed = parseSceneOutput(refrainClaimOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'ACTION_INVERSION', severity: 'hard' }));
  });

  it('catches a fabricated relation only when it is an explicit forbidden fact', () => {
    const scene = baseScene({ narratorMustNotState: ['阿绫是你失散多年的妹妹'] });
    const state = stateFor(scene);
    const parsed = parseSceneOutput(fabricatedRelationOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'FORBIDDEN_FACT', severity: 'hard' }));
  });

  it('treats an unknown-presence speaker as soft, not as an absent character', () => {
    const state = projectNarrativeState(baseWorld([], 1, 'unavailable'), baseScene());
    const parsed = parseSceneOutput(unknownSpeakerOutput);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'UNVERIFIED_PRESENCE', severity: 'soft' }));
    expect(violations.some(violation => violation.severity === 'hard')).toBe(false);
  });

  it('keeps system words soft by default and hard only in strict mode', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(validOutput.replace('渡口的雨', '玩家走进渡口，雨'));
    const soft = validateScene(state, parsed.prose, parsed.trace);
    expect(soft).toContainEqual(expect.objectContaining({ code: 'SYSTEM_TOKEN', severity: 'soft' }));
    const strict = validateScene(state, parsed.prose, parsed.trace, { strictSystemTokens: true });
    expect(strict).toContainEqual(expect.objectContaining({ code: 'SYSTEM_TOKEN', severity: 'hard' }));
  });

  it('treats a suspect becoming certain as soft, not a lie', () => {
    const scene = baseScene({
      characters: [{ id: 'lu-bo', name: '陆伯', knowledge: [{ factId: 'fact_debt_cleared', mode: 'suspects' }] }],
      presence: { 'lu-bo': 'present' },
    });
    const state = projectNarrativeState(baseWorld(['lu-bo']), scene);
    const parsed = parseSceneOutput(`<prose>陆伯把船篙横在膝上，说：“账清了。”</prose><trace>{"present":["lu-bo"],"mentionedAbsent":[],"speaking":[{"npcId":"lu-bo","mode":"truth"}],"knowledgeUsed":[{"npcId":"lu-bo","factId":"fact_debt_cleared","mode":"knows"}],"playerAction":{"intentId":"intent_pay_debt","status":"completed","evidence":"陆伯把船篙横在膝上"},"resources":[{"id":"res_stone","before":3,"delta":-1,"after":2}],"threads":["thread_debt"]}</trace>`);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'UNVERIFIED_KNOWLEDGE', severity: 'soft' }));
    expect(violations.some(violation => violation.severity === 'hard')).toBe(false);
  });

  it('treats person drift as soft by default and hard in strict mode', () => {
    const state = stateFor();
    const parsed = parseSceneOutput(personDriftOutput);
    const soft = validateScene(state, parsed.prose, parsed.trace);
    expect(soft).toContainEqual(expect.objectContaining({ code: 'VIEWPOINT_DRIFT', severity: 'soft' }));
    const strict = validateScene(state, parsed.prose, parsed.trace, { strictPerson: true });
    expect(strict).toContainEqual(expect.objectContaining({ code: 'VIEWPOINT_DRIFT', severity: 'hard' }));
  });

  it('does not punish system words inside quoted speech', () => {
    const state = stateFor();
    const prose = '阿绫抬眼看你：“玩家？这词谁教你的。”她把账本合上。';
    const parsed = parseSceneOutput(`<prose>${prose}</prose><trace>{"present":["a-ling"],"mentionedAbsent":[],"speaking":[],"knowledgeUsed":[],"playerAction":{"intentId":"intent_pay_debt","status":"completed","evidence":"她把账本合上"},"resources":[{"id":"res_stone","before":3,"delta":-1,"after":2}],"threads":["thread_debt"]}</trace>`);
    const violations = validateScene(state, parsed.prose, parsed.trace);
    expect(violations.filter(violation => violation.code === 'SYSTEM_TOKEN')).toHaveLength(0);
    expect(stripDialogue(prose)).not.toContain('玩家');
  });

  it('requires a trace in the experimental path', () => {
    const state = stateFor();
    const violations = validateScene(state, '只有正文。', null);
    expect(violations).toContainEqual(expect.objectContaining({ code: 'TRACE_MISSING', severity: 'hard' }));
  });
});
