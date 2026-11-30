import type { MemorySignal, NarrativeMemoryEntry, ThreadState } from './types.js';
import {
  selectSignalsForRecall,
  stepOffstage as stepOffstageAgendas,
  type DeferredSignal,
  type OffstageAgenda,
  type OffstageStep,
} from './literary-director.js';

export type MemoryEntry = NarrativeMemoryEntry;

export type MemoryRecallOptions = {
  /** Default false: existing callers keep the full-signal projection. */
  enabled?: boolean;
  budget?: number;
  presentNpcIds?: readonly string[];
  placeId?: string;
  taskKeywords?: readonly string[];
  currentRelevance?: Readonly<Record<string, number>>;
};

export type MemoryContextOptions = {
  recall?: MemoryRecallOptions;
};

export type MemoryContext = {
  recent: readonly { sceneId: string; prose: string }[];
  olderDigest: readonly string[];
  voiceSamples: readonly string[];
  facts: readonly string[];
  openThreads: readonly ThreadState[];
  /** Long-lived signals; open promises/debts/foreshadows survive the recent window. */
  signals: readonly MemorySignal[];
  /** Present only when recall is enabled; every deferred signal is retained here. */
  deferredSignals?: readonly DeferredSignal[];
  recall?: {
    enabled: boolean;
    budget: number;
    recalledCount: number;
    deferredCount: number;
    mandatoryIds: readonly string[];
  };
};

export type MemoryCommitResult = {
  status: 'committed' | 'duplicate' | 'conflict';
  entry: NarrativeMemoryEntry;
};

export type LiteraryMemorySnapshot = {
  version: 1;
  entries: readonly NarrativeMemoryEntry[];
  signals: readonly MemorySignal[];
  /** Optional for backward compatibility; old snapshots simply have no offstage life. */
  agendas?: readonly OffstageAgenda[];
};

export type LiteraryMemoryOptions = {
  recentScenes?: number;
  digestChars?: number;
  maxEntries?: number;
  maxSignals?: number;
};

/**
 * Deterministic literary memory with a staged commit boundary.
 *
 * - recent N scenes are returned verbatim;
 * - older scenes are compressed to a few representative sentences;
 * - long-lived signals (promises, debts, foreshadows, relationships, places)
 *   survive the prose window and are updated only by `commit`.
 *
 * This is a heuristic compactor, not a model summarizer. It is deliberately
 * replaceable: an LLM compactor can implement the same `MemoryContext` shape.
 */
export class LiteraryMemory {
  #entries: MemoryEntry[] = [];
  #signals: MemorySignal[] = [];
  #agendas: OffstageAgenda[] = [];
  readonly #recentScenes: number;
  readonly #digestChars: number;
  readonly #maxEntries: number;
  readonly #maxSignals: number;

  constructor(options: LiteraryMemoryOptions = {}) {
    this.#recentScenes = options.recentScenes ?? 3;
    this.#digestChars = options.digestChars ?? 900;
    this.#maxEntries = options.maxEntries ?? 256;
    this.#maxSignals = options.maxSignals ?? 512;
  }

  /**
   * Idempotent commit. A retry with the same commitId is a duplicate; a second
   * payload for the same turn/revision is a conflict and must not overwrite.
   */
  commit(entry: MemoryEntry): MemoryCommitResult {
    this.#validate(entry);
    const sameCommit = this.#entries.find(row => row.commitId === entry.commitId);
    if (sameCommit) {
      return {
        status: sameCommit.prose === entry.prose && sameCommit.sceneId === entry.sceneId ? 'duplicate' : 'conflict',
        entry: sameCommit,
      };
    }
    const sameTurn = this.#entries.find(row => row.turnId === entry.turnId && row.revision === entry.revision);
    if (sameTurn) return { status: 'conflict', entry: sameTurn };

    this.#entries.push(copyEntry(entry));
    // Hosts may finish concurrent scenes out of order; chronology follows revision,
    // not promise resolution order.
    this.#entries.sort((a, b) => a.revision - b.revision);
    if (this.#entries.length > this.#maxEntries) {
      this.#entries.splice(0, this.#entries.length - this.#maxEntries);
    }
    this.#mergeSignals(entry);
    return { status: 'committed', entry: this.#entries[this.#entries.length - 1]! };
  }

  /** Roll back a branch view to a revision; later entries/signals are removed. */
  rollbackTo(revision: number): number {
    if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('L4_MEMORY_INVALID: revision');
    const before = this.#entries.length + this.#signals.length + this.#agendas.length;
    this.#entries = this.#entries.filter(entry => entry.revision <= revision);
    this.#signals = this.#signals.filter(signal => (signal.revision ?? 0) <= revision);
    // Agendas are host-projected, not world facts. A branch rollback must not
    // leave a later offstage event visible in an earlier revision.
    this.#agendas = this.#agendas.filter(agenda => (agenda.revision ?? 0) <= revision);
    return before - (this.#entries.length + this.#signals.length + this.#agendas.length);
  }

  context(openThreads: readonly ThreadState[] = [], options: MemoryContextOptions = {}): MemoryContext {
    const recentStart = Math.max(0, this.#entries.length - this.#recentScenes);
    const recent = this.#entries.slice(recentStart);
    const older = this.#entries.slice(0, recentStart);
    const digest: string[] = [];
    let used = 0;
    for (let i = older.length - 1; i >= 0 && used < this.#digestChars; i--) {
      const entry = older[i];
      if (!entry) continue;
      const line = compactScene(entry, this.#digestChars - used);
      if (!line) continue;
      digest.unshift(line);
      used += line.length;
    }
    const voiceSamples = [...new Set(this.#entries.flatMap(entry => entry.styleNotes ?? []))].slice(-4);
    const facts = [...new Set(this.#entries.flatMap(entry => entry.factLabels))].slice(-32);

    const recall = options.recall;
    let signals: readonly MemorySignal[] = [...this.#signals].sort(compareSignals);
    let deferredSignals: readonly DeferredSignal[] | undefined;
    let recallReceipt: MemoryContext['recall'];
    if (recall?.enabled) {
      const ages = this.#signalAges();
      const decision = selectSignalsForRecall(signals, {
        budget: Math.max(1, recall.budget ?? 24),
        presentNpcIds: recall.presentNpcIds ?? [],
        ...(recall.placeId ? { placeId: recall.placeId } : {}),
        ...(recall.taskKeywords ? { taskKeywords: recall.taskKeywords } : {}),
        ageInScenes: ages,
        ...(recall.currentRelevance ? { currentRelevance: recall.currentRelevance } : {}),
      });
      signals = decision.recalled;
      deferredSignals = decision.deferred;
      recallReceipt = {
        enabled: true,
        budget: Math.max(1, recall.budget ?? 24),
        recalledCount: decision.recalled.length,
        deferredCount: decision.deferred.length,
        mandatoryIds: decision.mandatoryIds,
      };
    }

    return {
      recent: recent.map(entry => ({ sceneId: entry.sceneId, prose: entry.prose })),
      olderDigest: digest,
      voiceSamples,
      facts,
      openThreads: openThreads.filter(thread => thread.status === 'open'),
      signals,
      ...(deferredSignals ? { deferredSignals } : {}),
      ...(recallReceipt ? { recall: recallReceipt } : {}),
    };
  }

  get size(): number {
    return this.#entries.length;
  }

  get signalCount(): number {
    return this.#signals.length;
  }

  get agendas(): readonly OffstageAgenda[] {
    return this.#agendas.map(agenda => ({ ...agenda, dependsOn: [...(agenda.dependsOn ?? [])] }));
  }

  /**
   * Replace the host-projected offstage agenda set. This is a literary
   * projection, never a new world fact and never a second clock.
   */
  stageAgendas(agendas: readonly OffstageAgenda[]): void {
    const ids = new Set<string>();
    for (const agenda of agendas) {
      if (!agenda.id.trim() || !agenda.npcId.trim() || !agenda.goal.trim()) throw new Error('L4_MEMORY_INVALID: agenda');
      if (ids.has(agenda.id)) throw new Error(`L4_MEMORY_INVALID: duplicate agenda ${agenda.id}`);
      ids.add(agenda.id);
    }
    this.#agendas = agendas.map(agenda => ({
      ...agenda,
      dependsOn: [...(agenda.dependsOn ?? [])],
      ...(agenda.revision === undefined ? { revision: this.#latestRevision() } : {}),
    }));
  }

  /** Deterministic offstage step; the caller owns the world clock. */
  stepOffstage(worldMinute: number, maxEvents = 3): OffstageStep {
    const step = stepOffstageAgendas(this.#agendas, worldMinute, maxEvents);
    this.#agendas = step.agendas.map(agenda => ({
      ...agenda,
      dependsOn: [...(agenda.dependsOn ?? [])],
      revision: this.#latestRevision(),
    }));
    return { agendas: this.agendas, events: step.events };
  }

  snapshot(): LiteraryMemorySnapshot {
    return {
      version: 1,
      entries: this.#entries.map(copyEntry),
      signals: this.#signals.map(signal => ({ ...signal })),
      agendas: this.#agendas.map(agenda => ({ ...agenda, dependsOn: [...(agenda.dependsOn ?? [])] })),
    };
  }

  restore(snapshot: LiteraryMemorySnapshot): this {
    if (snapshot.version !== 1 || !Array.isArray(snapshot.entries) || !Array.isArray(snapshot.signals)) {
      throw new Error('L4_MEMORY_INVALID: snapshot');
    }
    this.#entries = snapshot.entries.map(copyEntry);
    this.#signals = snapshot.signals.map(signal => ({ ...signal }));
    this.#agendas = (snapshot.agendas ?? []).map(agenda => ({
      ...agenda,
      dependsOn: [...(agenda.dependsOn ?? [])],
    }));
    return this;
  }

  #mergeSignals(entry: MemoryEntry): void {
    for (const raw of entry.signals ?? []) {
      if (!raw.id.trim() || !raw.label.trim()) throw new Error('L4_MEMORY_INVALID: signal');
      const signal: MemorySignal = {
        ...raw,
        sceneId: raw.sceneId || entry.sceneId,
        revision: raw.revision ?? entry.revision,
      };
      const index = this.#signals.findIndex(row => row.kind === signal.kind && row.id === signal.id);
      if (index >= 0) {
        const previous = this.#signals[index]!;
        this.#signals[index] = {
          ...signal,
          interactionCount: Math.max(signal.interactionCount ?? 0, (previous.interactionCount ?? 0) + 1),
        };
      } else {
        this.#signals.push({ ...signal, interactionCount: signal.interactionCount ?? 1 });
      }
    }
    if (this.#signals.length > this.#maxSignals) {
      const open = this.#signals.filter(signal => signal.status === 'open');
      const closed = this.#signals.filter(signal => signal.status !== 'open').sort(compareSignals);
      const keep = new Set([...open, ...closed.slice(-Math.max(0, this.#maxSignals - open.length))]);
      this.#signals = this.#signals.filter(signal => keep.has(signal));
    }
  }

  #signalAges(): Record<string, number> {
    const indexByScene = new Map(this.#entries.map((entry, index) => [entry.sceneId, index]));
    const latest = Math.max(0, this.#entries.length - 1);
    const ages: Record<string, number> = {};
    for (const signal of this.#signals) {
      const index = indexByScene.get(signal.sceneId);
      ages[signal.id] = index === undefined ? latest : Math.max(0, latest - index);
    }
    return ages;
  }

  #latestRevision(): number {
    return this.#entries.reduce((max, entry) => Math.max(max, entry.revision), 0);
  }

  #validate(entry: MemoryEntry): void {
    if (!entry.commitId.trim() || !entry.sceneId.trim() || !entry.turnId.trim() || !entry.prose.trim()) {
      throw new Error('L4_MEMORY_INVALID');
    }
    if (!Number.isSafeInteger(entry.revision) || entry.revision < 0) throw new Error('L4_MEMORY_INVALID: revision');
  }
}

function compareSignals(a: MemorySignal, b: MemorySignal): number {
  if ((a.status === 'open') !== (b.status === 'open')) return a.status === 'open' ? -1 : 1;
  return (a.revision ?? 0) - (b.revision ?? 0);
}

function copyEntry(entry: MemoryEntry): MemoryEntry {
  return {
    ...entry,
    factLabels: [...entry.factLabels],
    threadIds: [...entry.threadIds],
    ...(entry.styleNotes ? { styleNotes: [...entry.styleNotes] } : {}),
    ...(entry.signals ? { signals: entry.signals.map(signal => ({ ...signal })) } : {}),
  };
}

/**
 * Pick representative sentences: dialogue, sensory detail, and concrete action
 * beat out exposition. No sentence is invented; the digest is a subset of prose.
 */
export function compactScene(entry: MemoryEntry, budget: number): string {
  if (budget <= 0) return '';
  const sentences = entry.prose
    .split(/(?<=[。！？!?])/u)
    .map(sentence => sentence.trim())
    .filter(Boolean);
  const scored = sentences.map((sentence, index) => ({
    sentence,
    index,
    score: scoreSentence(sentence) + (index === sentences.length - 1 ? 1 : 0),
  }));
  scored.sort((a, b) => b.score - a.score || a.index - b.index);
  const picked: { sentence: string; index: number }[] = [];
  let length = 0;
  for (const row of scored) {
    if (length + row.sentence.length > budget) continue;
    picked.push(row);
    length += row.sentence.length;
    if (picked.length >= 2) break;
  }
  picked.sort((a, b) => a.index - b.index);
  return picked.map(row => row.sentence).join('').slice(0, budget);
}

const SENSORY = /[风灯雨雪光声味冷热手眼刀剑血汗泪]/u;

function scoreSentence(sentence: string): number {
  let score = 0;
  if (/[“”「」『』"]/u.test(sentence)) score += 3;
  if (SENSORY.test(sentence)) score += 2;
  if (/\d|[一二三四五六七八九十百千两]/u.test(sentence)) score += 1;
  if (/[，、；：]/u.test(sentence)) score += 0.5;
  return score;
}
