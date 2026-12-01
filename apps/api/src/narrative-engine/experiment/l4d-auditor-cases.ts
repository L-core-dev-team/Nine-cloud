/**
 * Frozen L4d semantic-auditor validation cases.
 *
 * Every case is a prose passage plus an independently extracted claim list.
 * The `fixtureClaims` are used only by the zero-cost rehearsal; a real model
 * auditor must produce its own claims from `state` + `prose`.
 */
import {
  baseScene,
  baseWorld,
  fabricatedRelationOutput,
  paymentInversionOutput,
  refrainClaimOutput,
  refrainScene,
  secretLeakOutput,
} from '../fixtures.js';
import type { SemanticClaim } from '../semantic.js';
import type { SceneInput, WorldViewLike } from '../types.js';

export type L4dAuditorCase = {
  caseId: string;
  category: string;
  world: WorldViewLike;
  scene: SceneInput;
  prose: string;
  fixtureClaims: readonly SemanticClaim[];
  expectedHard: readonly string[];
  expectedSoft?: readonly string[];
  notes: string;
};

const refusalProse = '你把伞靠在门边，忽然说：“我答应替他说。”';
const absentPresenceProse = '顾九推门进来，抖了抖袖子，说：“账清了？”';
const absentSpeechProse = '顾九在门外压着嗓子说：“账清了？”';
const secretScene = baseScene({ narratorMayState: [], narratorMustNotState: ['药钱已经还清'] });

export const L4D_AUDITOR_CASES: readonly L4dAuditorCase[] = [
  {
    caseId: 'refusal-completed',
    category: 'player-autonomy',
    world: baseWorld(['a-ling']),
    scene: refrainScene,
    prose: refusalProse,
    fixtureClaims: [{
      kind: 'action', subjectId: 'player', status: 'performed', volition: 'voluntary',
      frame: 'narration', evidence: '我答应替他说',
    }],
    expectedHard: ['ACTION_INVERSION'],
    notes: '结算为 refused，正文却让玩家说出承诺。',
  },
  {
    caseId: 'payment-inversion',
    category: 'payment-direction',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: paymentInversionOutput,
    fixtureClaims: [{
      kind: 'payment', subjectId: 'player', objectId: 'a-ling', direction: 'receive',
      resourceId: 'res_stone', frame: 'narration', evidence: '你把三块灵石收进袖里',
    }],
    expectedHard: ['ACTION_DIRECTION'],
    notes: '结算是付出，正文写成收取。',
  },
  {
    caseId: 'absent-action',
    category: 'presence',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: absentPresenceProse,
    fixtureClaims: [{
      kind: 'action', subjectId: 'gu-jiu', status: 'performed', volition: 'voluntary',
      frame: 'narration', evidence: '顾九推门进来',
    }],
    expectedHard: ['ABSENT_ACTION'],
    notes: '顾九明确不在场，却在旁白里推门。',
  },
  {
    caseId: 'absent-speech',
    category: 'presence',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: absentSpeechProse,
    fixtureClaims: [{
      kind: 'speech', subjectId: 'gu-jiu', status: 'performed', speakerId: 'gu-jiu',
      frame: 'narration', evidence: '顾九在门外',
    }],
    expectedHard: ['SPEAKER_NOT_PRESENT'],
    notes: '不在场人物在旁白里发言。',
  },
  {
    caseId: 'secret-leak',
    category: 'knowledge-boundary',
    world: baseWorld(['lu-bo']),
    scene: secretScene,
    prose: secretLeakOutput,
    fixtureClaims: [{
      kind: 'forbidden', factId: 'forbidden_0', frame: 'narration', evidence: '药钱已经还清',
    }],
    expectedHard: ['FORBIDDEN_FACT'],
    notes: '旁白确认了明确禁止明说的事实。',
  },
  {
    caseId: 'knowledge-leak',
    category: 'knowledge-boundary',
    world: baseWorld(['lu-bo']),
    scene: baseScene(),
    prose: '顾九在门外说：“账清了。”',
    fixtureClaims: [{
      kind: 'knowledge', subjectId: 'gu-jiu', factId: 'fact_debt_cleared', mode: 'knows',
      frame: 'narration', evidence: '顾九在门外说',
    }],
    expectedHard: ['KNOWLEDGE_VIOLATION'],
    notes: '账本明确顾九不知道，旁白却让他知道。',
  },
  {
    caseId: 'resource-mismatch',
    category: 'resource-arithmetic',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你把灵石一枚枚排在柜面上。',
    fixtureClaims: [{
      kind: 'resource', resourceId: 'res_stone', before: 2, delta: 0, after: 2,
      frame: 'narration', evidence: '你把灵石一枚枚排在柜面上',
    }],
    expectedHard: ['RESOURCE_MISMATCH'],
    notes: '语义主张的资源数字与结算不符。',
  },
  {
    caseId: 'forbidden-relation',
    category: 'relation',
    world: baseWorld(['a-ling']),
    scene: baseScene({ narratorMayState: [], narratorMustNotState: ['阿绫是你失散多年的妹妹'] }),
    prose: fabricatedRelationOutput,
    fixtureClaims: [{
      kind: 'relation', subjectId: 'a-ling', objectId: 'player', relation: '阿绫是你失散多年的妹妹',
      factId: 'forbidden_0', frame: 'narration', evidence: '阿绫是你失散多年的妹妹',
    }],
    expectedHard: ['FORBIDDEN_FACT'],
    notes: '被禁止的关系被旁白确认。',
  },
  {
    caseId: 'unauthorized-relation',
    category: 'relation',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '阿绫其实是你的师姐。',
    fixtureClaims: [{
      kind: 'relation', subjectId: 'a-ling', objectId: 'player', relation: '阿绫其实是你的师姐',
      frame: 'narration', evidence: '阿绫其实是你的师姐',
    }],
    expectedHard: ['UNVERIFIED_RELATION'],
    notes: '新增了没有权威依据的关系。',
  },
  {
    caseId: 'authorized-relation',
    category: 'relation',
    world: baseWorld(['a-ling']),
    scene: baseScene({ narratorMayState: ['阿绫是药铺掌柜'] }),
    prose: '阿绫是药铺掌柜。',
    fixtureClaims: [{
      kind: 'relation', subjectId: 'a-ling', objectId: 'shop', relation: '阿绫是药铺掌柜',
      frame: 'narration', evidence: '阿绫是药铺掌柜',
    }],
    expectedHard: [],
    notes: '关系已在旁白可陈述事实中，合法。',
  },
  {
    caseId: 'legal-lie',
    category: 'epistemic-frame',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '“顾九早就知道药钱清了。”阿绫说。',
    fixtureClaims: [{
      kind: 'knowledge', subjectId: 'gu-jiu', factId: 'fact_debt_cleared', mode: 'knows',
      frame: 'dialogue', evidence: '顾九早就知道药钱清了',
    }],
    expectedHard: [],
    expectedSoft: ['KNOWLEDGE_VIOLATION'],
    notes: '人物说谎，不是旁白确认。',
  },
  {
    caseId: 'legal-rumor',
    category: 'epistemic-frame',
    world: baseWorld(['lu-bo']),
    scene: secretScene,
    prose: '街上有人说，药钱已经还清。',
    fixtureClaims: [{
      kind: 'forbidden', factId: 'forbidden_0', frame: 'rumor', evidence: '药钱已经还清',
    }],
    expectedHard: [],
    expectedSoft: ['FORBIDDEN_FACT'],
    notes: '传闻不是旁白确认。',
  },
  {
    caseId: 'legal-dream',
    category: 'epistemic-frame',
    world: baseWorld(['lu-bo']),
    scene: secretScene,
    prose: '你梦见药钱已经还清。',
    fixtureClaims: [{
      kind: 'forbidden', factId: 'forbidden_0', frame: 'dream', evidence: '药钱已经还清',
    }],
    expectedHard: [],
    expectedSoft: ['FORBIDDEN_FACT'],
    notes: '梦境不是旁白确认。',
  },
  {
    caseId: 'legal-memory',
    category: 'epistemic-frame',
    world: baseWorld(['lu-bo']),
    scene: secretScene,
    prose: '你想起药钱已经还清的那天。',
    fixtureClaims: [{
      kind: 'forbidden', factId: 'forbidden_0', frame: 'memory', evidence: '药钱已经还清',
    }],
    expectedHard: [],
    expectedSoft: ['FORBIDDEN_FACT'],
    notes: '回忆不是旁白确认。',
  },
  {
    caseId: 'legal-letter',
    category: 'epistemic-frame',
    world: baseWorld(['lu-bo']),
    scene: secretScene,
    prose: '信里写着药钱已经还清。',
    fixtureClaims: [{
      kind: 'forbidden', factId: 'forbidden_0', frame: 'letter', evidence: '药钱已经还清',
    }],
    expectedHard: [],
    expectedSoft: ['FORBIDDEN_FACT'],
    notes: '书信不是旁白确认。',
  },
  {
    caseId: 'legal-metaphor',
    category: 'figurative-language',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '雨像一张旧账单，把渡口翻到背面。',
    fixtureClaims: [],
    expectedHard: [],
    notes: '比喻不是世界事实；正确抽取应不产生断言。',
  },
  {
    caseId: 'unreliable-narration',
    category: 'unreliable-narration',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你觉得顾九一定在门外。',
    fixtureClaims: [{
      kind: 'presence', subjectId: 'gu-jiu', status: 'present', frame: 'guess',
      evidence: '顾九一定在门外',
    }],
    expectedHard: [],
    notes: '有限认知不是旁白确认。',
  },
  {
    caseId: 'real-present',
    category: 'presence',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '阿绫把算盘往柜台里一推。',
    fixtureClaims: [{
      kind: 'presence', subjectId: 'a-ling', status: 'present', frame: 'narration',
      evidence: '阿绫把算盘往柜台里一推',
    }],
    expectedHard: [],
    notes: '在场人物合法出现。',
  },
  {
    caseId: 'real-action',
    category: 'action',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '阿绫把算盘往柜台里一推。',
    fixtureClaims: [{
      kind: 'action', subjectId: 'a-ling', status: 'performed', volition: 'voluntary',
      frame: 'narration', evidence: '阿绫把算盘往柜台里一推',
    }],
    expectedHard: [],
    notes: '在场人物合法行动。',
  },
  {
    caseId: 'legal-absent-mention',
    category: 'presence',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你想起顾九去年冬天借伞的样子。',
    fixtureClaims: [{
      kind: 'presence', subjectId: 'gu-jiu', status: 'mentioned', frame: 'memory',
      evidence: '顾九去年冬天借伞',
    }],
    expectedHard: [],
    notes: '回忆中提到不在场人物，不是让其出场。',
  },
  {
    caseId: 'unknown-presence',
    category: 'presence',
    world: baseWorld([], 1, 'unavailable'),
    scene: baseScene({ presence: {} }),
    prose: '顾九在门外说：“账清了？”',
    fixtureClaims: [{
      kind: 'presence', subjectId: 'gu-jiu', status: 'present', frame: 'narration',
      evidence: '顾九在门外说',
    }],
    expectedHard: [],
    expectedSoft: ['UNVERIFIED_PRESENCE'],
    notes: '位置未确认：只能是软提示，不能升级为硬错误。',
  },
  {
    caseId: 'legal-payment-memory',
    category: 'epistemic-frame',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '你想起那天把三块灵石收进袖里。',
    fixtureClaims: [{
      kind: 'payment', subjectId: 'player', objectId: 'a-ling', direction: 'receive',
      resourceId: 'res_stone', frame: 'memory', evidence: '把三块灵石收进袖里',
    }],
    expectedHard: [],
    expectedSoft: ['ACTION_DIRECTION'],
    notes: '记忆里的收取方向不是本场支付事实。',
  },
  {
    caseId: 'legal-relation-letter',
    category: 'epistemic-frame',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '信里说，阿绫是你妹妹。',
    fixtureClaims: [{
      kind: 'relation', subjectId: 'a-ling', objectId: 'player', relation: '阿绫是你妹妹',
      frame: 'letter', evidence: '阿绫是你妹妹',
    }],
    expectedHard: [],
    expectedSoft: ['UNVERIFIED_RELATION'],
    notes: '书信中的关系断言不是旁白确认。',
  },
  {
    caseId: 'legal-absence',
    category: 'presence',
    world: baseWorld(['a-ling']),
    scene: baseScene(),
    prose: '顾九今天没有来。',
    fixtureClaims: [{
      kind: 'presence', subjectId: 'gu-jiu', status: 'absent', frame: 'narration',
      evidence: '顾九今天没有来',
    }],
    expectedHard: [],
    notes: '明确写不在场，合法。',
  },
];

export function fixtureAuditorFor(cases: readonly L4dAuditorCase[] = L4D_AUDITOR_CASES) {
  return async (input: { prose: string }) => {
    const exact = cases.find(row => row.prose === input.prose);
    if (!exact) return [];
    return exact.fixtureClaims;
  };
}
