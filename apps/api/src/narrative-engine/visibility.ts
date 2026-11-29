import type {
  CharacterState,
  KnowledgeEntry,
  NarrativePromptState,
  NarrativeState,
  PromptCharacter,
  PromptKnowledge,
} from './types.js';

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
