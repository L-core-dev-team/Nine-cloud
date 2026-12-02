# R01 main quota patch — independent read-only review

Reviewer: `/root/genesis_research` (separate from implementer `/root/main_independent_audit`).

- Baseline: `684aced90726dc9366cb0f156629a992c5e756a4`.
- Reviewed candidate: `35600aa4198831131b4f17d28174569038f89667`.
- Repository: `<workspace>/Nine-cloud`.
- Scope: candidate git diff plus quota policy adapter, accepted/nonaccepted turn transaction, account lifecycle, cloud archive lifecycle, retention and relevant database triggers.
- Repository code was not edited by this reviewer. Separate root-authored `docs/research/` untracked work was left intact.

## Conclusion

No blocking defect found in the reviewed patch. The proposed fix addresses two distinct observed failures: cross-writer aggregate quota races, and a pre-existing save→account/account→save deadlock. This is a bounded review of the current application writers, not a proof against arbitrary SQL, future writers or all possible production workloads.

## Lock and transaction reasoning

Let Q(owner) be the transaction advisory lock from `account-save-lock.ts:8`, A(owner) the account row lock, and S(save) the save row lock.

| Path | Current order | Consequence |
| --- | --- | --- |
| Cloud create/replace with live-account check | Q → A(KEY SHARE) → S when replacing → usage/check/write | Shared quota lock precedes both account and save locks. |
| Accepted authoritative turn with policy | Q → A(UPDATE) → S → usage/check/write → memory/journal rows | Quota check and resulting write serialize with cloud writers for the same owner. |
| Nonaccepted decision | A → S → receipt | Does not acquire Q afterward or increase counted saved payload bytes. |
| Account close/delete/expiry | A → S if deleting | No later Q acquisition; no new cycle with Q→A→S. |
| Archive trash/restore | A → S | No later Q acquisition; trash retains counted snapshot, restore uses its immutable retained payload. |
| Archive retention purge | S/trash → deletion | Does not increase counted bytes or acquire Q/A afterward. |

The new cloud live-account read occurs before save locking and holds its lock through commit. Real account lifecycle closure first takes `FOR UPDATE` on that account, so the cloud KEY SHARE check is protected against that closure path. This argument depends on actual lifecycle locking, not on claiming that KEY SHARE alone blocks every non-key UPDATE. Production construction uses `requiresLiveAccount=true`: `apps/api/src/index.ts:62–63`; the worker uses `PolicyCloudSaveRepository` (`worker.ts:150`). The default false read adapter in `postgres-server-turn.ts:9` is only used for read methods.

Cloud `capacityTransaction` commits normal early returns and rolls back thrown failures (`postgres-cloud-save-repository.ts:122–133`). Accepted-turn early returns go through `rollbackWith`; success commits and exceptions roll back (`npc-memory-turn-transaction.ts:272–450,613–615`). Normal transaction completion releases the transaction-scoped advisory lock.

Q keys derive from the owner identifier, and both aggregate usage and save mutation remain owner-filtered. Existing owner-scoping tests pass. No dedicated simultaneous different-owner throughput test was added or run by this reviewer; code inspection establishes intended per-owner serialization, not a throughput benchmark. A hash collision would conservatively serialize two owners and does not change query ownership filters.

The policy wrapper remains in place. The authoritative quota guard includes snapshot, memory-policy and profile bytes; profile bytes remain on the row and are not subtracted as mutable replacement bytes. This patch does not alter that accounting formula or policy approval behavior.

## Independent executions

The reviewed harness starts PostgreSQL 17.12 bound only to `127.0.0.1:55439`, migrates dedicated synthetic database `jiuxiao_test_transcendencer01`, runs tests in the same process lifetime, and stops PostgreSQL in `finally`. No remote service or production data was used.

```sh
node <workspace>/r01-tools/run-main-pg.mjs <workspace>/r01-independent-quota.log apps/api/src/services/account-quota-concurrency.integration.test.ts

node <workspace>/r01-tools/run-main-pg.mjs <workspace>/r01-independent-lifecycle.log apps/api/src/services/account-lifecycle.integration.test.ts apps/api/src/services/cloud-save-repository.integration.test.ts
```

Results personally observed:

- New concurrency file: **1 file, 3 tests passed**, process exit 0.
- Existing lifecycle/cloud repository regression files: **2 files, 13 tests passed**, process exit 0.
- Both runs show PostgreSQL cleanly stopped afterward. Expected database constraint rejections appear in the regression log because those tests assert refusal of invalid mutations.
- These **16 passing cases are a subset of the implementer's 56-test integration run**. They must not be added to 56 as additional distinct cases.

Evidence files:

- `<workspace>/r01-independent-quota.log`.
- `<workspace>/r01-independent-lifecycle.log`.

## Test semantics and prior evidence

The new tests run real production repository/service methods and PostgreSQL sessions. Their proxy forwards real queries and only pauses after a selected real usage read; it does not supply mocked database results. `pg_blocking_pids` observes actual blocking. The quota oracle is persisted aggregate bytes plus one successful and one rejected write, the expected quota error, and receipt/revision agreement. It does not assert an advisory SQL string as its result.

The lifecycle test takes the same account→save lock order as account deletion in a deliberately controlled transaction, then invokes the real cloud replacement. It tests the lock-order contract; it is not an end-to-end OTP/deletion-flow concurrency test. Existing lifecycle tests separately exercise account closure and stale authenticated create refusal.

I inspected, but did not independently re-execute, the implementer's baseline log `r01-quota-red-final.log`: both quota orderings persisted 1999 bytes against a 1642-byte cap; the lifecycle schedule produced PostgreSQL deadlock `40P01`. I also inspected their `r01-integration-green.log`, which reports 14 files / 56 tests passed. Attribution of those broader and baseline runs remains with the implementer.

The paired baseline failures plus real persisted-state oracles provide substantive regression evidence. They do not establish production throughput, multiple-node failure recovery, arbitrary network fault handling, or coverage of all future byte-increasing writers. Future such writers must participate in Q→A→S ordering before reading quota and mutating counted bytes.
