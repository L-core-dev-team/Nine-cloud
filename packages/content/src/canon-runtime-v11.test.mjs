import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createCanonV11Candidate } from '../../../scripts/build-canon-runtime-v11.mjs';

const previous = read('canon-runtime.json');
const candidate = read('canon-runtime-v1.1-candidate.json');
const edited = new Set(['faction_yuqing_ge', 'faction_yantian_zong', 'faction_daguangming_si', 'faction_jingang_buhai_gu']);

function read(name) {
  return JSON.parse(readFileSync(new URL(name, import.meta.url), 'utf8'));
}

describe('Canon 1.1 compatibility candidate', () => {
  it('preserves the reviewed source and limits text corrections to the four recorded entries', () => {
    const original = structuredClone(previous);
    expect(createCanonV11Candidate(previous)).toEqual(candidate);
    expect(previous).toEqual(original);
    expect(previous).toMatchObject({ activeVersion: '1.0', receiptsComplete: true });
    expect(candidate).toMatchObject({ activeVersion: '1.1-candidate', receiptsComplete: false });
    for (const [index, entry] of candidate.entries.entries()) {
      const base = previous.entries[index];
      expect(entry.id).toBe(base.id);
      if (edited.has(entry.id)) {
        expect(entry.content).not.toBe(base.content);
        expect(entry.sections[0].content).not.toBe(base.sections[0].content);
      } else {
        expect({ ...entry, canonVersion: previous.activeVersion }).toEqual(base);
      }
    }
  });

  it('rejects editorial annotations that appear in an unrelated title or section', () => {
    const badTitle = structuredClone(previous);
    badTitle.entries[0].title += ' 【待归属】';
    expect(() => createCanonV11Candidate(badTitle)).toThrow('CANON_V11_EDITOR_MARKER');

    const altered = structuredClone(previous);
    altered.entries[0].sections ??= [];
    altered.entries[0].sections.push({ title: '待核', content: '【待归属】' });
    expect(() => createCanonV11Candidate(altered)).toThrow('CANON_V11_EDITOR_MARKER');
  });
});
