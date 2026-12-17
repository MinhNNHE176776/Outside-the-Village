# Quick spec: expanded forest world

Request: expand the current tile map. Native skill: game-studio. Desktop remains the target.

- Expand logical world from 1200×1200 to 2400×2400 (4× area), with an art-matched forest background. Keep camp buildings, work spots, ownership, production and combat values at their current coordinates.
- Northwest camp connects to an eastern grove, a southern riverbank and southeastern ruins through a traversable route network. Water, cliffs and building footprints block movement.
- Directly controlled residents can explore the entire connected world; autonomous daily routines remain near camp. Releasing a resident far away routes them back before resuming their job.
- Camera follows the selected resident and clamps to world edges. A minimap shows player, camp and viewport; clicking it orders movement. M / overview button shows the complete map; returning to camp is a walking order, not a teleport.
- Existing combat uses the expanded background and valid natural terrain but ignores home-only building footprints while in an expedition.
- Store world regions, navigation areas and blockers in data; expose navigation for tests and export a map JSON with the image/collision layers for inspection.
- Verify routes connect all four areas, keyboard and click movement beyond the old boundary, blocked terrain, camera edges, minimap interaction, safe AI return, legacy home/combat paths and offline delivery.
- Retain screenshots; human assessment of art and exploration feel is pending.
