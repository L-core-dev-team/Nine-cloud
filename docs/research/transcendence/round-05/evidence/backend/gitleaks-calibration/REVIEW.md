# R05 exact secret-scanner calibration

## Decision and exact scope

The unchanged gitleaks 8.30.1 rules reported 11 findings in `69b541b66ec24f2b4b36f251f24586e0cab10e47..dff8d3213b6e84c29554e650b4ee480e58194d46`. After the independent archive was committed, the complete fixed range through `bce276236d19e9f8c59d787494453f03d760d736` reported **105**. Both original failures remain preserved; the earlier release-check evidence was not rewritten.

Every finding was re-read from its exact Git blob and classified:

| Findings | Evidence |
|---:|---|
| 31 | Whole JSON `idempotencyKey` UUIDv4 fields in synthetic public turn receipts; the parsed receipt object also contains saveId, resultingRevision and decision. Repeated public receipts account for repeated findings. |
| 74 | Whole JSON source-path/file-digest entries in the independent runtime-files-before/after manifests. All 74 digests were independently recomputed from the actual referenced source or compiled file bytes and matched. |

Deduplication yields **96 exact (archive path, JSON field, value) triples across 12 paths**. The new rule-local allowlists require `condition = "AND"`, one anchored exact archive path, and an anchored complete JSON field/value line. UUID values are literal, and digest entries bind the exact source-file field name to its exact recomputed value. Only indentation and the JSON trailing comma may vary. The original three allowlists, inherited default rules, entropy thresholds, and other settings remain unchanged.

The committed root configuration is the record of exact reviewed public values. Reports omit matched values and source snippets. `review.json` binds each original finding to its Git commit, file hash, line and proof. `build-gitleaks-calibration.py` reconstructs the proposed additions from that fixed evidence and verifies the file-digest claims before producing a candidate; it does not directly modify a repository.

Candidate configuration SHA-256:

`2bea626c1ac9bb445d75318c0f3a92a77891f05a3226507e57e9e422221c9717`

No entire path, test directory, evidence directory, UUID class, hash class, field-name class or detector rule was excluded. Existing authenticated-owner checks remain required to resolve a save/receipt; a public turn correlation ID does not authenticate an account.

## Actual scanner results

| Fixed range | Original rules | Exact calibrated rules |
|---|---:|---:|
| R05 base → dff8d321 code tree | FAIL, 11 findings | **PASS, 0 findings** |
| R05 base → bce2762 complete committed archive | FAIL, 105 findings | **PASS, 0 findings** |

The scanner version, binary hash, config hash, complete commit IDs and commands are in the corresponding JSON reports. These results use the explicit candidate configuration while scanning the fixed historical ranges; they do not retroactively claim that the historical configuration passed. A post-calibration-commit full scan and the final remote documentation scan are separately performed by the independent/parent agents.

## Real temporary-Git negative controls

`gitleaks-calibration-controls.py` creates an owned temporary Git repository. For **each of the 96 exact permitted triples**, it writes one positive case and four negative cases:

1. The same path and field with a different public value that is not allowed at that location.
2. The same path and value under `apiKey`, a different field.
3. The same field and value under a different, similar-prefix filename.
4. The same path/field/value with another JSON field on the same line.

The candidate configuration file is also committed into the temporary fixture, so unexpected findings introduced by its own policy text would fail the test. The probe invokes the real fixed binary twice, first with the original rules and then with the candidate rules. Native reports stay in temporary output; published findings contain only rule, file, line, commit and fingerprint metadata.

Final result: **480/480 baseline cases detected; after calibration exactly the 96 authorized positives are removed, and all 384 negative cases remain detected.** Both negative-control scanner invocations correctly return the findings exit code; the control harness itself reports PASS. No unexpected findings, missing negatives, or incorrectly admitted positives remained. The temporary repository was removed.

The first control attempt remains under `controls-first/`: one arbitrary synthetic different-value hash was not detected even by the original heuristic, yielding 479 original and 383 calibrated findings. It was a failed baseline-adequacy precondition, not evidence of a new allowlist bypass, and was not counted as a complete PASS. The final generator uses other already-detected public values, cross-bound to an unauthorized location, for **all** different-value cases. It preserves the full 96 + 384 expected matrix. The first script and results remain reproducible.

## Independent review

A separate agent that did not implement the configuration independently reconstructed all 105 findings, recomputed the 74 digests, checked exact equality of the 12-path/96-triple additions and preservation of all original policy settings, and reran the complete fixed range. It independently reproduced original 105 → candidate 0.

Its additional actual temporary-Git matrix had **96 positives and 672 negatives**, including cross-binding an allowed value into another already-allowlisted file and adding a second synthetic API-key-shaped value before or after the authorized entry on the same line. Original detection produced 960 findings; the candidate retained 864, removing only the 96 authorized positives. Both same-line matches were retained. The independent report is separately maintained by that agent; its supplied report hash is recorded in verification.json. This paragraph does not substitute for its raw evidence or its subsequent post-commit range scan.

## Reproduction

Use the same checked-out, built R05 files and gitleaks 8.30.1. Output directories for both scripts must not exist. No provider requests, production databases or real credentials are used.

```sh
python build-gitleaks-calibration.py /absolute/path/to/Nine-cloud /absolute/path/to/gitleaks-mainfull.json /absolute/path/to/original-config.toml /absolute/new-output/proposal

python gitleaks-calibration-controls.py /absolute/new-output/proposal/triples-runtime.json /absolute/path/to/original-config.toml /absolute/new-output/proposal/candidate-config.toml /absolute/path/to/gitleaks /absolute/new-output/controls
```

The transient triples file contains the public values required by the generated fixture and is deliberately not archived as a report. The root configuration already contains the exact-value policy record. `run-gitleaks-calibrated-range.py` reproduces either fixed range with an explicit config; its argument order is name, repository, base, head, existing output directory, binary and config.

This is calibration of precisely proven false positives, not a general assertion that the repository contains no secrets. Unseen values, other fields, other paths, multi-field lines and future commits continue to require actual scanning. No permission, rule-semantic, runtime or production change accompanies this configuration update.
