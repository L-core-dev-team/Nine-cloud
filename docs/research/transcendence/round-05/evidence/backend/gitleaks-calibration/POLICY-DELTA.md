# Two additional exact archived-policy literals

The independent post-commit scan of the complete range through `c7425162c94da34f5c3f05b6512cc8b7ae9b2214` found **two additional findings** in this calibration's preserved `original-config.toml`, at lines 31 and 32. They are literal regular expressions for a previously reviewed public R03 policy-version argument. They are not additional UUIDs or file digests. The original combined FAIL/2 is preserved in `policy-delta/combined-before-delta.json` and its log.

The archived configuration was byte-compared with `.gitleaks.toml` at R05 base `69b541b66ec24f2b4b36f251f24586e0cab10e47`; they are identical. The two complete literal lines are already present in that original policy. The added rule-local exception binds **one exact archive path AND exactly those two complete lines**, including the literal regular-expression syntax. It does not exclude the configuration archive or permit arbitrary policy values.

The prior configuration bytes remain an unchanged prefix. The current totals are **13 exact paths and 98 exact items**, divided into **96 JSON field/value triples and 2 archived policy-regex literals**. The earlier 12-path/96-triple controls and reports remain unchanged and describe their actual earlier configuration.

Current configuration SHA-256:

`d9eecea79006d2d131b6f10fb4ae5cf97d2435896fee0ea9df4d4f4e73f4866a`

## Validation of this delta

Only this two-item delta received new controls. A real temporary Git repository tested **2 positives and 10 negatives**: changed policy value, changed literal structure, another path, and a second API-key-shaped public test value before/after the original literal on the same line. The prior scanner found 16 matches; the calibrated scanner retained 14, removing only the 2 positive matches. Both matches on each two-value line remained detected. All controls passed and the temporary repository was removed.

The independent agent separately checked the exact appended policy block and ran **2 positives and 8 negatives**, obtaining 14 → 12 matches with the same preservation of both same-line matches. Its evidence is maintained independently. The earlier 384 and independent 672 negative matrices were not rewritten or claimed to have rerun for this delta.

With the current configuration, the complete fixed range through c7425162 was actually rescanned and passed with **0 findings**. The report `policy-delta/gitleaks-combined.json` records that explicit configuration hash and fixed range. It does not cover the subsequent commit containing this supplemental evidence; the parent performs the final complete-range scan after all documentation is committed.

## Evidence and reproduction

- `policy-delta/result.json`: exact scope, provenance checks, per-control counts and cleanup.
- `policy-delta/before-delta-findings.json` and `after-delta-findings.json`: redacted match metadata, including columns needed to distinguish both matches on one line.
- `policy-delta/gitleaks-policy-literal-delta.py`: actual coordinator, which creates only a new output directory and an owned temporary Git repository. It validates the original snapshot against the fixed base before constructing a candidate.

Run that script with: repository, preserved FAIL/2 report, prior configuration extracted from commit c7425162, the transient reviewed-triples output from the existing calibration generator, gitleaks 8.30.1 binary, and a non-existing output directory. It writes a candidate configuration into that temporary output; application to the root policy is a separate explicit step. No additional complete candidate configuration or raw matched values were copied into the evidence tree, avoiding recursive findings from duplicated policy text.

No product code, detector expression, entropy threshold, existing allowlist, authentication behavior or production permission changed.
