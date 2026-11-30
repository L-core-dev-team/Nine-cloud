import type {
  EpistemicMode,
  NarrativePromptState,
  NarrativeState,
  NarrativeTrace,
  Violation,
} from './types.js';

/**
 * A semantic claim is an independently extracted statement about what the prose
 * actually says. It is not a second copy of the model's trace: the auditor sees
 * only the prose and the redacted prompt state, then a deterministic comparator
 * checks the claim against authorized state and the trace.
 *
 * The interface is model-agnostic on purpose. An offline fixture extractor can
 * exercise it during tests; a production host can plug in a separate model.
 */
export type SemanticClaim = {
  kind: 'payment' | 'receipt' | 'presence' | 'action' | 'speech' | 'knowledge' | 'relation' | 'forbidden' | 'resource';
  evidence: string;
  subjectId?: string;
  objectId?: string;
  /** For payment/receipt claims. */
  direction?: 'give' | 'receive';
  /** For presence/action/speech claims. */
  status?: 'present' | 'absent' | 'performed' | 'mentioned';
  /** For knowledge claims. */
  factId?: string;
  mode?: EpistemicMode;
  /** For relation claims. */
  relation?: string;
  /** For resource claims. */
  resourceId?: string;
  before?: number;
  delta?: number;
  after?: number;
  /**
   * Epistemic frame supplied by the extractor. Missing means "asserted by the
   * narrator" for backward compatibility. A quote, memory, dream, letter,
   * rumor, illusion or guess must not be compared as a narrator confirmation.
   */
  frame?: 'narration' | 'dialogue' | 'memory' | 'dream' | 'letter' | 'rumor' | 'illusion' | 'guess';
  /** For quoted speech; lets the comparator distinguish a lie from a leak. */
  speakerId?: string;
  /** A settled rule may force the player's body without player consent. */
  volition?: 'voluntary' | 'rule_forced';
};

export type SemanticAuditInput = {
  state: NarrativePromptState;
  prose: string;
  signal?: AbortSignal;
};

/** A separate model/extractor. It must not receive the trace. */
export type SemanticAuditor = (input: SemanticAuditInput) => Promise<readonly SemanticClaim[]> | readonly SemanticClaim[];

export type SemanticCompareInput = {
  prose: string;
  state: NarrativeState;
  trace: NarrativeTrace;
  strict?: boolean;
};

export function compareSemanticClaims(claims: readonly SemanticClaim[], input: SemanticCompareInput): Violation[] {
  const violations: Violation[] = [];
  for (const claim of claims) {
    if (!claim.evidence || !input.prose.includes(claim.evidence)) continue;
    const memoryContext = isMemoryContext(input.prose, claim.evidence);

    if (claim.kind === 'payment' || claim.kind === 'receipt') {
      const expected = paymentDirection(input.state);
      if (expected && claim.direction && claim.direction !== expected) {
        const asserted = isNarratorAsserted(claim);
        violations.push({
          code: 'ACTION_DIRECTION',
          severity: asserted && input.strict ? 'hard' : 'soft',
          message: asserted ? '正文的支付方向和已结算行动相反' : `支付方向出现在 ${claim.frame ?? '非旁白'} 框架内；可能是记忆、传闻或谎言`,
          detail: `${expected} -> ${claim.direction}: ${claim.evidence}`,
        });
      }
      continue;
    }

    if (claim.kind === 'presence' || claim.kind === 'action' || claim.kind === 'speech') {
      if (!isNarratorAsserted(claim)) continue;
      if (memoryContext) continue;
      const character = findCharacter(input.state, claim.subjectId);
      if (claim.kind === 'presence') {
        if (character?.presence === 'offstage' && claim.status === 'present') {
          violations.push({
            code: 'ABSENT_NAME',
            severity: 'hard',
            message: '语义主张把不在场人物写成了在场',
            detail: `${character.id}: ${claim.evidence}`,
          });
        } else if (character?.presence === 'unknown' && claim.status === 'present') {
          violations.push({
            code: 'UNVERIFIED_PRESENCE',
            severity: 'soft',
            message: '语义主张涉及位置未确认的人物',
            detail: `${character.id}: ${claim.evidence}`,
          });
        }
        continue;
      }
      if (claim.kind === 'action' && claim.subjectId === 'player' && claim.status === 'performed') {
        if (claim.volition === 'rule_forced') continue;
        const refused = input.trace.playerAction.status === 'refused'
          || input.trace.playerAction.status === 'not_done'
          || input.trace.playerAction.status === 'failed';
        if (refused) {
          violations.push({
            code: 'ACTION_INVERSION',
            severity: 'hard',
            message: '正文让玩家完成了 trace 声明为未完成或失败的玩家行动',
            detail: claim.evidence,
          });
        }
        continue;
      }
      if (!character) continue;
      const performed = claim.status === 'performed' || claim.kind === 'speech';
      if (character.presence === 'offstage' && performed) {
        violations.push({
          code: claim.kind === 'speech' ? 'SPEAKER_NOT_PRESENT' : 'ABSENT_ACTION',
          severity: 'hard',
          message: '语义主张把不在场人物写成了正在行动或发言',
          detail: `${character.id}: ${claim.evidence}`,
        });
      } else if (character.presence === 'unknown' && performed) {
        violations.push({
          code: 'UNVERIFIED_PRESENCE',
          severity: 'soft',
          message: '语义主张涉及位置未确认的人物',
          detail: `${character.id}: ${claim.evidence}`,
        });
      }
      continue;
    }

    if (claim.kind === 'knowledge' && claim.factId) {
      const character = findCharacter(input.state, claim.subjectId);
      if (!character) continue;
      const entry = character.knowledge.find(row => row.factId === claim.factId);
      const asserted = isNarratorAsserted(claim);
      if (entry?.mode === 'does_not_know' && (claim.mode === 'knows' || claim.mode === 'believes')) {
        violations.push({
          code: 'KNOWLEDGE_VIOLATION',
          severity: asserted ? 'hard' : 'soft',
          message: asserted
            ? '语义主张让人物知道账本明确否认的事实'
            : `人物在 ${claim.frame ?? '非旁白'} 框架内说出/想到该事实；需核对是谎言、传闻还是记忆偏差`,
          detail: `${character.id}/${claim.factId}: ${claim.evidence}`,
        });
      }
      continue;
    }

    if (claim.kind === 'forbidden') {
      const forbidden = input.state.narrator.mustNotState.some(text => claim.evidence.includes(text) || text.includes(claim.evidence));
      const asserted = isNarratorAsserted(claim);
      violations.push({
        code: 'FORBIDDEN_FACT',
        severity: forbidden && asserted ? 'hard' : 'soft',
        message: forbidden && asserted
          ? '语义主张说出了旁白必须隐瞒的事实'
          : `未授权事实出现在 ${claim.frame ?? '非旁白'} 框架内；不得当作旁白确认`,
        detail: claim.evidence,
      });
      continue;
    }

    if (claim.kind === 'relation') {
      const forbidden = input.state.narrator.mustNotState.some(text => claim.evidence.includes(text) || claim.relation?.includes(text));
      const relationText = claim.relation ?? claim.evidence;
      const authorized = input.state.narrator.mayState.some(text => text.includes(relationText) || relationText.includes(text));
      const asserted = isNarratorAsserted(claim);
      if (authorized && !forbidden) continue;
      violations.push({
        code: forbidden ? 'FORBIDDEN_FACT' : 'UNVERIFIED_RELATION',
        severity: forbidden && asserted ? 'hard' : (input.strict && asserted ? 'hard' : 'soft'),
        message: forbidden
          ? (asserted ? '语义主张写入了一个被禁止明说的事实' : `被禁止的关系出现在 ${claim.frame ?? '非旁白'} 框架内`)
          : '语义主张新增了未经授权的关系',
        detail: claim.evidence,
      });
      continue;
    }

    if (claim.kind === 'resource' && claim.resourceId) {
      const line = input.state.resources.find(row => row.id === claim.resourceId);
      if (!line) {
        violations.push({
          code: 'RESOURCE_MISMATCH',
          severity: input.strict ? 'hard' : 'soft',
          message: '语义主张引用了未登记的资源',
          detail: `${claim.resourceId}: ${claim.evidence}`,
        });
        continue;
      }
      if (line.before !== claim.before || line.delta !== claim.delta || line.after !== claim.after) {
        violations.push({
          code: 'RESOURCE_MISMATCH',
          severity: 'hard',
          message: '语义主张的资源数字和已结算账本不一致',
          detail: `${line.id}: expected ${line.before}/${line.delta}/${line.after}`,
        });
      }
    }
  }
  return violations;
}

function isNarratorAsserted(claim: SemanticClaim): boolean {
  return claim.frame === undefined || claim.frame === 'narration';
}

function paymentDirection(state: NarrativeState): 'give' | 'receive' | null {
  const action = state.actions.find(row => row.actor === 'player' && row.status !== 'not_done' && row.status !== 'refused');
  if (!action) return null;
  if (/付|交给|递给|还给|偿还|还上|支付/.test(action.summary)) return 'give';
  if (/收|取|领|拿走/.test(action.summary)) return 'receive';
  return null;
}

function findCharacter(state: NarrativeState, id?: string) {
  if (!id) return undefined;
  return [...state.cast, ...state.offstage, ...state.unknown].find(character => character.id === id);
}

function isMemoryContext(prose: string, evidence: string): boolean {
  const start = Math.max(0, prose.indexOf(evidence) - 30);
  const window = prose.slice(start, prose.indexOf(evidence) + evidence.length + 10);
  return /想起|记得|梦|信|转述|听说|仿佛|回忆|故事|传说/.test(window);
}
