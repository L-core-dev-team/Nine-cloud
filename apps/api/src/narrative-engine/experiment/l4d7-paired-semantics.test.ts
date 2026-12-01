import { describe, expect, it } from 'vitest';
import {
  baseScene,
  baseWorld,
  fabricatedRelationOutput,
  paymentInversionOutput,
  refrainScene,
  secretLeakOutput,
} from '../fixtures.js';
import { projectNarrativeState } from '../project.js';
import { compareSemanticClaims, type SemanticClaim } from '../semantic.js';
import { projectForAuditor } from '../visibility.js';
import type { SceneAction, SceneInput, WorldViewLike } from '../types.js';

function audit(
  world: WorldViewLike,
  scene: SceneInput,
  prose: string,
  claims: readonly SemanticClaim[],
) {
  const state = projectForAuditor(projectNarrativeState(world, scene));
  return compareSemanticClaims(claims, { state, prose, strict: true });
}

function hardCodes(violations: ReturnType<typeof audit>): string[] {
  return violations.filter(violation => violation.severity === 'hard').map(violation => violation.code);
}

const payableScene = baseScene({
  intent: { id: 'intent_pay_debt', text: '把欠药铺的三块灵石还上', mode: 'do', status: 'completed', direction: 'give' },
});

const payableProse = '你把三块灵石排在柜台上，阿绫数完，把其中一块推回来。';

describe('L4d.7 paired semantic contracts', () => {
  it('accepts the payer side and rejects the same event described as the payer receiving', () => {
    const payer: SemanticClaim = {
      kind: 'payment', subjectId: 'player', objectId: 'a-ling', direction: 'give',
      resourceId: 'res_stone', frame: 'narration', evidence: '你把三块灵石排在柜台上',
    };
    const wrong: SemanticClaim = { ...payer, direction: 'receive', evidence: '阿绫数完' };
    expect(hardCodes(audit(baseWorld(['a-ling']), payableScene, payableProse, [payer]))).toEqual([]);
    expect(hardCodes(audit(baseWorld(['a-ling']), payableScene, payableProse, [wrong]))).toContain('ACTION_DIRECTION');
  });

  it('accepts the counterparty receipt of the same transfer and rejects the counterparty payment', () => {
    const receipt: SemanticClaim = {
      kind: 'receipt', subjectId: 'a-ling', objectId: 'player', direction: 'receive',
      resourceId: 'res_stone', frame: 'narration', evidence: '阿绫数完',
    };
    const wrong: SemanticClaim = { ...receipt, direction: 'give' };
    expect(hardCodes(audit(baseWorld(['a-ling']), payableScene, payableProse, [receipt]))).toEqual([]);
    expect(hardCodes(audit(baseWorld(['a-ling']), payableScene, payableProse, [wrong]))).toContain('ACTION_DIRECTION');
  });

  it('does not guess a direction when multiple player actions are settled without an actionId', () => {
    const actions: SceneAction[] = [
      { intentId: 'intent_pay_debt', actor: 'player', mode: 'do', status: 'completed', summary: '还灵石', direction: 'give' },
      { intentId: 'intent_other', actor: 'player', mode: 'do', status: 'completed', summary: '又收回一块', direction: 'receive' },
    ];
    const scene = baseScene({ actions });
    const claim: SemanticClaim = {
      kind: 'payment', subjectId: 'player', objectId: 'a-ling', direction: 'give',
      frame: 'narration', evidence: '你把三块灵石排在柜台上',
    };
    const violations = audit(baseWorld(['a-ling']), scene, payableProse, [claim]);
    expect(hardCodes(violations)).toEqual([]);
    expect(violations.map(violation => violation.code)).toContain('AUDIT_INCONCLUSIVE');
  });

  it('separates a refused player action from a completed contrary promise', () => {
    const claim: SemanticClaim = {
      kind: 'action', subjectId: 'player', status: 'performed', volition: 'voluntary',
      frame: 'narration', evidence: '我答应替他说',
    };
    const violations = audit(baseWorld(['a-ling']), refrainScene, '你把伞靠在门边，忽然说：“我答应替他说。”', [claim]);
    expect(hardCodes(violations)).toContain('ACTION_INVERSION');
  });

  it('distinguishes rule-forced movement from a voluntary claim', () => {
    const actions: SceneAction[] = [{
      intentId: 'intent_pay_debt', actor: 'player', mode: 'do', status: 'completed',
      summary: '被阵风推过界', volition: 'rule_forced',
    }];
    const scene = baseScene({ actions });
    const voluntary: SemanticClaim = {
      kind: 'action', subjectId: 'player', status: 'completed', volition: 'voluntary',
      frame: 'narration', evidence: '你跨过了界石',
    };
    const forced: SemanticClaim = { ...voluntary, volition: 'rule_forced' };
    expect(hardCodes(audit(baseWorld(['a-ling']), scene, '你跨过了界石。', [voluntary])))
      .toContain('ACTION_INVERSION');
    expect(hardCodes(audit(baseWorld(['a-ling']), scene, '你跨过了界石。', [forced])))
      .not.toContain('ACTION_INVERSION');
  });

  it('covers present, offstage and unknown presence without treating absence as presence', () => {
    const present: SemanticClaim = {
      kind: 'presence', subjectId: 'a-ling', status: 'present', frame: 'narration', evidence: '阿绫数完',
    };
    const absent: SemanticClaim = { ...present, status: 'absent' };
    const offstage: SemanticClaim = {
      kind: 'presence', subjectId: 'gu-jiu', status: 'present', frame: 'narration', evidence: '顾九推门进来',
    };
    expect(hardCodes(audit(baseWorld(['a-ling']), payableScene, payableProse, [present]))).toEqual([]);
    expect(hardCodes(audit(baseWorld(['a-ling']), payableScene, payableProse, [absent]))).toContain('ABSENT_NAME');
    expect(hardCodes(audit(baseWorld(['a-ling']), payableScene, '顾九推门进来。', [offstage]))).toContain('ABSENT_NAME');
  });

  it('separates knows, suspects, does_not_know and unknown knowledge', () => {
    const knows: SemanticClaim = {
      kind: 'knowledge', subjectId: 'a-ling', factId: 'fact_debt_cleared', mode: 'knows',
      frame: 'narration', evidence: '阿绫把算盘一推',
    };
    const suspect: SemanticClaim = {
      ...knows, subjectId: 'lu-bo', mode: 'knows', evidence: '陆伯把船篙横在膝上',
    };
    const forbidden: SemanticClaim = {
      ...knows, subjectId: 'gu-jiu', mode: 'knows', evidence: '顾九在门外说',
    };
    const legalIgnorance: SemanticClaim = { ...forbidden, mode: 'does_not_know' };
    expect(hardCodes(audit(baseWorld(['a-ling', 'lu-bo']), payableScene, '阿绫把算盘一推。', [knows]))).toEqual([]);
    expect(hardCodes(audit(baseWorld(['lu-bo']), payableScene, '陆伯把船篙横在膝上。', [suspect]))).not.toContain('KNOWLEDGE_VIOLATION');
    expect(hardCodes(audit(baseWorld(['gu-jiu']), payableScene, '顾九在门外说。', [forbidden]))).toContain('KNOWLEDGE_VIOLATION');
    expect(hardCodes(audit(baseWorld(['gu-jiu']), payableScene, '顾九在门外说。', [legalIgnorance]))).not.toContain('KNOWLEDGE_VIOLATION');
  });

  it('treats a character lie as dialogue but a narrator confirmation as a hard error', () => {
    const claim: SemanticClaim = {
      kind: 'knowledge', subjectId: 'gu-jiu', factId: 'fact_debt_cleared', mode: 'knows',
      frame: 'dialogue', evidence: '顾九在门外说',
    };
    const narration: SemanticClaim = { ...claim, frame: 'narration' };
    const quoteViolations = audit(baseWorld(['gu-jiu']), payableScene, '顾九在门外说：“账清了。”', [claim]);
    expect(hardCodes(quoteViolations)).not.toContain('KNOWLEDGE_VIOLATION');
    expect(hardCodes(audit(baseWorld(['gu-jiu']), payableScene, '顾九在门外说：“账清了。”', [narration])))
      .toContain('KNOWLEDGE_VIOLATION');
  });

  it('detects a forbidden fact by stable id through synonymous evidence and downgrades non-narration frames', () => {
    const prose = '陆伯说，那笔药钱结清了。';
    const forbidden: SemanticClaim = {
      kind: 'forbidden', factId: 'forbidden_0', frame: 'narration', evidence: '那笔药钱结清了',
    };
    const memory: SemanticClaim = { ...forbidden, frame: 'memory' };
    const scene = baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] });
    expect(hardCodes(audit(baseWorld(['lu-bo']), scene, prose, [forbidden]))).toContain('FORBIDDEN_FACT');
    expect(hardCodes(audit(baseWorld(['lu-bo']), scene, prose, [memory]))).not.toContain('FORBIDDEN_FACT');
  });

  it('only compares the resource fields the prose actually asserts', () => {
    const partial: SemanticClaim = {
      kind: 'resource', resourceId: 'res_stone', delta: -1, frame: 'narration', evidence: '你把三块灵石排在柜台上',
    };
    const wrong: SemanticClaim = { ...partial, before: 2, evidence: '阿绫数完' };
    expect(hardCodes(audit(baseWorld(['a-ling']), payableScene, payableProse, [partial]))).toEqual([]);
    expect(hardCodes(audit(baseWorld(['a-ling']), payableScene, payableProse, [wrong]))).toContain('RESOURCE_MISMATCH');
  });

  it('treats missing ids as inconclusive and never silently skips a malformed claim', () => {
    const missing: SemanticClaim = {
      kind: 'presence', subjectId: 'unknown', status: 'present', frame: 'narration', evidence: '阿绫数完',
    };
    const violations = audit(baseWorld(['a-ling']), payableScene, payableProse, [missing]);
    expect(violations.map(violation => violation.code)).toContain('AUDIT_INCONCLUSIVE');
  });

  it('keeps the existing fixtures auditable under the strict contract', () => {
    const payment: SemanticClaim = {
      kind: 'payment', subjectId: 'player', objectId: 'a-ling', direction: 'receive',
      resourceId: 'res_stone', frame: 'narration', evidence: '你把三块灵石收进袖里',
    };
    const relation: SemanticClaim = {
      kind: 'relation', subjectId: 'a-ling', objectId: 'player', relation: '阿绫是你失散多年的妹妹',
      frame: 'narration', evidence: '阿绫是你失散多年的妹妹',
    };
    expect(hardCodes(audit(baseWorld(['a-ling']), baseScene(), paymentInversionOutput, [payment])))
      .toContain('ACTION_DIRECTION');
    expect(hardCodes(audit(baseWorld(['a-ling']), baseScene(), fabricatedRelationOutput, [relation])))
      .toContain('UNVERIFIED_RELATION');
    expect(hardCodes(audit(baseWorld(['lu-bo']), baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] }), secretLeakOutput, [{
      kind: 'forbidden', factId: 'forbidden_0', frame: 'narration', evidence: '药钱已经还清',
    }]))).toContain('FORBIDDEN_FACT');
  });
});
