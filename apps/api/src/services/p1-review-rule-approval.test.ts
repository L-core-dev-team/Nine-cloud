import { createHash } from 'node:crypto';
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { describe, expect, it, vi } from 'vitest';
import { P1_REVIEW_RULE_APPROVAL, P1_TRANSCENDENCE_R01_REVIEW_IDENTITY } from './p1-review-rule-approval.js';
import { evaluateP1ReviewSemanticGate } from './p1-review-semantic-gate.js';
import { loadTurnPlugin } from './turn-runtime.js';
import p1ProloguePlugin, { P1_RULE_SEMANTIC_INPUTS } from './p1-prologue-plugin.js';
import { computeRuleSemanticSourceDigest } from '../../../../scripts/p1-rule-semantic-source-digest.mjs';
import { computeRuleSemanticDigest } from './rule-semantic-fingerprint.js';
import { createP1RuleSemanticDependencies } from './p1-rule-semantic-functions.js';

describe('P1 semantic review approval gate', () => {
  it('keeps the reviewed bundle independent of the lockfile and drift-labelled as a byte diagnostic', () => {
    const repositoryRoot = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
    const manifestPath = resolve(repositoryRoot, 'scripts/p1-rule-candidate-bundle.files.json');
    const definition = JSON.parse(readFileSync(manifestPath, 'utf8')) as { format: string; files: string[] };

    // Dependency maintenance must not be able to move a reviewed-rule identity.
    expect(definition.files).not.toContain('pnpm-lock.yaml');

    const manifest = [...definition.files].sort().map(path => ({
      path,
      sha256: createHash('sha256').update(readFileSync(resolve(repositoryRoot, path))).digest('hex'),
    }));
    const digestInput = `${definition.format}\n${manifest.map(({ path, sha256 }) => `${path}\0${sha256}`).join('\n')}\n`;
    const bundleSha256 = `sha256:${createHash('sha256').update(digestInput, 'utf8').digest('hex')}`;
    expect(bundleSha256).toBe(P1_REVIEW_RULE_APPROVAL.bundleSha256);

    // semanticSha256 is the enforced pin; the byte diagnostics are only compared
    // to label drift, so a changed plugin source must not silently match them.
    const pluginSource = readFileSync(new URL('./p1-prologue-plugin.ts', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
    const pluginBytes = `sha256:${createHash('sha256').update(pluginSource, 'utf8').digest('hex')}`;
    expect(pluginBytes).not.toBe(P1_REVIEW_RULE_APPROVAL.pluginSourceSha256);
    expect(P1_REVIEW_RULE_APPROVAL.pluginSourceSha256)
      .toBe('sha256:94c57793bfde874469b81c1d97c914ab5591d628631564679f07d7e3aef83735');
  });

  it('accepts the separately identified engineering candidate when historical byte pins drift', async () => {
    const path = fileURLToPath(new URL('./p1-prologue-plugin.js', import.meta.url));
    const log = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    try {
      const plugin = await loadTurnPlugin(path);
      expect(plugin).toBeDefined();
      expect(plugin?.reviewApproval).toEqual(P1_TRANSCENDENCE_R01_REVIEW_IDENTITY);
      expect(log).toHaveBeenCalledWith(expect.stringContaining('P1_REVIEW_RULE_BYTE_DRIFT_SEMANTICS_MATCH'));
    } finally {
      log.mockRestore();
    }
  });

  it('fails closed with a semantic-specific diagnostic when the semantic digest changes', () => {
    const result = evaluateP1ReviewSemanticGate(
      `sha256:${'0'.repeat(64)}`,
      `sha256:${'1'.repeat(64)}`,
      { bundleMatches: false, pluginSourceMatches: false },
    );
    expect(result.status).toBe('semantic_mismatch');
    if (result.status === 'semantic_mismatch') {
      expect(result.error).toContain('P1_REVIEW_RULE_SEMANTIC_MISMATCH');
      expect(result.error).toContain('expected=sha256:');
      expect(result.error).toContain('actual=sha256:');
    }
  });

  it('rejects a changed semantic payload through the real review-plugin loader', async () => {
    const path = fileURLToPath(new URL('./p1-prologue-plugin.js', import.meta.url));
    const changedInputs = {
      ...P1_RULE_SEMANTIC_INPUTS,
      rulebook: { ...P1_RULE_SEMANTIC_INPUTS.rulebook, ruleVersion: 'semantically-changed' },
    };
    await expect(loadTurnPlugin(path, async () => ({
      default: p1ProloguePlugin,
      P1_RULE_SEMANTIC_INPUTS: changedInputs,
    }))).rejects.toThrow(/P1_REVIEW_RULE_SEMANTIC_MISMATCH/);
  });
  it('distinguishes byte-only drift from semantic mismatch without blocking', () => {
    expect(evaluateP1ReviewSemanticGate(
      `sha256:${'1'.repeat(64)}`,
      `sha256:${'1'.repeat(64)}`,
      { bundleMatches: false, pluginSourceMatches: false },
    )).toEqual({ status: 'approved_with_byte_drift', diagnostic: 'P1_REVIEW_RULE_BYTE_DRIFT_SEMANTICS_MATCH' });
  });

  it('preserves the historical approval separately from the non-production engineering identity', () => {
    expect(P1_REVIEW_RULE_APPROVAL.scope).toBe('p1-review-candidate-v1');
    expect(P1_REVIEW_RULE_APPROVAL.semanticSha256).toBe('sha256:8b938f92e0427ef03b44a7fe6cb90f8fb208e9ca7140a316dae187dfdd422006');
    expect(P1_TRANSCENDENCE_R01_REVIEW_IDENTITY.scope).toBe('transcendence-r01');
    expect(P1_TRANSCENDENCE_R01_REVIEW_IDENTITY.identityKind).toBe('engineering-reviewed-nonproduction-candidate');
    expect(p1ProloguePlugin.reviewApproval).toEqual(P1_TRANSCENDENCE_R01_REVIEW_IDENTITY);
    expect(P1_TRANSCENDENCE_R01_REVIEW_IDENTITY.semanticSha256).not.toBe(P1_REVIEW_RULE_APPROVAL.semanticSha256);
  });

  it.each([
    ['historical scope with new digest', { scope: P1_REVIEW_RULE_APPROVAL.scope }],
    ['candidate scope with historical digest', { semanticSha256: P1_REVIEW_RULE_APPROVAL.semanticSha256 }],
    ['unknown scope', { scope: 'unreviewed-candidate' }],
    ['invented author approval', { identityKind: 'author-approved' }],
    ['substituted authorization source', { authorizationSource: 'unreviewed-document.md' }],
  ])('rejects approval metadata impersonation: %s', async (_label, changed) => {
    const path = fileURLToPath(new URL('./p1-prologue-plugin.js', import.meta.url));
    const log = vi.spyOn(console, 'info').mockImplementation(() => undefined);
    try {
      await expect(loadTurnPlugin(path, async () => ({
        default: { ...p1ProloguePlugin, reviewApproval: { ...P1_TRANSCENDENCE_R01_REVIEW_IDENTITY, ...changed } },
        P1_RULE_SEMANTIC_INPUTS,
      }))).rejects.toThrow('P1_REVIEW_RULE_APPROVAL_MISMATCH');
    } finally { log.mockRestore(); }
  });

  it('pins the evidence manifest without using its generated values as runtime approval', () => {
    const root = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
    const manifest = JSON.parse(readFileSync(resolve(root, 'docs/research/transcendence/round-01/candidate-identity-manifest.json'), 'utf8'));
    const actual = computeRuleSemanticSourceDigest(root);
    expect(actual).toEqual(manifest.candidate.source);
    const digest = computeRuleSemanticDigest(createP1RuleSemanticDependencies({
      ...P1_RULE_SEMANTIC_INPUTS, implementationFingerprint: actual.sha256,
    }));
    expect(digest).toBe(P1_TRANSCENDENCE_R01_REVIEW_IDENTITY.semanticSha256);
    expect(manifest.candidate.semanticSha256).toBe(digest);
    expect(manifest.baseline.semanticSha256).toBe(P1_REVIEW_RULE_APPROVAL.semanticSha256);
    const before = new Map<string, string>(manifest.baseline.source.files.map((file: { path: string; sha256: string }) => [file.path, file.sha256]));
    expect(manifest.delta.addedToSourceIdentity).toEqual(actual.files.filter(file => !before.has(file.path)));
    expect(manifest.delta.changed).toEqual(actual.files.filter(file => before.has(file.path) && before.get(file.path) !== file.sha256)
      .map(file => ({ path: file.path, before: before.get(file.path), after: file.sha256 })));
    expect(manifest.delta.removed).toEqual(manifest.baseline.source.files.filter((file: { path: string }) =>
      !actual.files.some(current => current.path === file.path)));
    for (const file of manifest.unchangedHistoricalFiles) {
      expect(createHash('sha256').update(readFileSync(join(root, file.path))).digest('hex')).toBe(file.sha256);
    }
    const pending = manifest.pendingT1ContextAdaptation;
    const actualChanges = [pending.historicalPatch, pending.candidatePatch].map(file => {
      const source = readFileSync(join(root, file.path), 'utf8');
      expect(createHash('sha256').update(source).digest('hex')).toBe(file.sha256);
      const changes = source.split('\n').filter(line => /^[+-]/.test(line) && !line.startsWith('+++ ') && !line.startsWith('--- ')).join('\n') + '\n';
      expect(createHash('sha256').update(changes).digest('hex')).toBe(pending.identicalAddedDeletedCodeSha256);
      return changes;
    });
    expect(actualChanges[0]).toBe(actualChanges[1]);
  });

  it('rejects a real AST change in the shared lock module through the semantic gate', () => {
    const root = resolve(fileURLToPath(new URL('../../../../', import.meta.url)));
    const copy = mkdtempSync(join(tmpdir(), 'jiuxiao-r01-identity-'));
    try {
      const original = computeRuleSemanticSourceDigest(root);
      expect(original.files.map(file => file.path)).toContain('apps/api/src/services/account-save-lock.ts');
      expect(original.files.map(file => file.path)).toContain('apps/api/src/services/postgres-cloud-save-repository.ts');
      for (const { path } of original.files) {
        mkdirSync(dirname(join(copy, path)), { recursive: true });
        copyFileSync(join(root, path), join(copy, path));
      }
      const lock = join(copy, 'apps/api/src/services/account-save-lock.ts');
      const source = readFileSync(lock, 'utf8');
      const mutated = source.replace('874312', '874313');
      expect(mutated).not.toBe(source);
      writeFileSync(lock, mutated);
      const changed = computeRuleSemanticSourceDigest(copy);
      expect(changed.sha256).not.toBe(original.sha256);
      const digest = computeRuleSemanticDigest(createP1RuleSemanticDependencies({
        ...P1_RULE_SEMANTIC_INPUTS, implementationFingerprint: changed.sha256,
      }));
      expect(evaluateP1ReviewSemanticGate(P1_TRANSCENDENCE_R01_REVIEW_IDENTITY.semanticSha256, digest,
        { bundleMatches: true, pluginSourceMatches: true })).toMatchObject({ status: 'semantic_mismatch' });
    } finally { rmSync(copy, { recursive: true, force: true }); }
  });
});
