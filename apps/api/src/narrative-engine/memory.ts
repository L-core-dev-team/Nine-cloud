import type { ThreadState } from './types.js';

export type MemoryEntry = {
  sceneId: string;
  prose: string;
  factLabels: readonly string[];
  threadIds: readonly string[];
  styleNotes?: readonly string[];
  revision: number;
};

export type MemoryContext = {
  recent: readonly { sceneId: string; prose: string }[];
  olderDigest: readonly string[];
  voiceSamples: readonly string[];
  facts: readonly string[];
  openThreads: readonly ThreadState[];
};

export type LiteraryMemoryOptions = {
  recentScenes?: number;
  digestChars?: number;
  maxEntries?: number;
};

/**
 * Deterministic literary memory.
 *
 * - recent N scenes are returned verbatim;
 * - older scenes are compressed to a few representative sentences;
 * - facts and threads are copied as labels, never as new prose facts.
 *
 * This is a heuristic compactor, not a model summarizer. It is deliberately
 * replaceable: an LLM compactor can implement the same `MemoryContext` shape.
 */
export class LiteraryMemory {
  readonly #entries: MemoryEntry[] = [];
  readonly #recentScenes: number;
  readonly #digestChars: number;
  readonly #maxEntries: number;

  constructor(options: LiteraryMemoryOptions = {}) {
    this.#recentScenes = options.recentScenes ?? 3;
    this.#digestChars = options.digestChars ?? 900;
    this.#maxEntries = options.maxEntries ?? 64;
  }

  add(entry: MemoryEntry): this {
    if (!entry.sceneId.trim() || !entry.prose.trim()) throw new Error('L4_MEMORY_INVALID');
    const existing = this.#entries.findIndex(row => row.sceneId === entry.sceneId);
    if (existing >= 0) this.#entries[existing] = { ...entry };
    else this.#entries.push({ ...entry });
    if (this.#entries.length > this.#maxEntries) this.#entries.splice(0, this.#entries.length - this.#maxEntries);
    return this;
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
    const voiceSamples = [...new Set(older.flatMap(entry => entry.styleNotes ?? []))].slice(-4);
    const facts = [...new Set(older.flatMap(entry => entry.factLabels))].slice(-16);
    return {
      recent: recent.map(entry => ({ sceneId: entry.sceneId, prose: entry.prose })),
      olderDigest: digest,
      voiceSamples,
      facts,
      openThreads: openThreads.filter(thread => thread.status === 'open'),
    };
  }

  get size(): number {
    return this.#entries.length;
  }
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
