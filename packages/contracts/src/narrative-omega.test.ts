import { expect, it } from 'vitest';
import { FactBundleSchema, fromN3BindingV1, PresentationEnvelopeV2Schema } from './narrative-omega.js';
const hash = 'sha256:'+'a'.repeat(64);
const binding = {schemaVersion:1, saveId:'a', branchId:'root',turnId:'t',receiptId:hash,beforeRevision:0,afterRevision:1,
  rulesVersion:'p1',canonVersion:hash,visibilityVersion:'visible',narrativePolicyVersion:'h',deletionEpoch:0} as const;
const registration={canonVersion:'canon',canonArtifactHash:hash};
const save={...registration,schemaVersion:3,ruleVersion:'p1',branchId:'root',revision:1,saveId:'a'};
it('resolves the legacy artifact only against matching frozen save and registration',()=>{
  expect(fromN3BindingV1(binding,save,registration).canonVersion).toBe('canon');
  expect(()=>fromN3BindingV1(binding,{...save,revision:2},registration)).toThrow();
  expect(()=>fromN3BindingV1(binding,save,{...registration,canonVersion:'x'})).toThrow();
});
it('rejects impossible publication tuples and incomplete wage facts',()=>{
  const row={scope:fromN3BindingV1(binding,save,registration),turnId:'t',receiptDigest:hash,worldRevision:1,
    presentationRevision:0,policyVersion:'p',taskId:null,generationMode:'none',status:'not_requested',publication:null};
  expect(PresentationEnvelopeV2Schema.safeParse(row).success).toBe(true);
  expect(PresentationEnvelopeV2Schema.safeParse({...row,status:'published'}).success).toBe(false);
  expect(PresentationEnvelopeV2Schema.safeParse({...row,scope:{...row.scope,branchId:'other'}}).success).toBe(false);
  const bundle={id:'w',subjectIds:['npc'],source:[{kind:'content',entryId:'npc',artifactHash:hash,fieldPath:'identity'}],
    dependsOn:[],frame:'current',eventMinute:null,learnedMinute:null,validFrom:null,validUntil:null,predicate:'work.compensation',
    value:{unit:'trip',dailyTrips:1,condition:'渡船开行'}};
  expect(FactBundleSchema.safeParse(bundle).success).toBe(true);
  expect(FactBundleSchema.safeParse({...bundle,value:{unit:'trip'}}).success).toBe(false);
});

