# Desktop game verification

Adapted from Game Studios quick-design and smoke-check for the Codex host.

1. Read package.json and the project's test/build scripts; check the existing app's listener rather than stopping system services.
2. Identify real test files. Record unavailable runners or unexecuted checks as NOT RUN / NOT ASSESSED, not as passing.
3. Validate the changed runtime scripts and execute relevant browser tests against the running build. Reject browser page errors and failed asset loads.
4. Verify the changed feature in gameplay: NPCs travel, respect obstacles and assignment changes; VFX appears on actual attacks, freezes on pause and stays within caps. Verify old critical paths if hooks changed: home production, team assignment, recruitment, saves, battle victory/defeat and reward claiming.
5. Inspect desktop screenshots for readability, clipping, depth ordering and matching art style. A screenshot can establish rendering, not subjective enjoyment.
6. Retain a short real gameplay capture when motion itself is the requested outcome.
7. Measure AI/VFX costs on the actual test machine; report samples and percentiles with the machine limitation. Do not generalize a headless result to all hardware.
8. Rebuild the offline HTML and source ZIP. Test the standalone HTML with auxiliary network requests blocked. Record browser policy limitations honestly.
9. Write a concise report naming commands, results, evidence and human playtest status. Mark a narrow check as quick; do not imply a full cross-platform pass.
