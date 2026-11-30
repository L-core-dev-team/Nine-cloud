/**
 * L4c literary director primitives.
 *
 * Pure, deterministic helpers for (1) dynamic long-term signal recall and
 * (2) offstage NPC agenda stepping. No IO, no store writes, no model calls.
 *
 * Invariants:
 * - Hidden signals are never recalled; they are returned as `deferred`.
 * - Every input signal appears in exactly one of `recalled` / `deferred`.
 * - Output ordering is deterministic for the same input set.
 */

import type { MemorySignal, MemorySignalKind } from './types.js';
import { effectiveSignalTier } from './l4c3-literary-system.js';

export type RecallContext = {
  /** NPC ids present in the current scene (from the R1 projection). */
  presentNpcIds?: readonly string[];
  /** The scene's place id; signals first recorded here get a small boost. */
  placeId?: string;
  /** Free keywords distilled from the scene's literary task. */
  taskKeywords?: readonly string[];
  /** Scenes elapsed since each signal was last touched, keyed by signal id. */
  ageInScenes?: Readonly<Record<string, number>>;
  /** Current causal/relationship relevance, 0-5, keyed by signal id. */
  currentRelevance?: Readonly<Record<string, number>>;
  /** Maximum number of ordinary signals to recall. Mandatory open debts may exceed it. */
  budget: number;
};

export type DeferredReason = 'hidden' | 'closed' | 'dormant' | 'budget';

export type DeferredSignal = {
  signal: MemorySignal;
  reason: DeferredReason;
};

export type RecallDecision = {
  recalled: readonly MemorySignal[];
  deferred: readonly DeferredSignal[];
  /** Final score per recalled signal id, for auditability. */
  scores: Readonly<Record<string, number>>;
  /** Open high-importance debts/promises that were kept regardless of ordinary budget. */
  mandatoryIds: readonly string[];
};

const BASE_OPEN_SCORE = 4;
const OWNER_PRESENT_SCORE = 3;
const PLACE_SCORE = 2;
const KEYWORD_SCORE = 2;
const KEYWORD_SCORE_CAP = 6;
const AGING_THRESHOLD_SCENES = 10;
const AGING_SCORE = 3;

const KIND_WEIGHTS: Readonly<Record<MemorySignalKind, number>> = {
  event: 0,
  relationship: 1,
  promise: 2,
  debt: 2,
  foreshadow: 1,
  place: 0,
  voice: 0,
  fact: 0,
};

const AGING_KINDS: ReadonlySet<MemorySignalKind> = new Set<MemorySignalKind>([
  'promise',
  'debt',
  'foreshadow',
]);

function scoreSignal(signal: MemorySignal, context: RecallContext): number {
  let score = BASE_OPEN_SCORE + (KIND_WEIGHTS[signal.kind] ?? 0);
  const importance = Math.max(1, Math.min(5, signal.importance ?? 3));
  score += (importance - 3) * 0.8;

  const present = context.presentNpcIds ?? [];
  if (signal.ownerNpcId && present.includes(signal.ownerNpcId)) {
    score += OWNER_PRESENT_SCORE;
  }

  if (context.placeId && signal.placeId === context.placeId) {
    score += PLACE_SCORE;
  }

  const keywords = context.taskKeywords ?? [];
  let keywordScore = 0;
  for (const keyword of keywords) {
    if (keyword.length > 0 && signal.label.includes(keyword)) {
      keywordScore += KEYWORD_SCORE;
    }
  }
  score += Math.min(keywordScore, KEYWORD_SCORE_CAP);

  const age = context.ageInScenes?.[signal.id];
  if (age !== undefined && age >= AGING_THRESHOLD_SCENES && AGING_KINDS.has(signal.kind)) {
    score += AGING_SCORE;
  }

  const relevance = Math.max(0, Math.min(5, context.currentRelevance?.[signal.id] ?? 0));
  score += relevance;
  if (signal.symbolicToken) score += 0.5;
  if (signal.tier === 'dormant') score -= 2;
  if (signal.tier === 'echo') score += 0.5;
  // Repeated encounters are evidence that a thread is still alive, but the
  // effect is capped: frequency must not outrank an obligation or a scene fact.
  const interactions = Math.max(0, signal.interactionCount ?? 0);
  if (interactions > 1) score += Math.min(2, Math.log2(interactions) * 0.4);

  return score;
}

function isMandatory(signal: MemorySignal, context: RecallContext): boolean {
  if (signal.status === 'closed') return false;
  if (signal.kind !== 'debt' && signal.kind !== 'promise') return false;
  const importance = signal.importance ?? 3;
  if (importance < 4) return false;
  const age = context.ageInScenes?.[signal.id] ?? 0;
  return age > 15;
}

/**
 * Select which long-term signals to bring into this scene's prompt.
 * Signals beyond the budget stay in `deferred` and must be kept by the host;
 * recall never drops a signal. Open high-importance debts/promises are
 * mandatory: they can exceed the ordinary budget rather than disappear.
 */
export function selectSignalsForRecall(
  signals: readonly MemorySignal[],
  context: RecallContext,
): RecallDecision {
  const deferred: DeferredSignal[] = [];
  const eligible: { signal: MemorySignal; score: number; mandatory: boolean; dormant: boolean }[] = [];

  for (const signal of signals) {
    if (signal.visibility === 'hidden') {
      deferred.push({ signal, reason: 'hidden' });
      continue;
    }
    if (signal.status === 'closed') {
      deferred.push({ signal, reason: 'closed' });
      continue;
    }
    const age = context.ageInScenes?.[signal.id] ?? 0;
    const relevance = context.currentRelevance?.[signal.id] ?? 0;
    const tierInfo = effectiveSignalTier(signal, age, relevance);
    const dormant = tierInfo.tier === 'dormant' && !tierInfo.mustRecall;
    eligible.push({
      signal,
      score: scoreSignal(signal, context),
      // An open high-importance obligation or a host-marked current relevance
      // is a recall obligation, not a suggestion that may be silently budgeted away.
      mandatory: isMandatory(signal, context) || tierInfo.mustRecall,
      dormant,
    });
  }

  eligible.sort((a, b) => {
    if (a.mandatory !== b.mandatory) return a.mandatory ? -1 : 1;
    if (b.score !== a.score) return b.score - a.score;
    return a.signal.id < b.signal.id ? -1 : a.signal.id > b.signal.id ? 1 : 0;
  });

  const budget = Math.max(0, context.budget);
  const recalled: MemorySignal[] = [];
  const mandatoryIds: string[] = [];
  let recalledCount = 0;
  for (const entry of eligible) {
    if (entry.mandatory) {
      recalled.push(entry.signal);
      mandatoryIds.push(entry.signal.id);
      recalledCount++;
      continue;
    }
    if (entry.dormant || recalledCount >= budget) {
      deferred.push({ signal: entry.signal, reason: entry.dormant ? 'dormant' : 'budget' });
      continue;
    }
    recalled.push(entry.signal);
    recalledCount++;
  }

  const scores: Record<string, number> = {};
  for (const signal of recalled) {
    scores[signal.id] = scoreSignal(signal, context);
  }

  return { recalled, deferred, scores, mandatoryIds };
}

export type OffstageAgendaStatus = 'pending' | 'active' | 'done' | 'failed';

/**
 * One line of an NPC's offstage life (livelihood / relation / private wish).
 * Windows are world-minute based; `endMinute: null` keeps the line open.
 */
export type OffstageAgenda = {
  id: string;
  npcId: string;
  goal: string;
  startMinute: number;
  endMinute: number | null;
  dependsOn?: readonly string[];
  status: OffstageAgendaStatus;
  /** The branch revision that last staged this projection; never a world fact. */
  revision?: number;
};

export type OffstageEventKind = 'start' | 'done' | 'blocked';

/**
 * An interlude event for the host to render as a trace, rumor or letter.
 * It is not prose and never enters the provider by itself.
 */
export type OffstageEvent = {
  kind: OffstageEventKind;
  npcId: string;
  agendaId: string;
  goal: string;
  visibility: 'public' | 'private';
};

export type OffstageStep = {
  agendas: readonly OffstageAgenda[];
  events: readonly OffstageEvent[];
};

const EVENT_PRIORITY: Readonly<Record<OffstageEventKind, number>> = {
  done: 0,
  blocked: 1,
  start: 2,
};

/**
 * Step offstage agendas to `worldMinute`, deterministically.
 * A pending agenda starts once all dependencies are done and its window is
 * open; it completes when `endMinute` passes; it fails when any dependency
 * failed. Passes repeat until stable so a long time jump can resolve whole
 * dependency chains in one call. At most `maxEvents` events are emitted
 * (completions first).
 */
export function stepOffstage(
  agendas: readonly OffstageAgenda[],
  worldMinute: number,
  maxEvents = 3,
): OffstageStep {
  const updated = agendas.map((agenda) => ({ ...agenda, dependsOn: agenda.dependsOn ?? [] }));
  const statusById = new Map<string, OffstageAgendaStatus>(
    updated.map((agenda) => [agenda.id, agenda.status]),
  );
  const events: OffstageEvent[] = [];

  const maxRounds = updated.length + 2;
  for (let round = 0; round < maxRounds; round += 1) {
    let changed = false;

    for (const agenda of updated) {
      const deps = agenda.dependsOn as readonly string[];
      const depFailed = deps.some((id) => statusById.get(id) === 'failed');
      if (depFailed && (agenda.status === 'pending' || agenda.status === 'active')) {
        agenda.status = 'failed';
        statusById.set(agenda.id, 'failed');
        changed = true;
        events.push({
          kind: 'blocked',
          npcId: agenda.npcId,
          agendaId: agenda.id,
          goal: agenda.goal,
          visibility: 'public',
        });
      }
    }

    for (const agenda of updated) {
      if (agenda.status !== 'pending') continue;
      const deps = agenda.dependsOn as readonly string[];
      const depsDone = deps.every((id) => statusById.get(id) === 'done');
      if (depsDone && agenda.startMinute <= worldMinute) {
        agenda.status = 'active';
        statusById.set(agenda.id, 'active');
        changed = true;
        events.push({
          kind: 'start',
          npcId: agenda.npcId,
          agendaId: agenda.id,
          goal: agenda.goal,
          visibility: 'private',
        });
      }
    }

    for (const agenda of updated) {
      if (agenda.status !== 'active') continue;
      if (agenda.endMinute !== null && agenda.endMinute <= worldMinute) {
        agenda.status = 'done';
        statusById.set(agenda.id, 'done');
        changed = true;
        events.push({
          kind: 'done',
          npcId: agenda.npcId,
          agendaId: agenda.id,
          goal: agenda.goal,
          visibility: 'public',
        });
      }
    }

    if (!changed) break;
  }

  events.sort((a, b) => {
    const byPriority = EVENT_PRIORITY[a.kind] - EVENT_PRIORITY[b.kind];
    if (byPriority !== 0) return byPriority;
    if (a.npcId !== b.npcId) return a.npcId < b.npcId ? -1 : 1;
    return a.agendaId < b.agendaId ? -1 : a.agendaId > b.agendaId ? 1 : 0;
  });

  return { agendas: updated, events: events.slice(0, Math.max(0, maxEvents)) };
}
