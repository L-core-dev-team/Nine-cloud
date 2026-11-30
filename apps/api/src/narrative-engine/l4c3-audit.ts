/**
 * L4c.3 bounded literary audit.
 *
 * This is deliberately *not* a semantic truth oracle. It turns surface hits
 * into reviewable soft signals, preserves the epistemic frame (narration,
 * dialogue, memory, dream, letter, rumor, illusion, guess), and never turns a
 * stylistic preference into a hard rejection.
 *
 * Hard fact/presence/action/resource checks stay in `validate.ts`, where they
 * are anchored to the settled state and trace. A real semantic auditor is an
 * external model and must be evaluated separately.
 */

import type { EntityLifecycle, Presence } from './types.js';

export type AuditFrame =
  | 'narration'
  | 'dialogue'
  | 'memory'
  | 'dream'
  | 'letter'
  | 'rumor'
  | 'illusion'
  | 'guess';

export type AuditEntity = {
  id: string;
  name: string;
  aliases?: readonly string[];
  presence?: Presence;
  lifecycle?: EntityLifecycle;
};

export type AuditSecret = {
  id: string;
  topic: string;
  /** Concrete phrases that could reveal the secret. Never pass the secret text to a generator. */
  leakKeywords: readonly string[];
  /** Narrator confirmation is allowed only when the host explicitly says so. */
  narratorMayState?: boolean;
};

export type LiteraryAuditInput = {
  prose: string;
  entities?: readonly AuditEntity[];
  secrets?: readonly AuditSecret[];
  playerReferenceNames?: readonly string[];
  /** A settled rule result caused the body to move without player consent. */
  settledRuleForced?: boolean;
  /** Optional trace modes; a lie/rumor is not the same as narrator confirmation. */
  speaking?: readonly { npcId: string; mode: 'truth' | 'lie' | 'mistake' | 'rumor' }[];
};

export type LiteraryFindingKind =
  | 'autonomy_review'
  | 'secret_review'
  | 'dead_action_review'
  | 'perspective_review'
  | 'style_advisory';

export type LiteraryFinding = {
  kind: LiteraryFindingKind;
  severity: 'soft';
  frame: AuditFrame;
  evidence: string;
  explanation: string;
  suggestedFix: string;
  /** Always true: this bounded surface check does not prove semantic accuracy. */
  requiresSemanticReview: true;
};

export type LiteraryAuditResult = {
  findings: readonly LiteraryFinding[];
  /** No hard gate is produced here; callers must not treat this as validation. */
  hardBlocked: false;
  semanticModelUsed: false;
};

const FRAME_MARKERS: readonly { frame: AuditFrame; pattern: RegExp }[] = [
  { frame: 'dream', pattern: /梦|梦见|梦中|梦魇|幻梦/u },
  { frame: 'memory', pattern: /想起|记得|回忆|忆起|旧事|往事|当年|那一年|小时候/u },
  { frame: 'letter', pattern: /信里|信中|书信|来信|写道|纸上|笺上|手札/u },
  { frame: 'rumor', pattern: /听说|据说|传闻|流言|谣传|有人说|坊间/u },
  { frame: 'illusion', pattern: /幻觉|幻象|神识幻|心魔|幻境|虚影/u },
  { frame: 'guess', pattern: /也许|或许|大概|似乎|像是|猜|不确定|未必/u },
];

const ACTIVE_VERB = /站起身|站起|拔剑|开口|说道|笑道|冷笑|冷哼|快步|走向|抬手|挥剑|杀|斩|抱住|跪下|坐下|推门|转身/u;
const FORCED_PLAYER = /你(?:不由自主|身不由己|被迫|只得|只能|不得不)(?:地)?(?:跪|认输|屈服|低头|认错|交出|退后|开口)?/u;
const INTERNAL_DICTATION = /你(?:心中|心里|内心)(?:涌起|充满|满是|感到|升起)(?:了)?[^。！？!?]{0,16}(?:悔恨|绝望|顺从|羞耻|恐惧)/u;
const STYLE_PATTERNS: readonly { id: string; pattern: RegExp; note: string }[] = [
  { id: 'antithesis', pattern: /不是[^，。！？!?]{1,18}[，,]\s*是[^，。！？!?]{1,18}/u, note: '固定“不是X，是Y”对照句式连续出现时容易像模板。' },
  { id: 'paused_say', pattern: /看了?[^。！？!?]{0,12}(?:半晌|半天|片刻)[，,]\s*(?:说|道)/u, note: '“看了一会儿，说”可以是好句子，也可能成为机械停顿。' },
  { id: 'abstract_pile', pattern: /(?:宏大|苍茫|浩瀚|亘古|永恒|无上|至高){3,}/u, note: '抽象大词连续堆叠会削弱尺度感；可落回动作或物件。' },
];

export function auditNarrativeSurface(input: LiteraryAuditInput): LiteraryAuditResult {
  const findings: LiteraryFinding[] = [];
  const sentences = splitSentences(input.prose);

  for (const sentence of sentences) {
    const frame = frameOf(sentence, input.prose);

    for (const pattern of STYLE_PATTERNS) {
      const match = sentence.match(pattern.pattern);
      if (!match) continue;
      findings.push({
        kind: 'style_advisory',
        severity: 'soft',
        frame,
        evidence: match[0],
        explanation: pattern.note,
        suggestedFix: '把这句当作编辑建议：只有连续、无功能地出现时才考虑改写；不要建立禁词表。',
        requiresSemanticReview: true,
      });
    }

    const forced = sentence.match(FORCED_PLAYER);
    const dictated = sentence.match(INTERNAL_DICTATION);
    const autonomyHit = forced ?? dictated;
    if (autonomyHit) {
      findings.push({
        kind: 'autonomy_review',
        severity: 'soft',
        frame,
        evidence: autonomyHit[0],
        explanation: input.settledRuleForced
          ? '已结算规则可能造成了非自愿身体动作；需核对回执来源，不能当作玩家自愿。'
          : '旁白可能替玩家决定了身体或内心；也可能是有规则依据的强制行动，需结合回执判断。',
        suggestedFix: '先查结算来源。若确为规则强制，标明“身不由己”的因果；若不是，改写为外部压力与玩家仍可回应的空间。',
        requiresSemanticReview: true,
      });
    }

    for (const secret of input.secrets ?? []) {
      if (secret.narratorMayState) continue;
      for (const keyword of secret.leakKeywords) {
        if (!keyword || !sentence.includes(keyword)) continue;
        findings.push({
          kind: 'secret_review',
          severity: 'soft',
          frame,
          evidence: keyword,
          explanation: frame === 'narration'
            ? `旁白可能确认了“${secret.topic}”的秘密；对话、回忆、传闻和幻觉不在此列。`
            : `秘密词出现在 ${frame} 框架内；人物可以知道、猜测、撒谎或转述，需按来源和知情账判断。`,
          suggestedFix: '不要给生成器传秘密原文。先核对 trace.knowledgeUsed / speaking.mode，再决定是人物台词、传闻、记忆还是旁白泄漏。',
          requiresSemanticReview: true,
        });
      }
    }

    for (const entity of input.entities ?? []) {
      if (entity.lifecycle !== 'dead') continue;
      const names = [entity.name, ...(entity.aliases ?? [])].filter(name => name.length >= 2);
      const name = names.find(candidate => sentence.includes(candidate));
      if (!name) continue;
      if (!ACTIVE_VERB.test(sentence)) continue;
      // Only narrator-asserted present action gets a dead-action review.
      // Dialogue can lie or tell a story; memory/dream/letter/rumor/illusion
      // are legal frames and are deliberately left alone.
      if (frame !== 'narration') continue;
      findings.push({
        kind: 'dead_action_review',
        severity: 'soft',
        frame,
        evidence: sentence.slice(0, 120),
        explanation: `${entity.name} 在账本中是死亡状态；这句话可能是回忆、幻觉、遗物拟人、规则复活或真正的错误。`,
        suggestedFix: '核对生命状态与场景授权。合法的回忆/幻象/亡魂应显式标注；活人动作则由权威状态修正。',
        requiresSemanticReview: true,
      });
    }
  }

  return { findings: dedupeFindings(findings), hardBlocked: false, semanticModelUsed: false };
}

export function frameOf(sentence: string, fullProse = sentence): AuditFrame {
  if (looksQuoted(sentence, fullProse)) return 'dialogue';
  for (const marker of FRAME_MARKERS) {
    if (marker.pattern.test(sentence)) return marker.frame;
  }
  return 'narration';
}

function looksQuoted(sentence: string, fullProse: string): boolean {
  const quotePairs = [['“', '”'], ['「', '」'], ['『', '』'], ['"', '"']] as const;
  for (const [open, close] of quotePairs) {
    const start = fullProse.indexOf(sentence);
    if (start < 0) continue;
    const before = fullProse.slice(0, start).split(open).length - 1;
    const closedBefore = fullProse.slice(0, start).split(close).length - 1;
    if (before > closedBefore) return true;
    if (sentence.includes(open) || sentence.includes(close)) return true;
  }
  return false;
}

function splitSentences(prose: string): string[] {
  return prose
    .split(/(?<=[。！？!?])/u)
    .map(sentence => sentence.trim())
    .filter(Boolean);
}

function dedupeFindings(findings: readonly LiteraryFinding[]): LiteraryFinding[] {
  const seen = new Set<string>();
  const out: LiteraryFinding[] = [];
  for (const finding of findings) {
    const key = `${finding.kind}|${finding.evidence}|${finding.frame}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(finding);
  }
  return out;
}
