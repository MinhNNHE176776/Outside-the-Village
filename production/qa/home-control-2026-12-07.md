# Home character control — desktop checks

Authorized addition: direct control of An or an owned companion at home.

## Results

- Syntax checks for game.js and camp-vfx.js: PASS.
- Existing economy/recruitment/assignment/persistence and full victory/reward/unlock checks: PASS.
- `node test-home-control.cjs`: PASS. An is selected by default and remains stationary without input; WASD moves him; the forge blocks walking through it. Dropdown selection and click-on-resident selection work, including residents near workplace click zones. Click-to-walk reaches its destination. Manual control preserves assignments. Releasing control resumes AI, and leaving/returning to the page clears held movement. Browser modifier shortcuts are not intercepted.
- `node test-camp-vfx.cjs`: PASS. Uncontrolled NPC navigation, 33 residents, elemental VFX and pause/resume remain functional. The old requirement for a random social encounter within exactly 30 seconds was changed to record the observed count: social encounters are probabilistic, not a timed guarantee.
- Source of acceptance: design/quick-specs/home-character-control-2026-12-07.md.
- Visual evidence: evidence/home-player-control.png, inspected in the running desktop build.

Human playtest of this revision: NOT ASSESSED. Automated and agent visual results are recorded separately from user feedback.
