import { LiteraryMemory, type MemoryCommitResult, type LiteraryMemorySnapshot } from './memory.js';
import type { NarrativeMemoryEntry } from './types.js';

/**
 * The minimum identity needed to keep saves, branches, retries and players from
 * sharing literary memory. `narrativeVersion` is part of the key so a future
 * schema change cannot silently reuse old prose as if it were current.
 */
export type NarrativeScope = {
  playerId: string;
  worldId: string;
  saveId: string;
  branchId: string;
  narrativeVersion: string;
};

export type NarrativeMemoryStore = {
  load(scope: NarrativeScope): LiteraryMemory;
  save(scope: NarrativeScope, memory: LiteraryMemory): void;
  commit(scope: NarrativeScope, entry: NarrativeMemoryEntry): MemoryCommitResult;
  rollback(scope: NarrativeScope, revision: number): number;
};

export class InMemoryNarrativeMemoryStore implements NarrativeMemoryStore {
  readonly #byScope = new Map<string, LiteraryMemory>();

  load(scope: NarrativeScope): LiteraryMemory {
    const key = scopeKey(scope);
    let memory = this.#byScope.get(key);
    if (!memory) {
      memory = new LiteraryMemory();
      this.#byScope.set(key, memory);
    }
    return memory;
  }

  save(scope: NarrativeScope, memory: LiteraryMemory): void {
    this.#byScope.set(scopeKey(scope), memory);
  }

  commit(scope: NarrativeScope, entry: NarrativeMemoryEntry): MemoryCommitResult {
    return this.load(scope).commit(entry);
  }

  rollback(scope: NarrativeScope, revision: number): number {
    return this.load(scope).rollbackTo(revision);
  }

  snapshot(scope: NarrativeScope): LiteraryMemorySnapshot {
    return this.load(scope).snapshot();
  }

  restore(scope: NarrativeScope, snapshot: LiteraryMemorySnapshot): void {
    this.load(scope).restore(snapshot);
  }

  clear(scope: NarrativeScope): void {
    this.#byScope.delete(scopeKey(scope));
  }

  get scopeCount(): number {
    return this.#byScope.size;
  }
}

export function scopeKey(scope: NarrativeScope): string {
  for (const [field, value] of Object.entries(scope)) {
    if (typeof value !== 'string' || !value.trim()) throw new Error(`L4_SCOPE_INVALID: ${field}`);
  }
  return [scope.playerId, scope.worldId, scope.saveId, scope.branchId, scope.narrativeVersion]
    .map(value => encodeURIComponent(value))
    .join('|');
}
