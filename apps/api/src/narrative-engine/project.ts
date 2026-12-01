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
 *
 * R1 `presentNpcs` is the only source that can make a character `present`.
 * `presenceAuthority: 'complete'` makes an empty list authoritative (everyone
 * else offstage); without it, an empty/partial list leaves missing characters
 * `unknown`, never `offstage` and never a license for a side ledger to promote.
 */
export function projectNarrativeState(world: WorldViewLike, scene: SceneInput, ledger?: NarrativeStateSource): NarrativeState {
  if (!Number.isSafeInteger(world.revision) || world.revision < 0) fail('world revision');
  if (world.presenceAuthority !== undefined
    && world.presenceAuthority !== 'complete'
    && world.presenceAuthority !== 'unavailable') {
    fail(`unknown presenceAuthority ${String(world.presenceAuthority)}`);
  }
  if (world.presenceAuthority === 'complete' && !world.presentNpcs) {
    fail('presenceAuthority=complete requires presentNpcs');
  }
  if (world.presentNpcs !== undefined && !Array.isArray(world.presentNpcs)) fail('presentNpcs must be an array');

  uniqueIds(scene.characters, 'character');
  uniqueIds(scene.resources ?? [], 'resource');
  uniqueIds(scene.threads ?? [], 'thread');

  const complete = world.presenceAuthority === 'complete';
  const worldPresent = new Set((world.presentNpcs ?? []).map(npc => npc.id));
  const cast: CharacterState[] = [];
  const offstage: CharacterState[] = [];
  const unknown: CharacterState[] = [];
  const seeded = new Set<string>();

  for (const seed of scene.characters) {
    seeded.add(seed.id);
    const presence = resolvePresence(seed, worldPresent, complete, scene.presence, ledger);
    const state: CharacterState = {
      id: seed.id,
      name: seed.name,
      aliases: [...new Set(seed.aliases ?? [])],
      presence,
      ...(seed.locationId ? { locationId: seed.locationId } : {}),
      ...(seed.lifecycle ? { lifecycle: seed.lifecycle } : {}),
      knowledge: mergeKnowledge(seed, ledger),
      ...(seed.visibleToNarrator === false ? { visibleToNarrator: false } : {}),
    };
    if (presence === 'present') cast.push(state);
    else if (presence === 'offstage') offstage.push(state);
    else unknown.push(state);
  }

  // R1 may know a present NPC that the scene seed list omitted. Do not silently
  // drop them: an R1-present character must be writable and speakable.
  const seenPresent = new Set<string>();
  for (const npc of world.presentNpcs ?? []) {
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
    ? scene.actions.map(action => ({
        ...action,
        ...(action.negativeCues ? { negativeCues: [...action.negativeCues] } : {}),
      }))
    : [{
        intentId: scene.intent.id,
        actor: 'player' as const,
        mode: scene.intent.mode,
        status: scene.intent.status,
        summary: scene.intent.text,
        ...(scene.intent.direction ? { direction: scene.intent.direction } : {}),
        required: scene.intent.required ?? (scene.intent.mode === 'do' || scene.intent.mode === 'attempt' || scene.intent.mode === 'refrain'),
        ...(scene.intent.negativeCues ? { negativeCues: [...scene.intent.negativeCues] } : {}),
      }];

  if (!actions.some(action => action.actor === 'player' && action.intentId === scene.intent.id)) {
    fail('player intent is not represented in actions');
  }

  const resources = (scene.resources ?? []).map(line => {
    if (!Number.isFinite(line.before) || !Number.isFinite(line.delta) || !Number.isFinite(line.after)) fail(`resource ${line.id} is not finite`);
    if (line.before + line.delta !== line.after) fail(`resource ${line.id} does not balance`);
    return { ...line };
  });

  const mayState = uniqueStrings(scene.narratorMayState ?? world.knownFacts?.map(fact => fact.label) ?? []);
  const mustNotState = uniqueStrings(scene.narratorMustNotState ?? []);
  const withheldFactIds = uniqueStrings(scene.withheldFactIds ?? []);
  if (overlaps(mayState, mustNotState)) {
    fail('narratorMayState and narratorMustNotState overlap');
  }

  return {
    schemaVersion: 1,
    sceneId: scene.sceneId,
    turnId: scene.turnId,
    revision: world.revision,
    place: { ...world.place },
    time: { label: scene.timeLabel },
    ...(scene.sceneType ? { sceneType: scene.sceneType } : {}),
    viewpoint: scene.viewpoint ?? 'second',
    cast,
    offstage,
    unknown,
    narrator: { mayState, mustNotState, withheldFactIds },
    actions,
    resources,
    threads: (scene.threads ?? []).map(thread => ({ ...thread })),
    ...(scene.memorySignals ? { memorySignals: scene.memorySignals.map(signal => ({ ...signal })) } : {}),
    ...(scene.environmentAnchors ? { environmentAnchors: scene.environmentAnchors.map(anchor => ({ ...anchor })) } : {}),
    ...(scene.pendingEvents ? { pendingEvents: scene.pendingEvents.map(event => ({
      ...event,
      ...(event.participantIds ? { participantIds: [...event.participantIds] } : {}),
    })) } : {}),
    ...(typeof world.gameMinute === 'number' ? { worldMinute: world.gameMinute } : {}),
    ...(scene.recentBeats ? { recentBeats: [...scene.recentBeats] } : {}),
    ...(scene.voice ? { voice: { ...scene.voice } } : {}),
  };
}

function resolvePresence(
  seed: CharacterSeed,
  worldPresent: ReadonlySet<string>,
  complete: boolean,
  overrides: SceneInput['presence'],
  ledger?: NarrativeStateSource,
): Presence {
  // Positive presence can only come from R1. A side ledger or scene override
  // may refine negative/unknown presence, never invent an attending character.
  if (worldPresent.has(seed.id)) return 'present';

  const explicit = overrides?.[seed.id];
  if (explicit === 'present') {
    fail(`scene marks ${seed.id} present but R1 presentNpcs does not`);
  }
  const recorded = ledger?.presenceFor(seed.id);
  if (recorded === 'present') {
    fail(`ledger marks ${seed.id} present but R1 presentNpcs does not`);
  }

  if (explicit === 'offstage' || explicit === 'unknown') return explicit;
  if (recorded === 'offstage' || recorded === 'unknown') return recorded;
  return complete ? 'offstage' : 'unknown';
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

function overlaps(allowed: readonly string[], forbidden: readonly string[]): boolean {
  return allowed.some(a => a.trim().length >= 2 && forbidden.some(b => b.trim().length >= 2
    && (a.includes(b) || b.includes(a))));
}

function uniqueStrings(values: readonly string[]): string[] {
  return [...new Set(values)];
}
