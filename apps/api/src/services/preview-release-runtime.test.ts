import { createHash } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { loadConfiguredTurnPlugin } from './preview-release-runtime.js';
import { P1_REVIEW_RULE_APPROVAL, P1_TRANSCENDENCE_R01_REVIEW_IDENTITY } from './p1-review-rule-approval.js';
import { P1_RULE_SEMANTIC_INPUTS } from './p1-prologue-plugin.js';

describe('engineering review identity cannot promote the historical host preview', () => {
  let directory: string;
  let pluginPath: string;
  let pluginSha256: string;
  beforeAll(async () => {
    directory = await mkdtemp(join(tmpdir(), 'jiuxiao-preview-negative-'));
    pluginPath = join(directory, 'synthetic-rules.mjs');
    // Synthetic host artifact only. These strings are test inputs, not author signatures.
    const source = `export const P1_RULE_SEMANTIC_INPUTS=${JSON.stringify(P1_RULE_SEMANTIC_INPUTS)};\n`
      + `export default {rules:${JSON.stringify({ ruleVersion: P1_REVIEW_RULE_APPROVAL.ruleVersion,
        canonVersion: P1_REVIEW_RULE_APPROVAL.canonVersion, memoryPolicyVersion: P1_REVIEW_RULE_APPROVAL.memoryPolicyVersion })}};\n`;
    await writeFile(pluginPath, source);
    pluginSha256 = `sha256:${createHash('sha256').update(source).digest('hex')}`;
  });
  afterAll(async () => { if (directory) await rm(directory, { recursive: true, force: true }); });

  it('keeps missing host approval closed', async () => {
    expect(await loadConfiguredTurnPlugin({ NODE_ENV: 'production', JIUXIAO_RELEASE_CHANNEL: 'preview-1',
      TURN_RULES_MODULE: pluginPath })).toBeUndefined();
  });

  it.each([
    ['engineering candidate', () => P1_TRANSCENDENCE_R01_REVIEW_IDENTITY.semanticSha256, 'PREVIEW_RULE_APPROVAL_INVALID'],
    ['historical approval', () => P1_REVIEW_RULE_APPROVAL.semanticSha256, 'PREVIEW_RULE_SEMANTIC_MISMATCH'],
  ] as const)('refuses the %s pin for the changed implementation', async (label, digest, expectedError) => {
    const approvalPath = join(directory, `${label.replaceAll(' ', '-')}.json`);
    await writeFile(approvalPath, JSON.stringify({
      scope: 'jiuxiao-preview-1-20261014', approvedBy: ['LYL', 'Bird'], authorizationSource: 'synthetic-negative-test-only',
      expiresAt: '2099-01-01T00:00:00Z', semanticSha256: digest(), pluginSha256,
    }));
    await expect(loadConfiguredTurnPlugin({ NODE_ENV: 'production', JIUXIAO_RELEASE_CHANNEL: 'preview-1',
      TURN_RULES_MODULE: pluginPath, TURN_RULES_APPROVAL_PATH: approvalPath })).rejects.toThrow(expectedError);
  });
});
