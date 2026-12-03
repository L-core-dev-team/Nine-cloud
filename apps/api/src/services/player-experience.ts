import { PlayerExperienceSchema, type PlayerActionSuggestion, type PlayerExperience, type SaveEnvelope, type TurnReceipt } from '@jiuxiao/contracts';
import { PROLOGUE_V1_CONTENT_PACK } from '@jiuxiao/content/p1-review-candidate';
import { sceneSpec } from '@jiuxiao/scene';
import { playerReceipt, playerSave, playerScene, worldView } from './player-world-view.js';
import type { GameReadSnapshot } from './game-read-snapshot.js';

export type ExperienceIntegrations = { genesis?: unknown; visual?: unknown };
export type DecorateExperience = (experience: PlayerExperience) => ExperienceIntegrations;

/** Existing /view representation, derived only from an already authorized save. */
export function publicGameView(save: SaveEnvelope, latestReceipt?: TurnReceipt | null) {
  const view = worldView(save, latestReceipt);
  const known = new Set(view.knownFacts.map(fact => fact.id));
  const factExcerpts = Object.fromEntries(PROLOGUE_V1_CONTENT_PACK.entries.flatMap(entry =>
    entry.kind === 'clue' && known.has(entry.id) ? [[entry.id, entry.content.text]] : []));
  return { ...view, factExcerpts, sceneSpec: view.gameMinute === null ? null :
    sceneSpec({ ...view, gameMinute: view.gameMinute }, save.saveId) };
}

/** Run only after the short read transaction has released its connection. */
export function playerExperience(snapshot: GameReadSnapshot, actions: readonly PlayerActionSuggestion[], opening: readonly string[]): PlayerExperience {
  if (!snapshot.story) throw Error('EXPERIENCE_STORY_REQUIRED');
  const view = publicGameView(snapshot.save, snapshot.latestReceipt);
  const core = {
    schemaVersion: 1,
    identity: { saveId: view.saveId, branchId: view.branchId, ruleVersion: view.ruleVersion,
      canonVersion: view.canonVersion, canonArtifactHash: view.canonArtifactHash },
    revision: snapshot.save.revision,
    game: { save: playerSave(snapshot.save), ...(snapshot.characterProfile ? { characterProfile: snapshot.characterProfile } : {}),
      latestReceipt: snapshot.latestReceipt ? playerReceipt(snapshot.latestReceipt) : null,
      opening: [...opening], scene: playerScene(snapshot.save.state) },
    view,
    story: { ...snapshot.story, items: snapshot.story.items.map(item => ({ ...item, receipt: playerReceipt(item.receipt) })) },
    actions,
  };
  // The old /story page budget cannot simply be added to a save/view response.
  // Keep complete newest entries and an advancing cursor within the core budget.
  let bytes = Buffer.byteLength(JSON.stringify({ ...core, story: { items: [], nextBefore: null } }), 'utf8') + 64;
  if (bytes > 900_000) throw Error('EXPERIENCE_ENTRY_TOO_LARGE');
  const descending: typeof core.story.items = [];
  for (const item of [...core.story.items].reverse()) {
    const cost = Buffer.byteLength(JSON.stringify(item), 'utf8') + 1;
    if (bytes + cost > 900_000) {
      if (!descending.length) throw Error('EXPERIENCE_ENTRY_TOO_LARGE');
      break;
    }
    descending.push(item); bytes += cost;
  }
  const more = descending.length < core.story.items.length || core.story.nextBefore !== null;
  const items = descending.reverse();
  return PlayerExperienceSchema.parse({ ...core,
    story: { items, nextBefore: more ? items[0]!.receipt.resultingRevision - 1 : null } });
}
