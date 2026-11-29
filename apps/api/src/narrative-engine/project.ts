import type {
  CharacterSeed,
  CharacterState,
  KnowledgeEntry,
  NarrativeState,
  NarrativeStateSource,
  Presence,
  SceneInput,
  WorldViewLike,
} from './types.js';

function fail(message: string): never {
  throw new Error(`L4_STATE_INVALID: ${message}`);
}

function uniqueIds<T extends { id: string }>(rows: readonly T[], what: string): Set<string> {
  const ids = new Set<string>();
  for (const row of rows) {
    if (!row.id || !row.id.trim()) fail(`${what} id is empty`);
    if (ids.has(row.id)) fail(`duplicate ${what} id ${row.id}`);
    ids.add(row.id);
  }
  return ids;
}

/**
 * Deterministic projection. Same world + scene always produce the same state.
 * The projection is deliberately small: no prose, no model output, no database.
 */
export function projectNarrativeState(world: WorldViewLike, scene: SceneInput, ledger?: NarrativeStateSource): NarrativeState {
  if (!Number.isSafeInteger(world.revision) || world.revision < 0) fail('world revision');
  uniqueIds(scene.characters, 'character');
  uniqueIds(scene.resources ?? [], 'resource');
  uniqueIds(scene.threads ?? [], 'thread');

  const worldPresent = new Set(world.presentNpcs.map(npc => npc.id));
  const cast: CharacterState[] = [];
  const offstage: CharacterState[] = [];
  const seeded = new Set<string>();

  for (const seed of scene.characters) {
    seeded.add(seed.id);
    const presence = resolvePresence(seed, worldPresent, scene.presence, ledger);
    const state: CharacterState = {
      id: seed.id,
      name: seed.name,
      aliases: [...new Set(seed.aliases ?? [])],
      presence,
      ...(seed.locationId ? { locationId: seed.locationId } : {}),
      knowledge: mergeKnowledge(seed, ledger),
    };
    if (presence === 'present') cast.push(state);
    else offstage.push(state);
  }

  // R1 may know a present NPC that the scene seed list omitted. Do not silently
  // drop them: an R1-present character must be writable and speakable.
  const seenPresent = new Set<string>();
  for (const npc of world.presentNpcs) {
    if (seeded.has(npc.id) || seenPresent.has(npc.id)) continue;
    seenPresent.add(npc.id);
    cast.push({
      id: npc.id,
      name: npc.label,
      aliases: [],
      presence: 'present',
      knowledge: [],
    });
  }

  const actions = scene.actions?.length
    ? scene.actions.map(action => ({ ...action }))
    : [{
        intentId: scene.intent.id,
        actor: 'player' as const,
        mode: scene.intent.mode,
        status: scene.intent.status,
        summary: scene.intent.text,
        required: scene.intent.required ?? (scene.intent.mode === 'do' || scene.intent.mode === 'attempt' || scene.intent.mode === 'refrain'),
      }];

  if (!actions.some(action => action.actor === 'player' && action.intentId === scene.intent.id)) {
    fail('player intent is not represented in actions');
  }

  const resources = (scene.resources ?? []).map(line => {
    if (!Number.isFinite(line.before) || !Number.isFinite(line.delta) || !Number.isFinite(line.after)) fail(`resource ${line.id} is not finite`);
    if (line.before + line.delta !== line.after) fail(`resource ${line.id} does not balance`);
    return { ...line };
  });

  const mayState = [...new Set(scene.narratorMayState ?? world.knownFacts?.map(fact => fact.label) ?? [])];
  const mustNotState = [...new Set(scene.narratorMustNotState ?? [])];

  return {
    schemaVersion: 1,
    sceneId: scene.sceneId,
    turnId: scene.turnId,
    revision: world.revision,
    place: { ...world.place },
    time: { label: scene.timeLabel },
    viewpoint: scene.viewpoint ?? 'second',
    cast,
    offstage,
    narrator: { mayState, mustNotState },
    actions,
    resources,
    threads: (scene.threads ?? []).map(thread => ({ ...thread })),
    ...(scene.voice ? { voice: { ...scene.voice } } : {}),
  };
}

function resolvePresence(
  seed: CharacterSeed,
  worldPresent: ReadonlySet<string>,
  overrides: SceneInput['presence'],
  ledger?: NarrativeStateSource,
): Presence {
  // R1 presentNpcs is the authority for who is physically in the scene.
  if (worldPresent.has(seed.id)) return 'present';
  const explicit = overrides?.[seed.id];
  if (explicit === 'present') {
    if (worldPresent.size > 0) fail(`scene marks ${seed.id} present but R1 presentNpcs does not`);
    return 'present';
  }
  if (explicit) return explicit;
  const recorded = ledger?.presenceFor(seed.id);
  if (recorded && recorded !== 'present') return recorded;
  // A ledger may fill a missing cast list, but it cannot promote someone into
  // an R1 scene that already says who is present.
  if (recorded === 'present') return worldPresent.size > 0 ? 'offstage' : 'present';
  // If the world did not provide a cast list at all, do not invent negative presence.
  return worldPresent.size > 0 ? 'offstage' : 'unknown';
}

function mergeKnowledge(seed: CharacterSeed, ledger?: NarrativeStateSource): KnowledgeEntry[] {
  const byFact = new Map<string, KnowledgeEntry>();
  for (const entry of seed.knowledge ?? []) {
    if (!entry.factId.trim()) fail(`character ${seed.id} has an empty fact id`);
    byFact.set(entry.factId, entry);
  }
  for (const entry of ledger?.knowledgeFor(seed.id) ?? []) byFact.set(entry.factId, entry);
  return [...byFact.values()];
}
