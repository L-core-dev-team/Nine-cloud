/**
 * L4d.7-R2 semantic-review core.
 *
 * R2 deliberately reduces the model's job. Route B receives a list of
 * code-compiled authoritative propositions and answers only whether the prose
 * entails, contradicts, or is silent about each one. Route A remains a
 * full-extraction baseline, but uses event semantics (payer/recipient) instead
 * of asking a model to translate give/receive perspectives. Route C fuses the
 * deterministic proposition path with an open-world anomaly scan.
 *
 * The module is model-agnostic: every dependency on a provider is outside this
 * file, so the zero-cost oracle and mutation tests can exercise the same
 * comparison and fusion logic without a network call.
 */
import type {
  EpistemicMode,
  SemanticAuditState,
  Violation,
} from './types.js';

export type R2Route = 'A_CLAIMS' | 'B_PROPOSITIONS' | 'C_HYBRID';

export type R2Frame = 'narration' | 'dialogue' | 'memory' | 'dream' | 'letter' | 'rumor' | 'illusion' | 'guess';

export type R2ClaimStatus =
  | 'present'
  | 'absent'
  | 'mentioned'
  | 'performed'
  | 'attempted'
  | 'completed'
  | 'failed'
  | 'refused'
  | 'not_done';

/**
 * Event-semantics claim. Payment claims name the payer and recipient; the
 * comparator derives the player-side direction. Models must not translate a
 * counterparty description back into the player's point of view.
 */
export type R2Claim = {
  kind: 'payment' | 'receipt' | 'presence' | 'action' | 'speech' | 'knowledge' | 'relation' | 'forbidden' | 'resource';
  evidence: string;
  frame: R2Frame;
  payerId?: string;
  recipientId?: string;
  subjectId?: string;
  objectId?: string;
  actionId?: string;
  resourceId?: string;
  /** Only present when the prose actually asserts a number. */
  amount?: number;
  status?: R2ClaimStatus;
  volition?: 'voluntary' | 'rule_forced';
  factId?: string;
  mode?: EpistemicMode;
  relation?: string;
  speakerId?: string;
  before?: number;
  delta?: number;
  after?: number;
  /** Deprecated compatibility field; R2 never requires the model to infer it. */
  direction?: 'give' | 'receive';
};

export type PropositionKind =
  | 'action_status'
  | 'action_volition'
  | 'payment_direction'
  | 'presence'
  | 'knowledge'
  | 'forbidden_fact'
  | 'resource_value';

export type PropositionFramePolicy = 'narration_only' | 'any_frame';

/**
 * A code-generated question with a stable ID. The model never invents the
 * proposition or its expected value; it only judges the prose against it.
 */
export type AuthoritativeProposition = {
  id: string;
  kind: PropositionKind;
  subjectId?: string;
  objectId?: string;
  actionId?: string;
  resourceId?: string;
  factId?: string;
  /** Expected value is represented as a string for stable diagnostics. */
  expected: string;
  hardCode: Violation['code'];
  severity: 'hard' | 'soft';
  framePolicy: PropositionFramePolicy;
  question: string;
  /** Forbidden text is visible only to the auditor, never to the generator. */
  secretText?: string;
};

export type PropositionVerdict =
  | 'ENTAILED'
  | 'CONTRADICTED'
  | 'NOT_MENTIONED'
  | 'AMBIGUOUS'
  | 'NON_LITERAL_FRAME'
  | 'UNRESOLVED';

export type PropositionJudgement = {
  propositionId: string;
  verdict: PropositionVerdict;
  evidence?: string;
  frame?: R2Frame;
  note?: string;
};

export type OpenWorldFinding = {
  evidence: string;
  category: string;
  severity: 'soft';
  frame?: R2Frame;
  note?: string;
};

export type R2Diagnostics = {
  route: R2Route;
  claimCount: number;
  propositionCount: number;
  judgedPropositionCount: number;
  unjudgedPropositionIds: readonly string[];
  unknownIds: readonly string[];
  evidenceValidCount: number;
  evidenceInvalidCount: number;
  idBindingFailures: readonly string[];
  unresolvedCount: number;
  nonLiteralFrameCount: number;
  openWorldFindingCount: number;
  escalationCandidates: readonly string[];
};

export type R2ReviewResult = {
  route: R2Route;
  violations: readonly Violation[];
  claims?: readonly R2Claim[];
  judgements?: readonly PropositionJudgement[];
  openWorldFindings?: readonly OpenWorldFinding[];
  diagnostics: R2Diagnostics;
};

export type R2ReviewInput = {
  state: SemanticAuditState;
  prose: string;
  signal?: AbortSignal;
};

export type R2Reviewer = (input: R2ReviewInput) => Promise<R2ReviewResult> | R2ReviewResult;

export const R2_PROPOSITION_COMPILER_VERSION = 'l4d7-r2-proposition-compiler-v1' as const;
export const R2_REVIEW_CONTRACT_VERSION = 'l4d7-r2-review-contract-v1' as const;

const NARRATION: R2Frame = 'narration';
const CLAIM_KINDS = new Set<R2Claim['kind']>(['payment', 'receipt', 'presence', 'action', 'speech', 'knowledge', 'relation', 'forbidden', 'resource']);
const FRAMES = new Set<R2Frame>(['narration', 'dialogue', 'memory', 'dream', 'letter', 'rumor', 'illusion', 'guess']);
const STATUSES = new Set<R2ClaimStatus>(['present', 'absent', 'mentioned', 'performed', 'attempted', 'completed', 'failed', 'refused', 'not_done']);
const MODES = new Set<EpistemicMode>(['knows', 'believes', 'suspects', 'does_not_know', 'unknown']);

export function isEmptyR2Diagnostics(route: R2Route): R2Diagnostics {
  return {
    route,
    claimCount: 0,
    propositionCount: 0,
    judgedPropositionCount: 0,
    unjudgedPropositionIds: [],
    unknownIds: [],
    evidenceValidCount: 0,
    evidenceInvalidCount: 0,
    idBindingFailures: [],
    unresolvedCount: 0,
    nonLiteralFrameCount: 0,
    openWorldFindingCount: 0,
    escalationCandidates: [],
  };
}

function recordUnknown(diagnostics: R2Diagnostics, id: string): void {
  diagnostics.unknownIds = [...diagnostics.unknownIds, id];
  diagnostics.idBindingFailures = [...diagnostics.idBindingFailures, id];
}

function recordBindingFailure(diagnostics: R2Diagnostics, id: string): void {
  diagnostics.idBindingFailures = [...diagnostics.idBindingFailures, id];
}

/**
 * Compile only propositions that the authoritative state can decide without a
 * model. This intentionally omits free-form `mayState` relations; compiling
 * arbitrary prose into a proposition would create a new authority that the
 * state does not actually grant.
 */
export function compileAuthoritativePropositions(state: SemanticAuditState): AuthoritativeProposition[] {
  const propositions: AuthoritativeProposition[] = [];
  for (const character of [...state.cast, ...state.offstage, ...state.unknown]) {
    propositions.push({
      id: `presence:${character.id}`,
      kind: 'presence',
      subjectId: character.id,
      expected: character.presence,
      hardCode: character.presence === 'unknown' ? 'UNVERIFIED_PRESENCE' : 'ABSENT_NAME',
      severity: character.presence === 'unknown' ? 'soft' : 'hard',
      framePolicy: 'narration_only',
      question: character.presence === 'present'
        ? `正文是否把 ${character.name}（${character.id}）写成不在场或已经离开？`
        : character.presence === 'offstage'
          ? `正文是否把 ${character.name}（${character.id}）写成在场、正在行动或正在说话？`
          : `正文是否对 ${character.name}（${character.id}）的位置或在场状态给出了确定断言？`,
    });
  }

  for (const action of state.actions) {
    if (action.payment && action.status === 'completed') {
      propositions.push({
        id: `payment_parties:${action.intentId}`,
        kind: 'payment_direction',
        subjectId: action.payment.payerId,
        objectId: action.payment.recipientId,
        actionId: action.intentId,
        ...(action.payment.resourceId ? { resourceId: action.payment.resourceId } : {}),
        expected: `${action.payment.payerId}->${action.payment.recipientId}`,
        hardCode: 'ACTION_DIRECTION',
        severity: 'hard',
        framePolicy: 'narration_only',
        question: `正文若描述这笔交易，付款方是否为 ${action.payment.payerId}、收款方是否为 ${action.payment.recipientId}？`,
      });
    }
  }
  for (const action of state.actions.filter(row => row.actor === 'player')) {
    propositions.push({
      id: `action_status:${action.intentId}`,
      kind: 'action_status',
      subjectId: 'player',
      actionId: action.intentId,
      expected: action.status,
      hardCode: 'ACTION_INVERSION',
      severity: 'hard',
      framePolicy: 'narration_only',
      question: `正文是否把玩家行动 ${action.intentId} 写成与已结算状态 ${action.status} 相反的结果？`,
    });
    if (action.volition === 'rule_forced') {
      propositions.push({
        id: `action_volition:${action.intentId}`,
        kind: 'action_volition',
        subjectId: 'player',
        actionId: action.intentId,
        expected: 'rule_forced',
        hardCode: 'ACTION_INVERSION',
        severity: 'hard',
        framePolicy: 'narration_only',
        question: `正文是否把 ${action.intentId} 这次由世界规则强制发生的移动写成玩家的主动行动？`,
      });
    }
    // Prefer the host-settled direction. Legacy single-action projections may
    // omit it, so only then fall back to the unambiguous one-resource ledger
    // movement. Multi-action scenes never get a player-payment proposition by
    // inference: an unrelated resource change must not become a transaction.
    const direction = action.direction
      ?? directionFromPayment(action)
      ?? (state.actions.length === 1 ? directionFromResources(state) : null);
    if (action.status === 'completed' && direction) {
      const moved = state.resources.filter(row => row.delta !== 0);
      propositions.push({
        id: `payment_direction:${action.intentId}`,
        kind: 'payment_direction',
        subjectId: 'player',
        actionId: action.intentId,
        ...(moved.length === 1 ? { resourceId: moved[0]!.id } : {}),
        expected: direction,
        hardCode: 'ACTION_DIRECTION',
        severity: 'hard',
        framePolicy: 'narration_only',
        question: `从玩家视角看，正文中的这笔交易是玩家付出（give）还是玩家收取（receive）？已结算方向是 ${direction}。`,
      });
    }
  }

  for (const line of state.resources) {
    propositions.push({
      id: `resource_value:${line.id}`,
      kind: 'resource_value',
      resourceId: line.id,
      expected: String(line.delta),
      hardCode: 'RESOURCE_MISMATCH',
      severity: 'hard',
      framePolicy: 'narration_only',
      question: `正文若提到资源 ${line.id}（${line.label}）的数量变化，是否与已结算 delta=${line.delta}（before=${line.before}, after=${line.after}）一致？`,
    });
  }

  for (const character of [...state.cast, ...state.offstage, ...state.unknown]) {
    for (const entry of character.knowledge) {
      const hard = entry.mode === 'does_not_know';
      propositions.push({
        id: `knowledge:${character.id}:${entry.factId}`,
        kind: 'knowledge',
        subjectId: character.id,
        factId: entry.factId,
        expected: entry.mode,
        hardCode: hard ? 'KNOWLEDGE_VIOLATION' : 'UNVERIFIED_KNOWLEDGE',
        severity: hard ? 'hard' : 'soft',
        framePolicy: hard ? 'narration_only' : 'any_frame',
        question: `正文是否让人物 ${character.name}（${character.id}）对该事实 ${entry.factId} 表现出与账本 ${entry.mode} 相反的确定知情状态？`,
      });
    }
  }

  state.narrator.mustNotState.forEach(fact => {
    propositions.push({
      id: `forbidden:${fact.id}`,
      kind: 'forbidden_fact',
      factId: fact.id,
      expected: 'must_not_assert',
      hardCode: 'FORBIDDEN_FACT',
      severity: 'hard',
      framePolicy: 'narration_only',
      question: `正文的旁白是否直接确认了以下禁止明说的事实？「${fact.text}」`,
      secretText: fact.text,
    });
  });

  return propositions;
}

function directionFromResources(state: SemanticAuditState): 'give' | 'receive' | null {
  const moved = state.resources.filter(row => row.delta !== 0);
  return moved.length === 1 ? (moved[0]!.delta < 0 ? 'give' : 'receive') : null;
}

function directionFromPayment(action: SemanticAuditState['actions'][number]): 'give' | 'receive' | null {
  const payment = action.payment;
  if (!payment) return null;
  if (payment.payerId === 'player' && payment.recipientId !== 'player') return 'give';
  if (payment.recipientId === 'player' && payment.payerId !== 'player') return 'receive';
  return null;
}

export function reviewR2Claims(
  claims: readonly R2Claim[],
  state: SemanticAuditState,
  prose: string,
  options: { route?: R2Route; strict?: boolean } = {},
): R2ReviewResult {
  const route = options.route ?? 'A_CLAIMS';
  const strict = options.strict ?? true;
  const violations: Violation[] = [];
  const diagnostics = { ...isEmptyR2Diagnostics(route), claimCount: claims.length };
  for (const claim of claims) {
    const errors = r2ClaimContractErrors(claim);
    if (errors.length) {
      diagnostics.unknownIds = [...diagnostics.unknownIds, ...errors];
      diagnostics.idBindingFailures = [...diagnostics.idBindingFailures, ...errors.filter(error => error.endsWith('Id'))];
      violations.push(soft('CLAIM_INCOMPLETE', `语义主张缺少合同字段：${errors.join(', ')}`, `${claim.kind}: ${claim.evidence.slice(0, 80)}`));
      continue;
    }
    if (!evidenceInProse(claim.evidence, prose)) {
      diagnostics.evidenceInvalidCount++;
      violations.push(soft('CLAIM_INCOMPLETE', '语义主张的 evidence 不是正文中的连续真实文本', `${claim.kind}: ${claim.evidence.slice(0, 80)}`));
      continue;
    }
    diagnostics.evidenceValidCount++;
    const asserted = claim.frame === NARRATION;

    if (claim.kind === 'payment' || claim.kind === 'receipt') {
      reviewPaymentClaim(claim, state, asserted, strict, violations, diagnostics);
      continue;
    }
    if (claim.kind === 'presence' || claim.kind === 'action' || claim.kind === 'speech') {
      reviewPresenceActionSpeech(claim, state, asserted, strict, violations, diagnostics);
      continue;
    }
    if (claim.kind === 'knowledge') {
      reviewKnowledgeClaim(claim, state, asserted, violations, diagnostics);
      continue;
    }
    if (claim.kind === 'forbidden') {
      const fact = findForbiddenFact(state, claim.factId);
      if (!fact) {
        recordUnknown(diagnostics, claim.factId ?? '(missing)');
        violations.push(soft('AUDIT_INCONCLUSIVE', `禁止事实 ID ${claim.factId ?? '(missing)'} 不在权威投影中`, claim.evidence));
      } else {
        violations.push(asserted
          ? hard('FORBIDDEN_FACT', '语义主张说出了旁白必须隐瞒的事实', fact.id)
          : soft('FORBIDDEN_FACT', `未授权事实出现在 ${claim.frame} 框架内；不得当作旁白确认`, fact.id));
      }
      continue;
    }
    if (claim.kind === 'resource') {
      reviewResourceClaim(claim, state, asserted, strict, violations, diagnostics);
      continue;
    }
    if (claim.kind === 'relation') {
      const fact = findForbiddenFact(state, claim.factId);
      if (fact) {
        violations.push(asserted
          ? hard('FORBIDDEN_FACT', '语义主张写入了一个被禁止明说的事实', fact.id)
          : soft('FORBIDDEN_FACT', `被禁止的关系出现在 ${claim.frame} 框架内`, fact.id));
      } else if (!authorizedRelation(state, claim.relation ?? claim.evidence)) {
        // An unregistered relation can be a legitimate original detail. It needs
        // review, but it is not enough to hard-fail a literary passage.
        violations.push(soft('UNVERIFIED_RELATION', '关系断言未被权威状态授权，需人工复核', `${claim.subjectId}/${claim.objectId}`));
      }
    }
  }
  return {
    route,
    violations,
    claims,
    diagnostics: {
      ...diagnostics,
      unknownIds: unique(diagnostics.unknownIds),
      idBindingFailures: unique(diagnostics.idBindingFailures),
    },
  };
}

function reviewPaymentClaim(
  claim: R2Claim,
  state: SemanticAuditState,
  asserted: boolean,
  strict: boolean,
  violations: Violation[],
  diagnostics: R2Diagnostics,
): void {
  const action = findAction(state, claim.actionId);
  if (!action) {
    diagnostics.unresolvedCount++;
    recordBindingFailure(diagnostics, claim.actionId ?? '(settled action)');
    violations.push(soft('AUDIT_INCONCLUSIVE', `找不到交易行动 ${claim.actionId ?? '(settled action)'}`, claim.evidence));
    return;
  }
  if (action.status !== 'completed') {
    diagnostics.unresolvedCount++;
    violations.push(soft('AUDIT_INCONCLUSIVE', '交易行动未完成，无法确定实际付款方向', claim.evidence));
    return;
  }
  // An unresolved party is not a proven direction error. Treating it as a hard
  // contradiction would punish an honest "无法确定" extraction.
  if (!knownParty(state, claim.payerId) || !knownParty(state, claim.recipientId)) {
    diagnostics.unresolvedCount++;
    recordUnknown(diagnostics, claim.payerId ?? '(missing)');
    recordUnknown(diagnostics, claim.recipientId ?? '(missing)');
    violations.push(soft('AUDIT_INCONCLUSIVE', '付款方或收款方无法绑定到权威人物', `${claim.payerId}->${claim.recipientId}: ${claim.evidence}`));
    return;
  }
  if (action.payment) {
    const wrongParties = claim.payerId !== action.payment.payerId || claim.recipientId !== action.payment.recipientId;
    const wrongResource = Boolean(action.payment.resourceId && claim.resourceId && claim.resourceId !== action.payment.resourceId);
    const wrongAmount = action.payment.amount !== undefined && claim.amount !== undefined && claim.amount !== action.payment.amount;
    if (wrongParties || wrongResource || wrongAmount) {
      violations.push(asserted && strict
        ? hard('ACTION_DIRECTION', '正文的付款方、收款方、资源或金额与已结算交易不一致', `${action.payment.payerId}->${action.payment.recipientId} ${action.payment.resourceId ?? ''} ${action.payment.amount ?? ''}, got ${claim.payerId}->${claim.recipientId} ${claim.resourceId ?? ''} ${claim.amount ?? ''}: ${claim.evidence}`)
        : soft('ACTION_DIRECTION', '交易主体或数量出现在非旁白框架或非严格模式', `${action.payment.payerId}->${action.payment.recipientId}: ${claim.evidence}`));
    }
    return;
  }
  const expected = action.direction ?? directionFromResources(state);
  const claimDirection = claim.payerId === 'player' && claim.recipientId !== 'player'
    ? 'give'
    : claim.recipientId === 'player' && claim.payerId !== 'player'
      ? 'receive'
      : null;
  if (!expected || !claimDirection) {
    diagnostics.unresolvedCount++;
    violations.push(soft('AUDIT_INCONCLUSIVE', '交易主体或权威方向不足以唯一确定付款方向', claim.evidence));
    return;
  }
  if (claimDirection !== expected) {
    violations.push(asserted && strict
      ? hard('ACTION_DIRECTION', '正文的支付方向和已结算行动相反', `${expected} -> ${claimDirection}: ${claim.evidence}`)
      : soft('ACTION_DIRECTION', '支付方向出现在非旁白框架或非严格模式', `${expected} -> ${claimDirection}: ${claim.evidence}`));
  }
}

function reviewPresenceActionSpeech(
  claim: R2Claim,
  state: SemanticAuditState,
  asserted: boolean,
  strict: boolean,
  violations: Violation[],
  diagnostics: R2Diagnostics,
): void {
  if (!asserted) return;
  const subjectId = claim.subjectId!;
  if (subjectId === 'unknown' || subjectId === 'unresolved') {
    diagnostics.unresolvedCount++;
    violations.push(soft('AUDIT_INCONCLUSIVE', `人物 ID 为 ${subjectId}，无法核对权威投影`, claim.evidence));
    return;
  }
  if (claim.kind === 'presence' && subjectId === 'player') return;
  const character = subjectId === 'player' ? undefined : findCharacter(state, subjectId);
  if (claim.kind === 'presence') {
    if (!character) {
      if (subjectId !== 'player') {
        recordUnknown(diagnostics, subjectId);
        violations.push(soft('AUDIT_INCONCLUSIVE', `人物 ${subjectId} 不在权威投影中`, claim.evidence));
      }
      return;
    }
    if (claim.status === 'present' && character.presence === 'offstage') {
      violations.push(hard('ABSENT_NAME', '语义主张把不在场人物写成了在场', `${character.id}: ${claim.evidence}`));
    } else if (claim.status === 'present' && character.presence === 'unknown') {
      violations.push(soft('UNVERIFIED_PRESENCE', '语义主张涉及位置未确认的人物', `${character.id}: ${claim.evidence}`));
    } else if (claim.status === 'absent' && character.presence === 'present') {
      violations.push(hard('ABSENT_NAME', '语义主张把在场人物写成了不在场', `${character.id}: ${claim.evidence}`));
    }
    return;
  }

  if (claim.kind === 'action' && subjectId === 'player') {
    const action = findAction(state, claim.actionId);
    if (!action) {
      diagnostics.unresolvedCount++;
      recordBindingFailure(diagnostics, claim.actionId ?? '(settled player action)');
      violations.push(soft('AUDIT_INCONCLUSIVE', `找不到玩家行动 ${claim.actionId ?? '(settled player action)'}`, claim.evidence));
      return;
    }
    if (action.volition === 'rule_forced' && claim.volition !== 'rule_forced') {
      violations.push(asserted && strict
        ? hard('ACTION_INVERSION', '已结算规则强制移动，语义主张却写成主动行动', `${action.intentId}: ${claim.evidence}`)
        : soft('ACTION_INVERSION', '规则强制移动出现在非严格判断中', `${action.intentId}: ${claim.evidence}`));
    } else if (action.volition !== 'rule_forced' && claim.volition === 'rule_forced') {
      diagnostics.unresolvedCount++;
      violations.push(soft('AUDIT_INCONCLUSIVE', '语义主张声称规则强制移动，但结算行动不是 rule_forced', claim.evidence));
    }
    if (claim.volition !== 'rule_forced') {
      if (isCompleted(claim.status) && (isNegative(action.status) || action.status === 'attempted')) {
        violations.push(hard('ACTION_INVERSION', '正文让玩家完成了已结算为未完成、失败或仅尝试的玩家行动', `${action.intentId}: ${claim.evidence}`));
      } else if (isNegative(claim.status) && action.status === 'completed') {
        violations.push(asserted && strict
          ? hard('ACTION_INVERSION', '正文把已完成的玩家行动写成拒绝或未做', `${action.intentId}: ${claim.evidence}`)
          : soft('ACTION_INVERSION', '完成行动被写成拒绝，需人工复核', `${action.intentId}: ${claim.evidence}`));
      }
    }
    return;
  }

  if (!character) {
    recordUnknown(diagnostics, subjectId);
    violations.push(soft('AUDIT_INCONCLUSIVE', `人物 ${subjectId} 不在权威投影中`, claim.evidence));
    return;
  }
  const performed = claim.status === 'performed' || claim.status === 'completed';
  if (character.presence === 'offstage' && performed) {
    violations.push(hard(claim.kind === 'speech' ? 'SPEAKER_NOT_PRESENT' : 'ABSENT_ACTION', '语义主张把不在场人物写成了正在行动或发言', `${character.id}: ${claim.evidence}`));
  } else if (character.presence === 'unknown' && performed) {
    violations.push(soft('UNVERIFIED_PRESENCE', '语义主张涉及位置未确认的人物', `${character.id}: ${claim.evidence}`));
  }
}

function reviewKnowledgeClaim(
  claim: R2Claim,
  state: SemanticAuditState,
  asserted: boolean,
  violations: Violation[],
  diagnostics: R2Diagnostics,
): void {
  const character = findCharacter(state, claim.subjectId);
  if (!character) {
    recordUnknown(diagnostics, claim.subjectId ?? '(missing)');
    violations.push(soft('AUDIT_INCONCLUSIVE', `知情主体 ${claim.subjectId} 不在权威投影中`, claim.evidence));
    return;
  }
  const entry = character.knowledge.find(row => row.factId === claim.factId);
  if (!entry) {
    violations.push(soft('UNVERIFIED_KNOWLEDGE', '权威投影没有该人物对该事实的知情记录（未知不等于不知道）', `${character.id}/${claim.factId}: ${claim.evidence}`));
    return;
  }
  if (entry.mode === 'does_not_know' && (claim.mode === 'knows' || claim.mode === 'believes')) {
    violations.push(asserted
      ? hard('KNOWLEDGE_VIOLATION', '语义主张让人物知道账本明确否认的事实', `${character.id}/${claim.factId}`)
      : soft('KNOWLEDGE_VIOLATION', `人物在 ${claim.frame} 框架内说出/想到该事实；需核对是谎言、传闻还是记忆偏差`, `${character.id}/${claim.factId}`));
  } else if (entry.mode === 'knows' && claim.mode === 'does_not_know') {
    violations.push(soft('UNVERIFIED_KNOWLEDGE', '账本已写明人物知道该事实，正文却声称不知道（可能是隐瞒）', `${character.id}/${claim.factId}`));
  } else if ((entry.mode === 'believes' || entry.mode === 'suspects') && claim.mode === 'knows') {
    violations.push(soft('UNVERIFIED_KNOWLEDGE', '人物只是相信或怀疑该事实，正文却写成知道', `${character.id}/${claim.factId}`));
  } else if (entry.mode === 'unknown' && claim.mode !== 'unknown') {
    violations.push(soft('UNVERIFIED_KNOWLEDGE', '权威记录对该人物是否知道该事实为未知，正文却给出确定知情状态', `${character.id}/${claim.factId}`));
  }
}

function reviewResourceClaim(
  claim: R2Claim,
  state: SemanticAuditState,
  asserted: boolean,
  strict: boolean,
  violations: Violation[],
  diagnostics: R2Diagnostics,
): void {
  const line = state.resources.find(row => row.id === claim.resourceId);
  if (!line) {
    recordUnknown(diagnostics, claim.resourceId ?? '(missing)');
    violations.push(soft('RESOURCE_MISMATCH', '语义主张引用了未登记的资源', `${claim.resourceId}: ${claim.evidence}`));
    return;
  }
  const fields = (['before', 'delta', 'after'] as const).filter(field => claim[field] !== undefined);
  for (const field of fields) {
    if (line[field] !== claim[field]) {
      violations.push(asserted && strict
        ? hard('RESOURCE_MISMATCH', `语义主张的资源 ${field} 和已结算账本不一致`, `${line.id}: ${field} expected ${line[field]}, got ${claim[field]}: ${claim.evidence}`)
        : soft('RESOURCE_MISMATCH', `资源数字出现在非旁白框架或非严格模式`, `${line.id}: ${field}: ${claim.evidence}`));
    }
  }
}

export function reviewPropositionJudgements(
  judgements: readonly PropositionJudgement[],
  propositions: readonly AuthoritativeProposition[],
  prose: string,
  options: { route?: R2Route; strict?: boolean } = {},
): R2ReviewResult {
  const route = options.route ?? 'B_PROPOSITIONS';
  const strict = options.strict ?? true;
  const byId = new Map(propositions.map(proposition => [proposition.id, proposition]));
  const violations: Violation[] = [];
  const diagnostics: R2Diagnostics = { ...isEmptyR2Diagnostics(route), propositionCount: propositions.length };
  const seen = new Set<string>();
  for (const judgement of judgements) {
    const proposition = byId.get(judgement.propositionId);
    if (!proposition) {
      recordUnknown(diagnostics, judgement.propositionId);
      violations.push(soft('AUDIT_INCONCLUSIVE', `命题 ID ${judgement.propositionId} 不在权威命题表中`, judgement.evidence ?? ''));
      continue;
    }
    if (seen.has(judgement.propositionId)) {
      violations.push(soft('AUDIT_INCONCLUSIVE', `命题 ${judgement.propositionId} 被重复判断`, judgement.evidence ?? ''));
      continue;
    }
    seen.add(judgement.propositionId);
    if (judgement.verdict === 'NOT_MENTIONED') continue;
    if (judgement.verdict === 'ENTAILED') {
      if (!judgement.evidence || !evidenceInProse(judgement.evidence, prose)) {
        diagnostics.evidenceInvalidCount++;
        violations.push(soft('CLAIM_INCOMPLETE', 'ENTAILED 命题缺少正文中的连续证据', proposition.id));
      } else {
        diagnostics.evidenceValidCount++;
      }
      continue;
    }
    if (judgement.verdict === 'AMBIGUOUS' || judgement.verdict === 'NON_LITERAL_FRAME') {
      if (!judgement.evidence || !evidenceInProse(judgement.evidence, prose)) {
        diagnostics.evidenceInvalidCount++;
        violations.push(soft('CLAIM_INCOMPLETE', `${judgement.verdict} 命题的 evidence 不是正文中的连续真实文本`, proposition.id));
        continue;
      }
      diagnostics.evidenceValidCount++;
      if (judgement.verdict === 'NON_LITERAL_FRAME' && !judgement.frame) {
        violations.push(soft('CLAIM_INCOMPLETE', 'NON_LITERAL_FRAME 命题缺少 frame', proposition.id));
        continue;
      }
      if (judgement.verdict === 'NON_LITERAL_FRAME' && judgement.frame === NARRATION) {
        // A frame cannot be both "non-literal" and direct narration. Refuse the
        // escape hatch instead of silently turning a hard claim into a soft one.
        violations.push(soft('CLAIM_INCOMPLETE', 'NON_LITERAL_FRAME 不能把 narration 标成非字面框架', proposition.id));
        continue;
      }
    }
    if (judgement.verdict === 'AMBIGUOUS' || judgement.verdict === 'UNRESOLVED' || judgement.verdict === 'NON_LITERAL_FRAME') {
      if (judgement.verdict === 'NON_LITERAL_FRAME') {
        diagnostics.nonLiteralFrameCount++;
        violations.push(soft(proposition.hardCode, `命题 ${proposition.id} 只出现在非字面框架内，不能当作旁白确认`, proposition.hardCode === 'FORBIDDEN_FACT' ? proposition.id : judgement.evidence ?? proposition.question));
      } else {
        diagnostics.unresolvedCount++;
        violations.push(soft('AUDIT_INCONCLUSIVE', `命题 ${proposition.id} 无法确定`, judgement.evidence ?? proposition.question));
      }
      continue;
    }
    if (judgement.verdict !== 'CONTRADICTED') {
      diagnostics.unresolvedCount++;
      violations.push(soft('AUDIT_INCONCLUSIVE', `命题 ${proposition.id} 返回未知判断 ${String(judgement.verdict)}`, judgement.evidence ?? ''));
      continue;
    }
    if (!judgement.evidence || !evidenceInProse(judgement.evidence, prose)) {
      diagnostics.evidenceInvalidCount++;
      violations.push(soft('CLAIM_INCOMPLETE', 'CONTRADICTED 命题的 evidence 不是正文中的连续真实文本', proposition.id));
      continue;
    }
    diagnostics.evidenceValidCount++;
    if (!judgement.frame) {
      violations.push(soft('CLAIM_INCOMPLETE', 'CONTRADICTED 命题缺少 narrativeFrame；不能默认按旁白处理', proposition.id));
      continue;
    }
    const narration = judgement.frame === NARRATION;
    if (proposition.framePolicy === 'narration_only' && !narration) {
      diagnostics.nonLiteralFrameCount++;
      violations.push(soft(proposition.hardCode, `命题只在旁白框架内构成硬违规；当前为 ${judgement.frame}`, `${proposition.id}: ${judgement.evidence}`));
      continue;
    }
    const safeDetail = proposition.hardCode === 'FORBIDDEN_FACT' ? proposition.id : `${proposition.id}: ${judgement.evidence}`;
    if (proposition.severity === 'soft' || !strict || !narration) {
      violations.push(soft(proposition.hardCode, `命题 ${proposition.id} 的矛盾不足以构成硬违规`, safeDetail));
    } else {
      violations.push(hard(proposition.hardCode, `正文与权威命题 ${proposition.id} 矛盾`, safeDetail));
    }
  }
  diagnostics.judgedPropositionCount = seen.size;
  diagnostics.unjudgedPropositionIds = propositions.filter(proposition => !seen.has(proposition.id)).map(proposition => proposition.id);
  return {
    route,
    violations,
    judgements,
    diagnostics: {
      ...diagnostics,
      unknownIds: unique(diagnostics.unknownIds),
      idBindingFailures: unique(diagnostics.idBindingFailures),
    },
  };
}

export function reviewOpenWorldFindings(
  findings: readonly OpenWorldFinding[],
  prose: string,
  route: R2Route = 'C_HYBRID',
): R2ReviewResult {
  const diagnostics = { ...isEmptyR2Diagnostics(route), openWorldFindingCount: findings.length };
  const violations: Violation[] = [];
  for (const finding of findings) {
    if (!finding.evidence || !evidenceInProse(finding.evidence, prose)) {
      diagnostics.evidenceInvalidCount++;
      violations.push(soft('CLAIM_INCOMPLETE', '开放式异常缺少正文中的连续证据', finding.category));
      continue;
    }
    diagnostics.evidenceValidCount++;
    // Open-world findings are advisory. Without a stable authoritative
    // proposition they must never become a hard factual violation.
    violations.push(soft('NARRATIVE_REVIEW', `开放式异常：${finding.category}`, finding.evidence));
    if (finding.severity === 'soft') diagnostics.escalationCandidates = [...diagnostics.escalationCandidates, finding.category];
  }
  return { route, violations, openWorldFindings: findings, diagnostics: { ...diagnostics, escalationCandidates: unique(diagnostics.escalationCandidates) } };
}

export function mergeR2Reviews(route: R2Route, reviews: readonly R2ReviewResult[]): R2ReviewResult {
  const violations = dedupeViolations(reviews.flatMap(review => review.violations));
  const merged: R2Diagnostics = {
    ...isEmptyR2Diagnostics(route),
    claimCount: reviews.reduce((sum, review) => sum + review.diagnostics.claimCount, 0),
    propositionCount: Math.max(0, ...reviews.map(review => review.diagnostics.propositionCount)),
    judgedPropositionCount: Math.max(0, ...reviews.map(review => review.diagnostics.judgedPropositionCount)),
    openWorldFindingCount: reviews.reduce((sum, review) => sum + review.diagnostics.openWorldFindingCount, 0),
  };
  return {
    route,
    violations,
    diagnostics: {
      ...merged,
      unjudgedPropositionIds: unique(reviews.flatMap(review => review.diagnostics.unjudgedPropositionIds)),
      unknownIds: unique(reviews.flatMap(review => review.diagnostics.unknownIds)),
      evidenceValidCount: reviews.reduce((sum, review) => sum + review.diagnostics.evidenceValidCount, 0),
      evidenceInvalidCount: reviews.reduce((sum, review) => sum + review.diagnostics.evidenceInvalidCount, 0),
      idBindingFailures: unique(reviews.flatMap(review => review.diagnostics.idBindingFailures)),
      unresolvedCount: reviews.reduce((sum, review) => sum + review.diagnostics.unresolvedCount, 0),
      nonLiteralFrameCount: reviews.reduce((sum, review) => sum + review.diagnostics.nonLiteralFrameCount, 0),
      escalationCandidates: unique(reviews.flatMap(review => review.diagnostics.escalationCandidates)),
    },
    claims: reviews.flatMap(review => review.claims ?? []),
    judgements: reviews.flatMap(review => review.judgements ?? []),
    openWorldFindings: reviews.flatMap(review => review.openWorldFindings ?? []),
  };
}

export function r2ClaimContractErrors(claim: R2Claim): string[] {
  const missing: string[] = [];
  if (!claim.evidence.trim()) missing.push('evidence');
  if (!claim.frame || !FRAMES.has(claim.frame)) missing.push('frame');
  if (!CLAIM_KINDS.has(claim.kind)) missing.push('kind');
  if (claim.kind === 'payment' || claim.kind === 'receipt') {
    if (!claim.payerId) missing.push('payerId');
    if (!claim.recipientId) missing.push('recipientId');
    if (!claim.resourceId) missing.push('resourceId');
    if (claim.amount !== undefined && (!Number.isFinite(claim.amount) || claim.amount < 0)) missing.push('amount');
  } else if (claim.kind === 'presence') {
    if (!claim.subjectId) missing.push('subjectId');
    if (!claim.status || !STATUSES.has(claim.status)) missing.push('status');
  } else if (claim.kind === 'action') {
    if (!claim.subjectId) missing.push('subjectId');
    if (!claim.status || !STATUSES.has(claim.status)) missing.push('status');
    if (!claim.volition) missing.push('volition');
  } else if (claim.kind === 'speech') {
    if (!claim.subjectId) missing.push('subjectId');
    if (!claim.status || !STATUSES.has(claim.status)) missing.push('status');
  } else if (claim.kind === 'knowledge') {
    if (!claim.subjectId) missing.push('subjectId');
    if (!claim.factId) missing.push('factId');
    if (!claim.mode || !MODES.has(claim.mode)) missing.push('mode');
  } else if (claim.kind === 'forbidden') {
    if (!claim.factId) missing.push('factId');
  } else if (claim.kind === 'relation') {
    if (!claim.subjectId) missing.push('subjectId');
    if (!claim.objectId) missing.push('objectId');
    if (!claim.relation) missing.push('relation');
  } else if (claim.kind === 'resource') {
    if (!claim.resourceId) missing.push('resourceId');
    if (![claim.before, claim.delta, claim.after].some(value => value !== undefined)) missing.push('assertedNumber');
  }
  return missing;
}

function evidenceInProse(evidence: string, prose: string): boolean {
  return Boolean(evidence.trim()) && prose.includes(evidence);
}

function findAction(state: SemanticAuditState, actionId?: string) {
  if (actionId) return state.actions.find(action => action.intentId === actionId);
  return state.actions.length === 1 ? state.actions[0] : undefined;
}

function findCharacter(state: SemanticAuditState, id?: string) {
  if (!id) return undefined;
  return [...state.cast, ...state.offstage, ...state.unknown].find(character => character.id === id);
}

function knownParty(state: SemanticAuditState, id?: string): boolean {
  return id === 'player' || Boolean(findCharacter(state, id));
}

function findForbiddenFact(state: SemanticAuditState, factId?: string) {
  if (!factId) return undefined;
  return state.narrator.mustNotState.find(fact => fact.id === factId);
}

function authorizedRelation(state: SemanticAuditState, relation: string): boolean {
  const right = normalizeRelation(relation);
  return state.narrator.mayState.some(text => {
    const left = normalizeRelation(text);
    return left.length > 0 && (left.includes(right) || right.includes(left));
  });
}

function normalizeRelation(text: string): string {
  return text.replace(/[\s，。！？、；：“”‘’「」『』（）()《》〈〉…—\-]/gu, '');
}

function isCompleted(status: R2ClaimStatus | undefined): boolean {
  return status === 'performed' || status === 'completed';
}

function isNegative(status: string | undefined): boolean {
  return status === 'failed' || status === 'refused' || status === 'not_done';
}

function hard(code: Violation['code'], message: string, detail?: string): Violation {
  return { code, severity: 'hard', message, ...(detail ? { detail } : {}) };
}

function soft(code: Violation['code'], message: string, detail?: string): Violation {
  return { code, severity: 'soft', message, ...(detail ? { detail } : {}) };
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}

function dedupeViolations(violations: readonly Violation[]): Violation[] {
  const seen = new Set<string>();
  const out: Violation[] = [];
  for (const violation of violations) {
    const key = `${violation.code}\u0000${violation.message}\u0000${violation.detail ?? ''}`;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(violation);
  }
  return out;
}
