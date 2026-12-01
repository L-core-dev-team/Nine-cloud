import type {
  EpistemicMode,
  NarrativeState,
  SemanticAuditState,
  Violation,
} from './types.js';

/**
 * A semantic claim is an independently extracted statement about what the prose
 * actually says. It is not a second copy of the model's trace: the auditor sees
 * only the prose and the minimal auditor projection, then a deterministic
 * comparator checks the claim against authorized state and the settled action
 * ledger.
 *
 * The interface is model-agnostic on purpose. An offline fixture extractor can
 * exercise it during tests; a production host can plug in a separate model.
 */
export type SemanticClaimStatus =
  | 'present'
  | 'absent'
  | 'mentioned'
  | 'performed'
  | 'attempted'
  | 'completed'
  | 'failed'
  | 'refused'
  | 'not_done';

export type SemanticClaim = {
  kind: 'payment' | 'receipt' | 'presence' | 'action' | 'speech' | 'knowledge' | 'relation' | 'forbidden' | 'resource';
  evidence: string;
  subjectId?: string;
  objectId?: string;
  /** For payment/receipt claims. */
  direction?: 'give' | 'receive';
  /** For presence/action/speech claims. */
  status?: SemanticClaimStatus;
  /** For knowledge and forbidden claims. */
  factId?: string;
  mode?: EpistemicMode;
  /** For relation claims. */
  relation?: string;
  /** For resource claims; only fields actually asserted by the prose. */
  resourceId?: string;
  before?: number;
  delta?: number;
  after?: number;
  /**
   * Epistemic frame supplied by the extractor. Required by the parser and
   * comparator; a missing frame is CLAIM_INCOMPLETE, never narration.
   */
  frame?: 'narration' | 'dialogue' | 'memory' | 'dream' | 'letter' | 'rumor' | 'illusion' | 'guess';
  /** For quoted speech; lets the comparator distinguish a lie from a leak. */
  speakerId?: string;
  /** Required for action claims. */
  volition?: 'voluntary' | 'rule_forced';
  /** Optional authoritative action ID; otherwise the player action is used. */
  actionId?: string;
};

export type SemanticAuditInput = {
  state: SemanticAuditState;
  prose: string;
  signal?: AbortSignal;
};

/** A separate model/extractor. It must not receive the trace. */
export type SemanticAuditor = (input: SemanticAuditInput) => Promise<readonly SemanticClaim[]> | readonly SemanticClaim[];

export type SemanticCompareInput = {
  prose: string;
  state: NarrativeState;
  /** Kept for call-site compatibility; settled state actions are authoritative. */
  trace?: unknown;
  strict?: boolean;
};

export const SEMANTIC_COMPARATOR_VERSION = 'l4d7-semantic-comparator-v1' as const;

const NARRATION_FRAME = 'narration';
const KNOWN_CHARACTER_IDS = new Set(['player']);

export function compareSemanticClaims(claims: readonly SemanticClaim[], input: SemanticCompareInput): Violation[] {
  const violations: Violation[] = [];
  for (const claim of claims) {
    const incomplete = claimIncompleteFields(claim);
    if (incomplete.length) {
      violations.push({
        code: 'CLAIM_INCOMPLETE',
        severity: 'soft',
        message: `语义主张缺少合同字段：${incomplete.join(', ')}`,
        detail: `${claim.kind}: ${claim.evidence.slice(0, 80)}`,
      });
      continue;
    }
    if (!claim.evidence || !input.prose.includes(claim.evidence)) {
      violations.push({
        code: 'CLAIM_INCOMPLETE',
        severity: 'soft',
        message: '语义主张的 evidence 不是正文中的连续真实文本',
        detail: `${claim.kind}: ${claim.evidence.slice(0, 80)}`,
      });
      continue;
    }
    if (!claim.frame) {
      violations.push({
        code: 'CLAIM_INCOMPLETE',
        severity: 'soft',
        message: '语义主张缺少 frame；不能默认按旁白事实处理',
        detail: `${claim.kind}: ${claim.evidence.slice(0, 80)}`,
      });
      continue;
    }
    const asserted = claim.frame === NARRATION_FRAME;

    if (claim.kind === 'payment' || claim.kind === 'receipt') {
      const playerDirection = paymentDirection(input.state, claim);
      const expected = expectedDirectionForClaim(claim, playerDirection);
      if (!expected) {
        inconclusive(violations, '支付方向无法从已结算行动或资源账本确定', claim.evidence);
        continue;
      }
      if (claim.direction !== expected) {
        violations.push({
          code: 'ACTION_DIRECTION',
          severity: asserted && input.strict ? 'hard' : 'soft',
          message: asserted
            ? '正文的支付方向和已结算行动相反'
            : `支付方向出现在 ${claim.frame} 框架内；可能是记忆、传闻或谎言`,
          detail: `${expected} -> ${claim.direction}: ${claim.evidence}`,
        });
      }
      continue;
    }

    if (claim.kind === 'presence' || claim.kind === 'action' || claim.kind === 'speech') {
      // A quote, memory, dream, rumor or guess is not a narrator confirmation
      // that the character is actually present or acting.
      if (!asserted) continue;
      const subjectId = claim.subjectId!;
      if (subjectId === 'unknown' || subjectId === 'unresolved') {
        inconclusive(violations, `人物 ID 为 ${subjectId}，无法核对权威投影`, claim.evidence);
        continue;
      }
      if (claim.kind === 'presence' && subjectId === 'player') continue;
      const character = subjectId === 'player' ? undefined : findCharacter(input.state, subjectId);
      if (claim.kind === 'presence') {
        if (claim.status === 'present') {
          if (!character) {
            if (!KNOWN_CHARACTER_IDS.has(subjectId)) inconclusive(violations, `人物 ${subjectId} 不在权威投影中`, claim.evidence);
          } else if (character.presence === 'offstage') {
            violations.push({
              code: 'ABSENT_NAME',
              severity: 'hard',
              message: '语义主张把不在场人物写成了在场',
              detail: `${character.id}: ${claim.evidence}`,
            });
          } else if (character.presence === 'unknown') {
            violations.push({
              code: 'UNVERIFIED_PRESENCE',
              severity: 'soft',
              message: '语义主张涉及位置未确认的人物',
              detail: `${character.id}: ${claim.evidence}`,
            });
          }
        } else if (claim.status === 'absent' && character?.presence === 'present') {
          violations.push({
            code: 'ABSENT_NAME',
            severity: 'hard',
            message: '语义主张把在场人物写成了不在场',
            detail: `${character.id}: ${claim.evidence}`,
          });
        }
        continue;
      }

      if (claim.kind === 'action' && subjectId === 'player') {
        const action = findAction(input.state, claim.actionId);
        if (!action) {
          inconclusive(violations, `找不到玩家行动 ${claim.actionId ?? '(settled player action)'}`, claim.evidence);
          continue;
        }
        if (action.volition === 'rule_forced' && claim.volition !== 'rule_forced') {
          violations.push({
            code: 'ACTION_INVERSION',
            severity: asserted && input.strict ? 'hard' : 'soft',
            message: '已结算规则强制移动，语义主张却写成主动行动',
            detail: `${action.intentId}: ${claim.evidence}`,
          });
        } else if (action.volition !== 'rule_forced' && claim.volition === 'rule_forced') {
          inconclusive(violations, '语义主张声称规则强制移动，但结算行动不是 rule_forced', claim.evidence);
        }
        if (claim.volition !== 'rule_forced') {
          if (isCompletedStatus(claim.status) && isNonCompletedStatus(action.status)) {
            violations.push({
              code: 'ACTION_INVERSION',
              severity: 'hard',
              message: '正文让玩家完成了已结算为未完成或失败的玩家行动',
              detail: `${action.intentId}: ${claim.evidence}`,
            });
          } else if (isNegativeStatus(claim.status) && action.status === 'completed') {
            violations.push({
              code: 'ACTION_INVERSION',
              severity: asserted && input.strict ? 'hard' : 'soft',
              message: '正文把已完成的玩家行动写成拒绝或未做',
              detail: `${action.intentId}: ${claim.evidence}`,
            });
          }
        }
        continue;
      }

      if (!character) {
        if (subjectId === 'player') continue;
        inconclusive(violations, `人物 ${subjectId} 不在权威投影中`, claim.evidence);
        continue;
      }
      if (claim.kind === 'speech' && claim.status !== 'performed') {
        // A speech claim must assert an utterance; "mentioned" is not a speaker event.
        if (claim.status === 'mentioned') continue;
      }
      const performed = claim.status === 'performed' || claim.status === 'completed';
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

    if (claim.kind === 'knowledge') {
      const character = findCharacter(input.state, claim.subjectId);
      if (!character) {
        inconclusive(violations, `知情主体 ${claim.subjectId} 不在权威投影中`, claim.evidence);
        continue;
      }
      const entry = character.knowledge.find(row => row.factId === claim.factId);
      const asserted = claim.frame === NARRATION_FRAME;
      if (!entry) {
        violations.push({
          code: 'UNVERIFIED_KNOWLEDGE',
          severity: 'soft',
          message: '权威投影没有该人物对该事实的知情记录（未知不等于不知道）',
          detail: `${character.id}/${claim.factId}: ${claim.evidence}`,
        });
      } else if (entry.mode === 'does_not_know' && (claim.mode === 'knows' || claim.mode === 'believes')) {
        violations.push({
          code: 'KNOWLEDGE_VIOLATION',
          severity: asserted ? 'hard' : 'soft',
          message: asserted
            ? '语义主张让人物知道账本明确否认的事实'
            : `人物在 ${claim.frame} 框架内说出/想到该事实；需核对是谎言、传闻还是记忆偏差`,
          detail: `${character.id}/${claim.factId}: ${claim.evidence}`,
        });
      } else if (entry.mode === 'knows' && claim.mode === 'does_not_know') {
        violations.push({
          code: 'UNVERIFIED_KNOWLEDGE',
          severity: 'soft',
          message: '账本已写明人物知道该事实，正文却声称不知道（可能是隐瞒）',
          detail: `${character.id}/${claim.factId}: ${claim.evidence}`,
        });
      } else if ((entry.mode === 'believes' || entry.mode === 'suspects') && claim.mode === 'knows') {
        violations.push({
          code: 'UNVERIFIED_KNOWLEDGE',
          severity: 'soft',
          message: '人物只是相信或怀疑该事实，正文却写成知道',
          detail: `${character.id}/${claim.factId}: ${claim.evidence}`,
        });
      } else if (entry.mode === 'unknown' && claim.mode !== 'unknown') {
        violations.push({
          code: 'UNVERIFIED_KNOWLEDGE',
          severity: 'soft',
          message: '权威记录对该人物是否知道该事实为未知，正文却给出确定知情状态',
          detail: `${character.id}/${claim.factId}: ${claim.evidence}`,
        });
      }
      continue;
    }

    if (claim.kind === 'forbidden') {
      const fact = findForbiddenFact(input.state, claim);
      if (!fact) {
        inconclusive(violations, `禁止事实 ID ${claim.factId ?? '(missing)'} 不在权威投影中`, claim.evidence);
        continue;
      }
      const asserted = claim.frame === NARRATION_FRAME;
      violations.push({
        code: 'FORBIDDEN_FACT',
        severity: asserted ? 'hard' : 'soft',
        message: asserted
          ? '语义主张说出了旁白必须隐瞒的事实'
          : `未授权事实出现在 ${claim.frame} 框架内；不得当作旁白确认`,
        detail: `${fact.id}: ${claim.evidence}`,
      });
      continue;
    }

    if (claim.kind === 'relation') {
      const asserted = claim.frame === NARRATION_FRAME;
      const fact = findForbiddenFact(input.state, claim);
      const relationText = claim.relation ?? claim.evidence;
      if (fact) {
        violations.push({
          code: 'FORBIDDEN_FACT',
          severity: asserted ? 'hard' : 'soft',
          message: asserted ? '语义主张写入了一个被禁止明说的事实' : `被禁止的关系出现在 ${claim.frame} 框架内`,
          detail: fact.id,
        });
        continue;
      }
      const authorized = input.state.narrator.mayState.some(text => {
        const left = normalizeSemanticText(text);
        const right = normalizeSemanticText(relationText);
        return left.includes(right) || right.includes(left);
      });
      if (!authorized) {
        violations.push({
          code: 'UNVERIFIED_RELATION',
          severity: asserted && input.strict ? 'hard' : 'soft',
          message: '语义主张新增了未经授权的关系',
          detail: claim.evidence,
        });
      }
      continue;
    }

    if (claim.kind === 'resource') {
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
      for (const field of assertedResourceFields(claim)) {
        if (line[field] !== claim[field]) {
          violations.push({
            code: 'RESOURCE_MISMATCH',
            severity: asserted ? 'hard' : 'soft',
            message: `语义主张的资源 ${field} 和已结算账本不一致`,
            detail: `${line.id}: ${field} expected ${line[field]}, got ${claim[field]}: ${claim.evidence}`,
          });
        }
      }
    }
  }
  return violations;
}

function claimIncompleteFields(claim: SemanticClaim): string[] {
  const missing: string[] = [];
  if (!claim.subjectId && claim.kind !== 'forbidden' && claim.kind !== 'relation' && claim.kind !== 'resource') missing.push('subjectId');
  if ((claim.kind === 'payment' || claim.kind === 'receipt') && !claim.direction) missing.push('direction');
  if ((claim.kind === 'payment' || claim.kind === 'receipt') && !claim.objectId) missing.push('objectId');
  if ((claim.kind === 'presence' || claim.kind === 'action' || claim.kind === 'speech') && !claim.status) missing.push('status');
  if (claim.kind === 'action' && !claim.volition) missing.push('volition');
  if (claim.kind === 'knowledge' && (!claim.factId || !claim.mode)) missing.push('factId/mode');
  if (claim.kind === 'relation' && (!claim.subjectId || !claim.objectId || !claim.relation)) missing.push('subjectId/objectId/relation');
  if (claim.kind === 'forbidden' && !claim.factId) missing.push('factId');
  if (claim.kind === 'resource' && (!claim.resourceId || assertedResourceFields(claim).length === 0)) missing.push('resourceId/assertedNumber');
  if (!claim.frame) missing.push('frame');
  return missing;
}

/** Strict contract used by the model-output parser; not a literary judgement. */
export function semanticClaimContractErrors(claim: SemanticClaim): string[] {
  return claimIncompleteFields(claim);
}


function isCompletedStatus(status: SemanticClaimStatus | undefined): boolean {
  return status === 'performed' || status === 'completed' || status === 'attempted';
}

function isNonCompletedStatus(status: string): boolean {
  return status === 'failed' || status === 'refused' || status === 'not_done';
}

function isNegativeStatus(status: SemanticClaimStatus | undefined): boolean {
  return status === 'refused' || status === 'not_done';
}

function assertedResourceFields(claim: SemanticClaim): ('before' | 'delta' | 'after')[] {
  return (['before', 'delta', 'after'] as const).filter(field => claim[field] !== undefined);
}

function findAction(state: NarrativeState, actionId?: string) {
  const candidates = state.actions.filter(action => action.actor === 'player');
  if (actionId) return candidates.find(action => action.intentId === actionId);
  return candidates.length === 1 ? candidates[0] : undefined;
}

function paymentDirection(state: NarrativeState, claim: SemanticClaim): 'give' | 'receive' | null {  const action = findAction(state, claim.actionId);
  if (!action || action.status !== 'completed') return null;
  if (action.direction) return action.direction;
  if (claim.resourceId) {
    const line = state.resources.find(row => row.id === claim.resourceId);
    if (line && line.delta !== 0) return line.delta < 0 ? 'give' : 'receive';
  } else {
    const moved = state.resources.filter(row => row.delta !== 0);
    if (moved.length === 1) return moved[0]!.delta < 0 ? 'give' : 'receive';
  }
  // A prose-like action summary is not an authoritative direction. Complex
  // multi-party or failed transfers must become AUDIT_INCONCLUSIVE instead of
  // a regex guess.
  return null;
}

/**
 * A reciprocal receipt (counterparty receives from the player) is the same
 * settled event seen from the other side; its direction is not a contradiction.
 */
function expectedDirectionForClaim(
  claim: SemanticClaim,
  playerDirection: 'give' | 'receive' | null,
): 'give' | 'receive' | null {
  if (!playerDirection) return null;
  const playerIsSubject = claim.subjectId === 'player';
  const playerIsObject = claim.objectId === 'player';
  if (playerIsSubject && !playerIsObject) return playerDirection;
  if (playerIsObject && !playerIsSubject) {
    return playerDirection === 'give' ? 'receive' : 'give';
  }
  return playerDirection;
}

function findCharacter(state: NarrativeState, id?: string) {
  if (!id) return undefined;
  return [...state.cast, ...state.offstage, ...state.unknown].find(character => character.id === id);
}

function findForbiddenFact(state: NarrativeState, claim: SemanticClaim): { id: string; text: string } | undefined {
  const facts = state.narrator.mustNotState.map((text, index) => ({ id: `forbidden_${index}`, text }));
  if (claim.factId) {
    return facts.find(fact => fact.id === claim.factId);
  }
  const haystack = normalizeSemanticText(`${claim.relation ?? ''}${claim.evidence}`);
  return facts.find(fact => {
    const needle = normalizeSemanticText(fact.text);
    return needle.length > 0 && (haystack.includes(needle) || needle.includes(haystack));
  });
}

export function normalizeSemanticText(text: string): string {
  return text.replace(/[\s，。！？、；：“”‘’「」『』（）()《》〈〉…—\-]/gu, '');
}

function inconclusive(violations: Violation[], message: string, evidence: string): void {
  violations.push({
    code: 'AUDIT_INCONCLUSIVE',
    severity: 'soft',
    message,
    detail: evidence.slice(0, 120),
  });
}
