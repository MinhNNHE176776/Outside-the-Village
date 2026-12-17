# Illustrated icon UI

Automated checks passed: JavaScript syntax (game, camp VFX, world map); test-clean-ui.cjs and test-battle-hud.cjs at 1440×900, 1920×1080 and 1000×800; test-illustrated-icons.cjs with external requests blocked and offline HTML served from an in-memory response.

Verified: 10 directly visible Home features, five battle panel actions, painted auto/fullscreen/pause controls, five resource icons, HP inside each character's skill card, six skills, station assignment/collection, integer HP changes, modal pause/resume, manual corridor crossing and retreat to recruitment. Camera mode changes retain the illustrated button. No thin SVG icons remain in active scene DOM. Original 36-icon atlas is embedded in the offline build.

Agent visual inspection: clean-home-final.png and clean-battle-final.png show coherent wood/bronze outlines, unclipped docks, readable labels and world/building separation. Fixed a generic navigation width rule that pushed the dock left at 1000px. Screenshots and JSON results are in evidence/.

Human playtest: pending. No change to recruitment odds, combat balance, inventory or save key.
