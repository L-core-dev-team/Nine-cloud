# Root integration evidence

All runs use synthetic data and owned disposable PostgreSQL, actual repository code, and the real main UI. The candidate UI opts in with `VITE_R05_EXPERIENCE=true`; no companion HTTP server is used. No production, external model, image generation or human playtest result is claimed.

`verification.json` separates test layers and preserved failures. `r05-gates-first` retains the historical-bundle assertion failure; `r05-gates-second` contains full unit/build and the new engineering identity checks. The old author bundle pin is unchanged and now honestly reports byte drift. The unit test reconstructs the historical digest only to verify that the sole bundle delta is the explicit new experience export, not to authorize the current runtime.

`r05-browser-first` ended in a test-route scheduling error after seven checks; its last incremental browser JSON remains RUNNING, its host is FAIL, and interpretation.json records why it is not a completed PASS. `r05-browser-second` is the complete fourteen-check run, with real browser screenshots and captured runner bytes. The slow accepted-receipt test releases a genuine response. The late flock test delays completion after the browser actually decoded real image bytes. The logout test fulfills a genuine earlier private HTTP 200 after a real session 401; the UI does not republish it.

Where a readable log had trailing whitespace, a sibling `.raw.gz` preserves the exact original bytes; the readable copy only trims line ends. Source/build identity and complete repository commits are recorded separately in the round manifest.
