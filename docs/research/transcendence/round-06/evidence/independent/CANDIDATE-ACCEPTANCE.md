# R06 independent candidate acceptance

## Fixed candidate and independence

The nonimplementing adversary `/root/r06_adversary` created a separate detached worktree at **`484fc551afb518f21834d0d8d1af7516b2ac2114`**, tree **`8653c8d6f47fc2fd70a8721f84f3f0df1f85cf26`**. It ran `pnpm install --offline --frozen-lockfile` (131 cached packages, no downloads) and independently built the API with its workspace dependencies using `pnpm --filter @jiuxiao/api... build`. No product files were modified by the adversary.

The two PostgreSQL probes ran in distinct owned, disposable PostgreSQL 17.12 clusters. They used the original migration and guard wrapper. Both wrappers exited 0 and cleaned up their own clusters. The long-session probe was independent of those databases. All three reported unchanged inspected TypeScript/compiled JavaScript fingerprints, and the fixed worktree HEAD remained unchanged. Exact invocations, artifact hashes and exit codes are in `candidate-manifest.json`.

## Results

| Independent probe | Result | What was actually established |
| --- | --- | --- |
| Unchanged `historical-memory-budget.mjs` | **3 / 3 PASS** | The original two real-adapter baseline failures now pass. Old R1 context and duplicate replay read one SQL row in one query with `throughRevision=1`, instead of 101 SELECTs/10,101 SQL rows with no boundary. The original receipt and historical context are unchanged. |
| `durable-witness-adversary.mjs` | **6 / 6 PASS** | Genuine legal interactions evict an old witness from the journal; persistent authorization survives, same-value renewal supersedes it, historical retry remains exact, and a real stale CAS competitor leaves no partial observation. |
| `long-session-replay.mjs`, explicit v1.3 | **2,050 / 2,050 actions and 2,050 / 2,050 replay transitions PASS** | The same repeated legal `npc_cenjiu`/`这石头怎么办` action sequence reaches beyond the old turn-1,728 payload failure and turn-2,048 schema limit. A fresh runtime then replays every JSON-serialized event from the original initial save and matches the expected state at every revision. |

The last row is **one complete trace plus its replay**, not 4,100 independently designed tests. The six database cases are a deliberately chained journey, not six independent random trials. These executions do not constitute a statistical failure-rate estimate or a benchmark.

### Historical memory volume

The unchanged baseline probe retains its declared 10,000-row synthetic future-storage fixture. Only the initial game and initial talk are genuine v1.2 gameplay commits in that probe. The future rows pass real event and grant validators and PostgreSQL constraints, but are not 10,000 executed player turns. The raw repository wrong-owner control still returns zero rows.

The narrator callback is a capture-only test callback. Although the unchanged API enum labels its return `source: model`, **no external model is called**. This result establishes context delivery and immutable retry behavior, not language quality or model performance.

### Durable knowledge after real journal eviction

After the first genuine R1 ferry witness, **346 actual legal talks to `npc_shuiyuya`** caused the old `npc_cenjiu` observation to disappear from the bounded journal. At R347 the journal occupied **63,814 UTF-8 bytes**, while the original authorized outbox row and current-state head still existed. No test code deleted or rewrote a game event, receipt, journal or observation.

The next same-location Cenjiu talk, R348, observed the same `aground` value. It created one new head and a durable supersession of the old R1 row. Actual ordinary narrative retrieval returned that old row with `status: superseded`; actual deterministic prose qualified it as prior knowledge rather than current fact. No change of ferry condition was invented from a repeated equal-valued observation.

A fresh repository adapter and service then retried the original R1 request. The immutable receipt, full temporal context and deterministic narrative were exactly equal to their original values. A historical head query at R1 returned the original unsuperseded view. Wrong-account, wrong-NPC, wrong-policy and pre-observation revision queries all returned no heads.

For concurrency, a transparent wrapper paused one **completed real current-head SELECT**. A different genuine turn committed R349 before the old reader resumed. The loser returned `revision_conflict`, with **zero loser events and zero loser receipts**. The winner wrote exactly one observation and one supersession. The full persisted event hash chain verified successfully. This uses controlled scheduling of real operations, not fabricated database return values or a replacement reducer.

### Bounded projection and full event replay

The v1.3 interaction log remained bounded at **256 entries**, with a maximum observed event payload of **38,370 bytes** in the 2,050-action trace. Checkpoints explicitly cover 255, 256, 257, 1,727, 1,728, 2,048, 2,049 and 2,050. Every emitted delta names the actual pre-action log in its `before` field.

The complete JSON event sequence has SHA-256 `bc0babbb437f4d5a08f78f94b5f0e0f5115c3f945d082ce2401d0fe4f79dd5a2`. Final prepared and replayed saves both have SHA-256 `aa350da0b5d007b241a43f68ef9e9c4f7beeaaee724a003ec4f8610e15571779`. As a competing counterexample, the probe shortened the turn-257 event's `before` log to 255 entries; the real replay reducer rejected it with **`DELTA_FACT_CONFLICT`**.

The recorded 34.9 seconds include event generation and replay while other probes ran concurrently. No performance comparison with baseline timing is asserted. The event sequence is generated by the reproducible script with fresh request/save identities; the report hash fingerprints this actual run, not an expectation that new random identities reproduce identical bytes.

## Acceptance limits and remaining obligations

- This acceptance applies to the fixed candidate and inspected code. A later product change needs a scoped comparison or rerun; documentation-only changes do not automatically alter these backend results.
- The baseline v1.2 historical gameplay rules were not silently corrected. The bounded projection and explicit witness policy belong to the new v1.3 candidate. No historical author approval or production status is inherited.
- Ordinary narrative still intentionally caps a query at 10,000 observations for one NPC. The as-of repair prevents *future* observations from consuming an old receipt's budget; it does not provide unbounded current-memory retrieval. The 2,050-action domain trace does not prove 10,001-observation current context availability.
- The 2,050-action run did not persist those 2,050 events in PostgreSQL. Actual PG persistence, journal eviction, authorization and CAS were instead exercised by the separate genuine 349-revision journey.
- This adversary did **not** run a browser, HTTP authentication, T1 host admission, production deployment, a paid model, or human literary evaluation. Other agents' evidence must retain its separate authorship and execution scope.
- The six-case PG journey renews an unchanged ferry condition; the full before/after-clearance three-repository browser journey is a separate workstream. P4 historical-slot recall of superseded `current-state` rows is not claimed.
- Delayed learning of an earlier source fact, subsequent re-blocking, and non-root world branches are not created by these tests. Only already supported gameplay paths were asserted.

The inspected publication join and external provider changes received a separate **static review** from this adversary; that review was not counted as additional executed acceptance.
