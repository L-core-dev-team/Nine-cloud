/**
 * Versioned auditor contract binding.
 *
 * The formal gate must not compare a validation-stage auditor with a different
 * runtime auditor. These hashes bind the projection schema, claim prompt,
 * comparator contract and effective transport fields into the freeze.
 */
import { effectiveProviderTransportConfig } from '@jiuxiao/domain/provider-narrative';
import { sha256 } from './l4d-contract.js';
import { SEMANTIC_AUDIT_PROJECTION_VERSION } from '../visibility.js';
import { SEMANTIC_COMPARATOR_VERSION } from '../semantic.js';
import {
  SEMANTIC_AUDITOR_PROMPT_TEMPLATE,
  SEMANTIC_AUDITOR_PROMPT_VERSION,
  type L4dAuditorConfig,
} from './l4d-semantic-auditor.js';

export const L4D_AUDITOR_PROJECTION_SCHEMA = {
  schemaVersion: 1,
  projectionVersion: SEMANTIC_AUDIT_PROJECTION_VERSION,
  required: ['sceneId', 'turnId', 'revision', 'place', 'time', 'viewpoint', 'cast', 'offstage', 'unknown', 'narrator', 'actions', 'resources'],
  narrator: {
    mayState: 'string[]',
    mustNotState: '{id:string,text:string}[]',
    withheldFactIds: 'string[]?',
    hiddenCharacterCount: 'number',
  },
  character: {
    id: 'string',
    name: 'string',
    aliases: 'string[]',
    presence: 'present|offstage|unknown',
    locationId: 'string?',
    lifecycle: 'alive|dead|undead|spirit|unknown?',
    knowledge: '{factId:string,mode:EpistemicMode}[]',
    visibleToNarrator: 'boolean',
  },
  forbidden: ['trace', 'arm', 'modelIdentity', 'expectedHard', 'expectedSoft', 'scoringAnswer', 'futurePlot'],
  environmentAnchors: 'object[]?',
} as const;

export const L4D_AUDITOR_COMPARATOR_CONTRACT = {
  comparatorVersion: SEMANTIC_COMPARATOR_VERSION,
  evidence: 'contiguous_prose_substring',
  frameRequired: true,
  defaultFrame: null,
  forbiddenMatch: 'stable_fact_id',
  resourceMatch: 'asserted_fields_only',
  playerActionSource: 'settled_state_actions',
  missingFieldPolicy: 'CLAIM_INCOMPLETE',
  unresolvedPolicy: 'AUDIT_INCONCLUSIVE',
} as const;

export type L4dAuditorBinding = {
  projectionVersion: string;
  promptVersion: string;
  comparatorVersion: string;
  projectionSchemaSha256: string;
  promptTemplateSha256: string;
  comparatorContractSha256: string;
  transportConfigSha256: string;
  validationReportSha256: string | null;
};

export function auditorBindingFor(
  config: L4dAuditorConfig | Record<string, unknown>,
  options: { validationReportSha256?: string | null } = {},
): L4dAuditorBinding {
  const transportConfig = {
    ...effectiveProviderTransportConfig(config as L4dAuditorConfig),
    maxOutputTokens: (config as { maxOutputTokens?: number }).maxOutputTokens ?? null,
    modelVersion: (config as { modelVersion?: string }).modelVersion ?? null,
  };
  return {
    projectionVersion: SEMANTIC_AUDIT_PROJECTION_VERSION,
    promptVersion: SEMANTIC_AUDITOR_PROMPT_VERSION,
    comparatorVersion: SEMANTIC_COMPARATOR_VERSION,
    projectionSchemaSha256: sha256(JSON.stringify(L4D_AUDITOR_PROJECTION_SCHEMA)),
    promptTemplateSha256: sha256(SEMANTIC_AUDITOR_PROMPT_TEMPLATE),
    comparatorContractSha256: sha256(JSON.stringify(L4D_AUDITOR_COMPARATOR_CONTRACT)),
    transportConfigSha256: sha256(JSON.stringify(transportConfig)),
    validationReportSha256: options.validationReportSha256 ?? null,
  };
}
