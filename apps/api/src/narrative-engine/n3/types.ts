import type {
  NarrativeArtifact, NarrativeFacts, NarrativeTurnBinding, VisualSceneIntent,
} from '../../../../../packages/contracts/dist/narrative-n3.js';
export type {
  DraftEnvelopeV1, NarrativeArtifact, NarrativeDeliveryState, NarrativeFacts, NarrativePresentationPort,
  NarrativeSettlement, NarrativeTurnBinding, ResourceSettlement, VisualSceneIntent,
} from '../../../../../packages/contracts/dist/narrative-n3.js';

export type DraftProtocol = 'json-prose-v1' | 'plain-text-v1' | 'plain-text-v2';
export type SceneKind = 'commerce' | 'battle' | 'ritual' | 'ferry' | 'road' | 'unknown';
export type FunctionKind = 'crisis' | 'transaction' | 'discovery' | 'relation' | 'cultivation' | 'travel' | 'reward' | 'recollection' | 'still';
export type KnowledgeMode = 'knows' | 'believes' | 'suspects' | 'does_not_know' | 'unknown';

export interface KnowledgeView {
  factId: string;
  holderId: string;
  mode: KnowledgeMode;
  usageFrame?: 'said' | 'observed';
  supersededAtRevision?: number;
  sourceRef: string;
  knownAtRevision: number;
  validFrom: number;
  validUntil: number | null;
  visibility: 'holder' | 'shared';
  summary: string;
}

export interface CharacterSituation {
  actorId: string;
  name: string;
  stableCharacterRefs: readonly string[];
  currentGoalRefs: readonly string[];
  tensionRefs: readonly string[];
  relationshipRefs: readonly string[];
  knowledgeRefs: readonly string[];
  availableActionRefs: readonly string[];
  commitments: readonly string[];
  voiceCue?: string;
}

export interface StoryOpportunity {
  id: string;
  sourceRefs: readonly string[];
  preconditionsRef: string;
  eligibleActorIds: readonly string[];
  earliestGameMinute: number;
  expiryGameMinute: number | null;
  cooldownRef?: string;
  consequenceCommandRef: string;
  dramaticFunction: FunctionKind;
  revealPolicyRef: string;
  label: string;
}

export interface SceneDirection {
  primaryFunctions: readonly FunctionKind[];
  craftCue?: string;
  focusSettlementIds: readonly string[];
  characterTensions: readonly string[];
  aestheticAxes: readonly string[];
  pacing: 'brief' | 'scene' | 'expanded' | 'adaptive';
  continuityMotifRefs: readonly string[];
  reasons: readonly string[];
}

export interface RenderAnchor {
  ref: string;
  settlementId: string;
  factRef: string;
  form: 'resourceBalancePhrase' | 'quotedUtterance' | 'resultPhrase';
  renderedText: string;
  required: boolean;
  allowedFrame: 'narration' | 'authorized_utterance';
  speakerId?: string;
}

export interface Episode {
  kind: 'K1' | 'K3';
  revision: number;
  gameMinute: number;
  sourceRef: string;
  placeId: string;
  actorIds: readonly string[];
  subject: FunctionKind;
  authorizedEcho?: { actor: string; quote: string };
  text: string;
}

export interface Obligation {
  kind: 'K2';
  resolutionRef?: string;
  id: string;
  sourceRef: string;
  state: 'OPEN' | 'DORMANT' | 'RESOLVED' | 'EXPIRED' | 'INVALIDATED';
  actorIds: readonly string[];
  placeId: string | null;
  label: string;
}

export interface SceneBrief {
  binding: NarrativeTurnBinding;
  viewpoint: 'player';
  playerExpression?: string;
  actionSummary?: string;
  voiceAnchors?: readonly {text:string;sourceRef:string;reviewRef:string}[];
  expression?: {text:string; publicationHash:string; turnId:string; revision:number; sourceChecked:true};
  speechEvidence?: readonly import("../../../../../packages/contracts/dist/narrative-omega.js").SpeechEvidence[];
  factBundles?: readonly import("../../../../../packages/contracts/dist/narrative-omega.js").FactBundle[];
  baseHistory?: readonly Episode[];
  visibleRuleEvent?: { text: string; sourceRef: string };
  setting: { placeId: string; placeLabel: string; kind: SceneKind; gameMinute: number; visibleAnchors: readonly string[] };
  facts: NarrativeFacts;
  characters: readonly CharacterSituation[];
  visibleActorIds: readonly string[];
  knowledge: readonly KnowledgeView[];
  obligations: readonly Obligation[];
  opportunities: readonly StoryOpportunity[];
  continuity: readonly Episode[];
  direction: SceneDirection | null;
  anchors: readonly RenderAnchor[];
  promptBudget: { inputTokenUpper: number; outputTokenLimit: number };
  feedback: readonly string[];
  disposition: 'generate' | 'none' | 'withhold';
  diagnostics: NarrativeArtifact['diagnostics'];
  visual: VisualSceneIntent;
  turnFunctions: readonly FunctionKind[];
}

export interface NarrativePolicy {
  id: 'N3' | 'N1-R';
  characters: boolean;
  opportunities: boolean;
  director: boolean;
  enhancedRecall: boolean;
  hardened?: true;
}

export const n3Policy: NarrativePolicy = Object.freeze({
  id: 'N3', characters: true, opportunities: true, director: true, enhancedRecall: true,
});
export const n1rPolicy: NarrativePolicy = Object.freeze({
  id: 'N1-R', characters: false, opportunities: false, director: false, enhancedRecall: false,
});
export const visibilityVersion = 'p1-n3-author-view-v1';
export const promptBudget = Object.freeze({ inputTokenUpper: 8192, outputTokenLimit: 2048 });
export function policyVersion(policy: NarrativePolicy, protocol: DraftProtocol): string {
  const version = protocol === 'plain-text-v2' ? 'omega-policy-v1' : policy.hardened ? 'n3-h-v1' : 'n3-policy-v2';
  return `${version}/${policy.id}/${[policy.characters, policy.opportunities, policy.director, policy.enhancedRecall].map(Number).join('')}/${protocol}`;
}
