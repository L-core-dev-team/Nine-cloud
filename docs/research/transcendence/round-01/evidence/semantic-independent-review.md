# R01 semantic identity — independent review

Reviewer: `/root/genesis_research`. Additional narrow static boundary audit: `/root/genesis_research/semantic_boundary` (no test execution by that child).

Reviewed main baseline: `684aced90726dc9366cb0f156629a992c5e756a4`; quota patch commit: `35600aa4198831131b4f17d28174569038f89667`; **final identity commit: `50e5ff9c3a0a654c4cf10b87711446219d4df591`**. The new identity diff was reviewed after the implementer declared runtime/source changes frozen, with final test/patch evidence reviewed again after commit. Its exact anchors are:

- Implementation: `sha256:4576e6c27060aad51f96535e6d0131bfeb59bda03e5dbe9066ecaee8f60c6fcc`.
- Aggregate semantic pin: `sha256:90061801f902a25f6d7f988f8c879b72128e563c6457327e91ba174208d3bb48`.
- New scope: `transcendence-r01`.

## Conclusion

No blocking defect found in the frozen runtime/source identity change. A distinct non-production engineering identity is warranted: the accepted-turn transaction changed real persistence/admission semantics, so the historical identity's rejection was correct. Replacing the old historical pin in place would misstate authority; excluding the lock behavior from normalization would weaken the gate. The reviewed implementation does neither.

This conclusion does not declare production authorization or host-preview compatibility. Current host-preview approvals remain bound to the historical identity and correctly reject this changed source tree. T1's separate pending-patch compatibility issue was resolved through a context-only copy and an actual implementer-run workflow, as recorded below; its original failed attempt remains evidence.

## Identity and authority boundaries

- The historical `P1_REVIEW_RULE_APPROVAL` object remains byte-for-byte unchanged, including its scope and `8b938f…2006` semantic pin. The 2026-11-09 record is unchanged.
- `P1_TRANSCENDENCE_R01_REVIEW_IDENTITY` is a separate frozen object. Its `identityKind` states engineering-reviewed nonproduction candidate, and its authorization source is the current user's R01 candidate-R&D mandate. Documentation explicitly denies a new coauthor approval or cryptographic signature.
- `turn-runtime.ts` selects the candidate only inside the existing exact-local review-plugin branch. It recomputes the actual implementation/semantic digest and compares against a literal pin. It does not read the generated JSON evidence as runtime authority, accept arbitrary plugin-provided expected values, or turn mismatch into a warning.
- Runtime metadata checks require candidate scope, pin, identity kind, authorization source, historical parent digest and version tuple. Historical scope with new pin, new scope with old pin, unknown scope and invented author approval are rejected.
- `NODE_ENV=production` still returns before importing the review plugin. The independent production author gate and `preview-release-runtime.ts` are unchanged. A new candidate pin in an otherwise shaped preview approval is rejected as invalid; the old pin applied to this changed source tree is rejected as a semantic mismatch.
- Rule/canon/action/combat/memory version fields remain unchanged; this review does not claim semantic equivalence of the persistence layer or create any new gameplay/Canon signature.

The literal pin plus repository review is an implementation admission mechanism, not a cryptographic authorization system. Future pin edits still require explicit review of the corresponding diff and applicable authority.

## Independent manifest reconstruction

I did not accept the candidate evidence's baseline as a given. The scratch script below extracted the original digest script and all its source inputs directly from git baseline `684aced…`, reconstructed a bounded historical tree, loaded that original script, and recomputed its identity using compiler API 6.0.2. It separately recomputed the current frozen source identity.

Result:

| Item | Independently observed |
| --- | --- |
| Historical source identity | `sha256:bdca5ebb4f91ec82b3e9269f05c974e971bf886ccc03c55bdb75c30b00860057` |
| Historical manifest count | 35 |
| Candidate source identity | `sha256:4576e6c27060aad51f96535e6d0131bfeb59bda03e5dbe9066ecaee8f60c6fcc` |
| Candidate manifest count | 37 |
| Existing unchanged entries | 31 |
| Existing changed entries | 4 |
| Added entries | 2 |
| Removed entries | 0 |

The four existing changed paths are `npc-memory-turn-transaction.ts`, `p1-prologue-plugin.ts`, `turn-runtime.ts` and the digest script itself. The two added paths are `account-save-lock.ts` and `postgres-cloud-save-repository.ts`. Their implementation effects were covered by the earlier quota review and this loader review. The entire historical and candidate per-file manifests in `candidate-identity-manifest.json` exactly match the independent recomputations.

Byte-for-byte preservation checks passed for:

- Historical approval object.
- `docs/integration/2026-11-09-zod-semantic-approval.md`.
- `scripts/p1-rule-candidate-bundle.files.json`.
- `normalizeRuleSemanticSource` function.
- `apps/api/src/services/author-rules-gate.ts`.
- `apps/api/src/services/preview-release-runtime.ts`.

## Personally executed verification

```sh
node <workspace>/r01-independent-semantic-manifest.mjs

pnpm exec vitest run apps/api/src/services/p1-review-rule-approval.test.ts apps/api/src/services/turn-runtime.test.ts apps/api/src/services/rule-semantic-fingerprint.test.ts apps/api/src/services/preview-release-runtime.test.ts

node --check scripts/build/t1-authority-ci.mjs
git diff --check
```

All commands exited 0. Vitest reported **4 files / 170 tests passed**. These are the same scoped cases run by the implementer, independently rerun; do not count them twice as distinct tests.

The tests include an actual candidate loader success, a changed rules payload rejected by that loader, metadata impersonation failures, production refusing before import, and independent host-preview refusal paths. The helper mutation test copies the complete bounded source tree, changes the lock namespace literal from 874312 to 874313, recomputes whole-source and aggregate identities, and verifies refusal by the fixed semantic gate. It also checks both added files are in the manifest. This proves the helper's content is bound; it does not merely compare SQL text with an expected constant.

Evidence:

- `<workspace>/r01-independent-semantic-manifest.mjs` — reconstruction script.
- `<workspace>/r01-independent-semantic-manifest.json` — computed manifest delta and preservation results.
- `<workspace>/r01-independent-semantic-gate.log` — actual 170-test run.

## T1 boundary, compatibility and execution attribution

The initial `scripts/build/t1-authority-ci.mjs` change keeps an exact assertion that the pending implementation is rejected by the real loader, but updates `expected=` to the engineering candidate actually selected by that loader. It also logs the historical pin separately. This is a necessary expectation update, not permission to admit the pending patch.

The implementer subsequently reported an actual T1 run failing earlier at `git apply`: the historical patch's BEGIN/account-lock context no longer matches the new quota-lock lines. At that stage the full T1 database/temporary-build workflow had not completed. The required adaptation had to preserve original semantic additions/deletions, retain the new shared lock in the applied tree, and still fail exact semantic admission. The completed adaptation review and actual workflow log verification follow; a syntax check alone was not treated as sufficient.

Additional static reviewer observation (pre-existing, not a new bypass): `loadConfiguredTurnPlugin(env)` delegates non-preview loading to a function that reads global `process.env.NODE_ENV`. The actual runtime caller `index.ts:58` passes `process.env`, so this source mismatch is not present at the current production entry. A future caller passing a separate environment object should be reviewed separately.

### T1 context adaptation — independent static check completed

The root authorized a minimal compatibility copy, retaining the historical artifact. I compared both full patch files and independently ran:

```sh
git apply --check --ignore-space-change --whitespace=nowarn docs/research/transcendence/round-01/t1-authority.transcendence-r01.PENDING.patch
```

Exit 0. The only full-file differences are one hunk coordinate/count (`-272,11 +280,13` to `-273,14 +281,16`) and three context lines for the already-present owner quota lock. All actual addition/deletion lines are identical. The applied context retains `BEGIN → Q(owner) → account`; it does not remove or relocate the lock. The script explicitly selects this new PENDING copy with no permissive fallback, and still requires the real loader's exact semantic-mismatch error.

- Historical patch matches git baseline byte-for-byte: `sha256:23678dd62605da2b95ac956dbc9043912efe88a978ddedbceb4d23d74939b18f`.
- Context-adapted patch: `sha256:070602547ac7b07e2e92717eee0ef8923389da285e16ce1dcf9672ac88b54a0b`.
- Addition/deletion lines, joined by LF with one trailing LF: `sha256:f3b7401718f766016ad7992863bf5d32e60db2e4cd4b88a5d2495e95c5eded2d`, identical for both patches and matching the manifest.
- Independent raw comparison evidence: `<workspace>/r01-independent-t1-patch-check.json` (its recorded line hash omits the final LF, so that hash is `3069e101…`, while equality is independently true).

The implementer was notified this adaptation was clear for its actual isolated T1 workflow. The candidate's fixed source and aggregate digests above are unaffected by this out-of-manifest compatibility artifact.

### Final T1 log verification and committed test check

I read the implementer's actual log `<workspace>/r01-candidate-identity-t1-green.log` after completion. It shows PostgreSQL 17.12 startup, the actual T1 script invocation, the following exact admission record, **1 integration file / 7 tests passed**, and PostgreSQL shutdown:

- PENDING implementation: `sha256:4a11017fa4cb84c57859ef7f21fdc00cbc40697b469520445c06c3f116cae747`.
- PENDING aggregate: `sha256:6d922a45ec2aa721e889fdee8898bdfd335f37765367c212cb427b8addd179be`.
- Selected R01 engineering pin: `sha256:90061801f902a25f6d7f988f8c879b72128e563c6457327e91ba174208d3bb48`.
- Admission: `rejected_by_exact_local_loader`.

The implementer reported process exit 0. This is **read-only independent log corroboration of their execution**, not a claim I personally executed the T1 database workflow. The initial failed log `r01-candidate-identity-t1.log` remains distinct and must not be relabelled successful. The denial plus isolated integration success does not approve the PENDING T1 runtime for deployment.

After the manifest test was extended to verify both patch hashes and identical actual change lines, I personally reran the changed file at final commit `50e5ff9…`:

```sh
pnpm exec vitest run apps/api/src/services/p1-review-rule-approval.test.ts
```

Result: **1 file / 13 tests passed, exit 0**, recorded at `<workspace>/r01-independent-semantic-final-approval.log`. These 13 cases are a rerun of the changed subset of the earlier 170, not 13 additional unique tests. No blocking finding remains in the reviewed final identity/T1 compatibility diff; production authorization is unchanged.
