import { describe, expect, it } from 'vitest';
import { PlayerExperienceSchema } from '@jiuxiao/contracts';
import { createExperienceCursor, readExperience } from './experience-client';
import r0 from './test-fixtures/experience-r05/fixture-r0-experience.json';
import r1 from './test-fixtures/experience-r05/fixture-r1-unobserved-experience.json';
import r2 from './test-fixtures/experience-r05/fixture-r2-blocked-experience.json';
import r4 from './test-fixtures/experience-r05/fixture-r4-cleared-experience.json';

// The source packets are actual public HTTP captures, not partial schema mocks.
// Deliberately invalid wire mutations need to bypass the trusted TypeScript
// shapes; only the real parser may promote these objects back to Experience.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const wire = (value: unknown = r2): any => structuredClone(value);
const saveId = r0.identity.saveId;
const read = (value: unknown) => readExperience(value, saveId);

describe('R05 experience client at actual cross-repository public packets', () => {
  it('reads all four captured packets, including null prose and the real four-field solar source', () => {
    for (const raw of [r0, r1, r2, r4]) {
      const { integrations: _integrations, ...core } = raw;
      expect(PlayerExperienceSchema.safeParse(core).success).toBe(true);
      const parsed = read(raw);
      expect(parsed.revision).toBe(raw.revision);
      expect(parsed.integrations?.visual.eligible).toBe(raw.integrations.visual.eligible);
    }
    expect(read(r2).integrations?.genesis.memories.some(memory => memory.textPreview === null)).toBe(true);
    expect(Object.keys(r2.view.sceneSpec.light.sun)).toHaveLength(4);
    expect(Object.keys(r2.integrations.visual.frame.sun)).toHaveLength(2);
    expect(read(r2).integrations?.visual.layers).toHaveLength(1);
    expect(read(r4).integrations?.visual.layers).toHaveLength(0);
  });

  it('keeps actual public typed action payloads available instead of reducing them to text parsing', () => {
    const parsed = read(r0);
    const typed = r0.actions.find(action => 'intent' in action);
    expect(typed).toBeDefined();
    expect(parsed.integrations!.genesis.opportunities.find(item => item.actionId === typed!.id))
      .toMatchObject({ text: typed!.text, intent: (typed as { intent: unknown }).intent });
  });

  it('an R0 response arriving after R1 cannot rewind the same ownership epoch', () => {
    const cursor = createExperienceCursor(), olderTicket = cursor.begin(), newerTicket = cursor.begin();
    expect(cursor.accept(newerTicket, read(r1))).toBe(true);
    expect(cursor.accept(olderTicket, read(r0))).toBe(false);
    expect(cursor.accept(cursor.begin(), read(r2))).toBe(true);
  });

  it('a confirmed newer receipt raises the admission floor before the matching experience has arrived', () => {
    const cursor = createExperienceCursor();
    expect(cursor.accept(cursor.begin(), read(r0))).toBe(true);
    const inFlightOldRead = cursor.begin();
    cursor.confirmRevision(2); // Real confirmed R2 receipt; a full R2 view is still in flight.
    expect(cursor.accept(inFlightOldRead, read(r1))).toBe(false);
    cursor.confirmRevision(1); // An older recovery receipt cannot lower that known boundary.
    expect(cursor.accept(cursor.begin(), read(r1))).toBe(false);
    expect(cursor.accept(cursor.begin(), read(r2))).toBe(true);
    cursor.invalidate();
    expect(cursor.accept(inFlightOldRead, read(r2))).toBe(false);
    expect(cursor.accept(cursor.begin(), read(r0))).toBe(true);
  });

  it('equal revisions admit late original prose without replacing the captured world or stable memory identity', () => {
    const cursor = createExperienceCursor(), olderTicket = cursor.begin(), newerTicket = cursor.begin();
    const before = read(r2), late = wire(r2);
    const story = late.story.items.at(-1), memory = late.integrations.genesis.memories.find(
      (item: { turnId: string }) => item.turnId === story.receipt.idempotencyKey);
    story.text = '迟到落笔，记下的仍是同一回合的落石。'; story.source = 'deterministic';
    memory.textPreview = story.text; memory.textTruncated = false; memory.textSource = 'deterministic';
    expect(cursor.accept(newerTicket, before)).toBe(true);
    const after = read(late);
    expect(cursor.accept(olderTicket, after)).toBe(true);
    expect(after.view).toEqual(before.view);
    expect(after.integrations!.visual.token).toBe(before.integrations!.visual.token);
    expect(after.integrations!.genesis.memories.map(item => item.id)).toEqual(before.integrations!.genesis.memories.map(item => item.id));
  });

  it('explicit ownership invalidation retires every outstanding ticket, including a late valid 200 after a 401', async () => {
    const cursor = createExperienceCursor();
    const old = cursor.begin();
    let release!: (value: unknown) => void;
    const delayed200 = new Promise<unknown>(resolve => { release = resolve; });
    const admitted = delayed200.then(value => cursor.accept(old, read(value)));
    cursor.invalidate(); // The real UI calls this on auth failure/change; no HTTP resolver is mocked here.
    release(r2);
    expect(await admitted).toBe(false);
    expect(cursor.accept(cursor.begin(), read(r0))).toBe(true);
  });

  it('an unexpected identity change is rejected until its owner explicitly starts a new epoch', () => {
    const cursor = createExperienceCursor(), original = read(r1);
    expect(cursor.accept(cursor.begin(), original)).toBe(true);
    const other = structuredClone(original);
    other.identity = { ...other.identity, saveId: 'game-' + 'b'.repeat(64) };
    expect(() => cursor.accept(cursor.begin(), other)).toThrow('EXPERIENCE_SCOPE_CHANGED');
    expect(cursor.accept(cursor.begin(), read(r2))).toBe(true);
    cursor.invalidate();
    expect(cursor.accept(cursor.begin(), other)).toBe(true);
  });

  it('rejects mixed outer/core/provider identities, rule revisions, scene identity and unknown core fields', () => {
    expect(() => readExperience(r2, 'game-' + 'f'.repeat(64))).toThrow();
    for (const key of ['saveId', 'branchId', 'ruleVersion', 'canonVersion', 'canonArtifactHash']) {
      for (const location of ['core', 'view', 'stand', 'genesis', 'visual']) {
        const bad = wire();
        const row = location === 'core' ? bad.identity : location === 'view' ? bad.view :
          location === 'stand' ? bad.view.sceneSpec.stand : bad.integrations[location].identity;
        row[key] = 'incompatible';
        expect(() => read(bad), key + '/' + location).toThrow();
      }
    }
    const late = wire(); late.integrations.genesis.sourceRevision--;
    expect(() => read(late)).toThrow();
    const secret = wire(); secret.authoritySave = { private: 'not a public field' };
    expect(() => read(secret)).toThrow();
  });

  it('rejects unknown actions, changed command text and changed public typed payloads', () => {
    const unknown = wire(r0); unknown.integrations.genesis.opportunities[0].actionId = 'not-in-host-actions';
    expect(() => read(unknown)).toThrow();
    const altered = wire(r0); altered.integrations.genesis.opportunities[0].text = 'not the authorized proposal';
    expect(() => read(altered)).toThrow();
    const typed = wire(r0), opportunity = typed.integrations.genesis.opportunities.find((item: { intent?: unknown }) => item.intent);
    expect(opportunity).toBeDefined();
    opportunity.intent.payload.quantity = 999;
    expect(() => read(typed)).toThrow();
  });

  it('rejects a forged memory preview or source instead of letting presentation invent history', () => {
    const changed = wire(); changed.integrations.genesis.memories[0].textPreview = '凭空获得了一件新物品。';
    expect(() => read(changed)).toThrow();
    const source = wire(); source.integrations.genesis.memories[0].source.identity.saveId = 'game-' + 'b'.repeat(64);
    expect(() => read(source)).toThrow();
    const event = wire(); event.integrations.genesis.memories[0].source.events[0].eventId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
    expect(() => read(event)).toThrow();
  });

  it('rejects picture frame, plate, revision and scene mismatches', () => {
    const cases = [
      (bad: ReturnType<typeof wire>) => { bad.integrations.visual.frame.gameMinute++; },
      (bad: ReturnType<typeof wire>) => { bad.integrations.visual.frame.camera = 'wide'; },
      (bad: ReturnType<typeof wire>) => { bad.integrations.visual.frame.sun.altitudeDeg++; },
      (bad: ReturnType<typeof wire>) => { bad.integrations.visual.frame.sublocationId = 'unseen'; },
      (bad: ReturnType<typeof wire>) => { bad.integrations.visual.plate = '/tianguang/loc_luhuadu/detail'; },
      (bad: ReturnType<typeof wire>) => { bad.integrations.visual.sourceRevision--; },
    ];
    for (const alter of cases) { const bad = wire(); alter(bad); expect(() => read(bad)).toThrow(); }
  });

  it('a valid unknown public scene cannot be paired with an invented blocked eligible plan', () => {
    const input = wire(r1);
    input.integrations.visual = wire(r2.integrations.visual);
    input.integrations.visual.sourceRevision = input.revision;
    input.integrations.visual.frame.gameMinute = input.view.sceneSpec.stand.gameMinute;
    input.integrations.visual.frame.sublocationId = input.view.sceneSpec.stand.sublocationId;
    input.integrations.visual.frame.sun = {
      altitudeDeg: input.view.sceneSpec.light.sun.altitudeDeg, azimuthDeg: input.view.sceneSpec.light.sun.azimuthDeg,
    };
    expect(input.view.currentFacts).toHaveLength(0);
    expect(() => read(input)).toThrow();
  });

  it('blocked current facts retain the reviewed flock; cleared terrain cannot reuse old flock coordinates', () => {
    const missing = wire(r2); missing.integrations.visual.layers = [];
    expect(() => read(missing)).toThrow();
    const leftover = wire(r4); leftover.integrations.visual.layers = wire(r2.integrations.visual.layers);
    expect(() => read(leftover)).toThrow();
  });

  it.each(['ruleVersion', 'canonVersion', 'canonArtifactHash'] as const)(
    'consistent but unreviewed %s does not inherit the reviewed visual scope', key => {
      const input = wire(r2), replacement = key === 'canonArtifactHash' ? 'sha256:' + 'b'.repeat(64) : 'unreviewed-candidate';
      const change = (node: unknown): void => {
        if (!node || typeof node !== 'object') return;
        for (const [name, value] of Object.entries(node)) {
          if (name === key || (key === 'ruleVersion' && name === 'rulesVersion')) {
            (node as Record<string, unknown>)[name] = replacement;
          } else change(value);
        }
      };
      change(input);
      const token = JSON.parse(input.integrations.visual.token); change(token);
      input.integrations.visual.token = JSON.stringify(token);
      const { integrations: _integrations, ...core } = input;
      expect(PlayerExperienceSchema.safeParse(core).success,
        'The world identity is internally consistent; only the visual scope is unreviewed').toBe(true);
      expect(() => read(input)).toThrow();
      input.integrations.visual = { schemaVersion: 1, providerVersion: r2.integrations.visual.providerVersion,
        identity: input.identity, sourceRevision: input.revision, eligible: false, reason: 'UNREVIEWED_RULE_IDENTITY' };
      expect(() => read(input)).not.toThrow();
    });

  it('the client derives lifecycle keys from checked picture content, so a raw old token cannot retain old GPU work', () => {
    const old = read(r2).integrations!.visual, next = read(r4).integrations!.visual;
    expect(old.token).not.toBe(next.token);
    const copied = wire(r4); copied.integrations.visual.token = r2.integrations.visual.token;
    const accepted = read(copied).integrations!.visual;
    expect(accepted.token).toBe(next.token);
    expect(accepted.token).not.toBe(old.token);
    const equivalent = wire(r2); equivalent.integrations.visual.token = 'different opaque provider token';
    expect(read(equivalent).integrations!.visual.token).toBe(old.token);
  });
});
