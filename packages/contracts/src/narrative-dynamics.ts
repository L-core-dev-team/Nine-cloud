import { z } from 'zod';

// This isolated content profile describes one finite ferry dispute.
export const omegaRuleVersion = 'omega-ferry-dev-v1';
export const ferryContent = {
  place: 'loc_luhuadu', item: '渡口唯一的一根备用缆绳',
  ferryman: 'npc_cenjiu', keeper: 'omega_quay_keeper',
  requests: { accept:'请替我留绳', refuse:'不用替我留绳', waive:'免去留绳之约' },
  speech: { accept:'我留到下一趟船。', refuse:'那就按渡口的次序领。', waive:'好，这绳子照常分。' },
} as const;
export const FerryActorSchema = z.enum([ferryContent.ferryman,ferryContent.keeper]);
export const FerryIntentionSchema = z.strictObject({
  actorId:FerryActorSchema, state:z.enum(['active','fulfilled','abandoned']),
  goal:z.enum(['reserve-for-ferry','secure-quay']), reasonEvent:z.uuid().nullable(),
});
export const FerryStateSchema = z.strictObject({
  version:z.literal(1), dueMinute:z.int().nonnegative(), eligibleRevision:z.int().nonnegative(),
  ropeHolder:FerryActorSchema.nullable(), intentions:z.tuple([FerryIntentionSchema,FerryIntentionSchema]),
  commitment:z.strictObject({state:z.enum(['open','fulfilled','broken','waived']),createdBy:z.uuid(),
    grantVersion:z.literal(1).optional(),beneficiary:z.string().min(1),dueMinute:z.int().nonnegative(),resolution:z.uuid().nullable()}).nullable(),
  request:z.enum(['undecided','accepted','declined','waived']),
}).refine(s=>s.intentions[0].actorId===ferryContent.ferryman && s.intentions[1].actorId===ferryContent.keeper &&
  s.intentions[0].goal==='reserve-for-ferry' && s.intentions[1].goal==='secure-quay' &&
  (!s.commitment || (s.commitment.state==='open')===(s.commitment.resolution===null)));
export type FerryState=z.infer<typeof FerryStateSchema>;
export type FerryActor=z.infer<typeof FerryActorSchema>;
