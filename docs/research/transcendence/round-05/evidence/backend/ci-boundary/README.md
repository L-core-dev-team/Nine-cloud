# R05 CI admission boundary correction

## Actual failure

Remote commit `1de7660f9a8aa27ababd9feecbc095cefd06e4dd`, workflow run
`47035702181`, attempt 1, completed with **failure**. The only failed step was
`Check R03 T1 host refusal and historical preview refusal`. Its `beforeInstall`
control imported the R03 engineering identity and compared every field with the
actual R05 host. The scope comparison correctly rejected that mismatch before
the guest/action/story control or host refusal scenarios executed.

`remote-before-jobs.json` preserves actual API job and step metadata;
`remote-before-failure.log` preserves the failure's actual command and log excerpt.
The ten skipped steps in that job remain skipped. This record does not turn the
old full CI result into a pass.

## Minimal change

The test gains explicit `r05-boundary` selection through
`T1_ADMISSION_R05_BOUNDARY=true`. The CI step now selects that mode. R05 imports
only `TRANSCENDENCE_R05_ENGINEERING_IDENTITY`; R03 still imports only its original
identity. Both use the existing event assertion and strict equality for every
identity field. There is no accepted-identity OR, runtime identity inference, or
change to either identity constant.

The three admission modes are mutually exclusive. The new R05 flag accepts only
absence, `false`, or `true`; a typo fails before a database is created rather than
silently running the component-only suite. Existing R03 and historical browser
flag semantics remain unchanged. The same-source-tree and non-production
requirements remain enforced. No product/runtime, SQL, signature, or approval
implementation changes are included.

R03 keeps its scope, diagnostic expectations, and output filename. R05 writes
`R05_T1_ADMISSION_BOUNDARY` / `r05-admission-boundary.json`. The historical preview
browser path remains separately selectable and is **NOT_RUN_ON_R05** here; this
boundary does not grant the R05 candidate a historical host approval.

## Actual corrected execution

The self-owned PostgreSQL 17.12 run completed successfully. It exercised the
actual compiled API with distinct fixture logins and a newly initialized cluster:

1. Check the full five-field R05 engineering identity.
2. Create a real guest session and save, accept a legal action at revision 1,
   and read its retained `received` narrative through the real story route.
3. Install the existing pending T1 schema only in that disposable database,
   preserving its old-writer and outstanding-generation refusal probes.
4. Start three prohibited configurations and require the exact existing errors:
   ordinary engineering review plus T1 and v1.2 plus T1 both produce
   `NARRATIVE_T1_ISOLATED_PAIRED_RUNTIME_REQUIRED`; historical host approval on the
   R05 tree produces `PREVIEW_RULE_SEMANTIC_MISMATCH`.
5. Compare save, receipt, event, ownership, and generation counts before/after
   the rejected starts. Counts remain respectively `1, 1, 1, 0, 0`.
6. Stop the owned processes and remove the owned cluster. Cleanup succeeded.

This is one boundary chain with three actual host refusals, not a rerun or a new
count of the 13 T1 component cases or the full 63-case PostgreSQL suite. There are
zero model calls. No Chromium step is added to this refusal boundary, which
returns before the preserved historical browser-positive path.

`owned-fixture-result.json`, `r05-admission-boundary.json`, and `verification.json`
record the command, source identity, scope, execution results, and limitations.
The readable log removes ANSI escapes and trailing whitespace; its accompanying
gzip preserves the original log bytes. Temporary databases, login credentials,
and dependency directories are not included.

## Reproduce

Build/install the chosen checkout first, then run with an absolute PostgreSQL 17
binary directory. The output directory must not exist. The helper creates and
verifies its own loopback cluster and never accepts a database URL from the caller.

```sh
JIUXIAO_TEST_PG_BIN=/absolute/path/to/PostgreSQL17/bin \
node docs/research/transcendence/round-05/evidence/backend/ci-boundary/t1-owned-boundary.mjs \
  /absolute/path/to/checkout /absolute/path/to/nonexistent-output r05-boundary
```

The copied helper also accepts `r03-boundary` for an explicit historical-identity
control. The original Round 3 helper is unchanged. A corrected complete remote
CI run remains a separate gate owned by the coordinating agent; these local
boundary results do not claim it has passed.
