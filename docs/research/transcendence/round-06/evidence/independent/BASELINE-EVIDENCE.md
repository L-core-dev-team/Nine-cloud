# R06 independent baseline evidence

Agent: `/root/r06_adversary`. Role: nonimplementing adversary. No product source or implementation tests were changed by this agent. These findings were produced separately from the implementation worktrees.

## Identity and interpretation

Both substantive probes executed the existing `Nine-cloud-r05` checkout at local commit `f0270fc0ecd4b61c4998b8a474cb1ceb81656bf1`, tree `1fbd9738aad525d61226080536b3a139b32363ce`. This tree equals the fetched R05 PR head `2608cda256b157c54394993561111ce4f9539d3c`; it is not main or a production identity. Per-file TypeScript and compiled JavaScript hashes were recorded before and after each run and remained unchanged. `baseline-manifest.json` records artifact sizes, SHA-256 hashes, commands and result classifications.

| Probe | Actual layer | Result | Scope |
| --- | --- | --- | --- |
| `historical-memory-budget.mjs` | Real PostgreSQL 17.12, real atomic initial talk, repository adapter and ServerTurnService; explicitly synthetic future storage fixture | 2 FAIL / 1 PASS | An R1 historical context and duplicate request retry fail after 10,000 later stored authorized observations. The old receipt stays intact. |
| `talk-log-limit.mjs` | Real v1.2 initial state, rules, reducers and prepareTurn; no database | FAIL: 1,727 accepted transitions, turn 1,728 rejected | A requested 2,050-turn legal same-location talk trace cannot complete. The first blocking constraint is the 256,000-byte event payload bound, before the 2,048-entry log bound. |

## Historical context depends on irrelevant future volume

`baseline-historical-budget.json` contains the assertions and source fingerprints; `baseline-budget-owned/` retains the actual isolated-cluster logs. A genuine v1.2 same-location talk to `npc_cenjiu` creates R1 and one authorized observation. Its duplicate request initially invokes the capture-only narrator successfully. The fixture then inserts 10,000 declared future event/outbox rows. They pass the actual event schema, frozen grant projection, outbox validator, foreign keys and event hash chain; the persistent fixture explicitly advances the save revision and clock. This is **not** a claim that 10,000 normal P1 actions completed.

The actual ServerTurn repository adapter omits the existing sixth `throughRevision` argument. Ordinary narrative context reads all pages, applies its 10,000-record limit, and only then filters by the historical receipt. Both failing cases execute 101 real SELECTs and return 10,101 SQL rows (including pagination lookahead); every query has a null revision boundary.

The direct context case throws `NARRATIVE_MEMORY_LIMIT_EXCEEDED`. The real R1 duplicate request still returns its exact immutable accepted receipt, but narrative delivery becomes `NARRATIVE_UNAVAILABLE` and the narrator callback is never invoked. A direct six-argument repository positive control reads only one authorized R1 row with one query; a wrong-owner control reads zero. This distinguishes the adapter/context defect from a missing SQL capability or a model failure.

## A legal long session reaches a different, earlier capacity defect

`baseline-talk-log-limit-final.json` is the final strict result; `baseline-talk-log-limit-final.log` contains progress and completion output. It starts from the real V3 initial save and executes actual rules and reducers for every successful transition. It does not inject a prefilled interaction log or forge a no-op rule.

All 1,727 successful actions remain at `loc_luhuadu`, increment the real revision, and generate accepted `talk.occurred` events. Turn 1,728 returns a recorded domain rejection, `ENV_PAYLOAD_INVALID`, at unchanged revision 1,727. Turn 2,049 is never reached. The actual last accepted event payload is 255,876 UTF-8 bytes. Current facts are 128,603 bytes and the log has 1,727 entries. A diagnostic lower bound for the mandatory next log-and-clock delta is 256,024 bytes, rejected by the real event schema with `Event payload exceeds JSON bounds`. This lower bound is a derived diagnostic, not a captured committed event or a simulated rule decision.

The interaction log is appended and schema-validated but is not read for quest/reward/first-interaction decisions in the inspected non-test P1 sources. The original event and authorized outbox are separate history stores. A new rule may therefore bound this projection, provided the emitted delta still names the actual original log in `before` and all original events remain replayable. Frozen v1/v1.1/v1.2 semantics must not be silently changed.

## Preserved setup and discovery corrections

| Preserved artifact | Correct classification |
| --- | --- |
| `talk-log-initial-setup.json` | SETUP_FAILED, zero cases: first invocation omitted `NODE_ENV=test`; the real review runtime guard refused admission. |
| `talk-log-envelope-setup.json`, `.log`, `talk-log-limit-initial.mjs`, and `talk-log-envelope-setup-interpretation.json` | SETUP_FAILED, zero valid transitions: initial probe supplied V2 instead of the real v1.2 V3 envelope. The raw FAIL is not a product counterexample. |
| `baseline-talk-log-limit-v2.json`, `.log`, `talk-log-limit-discovery.mjs`, and `talk-log-discovery-interpretation.json` | CAPACITY_BOUNDARY_OBSERVED, not sustained-playability PASS. The discovery predicate only required no thrown exception and incorrectly permitted a returned rejection. |
| `baseline-talk-log-limit-final.json` | The corrected predicate requires every requested transition to complete. The observed capacity boundary is FAIL. |

## Candidate acceptance obligations

1. Run the unchanged historical-budget probe at an explicitly fixed integrated candidate. Its actual ServerTurn adapter, not only the raw repository, must honor the old receipt boundary. Preserve all three cases and exact old-receipt equality.
2. Run the same complete legal talk sequence beyond turn 2,049 under the explicitly new rule version. Independently reduce every emitted event again from the original pre-action save and check equality with the prepared save, especially turns 256 and 257. Confirm bounded log size and complete requested count. A returned rejection is failure.
3. Verify local witness acquisition before/after clearance, no remote automatic knowledge update, same-value replacement, old-request replay, unknown versus an observed negative fact, and authorization failures using the actual supported gameplay path. A current-state supersession link must be derived from durable authorized history rather than the bounded journal.
4. Distinguish an authorized past witness from a claim about present truth. Preserve observation time, source time and receipt revision separately. Do not claim that P4 historical-slot recall retrieves superseded current-state rows unless that exact interface actually does so.

No external model, browser, HTTP authentication, T1 host admission, production deployment or human literary-quality evaluation was exercised by these two baseline probes. The PostgreSQL cluster was created, guarded, migrated, stopped and removed by the existing owned-test wrapper. Wrapper exit 1 reflects the substantive red probe, not a failed cluster setup.
