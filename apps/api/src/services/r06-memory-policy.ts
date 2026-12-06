import { createHash } from 'node:crypto';
import type { MemoryMode, SaveEnvelope, SaveMemoryPolicy } from '@jiuxiao/contracts';
import { canonicalJson } from '@jiuxiao/domain';
import { PROLOGUE_V13_RULE_VERSION } from '@jiuxiao/content/prologue-v13';
import { createP1SaveMemoryPolicy } from './p1-memory-policy.js';

export const R06_MEMORY_POLICY_VERSION = 'r06-witness-memory-policy-v1';
export const R06_VISIBILITY_POLICY_VERSION = 'r06-direct-ferry-witness-v1';
export const R06_VISIBILITY_ARTIFACT = Object.freeze({
  version: R06_VISIBILITY_POLICY_VERSION,
  ordinaryInteraction: 'Only a direct NPC participant receives topicTag/outcome as historical-event.',
  ferryWitness: {
    npcId: 'npc_cenjiu', locationId: 'loc_luhuadu', topicTag: 'obstacle_rockslide',
    eventType: 'talk.occurred', fields: ['topicTag', 'outcome', 'ferryWitness'],
    fact: 'The ferry condition visible during this same-location interaction; no remote combat broadcast.',
    memoryClass: 'current-state',
    supersession: 'A later authorized same-slot witness supersedes previous current-state grants, including equal values.',
  },
  narrativeSemantics: 'authorized-temporal-r06-v1',
  historicalRecall: 'Existing P4 class filtering and forgetting curve remain unchanged.',
});
const visibilityHash = `sha256:${createHash('sha256').update(canonicalJson(R06_VISIBILITY_ARTIFACT)).digest('hex')}` as const;

export function createR06SaveMemoryPolicy(mode: MemoryMode): SaveMemoryPolicy {
  return { ...createP1SaveMemoryPolicy(mode, 0, R06_MEMORY_POLICY_VERSION),
    visibilityPolicyVersion: R06_VISIBILITY_POLICY_VERSION, visibilityPolicyHash: visibilityHash };
}

export function assertR06SaveMemoryPolicy(save: SaveEnvelope): MemoryMode {
  if (save.schemaVersion !== 3 || save.branchId !== 'root' || save.ruleVersion !== PROLOGUE_V13_RULE_VERSION
    || save.memoryPolicyVersion !== R06_MEMORY_POLICY_VERSION
    || canonicalJson(save.memoryPolicy) !== canonicalJson(createR06SaveMemoryPolicy(save.memoryMode))) {
    throw Error('R06_MEMORY_POLICY_MISMATCH');
  }
  return save.memoryMode;
}
