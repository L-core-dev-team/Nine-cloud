import { PROLOGUE_V1_CONTENT_PACK, PROLOGUE_V1_RULEBOOK_CANDIDATE } from './p1-review-candidate.js';

export const PROLOGUE_V11_RULE_VERSION = 'prologue-v1.1';
export const PROLOGUE_V11_CANON_VERSION = 'prologue-canon-v1.1-candidate';

const clueLabels = new Map([
  ['clue_ferry_stuck', '渡槽淤浅'],
  ['clue_ferry_scrubbed', '船底芦籽'],
  ['clue_wrong_way', '舟具反捆'],
  ['clue_rockslide', '落石堵槽'],
  ['clue_crow_nest', '石缝新草'],
]);

export function prologueV11ClueLabel(clueId: string): string | undefined {
  return clueLabels.get(clueId);
}

export const PROLOGUE_V11_CONTENT_PACK = Object.freeze({
  entries: Object.freeze(PROLOGUE_V1_CONTENT_PACK.entries.map(entry => {
    const name = entry.kind === 'clue' ? prologueV11ClueLabel(entry.id) : undefined;
    return name ? Object.freeze({ ...entry, content: Object.freeze({ ...entry.content, name }) }) : entry;
  })),
});

export const PROLOGUE_V11_RULEBOOK = Object.freeze({
  ...PROLOGUE_V1_RULEBOOK_CANDIDATE,
  ruleVersion: PROLOGUE_V11_RULE_VERSION,
  canonVersion: PROLOGUE_V11_CANON_VERSION,
});
