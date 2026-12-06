import { describe, expect, it } from 'vitest';
import { readExperience, createExperienceCursor } from './experience-client';
import r1 from '../../../tests/fixtures/transcendence-r06/experience-r01-aground.json';
import r4 from '../../../tests/fixtures/transcendence-r06/experience-r04-blocked.json';
import r7 from '../../../tests/fixtures/transcendence-r06/experience-r07-clear.json';
import r10 from '../../../tests/fixtures/transcendence-r06/experience-r10-clear-talk.json';

// Unmodified packets from the actual three-repository browser/HTTP/PG journey.
// Mutations below are adversarial wire inputs, not observed backend responses.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const wire = (value: unknown = r1): any => structuredClone(value);
const read = (value: unknown) => readExperience(value, r1.identity.saveId);

describe('R06 consumer against actual committed public packets', () => {
  it('admits the precise R06 rule/provider identity for blocked, cleared and both historical witnesses', () => {
    for (const packet of [r1, r4, r7, r10]) expect(read(packet).revision).toBe(packet.revision);
    expect(read(r1).integrations!.visual.eligible).toBe(false);
    expect(read(r4).integrations!.visual.layers).toHaveLength(1);
    expect(read(r7).integrations!.visual.layers).toHaveLength(0);
    expect(read(r10).integrations!.genesis.memories.map(row => row.title))
      .toEqual(expect.arrayContaining(['渡口交谈 · 当时仍搁浅', '渡口交谈 · 当时已脱浅']));
  });

  it('does not let contradictory or late prose change the receipt-derived historical witness', () => {
    const old = read(r1), changed = wire();
    changed.story.items[0].text = '有人后来写道船早已通行；这不是授权事实。';
    changed.story.items[0].source = 'model'; // Wire mutation, no model call.
    const parsed = read(changed);
    expect(parsed.integrations!.genesis.memories).toEqual(old.integrations!.genesis.memories);
    expect(parsed.view).toEqual(old.view);
    const missing = wire(); missing.story.items[0].text = null; missing.story.items[0].source = null;
    expect(read(missing).integrations!.genesis.memories).toEqual(old.integrations!.genesis.memories);
    const cursor = createExperienceCursor();
    expect(cursor.accept(cursor.begin(), read(missing))).toBe(true);
    expect(cursor.accept(cursor.begin(), parsed)).toBe(true);
    expect(cursor.accept(cursor.begin(), read(r10))).toBe(true);
    expect(cursor.accept(cursor.begin(), parsed)).toBe(false);
  });

  it('rejects provider-version mixing and forged historical labels, sources or preview prose', () => {
    for (const mutate of [
      (value: ReturnType<typeof wire>) => { value.integrations.visual.providerVersion = 'yingjie-public-visual-r05-v1'; },
      (value: ReturnType<typeof wire>) => { value.integrations.genesis.memories[0].title = '渡口现在畅通'; },
      (value: ReturnType<typeof wire>) => { value.integrations.genesis.memories[0].textSource = 'model'; },
      (value: ReturnType<typeof wire>) => { value.integrations.genesis.memories[0].textPreview = '船从来没有搁浅过'; },
    ]) { const value = wire(); mutate(value); expect(() => read(value)).toThrow(); }
  });

  it('rejects fabricated witness clocks, revisions, coercible values and unknown fields in the historical claim', () => {
    for (const mutate of [
      (witness: ReturnType<typeof wire>) => { witness.observedAtMinute++; },
      (witness: ReturnType<typeof wire>) => { witness.atRevision++; },
      (witness: ReturnType<typeof wire>) => { witness.ferryState = ['aground']; },
      (witness: ReturnType<typeof wire>) => { witness.secretGuess = 'unknown'; },
    ]) {
      const value = wire(); mutate(value.story.items[0].receipt.decision.events[0].payload.ferryWitness);
      expect(() => read(value)).toThrow();
    }
  });
});
