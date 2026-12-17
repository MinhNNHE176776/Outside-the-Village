# Village Home — verified 2026-12-11

Implemented an oblique illustrated Home with six generated buildings and an open village ground plate. Central hall, storehouse and training lodge are decorative; kitchen, forge and watchtower preserve their existing production/assignment behavior. Structures and actors share a feet-based depth order. Default camera frames the village, with an explicit village-view button, while manual control, minimap and expanded-world exploration remain available.

Owned residents are synced automatically; an actual single summon was tested to add a seventh resident without reloading. The catalog remains the existing 32 recruitable companions plus An. Unowned actors are not placed in the village. Additional unlocked residents spawn around the town and choose distributed walking/rest destinations. Six building footprints block routing and movement. Cosmetic AI is independent of recruitment and resource randomness.

PASS: node --check game.js, camp-vfx.js and world-map.js.
PASS: test-demo.cjs — economy, assignment/team exclusion, upgrades, summon accounting/SSR guarantee, persistence, movement, buffs, pause, victory, rewards and unlock.
PASS: test-home-control.cjs — manual movement, blocked structures, companion selection, click-to-walk, job preservation, release to AI and navigation cleanup. Re-run after final hit-area changes.
PASS: test-world-map.cjs — four connected regions, collision/bridges, follow camera, minimap travel, walking home and released-AI return.
PASS: test-camp-vfx.cjs — 30 seconds of camp navigation, no inventory mutations, reassignment, 33 residents, eight combat elements, particle caps and pause. Re-run after final spawn/destination changes.
PASS: test-village.cjs — all six building footprints, real-time walking, actual newly recruited actor sync, locked actor exclusion, 33 residents, village camera, no failed assets or JS errors, and offline embedded images with auxiliary network requests blocked. Video uses system /usr/bin/ffmpeg via a workspace Playwright binary symlink.
PASS: dedicated canvas click on watchtower roof opens its assignment panel.
PASS: python build_offline.py rebuilt the self-contained HTML and source ZIP. Exported Tiled image/navigation layers were updated to match the Home terrain and six footprints; the .tmj JSON was not opened in Tiled.

Measured AI timings are in evidence/village-results.json and evidence/camp-vfx-results.json. They are observations on this Cloud machine, not guarantees for every desktop.

Agent visual inspection: reviewed the generated atlas, live default village and full 33-resident scene; adjusted hall size and bottom labels to avoid clipping, and distributed spawns to reduce initial crowding. See evidence/village-scene.png, village-desktop.png and village-33-residents.png. A short actual gameplay clip is evidence/village-walking.mp4.

Human playtest: pending. No claim of user approval of the art or animation feel.
