# Unified world art — 2026-12-11

Root cause: Home drew a 1200×1000 rectangle over the previous forest, and the menu world map repeated the same overlay. The resulting hard boundaries at x1200 and y1000 exposed two different art styles.

Created one 2400×2400 world plate using the previous forest as a layout reference and the user-selected Home plate as the definitive style. All four regions now use warm yellow/olive grass, pale ochre dirt paths, simple rounded trees/pines, warm gray rocks and thick charcoal outlines. Removed the Home image load and both overlay draw calls. The opt-in world map uses the same world texture. Buildings and character sprites remain runtime assets.

Preserved original routes, village footprints, region destinations, pond/stream bridge and ruins obstacles. Added two small walkable strips to fit the newly illustrated bend on the eastern dirt road. Updated Tiled to one world image layer and matching route objects; the JSON was checked but not opened in Tiled. assets/home-map.webp is retained only as a style reference, not rendered in-game.

PASS syntax: game.js, camp-vfx.js and world-map.js.
PASS test-world-map.cjs and test-home-control.cjs: all four region journeys, bridge and blocked pond/forest, follow/overview, actor selection, AI release/return and walking home.
PASS test-village.cjs and test-clean-ui.cjs: 33 residents, actual new recruit sync, quiet full-viewport Home, station workflows, inline HP and menu interactions at three desktop sizes; self-contained offline images.
PASS fresh navigation check after east-bend adjustment: all four region routes valid, east bend physically reached, pond/forest remain blocked and bridge remains walkable. Verified a single 2400px runtime map with no Home image loaded.
PASS offline check with auxiliary requests blocked: one 2400×2400 world source, no Home overlay or external dependencies.

Agent visual review: inspected the full generated world, default Home, former eastern seam at x1200 and southern seam near y1000, and eastern dirt road. Evidence: unified-world-home.png, unified-world-east-boundary.png, unified-world-south-boundary.png, unified-world-overview.png and unified-world-east-road.png. The boundaries now continue naturally through matching grass, paths and trees.

Human art preference/playtest: pending. The dungeon-room art and gameplay were not changed; this work unifies the four-region outdoor world shown in the user's screenshot.
