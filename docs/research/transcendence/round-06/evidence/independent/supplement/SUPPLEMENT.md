# Independent supplement: public receipt, prose and same-revision UI order

This supplement is authored and executed by the nonimplementing adversary `/root/r06_adversary`. It does not amend the frozen baseline or candidate manifests. It adds two explicitly separated execution layers.

## Source identity and capture provenance

The actual `/experience` packets were captured by `/root/r06_publication` in its real browser/API/PostgreSQL workstream. This adversary copied their exact bytes and recorded their hashes; it did not perform that authenticated journey. `fixture-provenance.json` and `fixture-second-provenance.json` preserve this distinction.

The main client and actual UI exercised here are from the independent detached checkout at `484fc551afb518f21834d0d8d1af7516b2ac2114`. The first producer checkout was `2d2426416598a327ad72aa811adbc0ff0a8cfeab`; comparison with the consumer commit showed only one integration-test file and two runner files differing. The second producer reported `af9e5415213c3851b19136e3c6db11a028970423`. Provider bytes and the actual client entry were pinned directly:

| Component | Fixed entry SHA-256 |
| --- | --- |
| Main `experience-client.ts` | `19ed446b0a327cf3648806a64112802e9ab4f3c728632075ddc71d312b177fd0` |
| Genesis R06 entry, commit `2b3acd5adfbb492214fcd0317b6b89e19a11984d` | `49778ca520d38da3082d38ca80d827340e18dfbc3ced4d809033241c9acbbd6d` |
| Yingjie R06 entry, commit `5b1e4485477211474992f8b85173d5083333b94c` | `bbbcbd185c5ae358812633fc134d038aa549d727deac933e6314f33759cb50a6` |

The original capture files are byte-identical copies. Opposing/null prose files are deliberately generated adversarial variants, not additional genuine backend responses. Every prose mutation keeps original receipts, world view, action list, rule identity and revision unchanged.

## Captured-wire provider/client transformations: 5 + 2 cases PASS

`wire-provider-adversary.mjs` executed **5/5 PASS**. The locked provider modules reproduced the actual captured integrations at R1, R9 and R11 exactly, and the actual main client parsed them. At R9 the R1 `aground` memorial coexists with the currently clear visual. Changing the old story prose to claim the opposite does not change that memorial. Replacing prose throughout the story page with a false blocked-state assertion changes neither the public opportunity list nor the current clear visual. The original receipts remain byte-equivalent at the object-hash level.

The first browser journey's R11 page legitimately omitted the R1 memorial under the existing 10KB projection budget: its window was `{pageCount: 11, omittedCount: 1, hasMore: true}`. Full R1 story remained present. The probe verifies that this omission is stable and does not misclassify it as history rewriting. The R11 clear memorial remains derived from its own actual witness despite contrary story prose.

`wire-second-journey-adversary.mjs` separately executed **2/2 PASS** on the producer's shorter complete journey. At its R10, both actual memorials fit the existing budget: R1 says **“当时仍搁浅”** and R10 says **“当时已脱浅”**, with `{pageCount: 10, omittedCount: 0, hasMore: false}`. Opposing prose for each of these two turns does not swap or rewrite either memorial. The second journey's R8 clear visual likewise remains unchanged when all story prose is replaced with a contradictory blocked-state description.

These are actual provider and client-module executions over captured/derived wire. They do not create a new browser/HTTP/PG or model-call claim.

## Competing hypothesis: can a same-revision old null erase displayed prose?

**The proposed erasure did not reproduce through the actual UI. No additional product fix is supported by this evidence.** The isolated cursor does accept both equal-revision directions; this is necessary for late publication and is not itself a text cache. The real `CloudGame` contains a separate same-revision retention step for the previously received story and Genesis preview, followed by `mergeHistory`.

To verify this actual execution path, `actual-ui-null-order.mjs` started its own Vite process from the fixed independent checkout and a separate Chromium **158.0.8127.0** context. It used the original `CloudGame`, `readExperience`, revision cursor, IndexedDB bridge, refresh handler and React rendering. The only substitutions were explicitly declared `auth/session`, `experience` and `narration` HTTP fixtures. The real captured R9 packet and its declared null-latest-story variant supplied the response bodies. There was no authenticated backend or PG in this supplementary UI test.

The four actual UI checks all passed:

1. R9 initially displayed the admitted null-story and null-preview placeholders, with the current clear visual plan.
2. Clicking **“重读当前经历”** accepted the same-revision published response and populated both the full prose and Genesis preview.
3. A subsequent actual refresh request was held before delivering the old null variant. The ordinary reload button was disabled while that request was outstanding; no React internals were invoked to fabricate parallel entry.
4. After releasing `text: null, source: null` at the same R9, the full displayed prose, memorial preview and clear plate were exactly equal to the already published DOM values. The revision stayed 9, and the R1 historical aground memorial remained.

The observed body stayed:

> 落石已不再阻断渡槽口的通路。  
> 这次没有发现新的线索。

There were zero page errors and no unexpected API routes. All inspected source fingerprints remained unchanged; the script exited 0 and closed only its own browser and Vite process. `actual-ui-after-late-null.png` records the final real UI.

This is **real UI with controlled captured-wire HTTP delivery**, not evidence that an old null naturally raced against a publication in the real API/database. It is stronger than an isolated cursor test because it exercises the real merge and display path, while keeping the transport boundary explicit. The positive direction remains admitted; no `revision <= highest` rejection was introduced.

## Deliverable and limits

`supplement-manifest.json` records all input/output hashes, commands and status. The three scripts exited 0. Counts are 5 + 2 provider/client cases and 4 linked UI checks, not eleven independent end-to-end journeys. The producer's browser result and the original baseline/backend acceptance retain their own authorship and scope.

No product files were changed by this supplement. It does not claim T1 narrative host admission, a production deployment, model generation, unbounded historical memory or human literary quality. Existing 10KB memorial-window omission remains a deliberate bounded presentation behavior.
