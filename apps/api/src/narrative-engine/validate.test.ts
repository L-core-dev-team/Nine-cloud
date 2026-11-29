import { describe, expect, it } from 'vitest';
import { parseSceneOutput } from './parse.js';
import { projectNarrativeState } from './project.js';
import { hasHardViolation, stripDialogue, validateScene } from './validate.js';
import {
  absentViolationOutput,
  actionViolationOutput,
  baseScene,
  baseWorld,
  knowledgeViolationOutput,
  personDriftOutput,
  refrainScene,
  resourceViolationOutput,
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
