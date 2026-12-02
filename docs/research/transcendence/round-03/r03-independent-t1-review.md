# R03 T1 admission boundary — independent read-only review

Reviewer: `/root/genesis_research`; no production implementation or authoring of the reviewed T1 tests. This note records source review, not personal execution of the T1 harness.

## Reviewed object

Worktree: `Nine-cloud-r03`, uncommitted diff over `7e4d7ae1d2a7bd2eb65b597910e344fee1ee23cd` at review. Three changed test/CI files: `tests/e2e/t1-admission.mjs`, `scripts/build/t1-authority-ci.mjs`, `.github/workflows/ci.yml`. Actual source paths checked: `apps/api/src/index.ts` and `apps/api/src/services/preview-release-runtime.ts`.

## Conclusion

No blocking expansion of host admission was found in this diff. `T1_ADMISSION_R03_BOUNDARY=true` is explicit, mutually exclusive with `T1_ADMISSION_BROWSER=true`, and rejects a production test context. Its ordinary engineering-review positive control invokes the actual HTTP guest, game creation, accepted turn and retained story paths on the same checkout. It checks the R03 engineering identity loaded by the actual host before the control.

The boundary branch then installs the pending SQL only into its disposable fixture database and exercises three real host refusals: ordinary review plus T1, v1.2 plus T1, and a valid historical-format approval fixture against the changed R03 implementation. It retains the expected diagnostics instead of changing the production loader or the index admission gate. In index.ts, the first two reject before database pool construction; the historical semantic refusal occurs before narrative runtime preparation and application serving in the test configuration.

The historical A/B/C browser branch remains present and is not reported as an R03 positive result. Both evidence and console summary explicitly say `NOT_RUN_ON_R03`; CI names distinguish protocol component tests from host refusals. The newly generated approval is an ephemeral synthetic refusal fixture with an R03 issuer, not a newly claimed author signature or a replacement of the historical approval object.

## Evidence boundary

The DB assertion compares counts in five tables (game saves, turn requests, turn events, narrative ownership and generation requests). Describe this as **five table row counts unchanged**. It is not a whole-database byte comparison. Source inspection supplies the additional fact that the exercised rejection paths precede the narrative/write startup paths; the count check alone must not be generalized to arbitrary database contents.

At the time of this source review, execution logs were pending. No actual T1 admission/browser/PG run is attributed to this reviewer. Parent/implementer execution logs should be recorded separately when available. The independent R03 quota PG probe and its five groups are a different evidence set and are unchanged by this note.

## Implementer execution logs subsequently checked (not independently re-executed)

The reviewer read the implementer’s `r03-t1-components.log`, `r03-t1-boundary.log`, and `r03-t1-boundary-evidence/r03-admission-boundary.json`. The logs identify PostgreSQL 17.12 and two distinct disposable data directories/ports. The protocol file reports **12/12 PASS**, command exit 0, and owned-cluster removal. The boundary log reports ordinary engineering review PASS, three host refusals, zero model calls, command exit 0 and owned-cluster removal. No test command was run by this reviewer for this evidence.

The JSON agrees with the actual expected three diagnostics and explicitly records historical preview-browser positive work as `NOT_RUN_ON_R03`. It now names the evidence `rejectedHostRowCounts`, supplies both before/after values, and reports saves/receipts/events/ownership/generations = 1/1/1/0/0 on each side. This resolves the evidence wording concern without broadening the assertion to arbitrary stored contents. The loaded engineering identity is source `sha256:9ddec0bb5d0afc255997c701e204e76b3420f83461edaed1e813ca92c0d669c3`, semantic `sha256:cb25373b488824cc46f37ff16dbf94182eefa48a030cacee69042e2dbfe9aede`. This identifies that actual run; a later commit or rebuilt candidate must be tracked separately.

No blocking misstatement or admission relaxation was found in the final reviewed three-file change and these reported execution records.
