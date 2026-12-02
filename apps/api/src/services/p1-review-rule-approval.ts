/**
 * Semantic author approval for non-production P1 review.
 *
 * `semanticSha256` is the enforced identity: it binds the AST-normalised
 * runtime rule sources and is the only pin the loader fails closed on. The two
 * byte digests below are historical diagnostics — `turn-runtime` compares them
 * only to label drift, never to grant or deny a turn.
 *
 * `bundleSha256` binds the reviewed candidate bundle defined by
 * `scripts/p1-rule-candidate-bundle.files.json` and materialised by
 * `scripts/p1-rule-candidate-digest.mjs`:
 *
 *   node scripts/p1-rule-candidate-digest.mjs
 *
 * The bundle intentionally excludes `pnpm-lock.yaml`. The lockfile moves through
 * ordinary dependency maintenance (Dependabot, pnpm overrides, upstream merges)
 * and is already guarded by `pnpm install --frozen-lockfile` and the license
 * gate, so binding it here only forced a manual re-pin without protecting any
 * reviewed rule text — a dependency bump must never be able to masquerade as an
 * author-approved rule change. `pluginSourceSha256` below independently pins the
 * normalised plugin bytes, so the two digests together still fail closed on any
 * real edit to the reviewed gameplay sources.
 *
 * This merge additionally exports `./memory/recall-authorized.js` from
 * `packages/domain/src/index.ts` (the P4 authorised-recall surface), so the
 * bundle digest differs from the pre-merge value even though the reviewed P1
 * rule sources are byte-identical. The plugin-source pin below is therefore
 * the cross-branch invariant to compare; the bundle digest is tree-local.
 *
 * The semantic-source gate from the server-authoritative branch (PR #64) has
 * landed: `semanticSha256` below is the enforced identity and this digest
 * degrades to a byte diagnostic.
 *
 * Option a (co-approved by the authors, 2026-10-09) folds the P4
 * authorized-cue-recall artifacts into `createP1SaveMemoryPolicy`, so
 * `memoryPolicyArtifacts` in the semantic inputs moved and `semanticSha256`
 * was re-signed for that real semantic change. `bundleSha256` still matches:
 * the reviewed rule sources themselves are byte-identical.
 *
 * Plan B (adjudicated by LYL, 2026-10-10, co-signed by the Bird review agent):
 * newly created saves pin the v2 decay-gated recall artifacts
 * (`p4-recall-policy-v2.json`), so the v1 identity above moved to a historical
 * branch inside `p1-memory-policy.ts` and `semanticSha256` below was re-signed
 * from the recomputed actual digest. The rulebook, mechanics, constants,
 * templates and labels are unchanged; only the memory-policy artifact identity
 * moved with the adjudicated decay-gating change.
 */
export const P1_REVIEW_RULE_APPROVAL = Object.freeze({
  scope: 'p1-review-candidate-v1',
  bundleSha256: 'sha256:468a26ad109c64c6cf2a7224b0e895fd7614241e15c5b468842295d91dcddbce',
  pluginSourceSha256: 'sha256:94c57793bfde874469b81c1d97c914ab5591d628631564679f07d7e3aef83735',
  // LYL explicitly approved the Zod-only non-production identity update on 2026-11-09.
  // See docs/integration/2026-11-09-zod-semantic-approval.md; no rule/content/memory changes.
  semanticSha256: 'sha256:8b938f92e0427ef03b44a7fe6cb90f8fb208e9ca7140a316dae187dfdd422006',
  ruleVersion: 'prologue-v1-candidate-20261005',
  canonVersion: 'prologue-canon-candidate-20261005',
  actionRulesVersion: 'p1-actions-a4b8fbf7e6120840',
  combatRulesVersion: 'p1-combat-a4b8fbf7e6120840',
  memoryPolicyVersion: 'p1-memory-policy-v1',
} as const);

/**
 * Engineering candidate under the explicit PROJECT TRANSCENDENCE R01 mandate.
 * This is not a new author signature on gameplay or a host release approval.
 * Keep the historical object above unchanged; only the exact-local,
 * non-production review loader selects this separate candidate identity.
 */
export const P1_TRANSCENDENCE_R01_REVIEW_IDENTITY = Object.freeze({
  ...P1_REVIEW_RULE_APPROVAL,
  scope: 'transcendence-r01',
  identityKind: 'engineering-reviewed-nonproduction-candidate',
  authorizationSource: 'docs/research/transcendence/round-01/candidate-identity.md',
  historicalSemanticSha256: P1_REVIEW_RULE_APPROVAL.semanticSha256,
  semanticSha256: 'sha256:90061801f902a25f6d7f988f8c879b72128e563c6457327e91ba174208d3bb48',
} as const);

export type P1ReviewRuleApproval = typeof P1_REVIEW_RULE_APPROVAL | typeof P1_TRANSCENDENCE_R01_REVIEW_IDENTITY;
