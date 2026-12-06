# R06 T1 component and refusal revalidation

An agent who did not implement the publication single-statement repair executed
the existing component tests and the explicit R06 engineering-refusal path on the
root integration checkout. This is independent **execution**, not a claim that the
agent independently designed all nineteen tests, or independently reviewed its
own memory/identity implementation.

- Actual root HEAD before and after: `af9e5415213c3851b19136e3c6db11a028970423`.
- Runtime source: `sha256:176ca9853a38ce5e76a8fa8edab26fc4e75389f62d0cd24f0b64fee68956f5d1`.
- Both source pin checks passed. All 542 compiled-module and executed-test/runner
  input hashes were unchanged. The before/after snapshots retain the actual
  untracked documentation/evidence status; this is not a claim of a globally
  clean worktree. No tracked paths changed between the two captured HEADs.
- Runner commit: `917a587908bad3de837b7914f89e1a6132e17660`. Its only differences
  from the retained R03 helper are the evidence format label and explicit R06
  boundary flag. The old helper and actual admission gate were not modified.
- Each mode created and verified its own new PostgreSQL 17.12 cluster, used only
  synthetic data and distinct fixture roles, and removed its owned cluster.
- The already built root modules were used directly. This execution did not
  build or modify root production code while its separate browser validation ran.

## Results

`components/result.json` is PASS: one Vitest file, **19 tests passed**. This repeats
the actual publication, interleaving, lifecycle, corruption and authority tests;
it is not nineteen newly discovered behaviors. The intentional PostgreSQL errors
in `components/run.log` are exercised failure cases within the passing suite.

`boundary/result.json` is PASS. The ordinary non-production engineering runtime
committed its pre-fence control turn and returned its retained narrative. Then:

| Attempt | Required and observed result |
| --- | --- |
| Ordinary engineering review with T1 | `NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED` |
| v1.2 with T1 | `NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED` |
| v1.3 with T1 | `NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED` |
| Historical host approval on the R06 source tree | `PREVIEW_RULE_SEMANTIC_MISMATCH` |

Save, receipt, event, ownership and generation counts were unchanged by the four
refused starts. The historical preview-browser positive path is explicitly
`NOT_RUN_ON_R06`. These results do not authorize T1 production or host deployment.
No external model was called.

Exact commands, the source pin, input maps, lifecycle cleanup, flags, observed
diagnostics and known overlaps are retained in `verification.json`, the two input
snapshots and the per-mode raw logs/results.
