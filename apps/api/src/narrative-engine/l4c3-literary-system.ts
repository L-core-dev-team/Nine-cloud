/**
 * L4c.3 literary-system candidate.
 *
 * This module replaces the L4c.2 "Markov" facade with a deterministic,
 * context-sensitive scene scheduler and a memory lifecycle that treats open
 * debts and promises as obligations rather than decorative tokens.
 *
 * It is a pure library: no IO, no provider calls, no world-state mutation.
 * Every input that affects a decision is explicit. In particular, raw player
 * prose is not accepted here; player agency enters only as settled action
 * records supplied by the world/receipt layer.
 */

import type {
  ActionStatus,
  EnvironmentAnchor,
  IntentMode,
  MemorySignal,
  MemorySignalKind,
  MemoryTier,
  PendingNarrativeEvent,
  SceneAction,
} from './types.js';

export const BEAT_ORDER = ['stillness', 'vitality', 'uncanny', 'crisis', 'triumph', 'epic'] as const;

export type BeatKind = (typeof BEAT_ORDER)[number];

export type PlayerActionShape = Pick<SceneAction, 'intentId' | 'mode' | 'status' | 'volition'>;

export type SceneCompilerInput = {
  sceneId: string;
  worldMinute?: number;
  placeId: string;
  placeLabel?: string;
  timeLabel?: string;
  sceneType?: string;
  presentNpcIds: readonly string[];
  recentBeats?: readonly string[];
  playerActions: readonly PlayerActionShape[];
  pendingEvents: readonly PendingNarrativeEvent[];
  environmentAnchors: readonly EnvironmentAnchor[];
  memorySignals?: readonly MemorySignal[];
};

export type BeatScore = {
  beat: BeatKind;
  score: number;
  reasons: readonly string[];
};

export type CompiledSceneIntent = {
  sceneId: string;
  recommendedBeat: BeatKind;
  alternatives: readonly BeatScore[];
  beatRationale: string;
  sceneGoal: string;
  dramaticTask: string;
  /** Only host-authorized anchors; empty means "do not invent sensory facts". */
  sensoryAnchors: readonly string[];
  sensoryPolicy: string;
  autonomyGuards: readonly string[];
  /** Soft editorial advice, never a hard rejection gate. */
  styleAdvisories: readonly string[];
  /** The prompt builder must treat this object as data, not as a second world ledger. */
  directiveBoundary: 'data_only';
};

const BEAT_LABEL: Readonly<Record<BeatKind, string>> = {
  stillness: '静场／呼吸',
  vitality: '日常／生机',
  uncanny: '异象／疑问',
  crisis: '危机／代价',
  triumph: '胜利／回报',
  epic: '尺度／奇观',
};

const BEAT_TASK: Readonly<Record<BeatKind, string>> = {
  stillness: '让人物在动作之间停下来；用具体物件、呼吸、未说完的话和空间关系承载信息。不要为了“有戏”强行加冲突。',
  vitality: '让生计、身体、玩笑、食欲、疲惫或小小的胜利占据场面；人物可以普通、虚荣、狡黠，也可以只是活着。',
  uncanny: '让一个规则细节或感官异常变得可疑；人物可以猜错、传错、看见不该看见的东西。不要替旁白确认世界真相。',
  crisis: '让代价真实发生，但不要自动导向死亡、悔恨或升华；人物可以愤怒、算计、逃跑、谈条件，也可以赢。',
  triumph: '允许畅快、回报和公开的胜利；不必先受苦，也不必用悲剧给胜利消毒。',
  epic: '写尺度与奇观，但必须落在一个可见的动作、物件或身体感受上；不要用抽象名词堆出“宏大”。',
};

const EVENT_WEIGHTS: Readonly<Record<PendingNarrativeEvent['kind'], Partial<Record<BeatKind, number>>>> = {
  conflict: { crisis: 4, epic: 2, triumph: 1 },
  ritual: { epic: 3, stillness: 2, uncanny: 1 },
  social: { vitality: 4, triumph: 1, stillness: 1 },
  mystery: { uncanny: 4, stillness: 2, crisis: 1 },
  loss: { stillness: 4, crisis: 2, vitality: 1 },
  travel: { vitality: 2, epic: 2, uncanny: 1 },
  discovery: { uncanny: 3, epic: 2, triumph: 1 },
};

const SCENE_TYPE_WEIGHTS: Readonly<Record<string, Partial<Record<BeatKind, number>>>> = {
  battle: { crisis: 3, epic: 2, triumph: 1 },
  market: { vitality: 4, stillness: 1 },
  council: { stillness: 2, crisis: 2, vitality: 1 },
  letter: { stillness: 3, uncanny: 1 },
  memory: { stillness: 2, uncanny: 1 },
  dream: { uncanny: 4, stillness: 1 },
  travel: { vitality: 2, epic: 2, uncanny: 1 },
  feast: { vitality: 4, triumph: 2 },
  ritual: { epic: 3, stillness: 2 },
  investigation: { uncanny: 4, crisis: 1 },
};

const MINUTE_OF_DAY = 24 * 60;

function normalizedRecent(recent: readonly string[], limit = 8): BeatKind[] {
  return recent
    .filter((beat): beat is BeatKind => (BEAT_ORDER as readonly string[]).includes(beat))
    .slice(-limit);
}

function actionWeight(action: PlayerActionShape): Partial<Record<BeatKind, number>> {
  if (action.volition === 'rule_forced') return { crisis: 2, epic: 1 };
  if (action.mode === 'refrain') return { stillness: 3, vitality: 1 };
  if (action.mode === 'plan' || action.mode === 'wish') return { uncanny: 2, vitality: 1 };
  if (action.mode === 'attempt' && (action.status === 'failed' || action.status === 'attempted')) {
    return { crisis: 3, triumph: 1 };
  }
  if (action.mode === 'do' && action.status === 'completed') return { vitality: 2, triumph: 1 };
  return { vitality: 1 };
}

function timeWeight(worldMinute: number | undefined): Partial<Record<BeatKind, number>> {
  if (worldMinute === undefined || !Number.isFinite(worldMinute)) return {};
  const minute = ((Math.trunc(worldMinute) % MINUTE_OF_DAY) + MINUTE_OF_DAY) % MINUTE_OF_DAY;
  if (minute < 5 * 60) return { stillness: 2, uncanny: 2 };
  if (minute < 9 * 60) return { vitality: 2, stillness: 1 };
  if (minute < 17 * 60) return { vitality: 2, crisis: 1 };
  if (minute < 21 * 60) return { vitality: 1, triumph: 1 };
  return { stillness: 2, uncanny: 2 };
}

function anchorWeight(anchors: readonly EnvironmentAnchor[]): Partial<Record<BeatKind, number>> {
  const weights: Partial<Record<BeatKind, number>> = {};
  const visible = anchors.filter(anchor => anchor.visible !== false);
  if (visible.length === 0) {
    weights.stillness = (weights.stillness ?? 0) + 1;
    return weights;
  }
  for (const anchor of visible) {
    const text = anchor.text;
    if (/雷|血|阵|崩|火|杀|战|伤|裂/u.test(text)) {
      weights.crisis = (weights.crisis ?? 0) + 1;
      weights.epic = (weights.epic ?? 0) + 1;
    } else if (/市|摊|酒|茶|饭|面|肉|叫卖|笑|灯/u.test(text)) {
      weights.vitality = (weights.vitality ?? 0) + 1;
    } else if (/雪|雨|钟|残|灰|空|静|月|风/u.test(text)) {
      weights.stillness = (weights.stillness ?? 0) + 1;
      weights.uncanny = (weights.uncanny ?? 0) + 1;
    } else {
      weights.vitality = (weights.vitality ?? 0) + 0.5;
    }
  }
  return weights;
}

function signalWeight(signals: readonly MemorySignal[]): Partial<Record<BeatKind, number>> {
  const weights: Partial<Record<BeatKind, number>> = {};
  for (const signal of signals) {
    if (signal.visibility === 'hidden' || signal.status === 'closed') continue;
    const importance = signal.importance ?? 3;
    if (signal.kind === 'debt' || signal.kind === 'promise') {
      weights.stillness = (weights.stillness ?? 0) + Math.max(1, importance - 1);
      weights.triumph = (weights.triumph ?? 0) + (importance >= 4 ? 1 : 0);
    } else if (signal.kind === 'foreshadow') {
      weights.uncanny = (weights.uncanny ?? 0) + Math.max(1, importance - 1);
    } else if (signal.kind === 'relationship') {
      weights.vitality = (weights.vitality ?? 0) + 1;
    } else if (signal.kind === 'place') {
      weights.epic = (weights.epic ?? 0) + 0.5;
    }
  }
  return weights;
}

function addWeights(
  scores: Map<BeatKind, number>,
  reasons: Map<BeatKind, string[]>,
  weights: Partial<Record<BeatKind, number>>,
  reason: string,
): void {
  for (const beat of BEAT_ORDER) {
    const value = weights[beat];
    if (!value) continue;
    scores.set(beat, (scores.get(beat) ?? 0) + value);
    const list = reasons.get(beat) ?? [];
    list.push(`${reason} +${value}`);
    reasons.set(beat, list);
  }
}

/**
 * Deterministically score all six beats. The previous implementation selected
 * `candidates[0]` from a transition table; this one uses the actual scene:
 * pending events, settled player actions, authorized anchors, open signals,
 * present NPCs, time of day and recent beat repetition.
 */
export function compileSceneIntent(input: SceneCompilerInput): CompiledSceneIntent {
  const recent = normalizedRecent(input.recentBeats ?? []);
  const scores = new Map<BeatKind, number>();
  const reasons = new Map<BeatKind, string[]>();
  for (const beat of BEAT_ORDER) {
    scores.set(beat, 0);
    reasons.set(beat, []);
  }

  addWeights(scores, reasons, timeWeight(input.worldMinute), 'world time');
  addWeights(scores, reasons, anchorWeight(input.environmentAnchors), 'authorized environment');
  addWeights(scores, reasons, signalWeight(input.memorySignals ?? []), 'open literary signals');

  for (const event of input.pendingEvents) {
    const placeMatches = !event.placeId || event.placeId === input.placeId;
    if (!placeMatches) continue;
    const due = event.dueMinute;
    const now = input.worldMinute;
    const urgency = due === undefined
      ? 1
      : now === undefined || !Number.isFinite(now)
        ? 1
        : due <= now
          ? 1.25
          : due - now <= 180
            ? 1
            : 0.5;
    const participantMatches = event.participantIds?.some(id => input.presentNpcIds.includes(id)) ?? false;
    const proximity = participantMatches ? 1 : 0.75;
    const weights = EVENT_WEIGHTS[event.kind];
    const stakesBoost = event.stakes === 'high' ? 1 : event.stakes === 'mid' ? 0.5 : 0;
    const adjusted: Partial<Record<BeatKind, number>> = {};
    for (const beat of BEAT_ORDER) {
      const value = weights[beat];
      if (value) adjusted[beat] = (value + stakesBoost) * urgency * proximity;
    }
    addWeights(scores, reasons, adjusted, `pending ${event.kind}${due === undefined ? '' : ` due ${due}`}`);
  }

  for (const action of input.playerActions) {
    addWeights(scores, reasons, actionWeight(action), `settled player action ${action.mode}/${action.status}`);
  }

  if (input.presentNpcIds.length >= 2) {
    addWeights(scores, reasons, { vitality: 2, stillness: 1 }, 'multiple present characters');
  } else if (input.presentNpcIds.length === 1) {
    addWeights(scores, reasons, { stillness: 1, uncanny: 1 }, 'single present character');
  } else {
    addWeights(scores, reasons, { stillness: 2, uncanny: 1 }, 'empty stage');
  }

  if (input.sceneType) {
    const sceneWeights = SCENE_TYPE_WEIGHTS[input.sceneType.toLowerCase()];
    if (sceneWeights) addWeights(scores, reasons, sceneWeights, `scene type ${input.sceneType}`);
  }

  // Repetition is a penalty, not a hard ban. Two identical beats are tolerable;
  // three or more require a deliberate reason.
  const last = recent[recent.length - 1];
  const secondLast = recent[recent.length - 2];
  const thirdLast = recent[recent.length - 3];
  if (last) {
    scores.set(last, (scores.get(last) ?? 0) - 3);
    reasons.get(last)?.push('recent beat penalty -3');
  }
  if (last && last === secondLast) {
    scores.set(last, (scores.get(last) ?? 0) - 4);
    reasons.get(last)?.push('repeated beat penalty -4');
  }
  if (last && last === secondLast && last === thirdLast) {
    scores.set(last, (scores.get(last) ?? 0) - 6);
    reasons.get(last)?.push('three-beat loop penalty -6');
  }

  const ranked = BEAT_ORDER.map((beat, index) => ({
    beat,
    score: round1(scores.get(beat) ?? 0),
    reasons: reasons.get(beat) ?? [],
    index,
  })).sort((a, b) => b.score - a.score || a.index - b.index);
  const top = ranked[0]!;
  const alternatives = ranked.map(({ beat, score, reasons: why }) => ({ beat, score, reasons: why }));

  const sensoryAnchors = uniqueStrings(
    input.environmentAnchors
      .filter(anchor => anchor.visible !== false)
      .filter(anchor => !anchor.placeId || anchor.placeId === input.placeId)
      .map(anchor => anchor.text.trim())
      .filter(Boolean),
  ).slice(0, 3);

  const place = input.placeLabel?.trim() || input.placeId;
  const goal = `在${place}推进一场${BEAT_LABEL[top.beat]}；让已结算的行动产生可见后果，不新增世界事实。`;

  return {
    sceneId: input.sceneId,
    recommendedBeat: top.beat,
    alternatives,
    beatRationale: `${top.beat} score ${top.score}: ${top.reasons.slice(0, 4).join('; ') || 'no strong signal'}`,
    sceneGoal: goal,
    dramaticTask: `${BEAT_TASK[top.beat]} 场型只是编辑建议，不是世界规则。`,
    sensoryAnchors,
    sensoryPolicy: sensoryAnchors.length
      ? '感官锚点只能来自上方已授权的可见事实；不得补写未出现的地点、天气、气味或阵法。'
      : '本场没有授权环境锚点：不要虚构融雪、羊油、雷云、血腥气或护山大阵；用人物动作与已有物件承载感官。',
    autonomyGuards: [
      '玩家的已结算行动只能按回执呈现；不得替玩家新增决定、内心屈服或未结算的胜利。',
      '规则强制造成的身体动作可以发生，但必须标明来源，不能写成玩家自愿。',
      '人物可以撒谎、误解、猜测、转述；旁白不得替人物确认未授权的世界真相。',
    ],
    styleAdvisories: [
      '不要把“宏大”写成抽象名词堆叠；让尺度落在一个动作或物件上。',
      '不要每场都冲突、升华或付出惨重代价；静场、日常、幽默和胜利同样合法。',
      '连续两场使用同一种收束方式时，考虑换一种节奏，而不是换一批形容词。',
    ],
    directiveBoundary: 'data_only',
  };
}

export type SceneDirectorState = {
  sceneId: string;
  placeId: string;
  placeLabel?: string;
  timeLabel?: string;
  sceneType?: string;
  worldMinute?: number;
  recentBeats?: readonly string[];
  presentNpcIds: readonly string[];
  playerActions: readonly PlayerActionShape[];
  pendingEvents: readonly PendingNarrativeEvent[];
  environmentAnchors: readonly EnvironmentAnchor[];
  memorySignals: readonly MemorySignal[];
};

/** Extract only settled, authorized fields from a projected state. */
export function sceneDirectorStateFromState(state: {
  sceneId: string;
  place: { id: string; label: string };
  time: { label: string };
  sceneType?: string;
  worldMinute?: number;
  recentBeats?: readonly string[];
  cast: readonly { id: string }[];
  actions: readonly SceneAction[];
  pendingEvents?: readonly PendingNarrativeEvent[];
  environmentAnchors?: readonly EnvironmentAnchor[];
  memorySignals?: readonly MemorySignal[];
}): SceneDirectorState {
  return {
    sceneId: state.sceneId,
    placeId: state.place.id,
    ...(state.place.label ? { placeLabel: state.place.label } : {}),
    ...(state.time.label ? { timeLabel: state.time.label } : {}),
    ...(state.sceneType ? { sceneType: state.sceneType } : {}),
    ...(typeof state.worldMinute === 'number' ? { worldMinute: state.worldMinute } : {}),
    ...(state.recentBeats ? { recentBeats: [...state.recentBeats] } : {}),
    presentNpcIds: state.cast.map(character => character.id),
    playerActions: state.actions
      .filter(action => action.actor === 'player')
      .map(action => ({
        intentId: action.intentId,
        mode: action.mode,
        status: action.status,
        ...(action.volition ? { volition: action.volition } : {}),
      })),
    pendingEvents: state.pendingEvents ?? [],
    environmentAnchors: state.environmentAnchors ?? [],
    memorySignals: state.memorySignals ?? [],
  };
}

export type EnhancedMemorySignal = {
  id: string;
  label: string;
  kind: MemorySignalKind;
  importance: number;
  elapsedScenes: number;
  status?: 'open' | 'closed';
  symbolicToken?: string;
  /** 0-5: current relevance from place, owner, task or world causality. */
  currentRelevance?: number;
  /** A host may mark a known obligation explicitly. */
  obligation?: boolean;
  tier: MemoryTier;
  /** Why the tier was chosen; useful when a signal disappears from the prompt. */
  tierReason?: string;
  mustRecall?: boolean;
};

const OBLIGATION_KINDS: ReadonlySet<MemorySignalKind> = new Set<MemorySignalKind>(['debt', 'promise']);

/**
 * Memory lifecycle with an explicit obligation rule:
 * - open debt/promise of importance >= 4 can never become dormant;
 * - a current relevance signal can be promoted, but never silently erased;
 * - `elapsedScenes` alone cannot bury a debt, a promise, or an unresolved thread.
 *
 * This remains a presentation policy. It does not mutate world facts.
 */
export function evolveMemoryHierarchy(
  signals: readonly EnhancedMemorySignal[],
): readonly EnhancedMemorySignal[] {
  return signals.map(signal => {
    const importance = clamp(signal.importance, 1, 5);
    const relevance = clamp(signal.currentRelevance ?? 0, 0, 5);
    const isOpenObligation = signal.status !== 'closed'
      && (signal.obligation || OBLIGATION_KINDS.has(signal.kind))
      && importance >= 4;

    let tier: MemoryTier;
    let reason: string;
    if (signal.elapsedScenes <= 3) {
      tier = 'active';
      reason = 'inside the recent window';
    } else if (signal.symbolicToken && signal.elapsedScenes <= 40) {
      tier = 'echo';
      reason = 'symbolic token still has a concrete recall hook';
    } else if (isOpenObligation) {
      tier = 'skeletal';
      reason = 'open debt/promise is an obligation; time alone cannot bury it';
    } else if (signal.elapsedScenes <= 15 || importance >= 4 || relevance >= 3) {
      tier = 'skeletal';
      reason = importance >= 4 ? 'high importance' : relevance >= 3 ? 'current relevance' : 'inside the skeletal window';
    } else {
      tier = 'dormant';
      reason = 'old and not currently relevant; retained off-prompt, never deleted';
    }

    return {
      ...signal,
      importance,
      tier,
      tierReason: reason,
      mustRecall: isOpenObligation || relevance >= 4,
    };
  });
}

/** Deterministic tiering for a raw signal; used by recall without storing new state. */
export function effectiveSignalTier(
  signal: MemorySignal,
  elapsedScenes: number,
  currentRelevance = 0,
): { tier: MemoryTier; mustRecall: boolean; reason: string } {
  if (signal.status === 'closed') return { tier: 'dormant', mustRecall: false, reason: 'closed' };
  const importance = signal.importance ?? 3;
  const protectedObligation = (signal.kind === 'debt' || signal.kind === 'promise')
    && importance >= 4
    && elapsedScenes > 15;
  if (signal.tier === 'dormant' && currentRelevance < 3 && !protectedObligation) {
    return { tier: 'dormant', mustRecall: false, reason: 'host marked dormant and not currently relevant' };
  }
  const evolved = evolveMemoryHierarchy([{
    id: signal.id,
    label: signal.label,
    kind: signal.kind,
    importance,
    elapsedScenes,
    ...(signal.status ? { status: signal.status } : {}),
    ...(signal.symbolicToken ? { symbolicToken: signal.symbolicToken } : {}),
    currentRelevance,
    ...(signal.kind === 'debt' || signal.kind === 'promise' ? { obligation: true } : {}),
    tier: signal.tier ?? 'active',
  }])[0]!;
  return {
    tier: evolved.tier,
    mustRecall: evolved.mustRecall ?? false,
    reason: evolved.tierReason ?? '',
  };
}

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Number.isFinite(value) ? value : min));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)];
}
