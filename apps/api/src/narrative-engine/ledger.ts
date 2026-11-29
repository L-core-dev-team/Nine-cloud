import type { EpistemicMode, KnowledgeEntry, NarrativeStateSource, Presence } from './types.js';

/**
 * Last-write-wins presentation ledger. It is not authoritative world state: it
 * records what the story layer has been told, with explicit negative knowledge.
 * A missing record means `unknown`, never `does_not_know`. Rewriting a record
 * replaces the previous mode; this is intentional for scene-local updates, not
 * an audit log.
 */
export class NarrativeLedger implements NarrativeStateSource {
  readonly #knowledge = new Map<string, Map<string, KnowledgeEntry>>();
  readonly #presence = new Map<string, Presence>();

  know(npcId: string, factId: string, mode: EpistemicMode, source?: string): this {
    if (!npcId.trim() || !factId.trim()) throw new Error('L4_LEDGER_INVALID: empty id');
    let facts = this.#knowledge.get(npcId);
    if (!facts) {
      facts = new Map();
      this.#knowledge.set(npcId, facts);
    }
    facts.set(factId, source === undefined ? { factId, mode } : { factId, mode, source });
    return this;
  }

  setPresence(npcId: string, presence: Presence): this {
    if (!npcId.trim()) throw new Error('L4_LEDGER_INVALID: empty npc id');
    this.#presence.set(npcId, presence);
    return this;
  }

  knowledgeFor(npcId: string): readonly KnowledgeEntry[] {
    return [...(this.#knowledge.get(npcId)?.values() ?? [])];
  }

  presenceFor(npcId: string): Presence | undefined {
    return this.#presence.get(npcId);
  }
}
