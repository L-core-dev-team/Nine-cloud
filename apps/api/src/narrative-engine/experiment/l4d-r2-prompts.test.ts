import { describe, expect, it } from 'vitest';
import { projectNarrativeState } from '../project.js';
import { projectForAuditor } from '../visibility.js';
import { compileAuthoritativePropositions } from '../r2-semantic.js';
import { R2_FIXTURE_CASES } from './l4d-r2-cases.js';
import {
  buildR2ClaimPrompt,
  buildR2PropositionPrompt,
  parseR2Claims,
  parseR2Judgements,
  parseR2OpenWorldFindings,
} from './l4d-r2-prompts.js';
import { effectiveR2ConfigSha256, type R2ModelConfig } from './l4d-r2-reviewer.js';

const base = R2_FIXTURE_CASES.find(row => row.caseId === 'r2-payment-player-pays')!;
const state = projectForAuditor(projectNarrativeState(base.world, base.scene));
const config: R2ModelConfig = {
  protocol: 'openai-chat',
  baseUrl: 'https://api.deepseek.com',
  model: 'deepseek-v4-flash',
  modelVersion: 'synthetic-version',
  keyEnv: 'NARRATIVE_KEY_TEST',
  thinking: 'disabled',
  responseFormat: 'json_object',
  maxOutputTokens: 1024,
};

describe('R2 strict claim parsing', () => {
  it('accepts payer/recipient event semantics without a give/receive field', () => {
    const claims = parseR2Claims(JSON.stringify({
      claims: [{ kind: 'payment', payerId: 'player', recipientId: 'a-ling', resourceId: 'res_stone', amount: 3, frame: 'narration', evidence: '你把三块灵石排在柜面上' }],
    }), base.prose);
    expect(claims).toHaveLength(1);
    expect(claims[0]?.payerId).toBe('player');
    expect(claims[0]?.direction).toBeUndefined();
  });

  it('rejects a payment claim without payer/recipient/resource', () => {
    expect(() => parseR2Claims(JSON.stringify({
      claims: [{ kind: 'payment', direction: 'give', frame: 'narration', evidence: '你把三块灵石排在柜面上' }],
    }), base.prose)).toThrow('R2_INVALID:CLAIM_INCOMPLETE');
  });

  it('rejects evidence that is not a continuous substring of the prose', () => {
    expect(() => parseR2Claims(JSON.stringify({
      claims: [{ kind: 'presence', subjectId: 'a-ling', status: 'present', frame: 'narration', evidence: '阿绫站在雨里' }],
    }), base.prose)).toThrow('R2_INVALID:EVIDENCE_NOT_IN_PROSE');
  });

  it('rejects markdown fences and extra prose', () => {
    expect(() => parseR2Claims('```json\n{"claims":[]}\n```', base.prose)).toThrow('R2_INVALID:CLAIMS_NOT_PURE_JSON');
    expect(() => parseR2Claims('答案是：{"claims":[]}', base.prose)).toThrow('R2_INVALID:CLAIMS_NOT_PURE_JSON');
  });
});

describe('R2 strict proposition parsing', () => {
  const propositions = compileAuthoritativePropositions(state);
  const id = propositions[0]!.id;

  it('accepts NOT_MENTIONED with empty evidence', () => {
    const judgements = parseR2Judgements(JSON.stringify({ judgements: [{ propositionId: id, verdict: 'NOT_MENTIONED', evidence: '' }] }), propositions);
    expect(judgements[0]?.verdict).toBe('NOT_MENTIONED');
  });

  it('requires evidence for a contradiction and a frame', () => {
    expect(() => parseR2Judgements(JSON.stringify({ judgements: [{ propositionId: id, verdict: 'CONTRADICTED', evidence: '' }] }), propositions))
      .toThrow('R2_INVALID:EVIDENCE_REQUIRED');
    expect(() => parseR2Judgements(JSON.stringify({ judgements: [{ propositionId: id, verdict: 'CONTRADICTED', evidence: '你把三块灵石排在柜面上' }] }), propositions))
      .toThrow('R2_INVALID:FRAME_REQUIRED');
  });

  it('rejects invented and duplicate proposition IDs', () => {
    expect(() => parseR2Judgements(JSON.stringify({ judgements: [{ propositionId: 'invented', verdict: 'NOT_MENTIONED' }] }), propositions))
      .toThrow('R2_INVALID:UNKNOWN_PROPOSITION');
    expect(() => parseR2Judgements(JSON.stringify({ judgements: [
      { propositionId: id, verdict: 'NOT_MENTIONED' },
      { propositionId: id, verdict: 'NOT_MENTIONED' },
    ] }), propositions)).toThrow('R2_INVALID:DUPLICATE_PROPOSITION');
  });
});

describe('R2 prompt construction and config binding', () => {
  it('puts forbidden facts in the auditor prompt but not in the public generator projection', () => {
    const secret = R2_FIXTURE_CASES.find(row => row.caseId === 'r2-forbidden-narration')!;
    const secretState = projectForAuditor(projectNarrativeState(secret.world, secret.scene));
    const prompt = buildR2ClaimPrompt(secretState, secret.prose);
    expect(prompt).toContain('药钱已经还清');
    expect(JSON.stringify(secretState.narrator.mustNotState)).toContain('药钱已经还清');
    const propositionPrompt = buildR2PropositionPrompt(compileAuthoritativePropositions(secretState), secret.prose);
    expect(propositionPrompt).toContain('药钱已经还清');
  });

  it('binds thinking/reasoning/max-token changes into the effective config hash', () => {
    const a = effectiveR2ConfigSha256(config, 'B_PROPOSITIONS');
    const b = effectiveR2ConfigSha256({ ...config, thinking: 'enabled' }, 'B_PROPOSITIONS');
    const c = effectiveR2ConfigSha256({ ...config, maxOutputTokens: 2048 }, 'B_PROPOSITIONS');
    const d = effectiveR2ConfigSha256(config, 'A_CLAIMS');
    expect(a).not.toBe(b);
    expect(a).not.toBe(c);
    expect(a).not.toBe(d);
  });
});

describe('R2 open-world parsing', () => {
  it('requires prose evidence but keeps the result advisory', () => {
    expect(parseR2OpenWorldFindings(JSON.stringify({
      findings: [{ evidence: '你把三块灵石排在柜面上', category: 'resource-delta', frame: 'narration' }],
    }), base.prose)).toHaveLength(1);
    expect(() => parseR2OpenWorldFindings(JSON.stringify({
      findings: [{ evidence: '不存在的原文', category: 'x' }],
    }), base.prose)).toThrow('R2_INVALID:EVIDENCE_NOT_IN_PROSE');
  });
});
