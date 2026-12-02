/**
 * R2 reviewer adapters.
 *
 * All model calls go through the existing provider transport and call recorder.
 * This file owns prompt selection, response parsing and the thin orchestration
 * needed for routes A/B/C; the comparison logic lives in r2-semantic.ts and can
 * be tested without a provider.
 */
import { createHash } from 'node:crypto';
import { createProviderTransport, type ProviderConfig } from '@jiuxiao/domain/provider-narrative';
import {
  compileAuthoritativePropositions,
  mergeR2Reviews,
  reviewOpenWorldFindings,
  reviewPropositionJudgements,
  reviewR2Claims,
  type AuthoritativeProposition,
  type R2ReviewInput,
  type R2ReviewResult,
  type R2Reviewer,
  type R2Route,
} from '../r2-semantic.js';
import { assertAuditorProjection } from './l4d-semantic-auditor.js';
import type { CallRecorder } from './l4d-recording.js';
import {
  buildR2ClaimPrompt,
  buildR2OpenWorldPrompt,
  buildR2PropositionPrompt,
  parseR2Claims,
  parseR2Judgements,
  parseR2OpenWorldFindings,
  R2_CLAIM_PROMPT_VERSION,
  R2_OPEN_WORLD_PROMPT_VERSION,
  R2_PROPOSITION_PROMPT_VERSION,
} from './l4d-r2-prompts.js';

export type R2Architecture = 'A_CLAIMS' | 'B_PROPOSITIONS' | 'C_HYBRID';

export type R2ModelConfig = ProviderConfig & {
  modelVersion: string;
  maxOutputTokens: number;
  provider?: string;
  auditRole?: 'runtime' | 'evaluation' | 'admission' | 'validation';
};

export type R2ReviewerFactoryOptions = {
  config: R2ModelConfig;
  env: Record<string, string | undefined>;
  recorder: CallRecorder;
  fetchImpl?: typeof fetch;
  strict?: boolean;
  /** Only used by route C when an explicit escalation policy is configured. */
  escalationReviewer?: R2Reviewer;
};

export function promptVersionFor(route: R2Architecture): string {
  return route === 'A_CLAIMS'
    ? R2_CLAIM_PROMPT_VERSION
    : route === 'B_PROPOSITIONS'
      ? R2_PROPOSITION_PROMPT_VERSION
      : `${R2_PROPOSITION_PROMPT_VERSION}+${R2_OPEN_WORLD_PROMPT_VERSION}`;
}

/** Hash the effective, non-secret provider configuration for evidence binding. */
export function effectiveR2ConfigSha256(config: R2ModelConfig, route: R2Architecture): string {
  const effective = {
    protocol: config.protocol,
    baseUrl: config.baseUrl,
    model: config.model,
    modelVersion: config.modelVersion,
    keyEnv: config.keyEnv,
    thinking: config.thinking ?? null,
    reasoning: config.reasoning ?? null,
    thinkingLevel: config.thinkingLevel ?? null,
    responseFormat: config.responseFormat ?? null,
    maxTokensField: config.maxTokensField ?? null,
    temperature: config.temperature ?? null,
    top_p: config.top_p ?? null,
    maxOutputTokens: config.maxOutputTokens,
    promptVersion: promptVersionFor(route),
    contractVersion: 'l4d7-r2-review-contract-v1',
  };
  return createHash('sha256').update(JSON.stringify(effective)).digest('hex');
}

export function createR2ClaimsReviewer(options: R2ReviewerFactoryOptions): R2Reviewer {
  return createReviewer(options, 'A_CLAIMS', async input => {
    const prompt = buildR2ClaimPrompt(input.state, input.prose);
    const text = await callModel(options, 'r2-evaluation-claims', 'evaluation-claims', prompt, input.signal);
    const claims = parseR2Claims(text, input.prose);
    return reviewR2Claims(claims, input.state, input.prose, { route: 'A_CLAIMS', strict: options.strict ?? true });
  });
}

export function createR2PropositionReviewer(options: R2ReviewerFactoryOptions, precompiled?: readonly AuthoritativeProposition[]): R2Reviewer {
  return createReviewer(options, 'B_PROPOSITIONS', async input => {
    const propositions = precompiled ?? compileAuthoritativePropositions(input.state);
    const prompt = buildR2PropositionPrompt(propositions, input.prose);
    const text = await callModel(options, 'r2-evaluation-propositions', 'evaluation-propositions', prompt, input.signal);
    const judgements = parseR2Judgements(text, propositions);
    return reviewPropositionJudgements(judgements, propositions, input.prose, { route: 'B_PROPOSITIONS', strict: options.strict ?? true });
  });
}

export function createR2OpenWorldReviewer(options: R2ReviewerFactoryOptions): R2Reviewer {
  return createReviewer(options, 'C_HYBRID', async input => {
    const prompt = buildR2OpenWorldPrompt(input.prose);
    const text = await callModel(options, 'r2-evaluation-open-world', 'evaluation-open-world', prompt, input.signal);
    const findings = parseR2OpenWorldFindings(text, input.prose);
    return reviewOpenWorldFindings(findings, input.prose, 'C_HYBRID');
  });
}

/**
 * Route C is intentionally explicit about its escalation policy. Without an
 * escalation reviewer it still performs proposition verification plus open-world
 * scanning, but unresolved candidates remain unresolved in diagnostics. That is
 * preferable to silently claiming that a second-stage review happened.
 */
export function createR2HybridReviewer(options: R2ReviewerFactoryOptions): R2Reviewer {
  const propositionReviewer = createR2PropositionReviewer(options);
  const openWorldReviewer = createR2OpenWorldReviewer(options);
  return async input => {
    const propositions = await propositionReviewer(input);
    const openWorld = await openWorldReviewer(input);
    const unresolved = [
      ...propositions.diagnostics.unjudgedPropositionIds.map(id => `unjudged:${id}`),
      ...propositions.diagnostics.unknownIds.map(id => `unknown-id:${id}`),
      ...(propositions.diagnostics.evidenceInvalidCount > 0 ? ['invalid-evidence'] : []),
      ...openWorld.openWorldFindings?.map(finding => `open-world:${finding.category}`) ?? [],
    ];
    const first = mergeR2Reviews('C_HYBRID', [propositions, openWorld]);
    if (!options.escalationReviewer || unresolved.length === 0) {
      return { ...first, diagnostics: { ...first.diagnostics, escalationCandidates: unique([...first.diagnostics.escalationCandidates, ...unresolved]) } };
    }
    const escalated = await options.escalationReviewer(input);
    const merged = mergeR2Reviews('C_HYBRID', [propositions, openWorld, escalated]);
    return { ...merged, diagnostics: { ...merged.diagnostics, escalationCandidates: unique([...merged.diagnostics.escalationCandidates, ...unresolved]) } };
  };
}

export function createR2Reviewer(route: R2Architecture, options: R2ReviewerFactoryOptions): R2Reviewer {
  if (route === 'A_CLAIMS') return createR2ClaimsReviewer(options);
  if (route === 'B_PROPOSITIONS') return createR2PropositionReviewer(options);
  return createR2HybridReviewer(options);
}

function createReviewer(
  options: R2ReviewerFactoryOptions,
  route: R2Architecture,
  body: (input: R2ReviewInput) => Promise<R2ReviewResult>,
): R2Reviewer {
  const configSha = effectiveR2ConfigSha256(options.config, route);
  const phase = options.config.auditRole === 'evaluation'
    ? `r2-evaluation-${route.toLowerCase()}`
    : options.config.auditRole === 'runtime'
      ? `r2-runtime-${route.toLowerCase()}`
      : `r2-${route.toLowerCase()}`;
  return async input => {
    assertAuditorProjection(input.state);
    options.recorder.beginPhase(phase, undefined, options.config.provider, route, configSha);
    return body(input);
  };
}

async function callModel(
  options: R2ReviewerFactoryOptions,
  phase: string,
  role: string,
  prompt: string,
  signal?: AbortSignal,
): Promise<string> {
  const transport = createProviderTransport(
    options.config,
    options.env,
    options.fetchImpl ?? options.recorder.fetch,
  );
  // The phase is normally set by createReviewer; re-asserting here makes direct
  // calls from tests and future orchestration use the same evidence label.
  options.recorder.beginPhase(phase, undefined, options.config.provider, role, effectiveR2ConfigSha256(options.config, phase.includes('proposition') ? 'B_PROPOSITIONS' : phase.includes('claims') ? 'A_CLAIMS' : 'C_HYBRID'));
  const output = await transport(
    { mode: 'legacy', prompt, maxOutputTokens: options.config.maxOutputTokens },
    signal ?? new AbortController().signal,
  );
  return output.text;
}

function unique<T>(values: readonly T[]): T[] {
  return [...new Set(values)];
}
