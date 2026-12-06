import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it, vi } from 'vitest';
import p1Plugin from './p1-prologue-plugin.js';
import { P1_REVIEW_RULE_APPROVAL } from './p1-review-rule-approval.js';
import { createPrologueV11ReviewPlugin } from './prologue-v11-review-plugin.js';
import { createPrologueV12ReviewPlugin } from './prologue-v12-review-plugin.js';
import { TRANSCENDENCE_R06_ENGINEERING_IDENTITY as identity } from './transcendence-r06-identity.js';
import { loadTurnPlugin, matchesTranscendenceR06Identity, type TurnPlugin } from './turn-runtime.js';

afterEach(() => { vi.unstubAllEnvs(); vi.restoreAllMocks(); });

function engineeringBase(): TurnPlugin {
  const { reviewApproval: _history, ...base } = p1Plugin;
  return { ...base, engineeringIdentity: identity };
}

describe('R06 consequence engineering identity boundary', () => {
  it('keeps genuine historical rule input distinct from the integrated loader result', async () => {
    vi.stubEnv('NODE_ENV', 'test');
    vi.spyOn(console, 'info').mockImplementation(() => undefined);
    const loaded = await loadTurnPlugin(fileURLToPath(new URL('./p1-prologue-plugin.js', import.meta.url)));
    expect(loaded!.reviewApproval).toBeUndefined();
    expect(loaded!.engineeringIdentity).toEqual(identity);
    expect(p1Plugin.reviewApproval).toEqual(P1_REVIEW_RULE_APPROVAL);
    const oldV11 = createPrologueV11ReviewPlugin(p1Plugin);
    const currentV11 = createPrologueV11ReviewPlugin(loaded!);
    const currentV12 = createPrologueV12ReviewPlugin(loaded!);
    expect(oldV11.engineeringIdentity).toBeUndefined();
    expect(currentV11.engineeringIdentity).toEqual(identity);
    expect(currentV12.engineeringIdentity).toEqual(identity);
    expect(currentV11.reviewApproval).toBeUndefined();
    expect(currentV12.reviewApproval).toBeUndefined();
    expect(currentV11.rules!.ruleVersion).toBe(oldV11.rules!.ruleVersion);
  });

  for (const field of ['scope', 'kind', 'authority', 'sourceSha256', 'semanticSha256'] as const) {
    it(`rejects a forged engineering ${field} at the versioned factory`, () => {
      vi.stubEnv('NODE_ENV', 'test');
      const forged = { ...identity, [field]: 'unreviewed' };
      expect(matchesTranscendenceR06Identity(forged)).toBe(false);
      expect(() => createPrologueV11ReviewPlugin({ ...engineeringBase(), engineeringIdentity: forged } as unknown as TurnPlugin))
        .toThrow('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
    });
  }

  it('rejects mixed identities, extra metadata, and an old scope carrying the new semantic pin', () => {
    vi.stubEnv('NODE_ENV', 'test');
    expect(() => createPrologueV11ReviewPlugin({ ...p1Plugin, engineeringIdentity: identity }))
      .toThrow('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
    expect(matchesTranscendenceR06Identity({ ...identity, approvedByOwner: true })).toBe(false);
    expect(() => createPrologueV11ReviewPlugin({ ...p1Plugin,
      reviewApproval: { ...P1_REVIEW_RULE_APPROVAL, semanticSha256: identity.semanticSha256 },
    } as unknown as TurnPlugin)).toThrow('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
  });

  it('rejects an engineering identity with the wrong base rule tuple', () => {
    vi.stubEnv('NODE_ENV', 'test');
    const base = engineeringBase();
    expect(() => createPrologueV11ReviewPlugin({ ...base,
      rules: { ...base.rules!, canonVersion: 'unreviewed-canon' },
    })).toThrow('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
  });

  it('refuses production before importing any plugin and keeps both factories closed', async () => {
    vi.stubEnv('NODE_ENV', 'production');
    const load = vi.fn();
    expect(await loadTurnPlugin(fileURLToPath(new URL('./p1-prologue-plugin.js', import.meta.url)), load)).toBeUndefined();
    expect(load).not.toHaveBeenCalled();
    expect(() => createPrologueV11ReviewPlugin(engineeringBase())).toThrow('PROLOGUE_V11_REQUIRES_REVIEW_RUNTIME');
    expect(() => createPrologueV12ReviewPlugin(engineeringBase())).toThrow('PROLOGUE_V12_REQUIRES_REVIEW_RUNTIME');
  });
});
