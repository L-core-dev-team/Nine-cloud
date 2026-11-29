import type { MemorySignal, NarrativeMemoryEntry, ThreadState } from './types.js';

export type MemoryEntry = NarrativeMemoryEntry;

export type MemoryContext = {
  recent: readonly { sceneId: string; prose: string }[];
  olderDigest: readonly string[];
  voiceSamples: readonly string[];
  facts: readonly string[];
  openThreads: readonly ThreadState[];
  /** Long-lived signals; open promises/debts/foreshadows survive the recent window. */
  signals: readonly MemorySignal[];
};

export type MemoryCommitResult = {
  status: 'committed' | 'duplicate' | 'conflict';
  entry: NarrativeMemoryEntry;
};

export type LiteraryMemorySnapshot = {
  version: 1;
  entries: readonly NarrativeMemoryEntry[];
  signals: readonly MemorySignal[];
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
    const before = this.#entries.length + this.#signals.length;
    this.#entries = this.#entries.filter(entry => entry.revision <= revision);
    this.#signals = this.#signals.filter(signal => (signal.revision ?? 0) <= revision);
    return before - (this.#entries.length + this.#signals.length);
  }

  context(openThreads: readonly ThreadState[] = []): MemoryContext {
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
    return {
      recent: recent.map(entry => ({ sceneId: entry.sceneId, prose: entry.prose })),
      olderDigest: digest,
      voiceSamples,
      facts,
      openThreads: openThreads.filter(thread => thread.status === 'open'),
      signals: [...this.#signals].sort(compareSignals),
    };
  }

  get size(): number {
    return this.#entries.length;
  }

  get signalCount(): number {
    return this.#signals.length;
  }

  snapshot(): LiteraryMemorySnapshot {
    return {
      version: 1,
      entries: this.#entries.map(copyEntry),
      signals: this.#signals.map(signal => ({ ...signal })),
    };
  }

  restore(snapshot: LiteraryMemorySnapshot): this {
    if (snapshot.version !== 1 || !Array.isArray(snapshot.entries) || !Array.isArray(snapshot.signals)) {
      throw new Error('L4_MEMORY_INVALID: snapshot');
    }
    this.#entries = snapshot.entries.map(copyEntry);
    this.#signals = snapshot.signals.map(signal => ({ ...signal }));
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
      if (index >= 0) this.#signals[index] = signal;
      else this.#signals.push(signal);
    }
    if (this.#signals.length > this.#maxSignals) {
      const open = this.#signals.filter(signal => signal.status === 'open');
      const closed = this.#signals.filter(signal => signal.status !== 'open').sort(compareSignals);
      const keep = new Set([...open, ...closed.slice(-Math.max(0, this.#maxSignals - open.length))]);
      this.#signals = this.#signals.filter(signal => keep.has(signal));
    }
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
