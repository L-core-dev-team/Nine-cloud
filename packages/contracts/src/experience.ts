import { z } from 'zod';
import { TurnReceiptSchema } from './turn.js';
import { SaveEnvelopeSchema } from './save.js';
import { isCharacterProfile } from './character-profile.js';

const id = z.string().min(1).max(200);
const revision = z.int().nonnegative();
const named = z.strictObject({ id, label: z.string().min(1).max(2_000) });

/** Identity of one authorized player scope; current gameplay supports root only. */
export const ExperienceIdentitySchema = z.strictObject({
  saveId: id,
  branchId: z.literal('root'),
  ruleVersion: id,
  canonVersion: id,
  canonArtifactHash: z.string().regex(/^sha256:[a-f\d]{64}$/i).nullable(),
});

/** Suggestions are proposals. Only the existing turn rules/CAS can accept them. */
export const PlayerActionSuggestionSchema = z.strictObject({
  id,
  kind: z.enum(['move', 'observe', 'talk', 'use_item', 'combat', 'acquire_item', 'quest']),
  label: z.string().min(1).max(2_000),
  text: z.string().min(1).max(8_000),
  intent: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('acquire_item'), payload: z.strictObject({ itemId: id, quantity: z.int().positive() }) }),
    z.strictObject({ kind: z.literal('quest'), payload: z.strictObject({ questId: id, choiceId: id }) }),
    z.strictObject({ kind: z.literal('move'), payload: z.strictObject({ destinationId: id }) }),
  ]).optional(),
});

const rectangle = z.tuple([z.number(), z.number(), z.number(), z.number()]);
const horizontalPosition = { altitudeDeg: z.number(), azimuthDeg: z.number() };
const scene = z.strictObject({
  schemaVersion: z.literal(0),
  clearance: z.boolean(),
  visibleObjects: z.array(named).max(256),
  stand: ExperienceIdentitySchema.extend({ placeId: id, sublocationId: id.nullable(), revision, gameMinute: revision }),
  time: z.strictObject({ day: z.int(), clock: z.string().min(1), solarTerm: z.string().min(1) }),
  seed: z.string().regex(/^[a-f\d]{16}$/),
  light: z.strictObject({
    sun: z.strictObject({ ...horizontalPosition, declinationDeg: z.number(), hourAngleDeg: z.number() }).nullable(),
    moon: z.strictObject({ ...horizontalPosition, phase: z.number().min(0).max(1), label: z.string().min(1) }).nullable(),
    weather: z.null(),
  }),
  anchors: z.array(z.discriminatedUnion('kind', [
    z.strictObject({ id, kind: z.literal('fact'), factId: id, objectId: id, label: z.string().min(1) }),
    z.strictObject({ id, kind: z.literal('ambient'), label: z.string().min(1) }),
  ])).max(256),
  cameraFamilies: z.array(z.strictObject({
    id: z.enum(['wide', 'approach', 'interaction', 'detail']),
    safeAreas: z.strictObject({ wide: rectangle, tablet: rectangle, phone: rectangle }),
  })).max(4),
  fallback: z.strictObject({ kind: z.literal('text'), altText: z.string().min(1) }),
});

export const ExperienceViewSchema = ExperienceIdentitySchema.extend({
  schemaVersion: z.literal(1),
  revision,
  gameMinute: revision.nullable(),
  place: named,
  sublocationId: id.nullable(),
  knownPlaces: z.array(named).max(256),
  knownFacts: z.array(named).max(256),
  currentFacts: z.array(named).max(256),
  obstacleCleared: z.boolean(),
  currentObservation: z.strictObject({
    schemaVersion: z.literal(1), atRevision: revision,
    condition: z.enum(['ferry_aground', 'ferry_clear', 'rockslide_blocked', 'rockslide_cleared']),
    eventId: z.uuid(), turnId: z.uuid(), targetId: id, method: z.enum(['scan', 'study']),
  }).nullable(),
  presentNpcs: z.array(named).max(256),
  visibleObjects: z.array(named).max(256),
  quest: z.array(z.strictObject({ id, status: z.literal('completed'), rewardClaimed: z.boolean() })).max(256),
  // The existing /view carries paragraph arrays from the frozen content pack;
  // older clients also accept a single string. Do not rewrite historical prose.
  factExcerpts: z.record(id, z.union([z.string().max(100_000), z.array(z.string().max(100_000)).max(128)])),
  sceneSpec: scene.nullable(),
});

export const ExperienceStorySchema = z.strictObject({
  items: z.array(z.strictObject({
    receipt: TurnReceiptSchema,
    text: z.string().min(1).max(100_000).nullable(),
    source: z.enum(['model', 'deterministic', 'legacy']).nullable(),
  })).max(100),
  nextBefore: revision.nullable(),
});

/**
 * A single database read snapshot, not a cache version: text may arrive at the
 * same game revision. Optional host integrations are outside this closed core.
 */
export const PlayerExperienceSchema = z.strictObject({
  schemaVersion: z.literal(1),
  identity: ExperienceIdentitySchema,
  revision,
  game: z.strictObject({
    save: SaveEnvelopeSchema,
    characterProfile: z.strictObject({
      name: z.string().min(1).max(80).optional(), personality: z.string().min(1).max(320).optional(),
      origin: z.string().min(1).max(500).optional(), appearance: z.string().min(1).max(500).optional(),
      goal: z.string().min(1).max(500).optional(),
    }).refine(isCharacterProfile, 'Invalid character display profile').optional(),
    latestReceipt: TurnReceiptSchema.nullable(),
    opening: z.array(z.string()).max(128),
    scene: z.strictObject({ location: z.string(), inventory: z.array(z.strictObject({ name: z.string(), quantity: z.int().nonnegative() })) }),
  }),
  view: ExperienceViewSchema,
  story: ExperienceStorySchema,
  actions: z.array(PlayerActionSuggestionSchema).max(128),
}).superRefine((value, context) => {
  const fail = (path: (string | number)[], message: string) => context.addIssue({ code: 'custom', path, message });
  const save = value.game.save;
  if (save.saveId !== value.identity.saveId || save.ruleVersion !== value.identity.ruleVersion
    || save.canonVersion !== value.identity.canonVersion || save.revision !== value.revision
    || (save.schemaVersion === 3 ? save.branchId : 'root') !== value.identity.branchId
    || (save.schemaVersion === 3 ? save.canonArtifactHash : null) !== value.identity.canonArtifactHash) {
    fail(['game', 'save'], 'Game does not belong to this experience');
  }
  const latest = value.game.latestReceipt;
  if (latest && (latest.saveId !== value.identity.saveId || latest.resultingRevision > value.revision
    || latest.decision.status !== 'accepted'
    || ('branchId' in latest && (latest.branchId !== value.identity.branchId || latest.rulesVersion !== value.identity.ruleVersion))
    || (latest.decision.status === 'accepted' && latest.decision.events.some(event => event.ruleVersion !== value.identity.ruleVersion)))) {
    fail(['game', 'latestReceipt'], 'Latest receipt does not belong to this experience');
  }
  for (const [key, expected] of Object.entries(value.identity)) {
    if (value.view[key as keyof typeof value.identity] !== expected) fail(['view', key], 'Experience scope mismatch');
    if (value.view.sceneSpec && value.view.sceneSpec.stand[key as keyof typeof value.identity] !== expected) {
      fail(['view', 'sceneSpec', 'stand', key], 'Scene scope mismatch');
    }
  }
  if (value.view.revision !== value.revision) fail(['view', 'revision'], 'Experience revision mismatch');
  const stand = value.view.sceneSpec?.stand;
  if (stand && (stand.revision !== value.revision || stand.gameMinute !== value.view.gameMinute
    || stand.placeId !== value.view.place.id || stand.sublocationId !== value.view.sublocationId)) {
    fail(['view', 'sceneSpec', 'stand'], 'Scene is not the current experience');
  }
  if ((value.view.gameMinute === null) !== (value.view.sceneSpec === null)) fail(['view', 'sceneSpec'], 'Scene requires a known game clock');
  if (value.view.currentObservation && value.view.currentObservation.atRevision !== value.revision) {
    fail(['view', 'currentObservation'], 'Current observation must belong to this revision');
  }
  const actionIds = new Set<string>();
  for (const [index, action] of value.actions.entries()) {
    if (actionIds.has(action.id)) fail(['actions', index, 'id'], 'Action IDs must be unique');
    actionIds.add(action.id);
    if (action.intent && action.intent.kind !== action.kind) fail(['actions', index, 'intent'], 'Action proposal kind mismatch');
  }
  let previousRevision = -1;
  for (const [index, item] of value.story.items.entries()) {
    const receipt = item.receipt;
    if (receipt.saveId !== value.identity.saveId || receipt.decision.status !== 'accepted'
      || receipt.resultingRevision > value.revision || receipt.resultingRevision <= previousRevision
      || ('branchId' in receipt && (receipt.branchId !== value.identity.branchId || receipt.rulesVersion !== value.identity.ruleVersion))
      || (receipt.decision.status === 'accepted' && receipt.decision.events.some(event => event.ruleVersion !== value.identity.ruleVersion))) {
      fail(['story', 'items', index, 'receipt'], 'Story receipt does not belong to this snapshot');
    }
    if ((item.text === null) !== (item.source === null)) fail(['story', 'items', index], 'Text and source must be present together');
    previousRevision = receipt.resultingRevision;
  }
  if (value.story.nextBefore !== null && (!value.story.items.length
    || value.story.nextBefore >= value.story.items[0]!.receipt.resultingRevision)) {
    fail(['story', 'nextBefore'], 'Story cursor must precede this page');
  }
});

export type PlayerExperience = z.infer<typeof PlayerExperienceSchema>;
export type PlayerActionSuggestion = z.infer<typeof PlayerActionSuggestionSchema>;
