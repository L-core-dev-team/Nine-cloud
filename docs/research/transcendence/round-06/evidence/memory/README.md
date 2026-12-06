# R06 authorized memory consumer evidence

## What was proved

The authorized PostgreSQL outbox already retains memory class, source revision,
NPC acquisition time and supersession. The old ordinary narrative consumer discards
these fields when constructing its `{ summary, accessibility }` context, whereas
explicit recall uses class and supersession. A six-case real PostgreSQL probe makes
the comparison at compatible revision boundaries: recall at R3 reads through prior
R2; ordinary R3 adds only an unclassified row and has the same classified state
sources. No model was invoked, so the failed baseline proves loss of distinguishing
information, not a measured hallucination in generated prose.

The candidate introduces the explicit `authorized-temporal-r06-v1` consumer
semantics, preserves each authorized source, and binds the context to the accepted
receipt's save, branch, rule, revision and clock. `current-state` without a known
supersession is **last observed**, not proof of current truth. Source event revision
and NPC acquisition time do not invent when an older reported fact happened.
Historical events, beliefs and unclassified observations remain distinct. Old
receipts, outbox summaries, P4 retrieval, frozen T1 context v1 and legacy prompt
shape remain unchanged.

The SQL reader now receives `receipt.resultingRevision` before page and row-budget
accounting. Actual service adapter forwarding is a separate root integration
change; the independent adversary tests it through `ServerTurnService`. This
component probe intentionally does not claim to verify that adapter.

## Identity and results

| Evidence | Actual source | Result |
| --- | --- | --- |
| `baseline.json` | Clean local R05 `f0270fc0ecd4b61c4998b8a474cb1ceb81656bf1`, tree `1fbd9738aad525d61226080536b3a139b32363ce` | 3 FAIL / 3 PASS |
| `candidate-first.json` | R06 worktree based on `2608cda256b157c54394993561111ce4f9539d3c` with recorded uncommitted implementation | 6 PASS |
| `fixed.json` | Fixed code `713431043915b9c54d27b8612a4e283bac88ccac`, tree `20e0667e1b0122d5bcaa7ff4efb65c05b4445208` | 6 PASS |
| `fixed-build-unit.log` | `713431043915b9c54d27b8612a4e283bac88ccac` | Domain/API builds; five selected API files, 32 PASS |
| `integration-entry-owned/probe.log` | `713431043915b9c54d27b8612a4e283bac88ccac` | Two integration files, 3 PASS |
| `36fcbb8abeec2e86bb157d5d4a24f6811b621640` follow-up | Same-value witness wording and one regression, tested immediately before commit | Domain build; temporal file, 8 PASS |

The clean local R05 tree is byte-identical to remote base `2608cda...`; the baseline
execution nevertheless records its actual local commit and path. Baseline failure
is retained. The integration wrapper executes the **same six probe cases** and is
one Vitest test; it is not six additional independent successes. Its second file
contains two existing atomic memory-transaction tests. The 32 selected unit tests
include seven new temporal cases; the later eight-case run overlaps them and adds
only the equal-value witness regression.

`baseline-owned`, `candidate-first-owned`, `fixed-owned` and
`integration-entry-owned` retain the owned PostgreSQL guard, setup, migration,
probe and cleanup logs. Every database was a new loopback test cluster under the
unchanged `scripts/dev/transcendence-r02.mjs` runner, PostgreSQL 17.12; Node was
24.22.3 and pnpm 11.25.0. Production and external model calls were not used.

## Reproduction

Build the selected worktree normally with its frozen lockfile. The probe consumes
compiled code from the explicit `ROOT` argument. Use a new output path each time;
the script refuses to overwrite a result. `PG_BIN` must identify the independently
installed PostgreSQL binary directory, not a production database.

```sh
NODE_ENV=test JIUXIAO_TEST_PG_BIN="$PG_BIN" node scripts/dev/transcendence-r02.mjs --probe "$NEW_RUN_DIR" "$PROBE" "$ROOT" "$NEW_RESULT_JSON"
```

Here `PROBE` is the absolute path of this directory's `temporal-pg-probe.mjs`.
The fixed component execution used `ROOT` equal to
`/workspace/scratch/914b19e157a8/Nine-cloud-r06-memory`; the baseline used
`/workspace/scratch/914b19e157a8/Nine-cloud-r05`. Their exact runtime identities and
worktree status are recorded in the result JSON.

The selected integration entry was run with the same owned cluster wrapper:

```sh
NODE_ENV=test JIUXIAO_TEST_PG_BIN="$PG_BIN" node scripts/dev/transcendence-r02.mjs --probe "$NEW_RUN_DIR" "$ROOT/node_modules/vitest/vitest.mjs" run --root apps/api src/services/narrative-memory-context.integration.test.ts src/services/npc-memory-turn-transaction.integration.test.ts
```

## Boundaries and remaining integration

This is an authorized fixture using real atomic commits, not a legal pre-existing
P1 player journey: signed P1 ordinary talk grants were unclassified. Root is
implementing a separately identified v1.3 candidate that can create local public
witnesses and durable supersessions. The component evidence does not claim that
candidate loop has run, that a browser passed, that a model wrote better prose,
or that anything was merged or deployed.

The structured topic cue is used only inside the temporary retrieval projection;
the old retrieval function still receives the complete observation sequence for
decay. Context and prose recover the original stored summary. A unit with sixteen
unrelated later observations fixes accessibility at 0.5, catching a tempting but
incorrect prefilter that would erase forgetting history.

The later formatter correction is semantic: a new witness can confirm the same
value, so supersession is described as a newer witness, without inventing change.
No historical record is rewritten. Setup failures and their resolutions are
listed in `setup-notes.md` rather than hidden in an overall PASS.
