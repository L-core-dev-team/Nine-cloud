import { z } from 'zod';
import { canonicalOmegaValue } from './omega-identity.js';
export { canonicalOmegaValue };
import type { NarrativeTurnBinding } from './narrative-n3.js';

const id = z.string().min(1);
const revision = z.int().nonnegative();
const digest = z.string().regex(/^sha256:[0-9a-f]{64}$/);
export const AuthorityScopeV2Schema = z.strictObject({
  saveId: id, branchId: z.literal('root'), deletionEpoch: revision, ruleVersion: id,
  canonVersion: id, canonArtifactHash: digest, visibilityPolicyVersion: id,
});
export type AuthorityScopeV2 = z.infer<typeof AuthorityScopeV2Schema>;
export function fromN3BindingV1(binding: NarrativeTurnBinding, save: {
  schemaVersion: number; revision: number; saveId: string; branchId?: string; ruleVersion: string;
  canonVersion: string; canonArtifactHash?: string;
}, registered: {canonVersion: string; canonArtifactHash: string}): AuthorityScopeV2 {
  if (save.schemaVersion !== 3 || binding.schemaVersion !== 1 || binding.afterRevision !== save.revision
    || save.saveId !== binding.saveId || save.branchId !== binding.branchId || save.ruleVersion !== binding.rulesVersion
    || binding.canonVersion !== save.canonArtifactHash || registered.canonVersion !== save.canonVersion
    || registered.canonArtifactHash !== save.canonArtifactHash) throw Error('LEGACY_IDENTITY_UNRESOLVED');
  return AuthorityScopeV2Schema.parse({saveId: save.saveId, branchId: save.branchId, deletionEpoch: binding.deletionEpoch,
    ruleVersion: save.ruleVersion, canonVersion: save.canonVersion, canonArtifactHash: save.canonArtifactHash,
    visibilityPolicyVersion: binding.visibilityVersion});
}
const eventSource = z.strictObject({kind: z.literal('event'), eventId: id, receiptDigest: digest, afterRevision: revision});
export const SourceRefSchema = z.discriminatedUnion('kind', [
  eventSource,
  z.strictObject({kind:z.literal('content'), entryId:id, artifactHash:digest, fieldPath:id}),
  z.strictObject({kind:z.literal('rule'), ruleVersion:id, implementationHash:digest, constantPath:id}),
  z.strictObject({kind:z.literal('snapshot'), snapshotHash:digest, revision, fieldPath:id}),
]);
const qualifier = z.discriminatedUnion('kind',[
  z.strictObject({kind:z.literal('unit'),text:id}),
  z.strictObject({kind:z.literal('frequency'),count:z.int().positive(),per:z.literal('game_day')}),
  z.strictObject({kind:z.literal('quantity'),minimum:z.number().finite(),maximum:z.number().finite()})
    .refine(q=>q.minimum<=q.maximum,'invalid quantity interval'),
  z.strictObject({kind:z.literal('condition'),text:id}),
  z.strictObject({kind:z.literal('negation'),predicate:id}),
  z.strictObject({kind:z.literal('applies_to'),subjectId:id}),
  z.strictObject({kind:z.literal('place'),placeId:id}),
]);
const fact = z.strictObject({id, subjectIds:z.array(id).min(1), source:z.array(SourceRefSchema).min(1),
  qualifiers:z.array(qualifier).optional(),
  dependsOn:z.array(id), frame:z.enum(['current','historical','observed','belief','said','unknown']),
  eventMinute:revision.nullable(), learnedMinute:revision.nullable(), validFrom:revision.nullable(), validUntil:revision.nullable()});
export const FactBundleSchema = z.discriminatedUnion('predicate', [
  fact.extend({predicate:z.literal('work.compensation'),value:z.strictObject({unit:z.literal('trip'),dailyTrips:z.int().positive(),condition:id})}),
  fact.extend({predicate:z.literal('world.clock'),value:z.strictObject({gameMinute:revision,phase:z.literal('晨间').optional(),localTime:z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)})}),
  fact.extend({predicate:z.literal('action.result'),value:z.strictObject({description:id,outcome:id,volition:z.enum(['voluntary','rule_forced','unknown'])})}),
  fact.extend({predicate:z.literal('resource.change'),value:z.strictObject({holderId:id,resourceId:id,unit:id,before:z.number(),after:z.number(),delta:z.number()})}),
]);
export type FactBundle = z.infer<typeof FactBundleSchema>;
const speech = z.strictObject({speakerId:id,text:id,epistemicFrame:z.enum(['asserted','reported','guessed','promised']),
  delivery:z.enum(['critical_exact','critical_summary','ordinary'])});
export const SpeechEvidenceSchema = z.discriminatedUnion('kind', [
  speech.extend({kind:z.literal('committed'),source:eventSource,utteredAtMinute:revision,audienceIds:z.array(id).min(1)}),
  speech.extend({kind:z.literal('eligible'),source:SourceRefSchema,allowedAudienceIds:z.array(id).min(1)}),
]);
export type SpeechEvidence = z.infer<typeof SpeechEvidenceSchema>;
export const BodyProtocolSchema = z.enum(['plain-text-v2','plain-text-v1','json-prose-v1']);
const publication = z.strictObject({publicationId:id,contentHash:digest,bodyProtocol:BodyProtocolSchema});
const envelope = z.strictObject({scope:AuthorityScopeV2Schema,turnId:id,receiptDigest:digest,worldRevision:revision,
  presentationRevision:revision,policyVersion:id,taskId:id,generationMode:z.enum(['fixture','provider','deterministic'])});
export const PresentationEnvelopeV2Schema = z.discriminatedUnion('status', [
  envelope.extend({status:z.literal('published'),publication}),
  envelope.extend({status:z.enum(['pending','failed','withheld','revoked']),publication:z.null()}),
  envelope.extend({status:z.literal('not_requested'),taskId:z.null(),generationMode:z.literal('none'),publication:z.null()}),
]);
export type PresentationEnvelopeV2 = z.infer<typeof PresentationEnvelopeV2Schema>;
export const EvidenceSelectionSchema=z.strictObject({
  requiredFacts:z.array(id), grants:z.array(id), obligations:z.array(id), speechEvents:z.array(id),
  optional:z.array(z.strictObject({kind:z.enum(['K1','K3','expression','edited','cue']),sourceRef:id,
    decision:z.enum(['selected','input_limit'])})),
});
export type EvidenceSelection=z.infer<typeof EvidenceSelectionSchema>;
export const FrozenSourceManifestSchema = z.strictObject({schemaVersion:z.literal(2),scope:AuthorityScopeV2Schema,
  selection:EvidenceSelectionSchema.optional(),bodyProtocol:BodyProtocolSchema,ownershipVersion:id,memoryVersion:id,policyVersion:id,receiptDigest:digest,
  sources:z.array(SourceRefSchema).refine(refs => new Set(refs.map(canonicalOmegaValue)).size === refs.length,
    'duplicate source identity'),wireHash:digest});


export const OmegaReadingPageSchema=z.object({revision:z.int().nonnegative(),scope:AuthorityScopeV2Schema,story:z.object({
  nextBefore:z.int().nonnegative().nullable(),
  items:z.array(z.object({presentation:PresentationEnvelopeV2Schema,expressionQuarantined:z.boolean().default(false),exposed:z.boolean().default(false),readCodepoints:z.int().nonnegative().default(0),text:z.string().nullable(),feedback:z.array(z.string())})).max(20),
})});
export type OmegaReadingPage=z.infer<typeof OmegaReadingPageSchema>;
