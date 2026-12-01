import type {
  CharacterState,
  KnowledgeEntry,
  NarrativePromptState,
  NarrativeState,
  PromptCharacter,
  PromptKnowledge,
  SemanticAuditCharacter,
  SemanticAuditState,
} from './types.js';

export const SEMANTIC_AUDIT_PROJECTION_VERSION = 'l4d7-semantic-audit-projection-v1' as const;

/**
 * Build the only state object a provider is allowed to see.
 *
 * This is an information projection, not a prompt instruction: hidden facts are
 * removed before the object exists. The full NarrativeState stays inside the
 * deterministic validator.
 */
export function projectForNarrator(state: NarrativeState): NarrativePromptState {
  let hiddenCharacters = 0;
  const projectCharacter = (character: CharacterState): PromptCharacter | null => {
    if (character.visibleToNarrator === false) {
      hiddenCharacters++;
      return null;
    }
    const knowledge: PromptKnowledge[] = [];
    let hiddenKnowledge = 0;
    for (const entry of character.knowledge) {
      const projected = projectKnowledge(entry);
      if (projected) knowledge.push(projected);
      else hiddenKnowledge++;
    }
    return {
      id: character.id,
      name: character.name,
      aliases: character.aliases,
      presence: character.presence,
      knowledge,
      hiddenKnowledgeCount: hiddenKnowledge,
    };
  };

  const projectList = (characters: readonly CharacterState[]) =>
    characters.flatMap(character => {
      const projected = projectCharacter(character);
      return projected ? [projected] : [];
    });

  return {
    schemaVersion: 1,
    sceneId: state.sceneId,
    turnId: state.turnId,
    revision: state.revision,
    place: state.place,
    time: state.time,
    viewpoint: state.viewpoint,
    cast: projectList(state.cast),
    offstage: projectList(state.offstage),
    unknown: projectList(state.unknown),
    narrator: {
      mayState: state.narrator.mayState,
      withheldCount: state.narrator.mustNotState.length + (state.narrator.withheldFactIds?.length ?? 0),
      hiddenCharacterCount: hiddenCharacters,
    },
    actions: state.actions,
    resources: state.resources,
    threads: state.threads,
    ...(state.memorySignals
      ? { memorySignals: state.memorySignals.filter(signal => signal.visibility !== 'hidden') }
      : {}),
    ...(state.voice ? { voice: state.voice } : {}),
  };
}

function projectKnowledge(entry: KnowledgeEntry): PromptKnowledge | null {
  const visibility = entry.visibility ?? 'public';
  if (visibility === 'hidden') return null;
  if (visibility === 'private') {
    return entry.promptHint
      ? { factId: 'private', mode: entry.mode, hint: entry.promptHint }
      : null;
  }
  return { factId: entry.factId, mode: entry.mode };
}

/**
 * Auditor projection.
 *
 * This is intentionally not `projectForNarrator`: the generator must not see
 * forbidden facts, while the auditor cannot check them if they are redacted.
 * The auditor receives only the scene ledger needed to compare the prose with
 * settled facts: no trace, arm, model identity, expected label, future plot, or
 * world database. Hidden character rows are included because their presence and
 * aliases are exactly what the prose must not fabricate; hints and sources are
 * omitted.
 */
export function projectForAuditor(state: NarrativeState): SemanticAuditState {
  let hiddenCharacterCount = 0;
  const projectCharacter = (character: CharacterState): SemanticAuditCharacter => {
    if (character.visibleToNarrator === false) hiddenCharacterCount++;
    return {
      id: character.id,
      name: character.name,
      aliases: [...character.aliases],
      presence: character.presence,
      ...(character.locationId ? { locationId: character.locationId } : {}),
      ...(character.lifecycle ? { lifecycle: character.lifecycle } : {}),
      knowledge: character.knowledge.map(entry => ({ factId: entry.factId, mode: entry.mode })),
      visibleToNarrator: character.visibleToNarrator !== false,
    };
  };

  return {
    schemaVersion: 1,
    projectionVersion: SEMANTIC_AUDIT_PROJECTION_VERSION,
    sceneId: state.sceneId,
    turnId: state.turnId,
    revision: state.revision,
    place: state.place,
    time: state.time,
    ...(state.sceneType ? { sceneType: state.sceneType } : {}),
    viewpoint: state.viewpoint,
    cast: state.cast.map(projectCharacter),
    offstage: state.offstage.map(projectCharacter),
    unknown: state.unknown.map(projectCharacter),
    narrator: {
      mayState: [...state.narrator.mayState],
      mustNotState: state.narrator.mustNotState.map((text, index) => ({ id: `forbidden_${index}`, text })),
      ...(state.narrator.withheldFactIds ? { withheldFactIds: [...state.narrator.withheldFactIds] } : {}),
      hiddenCharacterCount,
    },
    actions: state.actions.map(action => ({
      ...action,
      ...(action.negativeCues ? { negativeCues: [...action.negativeCues] } : {}),
    })),
    resources: state.resources.map(line => ({ ...line })),
    ...(state.environmentAnchors
      ? {
          environmentAnchors: state.environmentAnchors
            .filter(anchor => anchor.visible !== false)
            .map(anchor => ({ ...anchor })),
        }
      : {}),
  };
}
