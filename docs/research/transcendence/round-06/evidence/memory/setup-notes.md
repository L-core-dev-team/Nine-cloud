# Setup and fixture failures retained

1. `pnpm install --offline --frozen-lockfile` failed with
   `ERR_PNPM_NO_OFFLINE_META` for `@cloudflare/kv-asset-handler`. Its exact output is
   `setup-install-offline.log`. No supply-chain setting was disabled. Normal
   `pnpm install --frozen-lockfile` then succeeded and checked all 230 lockfile
   entries; exact output is `setup-install-online.log`. The lockfile was unchanged.
2. An initial package-by-package build attempted scene before world and failed to
   resolve `@jiuxiao/world`. Building world before scene and API succeeded. This
   paragraph is an execution summary, not a preserved verbatim log. Relevant
   `@jiuxiao` workspace links were checked to resolve into this R06 worktree.
3. The first temporal unit fixture omitted accepted V2 decision `outcome`, causing
   three of 32 selected tests to fail in `TurnReceiptSchema` before the temporal
   assertion. The fixture now supplies `outcome: 'success'`; no product validator
   was weakened. The subsequent fixed code run passed all 32 tests. This is an
   execution summary; the initial failing stdout was not saved as a raw file.
4. After review, the superseded formatter was corrected because a newer witness
   need not change the observed value. Domain build plus all eight temporal unit
   cases passed before committing `36fcbb8...`. The original fixed PG evidence
   remains labeled `7134310...`; it is not relabeled as the later source identity.

Observed timestamps in raw logs are execution-host timestamps. They are retained
as evidence rather than represented as the user's local calendar date.
