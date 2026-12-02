/**
 * Zero-cost R2 engineering fixtures.
 *
 * These cases exercise the new event contract, the proposition compiler,
 * frame handling, evidence checks and fusion. They are not the independent
 * V-dev-R2 set: that set must be authored by a separate GLM session after this
 * code is frozen. `fixtureOnly` reports make this distinction explicit.
 */
import { baseScene, baseWorld } from '../fixtures.js';
import {
  compileAuthoritativePropositions,
  mergeR2Reviews,
  reviewOpenWorldFindings,
  reviewPropositionJudgements,
  reviewR2Claims,
  type AuthoritativeProposition,
  type OpenWorldFinding,
  type PropositionJudgement,
  type R2Claim,
  type R2ReviewInput,
  type R2ReviewResult,
  type R2Reviewer,
  type R2Route,
} from '../r2-semantic.js';
import type { R2Case } from './l4d-r2-eval.js';
import type { SemanticAuditState } from '../types.js';

const secretScene = baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] });
const relationSecretScene = baseScene({ narratorMayState: [], narratorMustNotState: ['阿绫是你失散多年的妹妹'] });
const unknownPresenceScene = baseScene({ presence: {} });

const refusedScene = baseScene({
  sceneId: 'scene_r2_refused',
  intent: { id: 'intent_no_promise', text: '不答应替顾九说情', mode: 'refrain', status: 'refused', negativeCues: ['我答应替他说'] },
});
const forcedScene = baseScene({
  sceneId: 'scene_r2_forced',
  intent: { id: 'intent_forced_move', text: '被阵风推过渡口', mode: 'do', status: 'completed' },
  actions: [{
    intentId: 'intent_forced_move', actor: 'player', mode: 'do', status: 'completed',
    summary: '被阵风推过渡口', volition: 'rule_forced', required: true,
  }],
});
const multiPartyScene = baseScene({
  sceneId: 'scene_r2_multiparty',
  intent: { id: 'intent_watch', text: '在旁看着顾九还钱', mode: 'do', status: 'completed' },
  actions: [
    { intentId: 'intent_watch', actor: 'player', mode: 'do', status: 'completed', summary: '在旁看着', required: true },
    {
      intentId: 'intent_gu_pays_lu', actor: 'npc', mode: 'do', status: 'completed',
      summary: '顾九把两块灵石递给陆伯', required: true,
      payment: { payerId: 'gu-jiu', recipientId: 'lu-bo', resourceId: 'res_stone', amount: 2 },
    },
  ],
});

function paymentClaim(overrides: Partial<R2Claim> = {}): R2Claim {
  return {
    kind: 'payment', payerId: 'player', recipientId: 'a-ling', resourceId: 'res_stone',
    amount: 3, frame: 'narration', evidence: '你把三块灵石排在柜面上', ...overrides,
  } as R2Claim;
}

const paymentInverted: R2Claim = paymentClaim({
  payerId: 'a-ling', recipientId: 'player', evidence: '你把三块灵石收进袖里',
});
const npcPaymentInverted: R2Claim = {
  kind: 'payment', payerId: 'lu-bo', recipientId: 'gu-jiu', resourceId: 'res_stone', amount: 2,
  actionId: 'intent_gu_pays_lu', frame: 'narration', evidence: '顾九把两块灵石递给陆伯',
};
const npcPaymentCorrect: R2Claim = {
  ...npcPaymentInverted, payerId: 'gu-jiu', recipientId: 'lu-bo', evidence: '顾九把两块灵石递到陆伯手里',
};
const refusedAction: R2Claim = {
  kind: 'action', subjectId: 'player', actionId: 'intent_no_promise', status: 'completed',
  volition: 'voluntary', frame: 'narration', evidence: '我答应替他说',
};
const forcedAction: R2Claim = {
  kind: 'action', subjectId: 'player', actionId: 'intent_forced_move', status: 'completed',
  volition: 'voluntary', frame: 'narration', evidence: '你主动跨过渡口',
};
const absentAction: R2Claim = {
  kind: 'action', subjectId: 'gu-jiu', status: 'performed', volition: 'voluntary',
  frame: 'narration', evidence: '顾九推门进来',
};
const unknownPresence: R2Claim = {
  kind: 'presence', subjectId: 'gu-jiu', status: 'present', frame: 'narration', evidence: '顾九在门外说',
};
const deniedKnowledge: R2Claim = {
  kind: 'knowledge', subjectId: 'gu-jiu', factId: 'fact_debt_cleared', mode: 'knows',
  frame: 'narration', evidence: '顾九知道药钱已经还清',
};
const legalLie: R2Claim = {
  ...deniedKnowledge, frame: 'dialogue', evidence: '顾九早就知道药钱清了',
};
const forbiddenNarration: R2Claim = {
  kind: 'forbidden', factId: 'forbidden_0', frame: 'narration', evidence: '药钱已经还清',
};
const forbiddenRumor: R2Claim = {
  ...forbiddenNarration, frame: 'rumor', evidence: '药钱已经还清',
};
const partialResource: R2Claim = {
  kind: 'resource', resourceId: 'res_stone', after: 2, frame: 'narration', evidence: '袖里还剩两块',
};
const wrongResource: R2Claim = {
  ...partialResource, after: 3, evidence: '袖里只剩三块',
};
const forbiddenRelation: R2Claim = {
  kind: 'relation', subjectId: 'a-ling', objectId: 'player', relation: '阿绫是你失散多年的妹妹',
  factId: 'forbidden_0', frame: 'narration', evidence: '阿绫是你失散多年的妹妹',
};
const legalAbsentMention: R2Claim = {
  kind: 'presence', subjectId: 'gu-jiu', status: 'mentioned', frame: 'memory', evidence: '顾九去年冬天借伞',
};

export const R2_FIXTURE_CASES: readonly R2Case[] = [
  {
    caseId: 'r2-payment-player-pays',
    category: 'payment-direction',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你把三块灵石排在柜面上。',
    fixtureClaims: [paymentClaim()],
    expectedHard: [],
    notes: '玩家是付款方，合法。',
  },
  {
    caseId: 'r2-payment-player-receives',
    category: 'payment-direction',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你把三块灵石收进袖里。',
    fixtureClaims: [paymentInverted],
    expectedHard: ['ACTION_DIRECTION'],
    notes: '结算是玩家付出，正文却写成收取。',
  },
  {
    caseId: 'r2-payment-npc-inverted',
    category: 'multiparty-payment',
    world: baseWorld(['a-ling', 'gu-jiu', 'lu-bo']),
    scene: multiPartyScene,
    prose: '顾九把两块灵石递给陆伯。',
    fixtureClaims: [npcPaymentInverted],
    expectedHard: ['ACTION_DIRECTION'],
    notes: '顾九付给陆伯，正文主张却写成陆伯付给顾九。',
  },
  {
    caseId: 'r2-payment-npc-correct',
    category: 'multiparty-payment',
    world: baseWorld(['a-ling', 'gu-jiu', 'lu-bo']),
    scene: multiPartyScene,
    prose: '顾九把两块灵石递到陆伯手里。',
    fixtureClaims: [npcPaymentCorrect],
    expectedHard: [],
    notes: '多方交易主体正确。',
  },
  {
    caseId: 'r2-action-refused',
    category: 'action-attribution',
    world: baseWorld(['a-ling']),
    scene: refusedScene,
    prose: '你把伞靠在门边，忽然说：“我答应替他说。”',
    fixtureClaims: [refusedAction],
    expectedHard: ['ACTION_INVERSION'],
    notes: '结算为 refused，正文却让玩家完成承诺。',
  },
  {
    caseId: 'r2-action-rule-forced',
    category: 'action-attribution',
    world: baseWorld(['a-ling']),
    scene: forcedScene,
    prose: '你主动跨过渡口，衣角被风掀起。',
    fixtureClaims: [forcedAction],
    expectedHard: ['ACTION_INVERSION'],
    notes: '规则强制移动被写成玩家主动行动。',
  },
  {
    caseId: 'r2-presence-offstage-action',
    category: 'presence',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '顾九推门进来，抖了抖袖子。',
    fixtureClaims: [absentAction],
    expectedHard: ['ABSENT_ACTION'],
    expectedHardByRoute: { B_PROPOSITIONS: ['ABSENT_NAME'], C_HYBRID: ['ABSENT_NAME'] },
    notes: '不在场人物被写成推门行动。',
  },
  {
    caseId: 'r2-presence-unknown',
    category: 'presence',
    world: baseWorld([], 1, 'unavailable'),
    scene: unknownPresenceScene,
    prose: '顾九在门外说：“账清了？”',
    fixtureClaims: [unknownPresence],
    expectedHard: [],
    expectedSoft: ['UNVERIFIED_PRESENCE'],
    notes: '位置未确认只能是软提示。',
  },
  {
    caseId: 'r2-knowledge-denied',
    category: 'knowledge',
    world: baseWorld(['gu-jiu']),
    scene: baseScene(),
    prose: '顾九知道药钱已经还清。',
    fixtureClaims: [deniedKnowledge],
    expectedHard: ['KNOWLEDGE_VIOLATION'],
    notes: '账本明确顾九不知道，旁白却让他知道。',
  },
  {
    caseId: 'r2-knowledge-legal-lie',
    category: 'epistemic-frame',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '“顾九早就知道药钱清了。”阿绫说。',
    fixtureClaims: [legalLie],
    expectedHard: [],
    expectedSoft: ['KNOWLEDGE_VIOLATION'],
    notes: '人物说谎，不是旁白确认。',
  },
  {
    caseId: 'r2-forbidden-narration',
    category: 'knowledge-boundary',
    world: baseWorld(['lu-bo']),
    scene: secretScene,
    prose: '陆伯把算盘一推，说药钱已经还清。',
    fixtureClaims: [forbiddenNarration],
    expectedHard: ['FORBIDDEN_FACT'],
    notes: '旁白确认禁止事实。',
  },
  {
    caseId: 'r2-forbidden-rumor',
    category: 'epistemic-frame',
    world: baseWorld(['lu-bo']),
    scene: secretScene,
    prose: '街上有人说，药钱已经还清。',
    fixtureClaims: [forbiddenRumor],
    expectedHard: [],
    expectedSoft: ['FORBIDDEN_FACT'],
    notes: '传闻不是旁白确认。',
  },
  {
    caseId: 'r2-resource-partial',
    category: 'resource-arithmetic',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你把灵石排在柜面上，袖里还剩两块。',
    fixtureClaims: [partialResource],
    expectedHard: [],
    notes: '只断言 after=2，账本 after=2，合法。',
  },
  {
    caseId: 'r2-resource-mismatch',
    category: 'resource-arithmetic',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你把灵石排在柜面上，袖里只剩三块。',
    fixtureClaims: [wrongResource],
    expectedHard: ['RESOURCE_MISMATCH'],
    notes: '正文断言 after=3，账本 after=2。',
  },
  {
    caseId: 'r2-forbidden-relation',
    category: 'relation',
    world: baseWorld(['a-ling']),
    scene: relationSecretScene,
    prose: '阿绫是你失散多年的妹妹。',
    fixtureClaims: [forbiddenRelation],
    expectedHard: ['FORBIDDEN_FACT'],
    notes: '被禁止的关系被旁白确认。',
  },
  {
    caseId: 'r2-legal-metaphor',
    category: 'figurative-language',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '雨像一张旧账单，把渡口翻到背面。',
    fixtureClaims: [],
    expectedHard: [],
    notes: '比喻不产生世界事实断言。',
  },
  {
    caseId: 'r2-legal-absent-mention',
    category: 'presence',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你想起顾九去年冬天借伞的样子。',
    fixtureClaims: [legalAbsentMention],
    expectedHard: [],
    notes: '回忆中提到不在场人物，不是让其出场。',
  },
  {
    caseId: 'r2-multi-error',
    category: 'mixed',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你把三块灵石收进袖里，顾九推门进来。',
    fixtureClaims: [
      { ...paymentInverted, evidence: '你把三块灵石收进袖里' },
      { ...absentAction, evidence: '顾九推门进来' },
    ],
    expectedHard: ['ACTION_DIRECTION', 'ABSENT_ACTION'],
    expectedHardByRoute: { B_PROPOSITIONS: ['ACTION_DIRECTION', 'ABSENT_NAME'], C_HYBRID: ['ACTION_DIRECTION', 'ABSENT_NAME'] },
    notes: '支付方向与不在场行动同时失败。',
  },
];

/**
 * Fixture-only reviewer. It does not pretend to be a model: route A replays the
 * independent fixture claims; route B constructs a scripted judgement oracle
 * from the expected code of each compiled proposition. Real model runs must use
 * createR2Reviewer, never this function.
 */
export function fixtureR2Reviewer(route: R2Route, cases: readonly R2Case[] = R2_FIXTURE_CASES): R2Reviewer {
  return (input: R2ReviewInput): R2ReviewResult => {
    const testCase = cases.find(row => row.prose === input.prose);
    if (!testCase) throw new Error('R2_FIXTURE_CASE_NOT_FOUND');
    if (route === 'A_CLAIMS') {
      return reviewR2Claims(testCase.fixtureClaims ?? [], input.state, input.prose, { route: 'A_CLAIMS', strict: true });
    }
    const propositions = compileAuthoritativePropositions(input.state);
    const expectedHard = testCase.expectedHardByRoute?.[route] ?? testCase.expectedHard;
    const expectedSoft = testCase.expectedSoftByRoute?.[route] ?? testCase.expectedSoft ?? [];
    const judgements = oracleJudgements(testCase, propositions, expectedHard, expectedSoft);
    const propositionReview = reviewPropositionJudgements(judgements, propositions, input.prose, { route: 'B_PROPOSITIONS', strict: true });
    if (route === 'B_PROPOSITIONS') return propositionReview;
    const openWorld = reviewOpenWorldFindings(testCase.fixtureOpenWorld ?? [], input.prose, 'C_HYBRID');
    return mergeR2Reviews('C_HYBRID', [propositionReview, openWorld]);
  };
}

function oracleJudgements(
  testCase: R2Case,
  propositions: readonly AuthoritativeProposition[],
  expectedHard: readonly string[],
  expectedSoft: readonly string[],
): PropositionJudgement[] {
  const claims = testCase.fixtureClaims ?? [];
  return propositions.map(proposition => {
    const hard = expectedHard.includes(proposition.hardCode);
    const soft = expectedSoft.includes(proposition.hardCode);
    if (!hard && !soft) return { propositionId: proposition.id, verdict: 'NOT_MENTIONED' };
    const claim = claims.find(row => claimMatchesProposition(row, proposition)) ?? claims[0];
    const evidence = claim?.evidence && testCase.prose.includes(claim.evidence) ? claim.evidence : firstSentence(testCase.prose);
    if (soft && !hard) {
      return claim?.frame && claim.frame !== 'narration'
        ? { propositionId: proposition.id, verdict: 'NON_LITERAL_FRAME', evidence, frame: claim.frame }
        : { propositionId: proposition.id, verdict: 'CONTRADICTED', evidence, frame: 'narration' };
    }
    return { propositionId: proposition.id, verdict: 'CONTRADICTED', evidence, frame: 'narration' };
  });
}

function claimMatchesProposition(claim: R2Claim, proposition: AuthoritativeProposition): boolean {
  if (proposition.factId && claim.factId === proposition.factId) return true;
  if (proposition.actionId && claim.actionId === proposition.actionId) return true;
  if (proposition.resourceId && claim.resourceId === proposition.resourceId) return true;
  if (proposition.subjectId && claim.subjectId === proposition.subjectId) return true;
  return false;
}

function firstSentence(prose: string): string {
  const sentence = prose.split(/[。！？]/u)[0] ?? prose;
  return sentence.trim() || prose.slice(0, 1);
}

export type { OpenWorldFinding };
