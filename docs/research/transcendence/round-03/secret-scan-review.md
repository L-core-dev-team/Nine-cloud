# R03 secret scan review

The first scan of `7e4d7ae1d2a7bd2eb65b597910e344fee1ee23cd..c78b3e3f3d7af40cb9eab0144417b8d30dbbc896` failed with two `generic-api-key` findings in `tests/integration/r03-independent-quota.mjs`, lines 272 and 282. The redacted diagnostic and finding coordinates are retained in `evidence/r03-final-secrets-code.log` and `r03-secret-finding-metadata.json`.

Both are calls to `AccountLifecycle(pool, send, secret, policyVersion, deletionEnabled)`. Gitleaks interprets the variable name `secret` followed by the public fourth argument, `r03-synthetic-test-policy`, as an assignment of a key. Inspection of the real constructor in `apps/api/src/services/account-lifecycle.ts` and the independent probe confirms that the string is a policy label. The probe's HMAC secret is an explicit public synthetic test value, and all account/session fixtures belong to the probe's owned disposable PostgreSQL. No production credential was found, printed or rotated.

The independent probe's original bytes remain unchanged so its red/green comparison remains reproducible. The new allowlist applies only to this rule, this exact repository-relative file, and the two complete constructor statements. It does not exclude the whole test file, credential assignments, evidence directories, or similar lines elsewhere.

With the narrowly amended configuration the same commit range passes. Three isolated Git-repository controls also passed: the exact policy statement is exempt, the same statement in another file is detected, and a different statement in the same file is detected. See `evidence/r03-secret-boundary.json`. The first attempt used Gitleaks `dir`, whose absolute file paths do not match the Git gate's repository-relative path expression; this harness mismatch was corrected to `git`, without broadening the allowlist.

Final delivery-range scanning is recorded separately in `verification.json`. The original R02 UUID evidence exceptions remain unchanged.
