# Dark Survival & Territory Expansion — 2026-12-17

## Summary
Transformed **Outside Village** into **Trại Tàn Tro**, a 2D hand-drawn dark whimsical/gothic survival and territory-expansion game (*Don't Starve Together* style), preserving the existing asset set, Vietnamese UI, and desktop progression while adding central campfire lighting, Day/Dusk/Night cycle, Fire/Hunger/Sanity gauges, Fog of War over 3 outer regions, daily forage nodes, survivor rescue on conquest, and daily territory tributes.

## Automated Checks
- **PASS** Syntax checks (`node --check game.js`, `node --check camp-vfx.js`, `node --check world-map.js`, `node --check dungeon.js`).
- **PASS** Offline bundle (`python3 build_offline.py`): generated `la-phong-offline.html` (16.15 MiB) and `la-phong-demo.zip` (76.26 MiB) with `campfire.webp` and `outpost.webp` embedded.
- **PASS** `test-demo.cjs`: economy, job/team exclusivity, upgrade, 5-draw summon, guaranteed SSR on 8th draw, 6-room combat victory, reward & unlock, 0 JS errors. *(Ran before final campfire-coordinate & cached-fog polish.)*
- **PASS** `test-home-control.cjs`: default An, WASD, collision, companion selection, click pathing, AI release, nav cleanup. *(Ran before final campfire-coordinate & cached-fog polish.)*
- **PASS** `test-world-map.cjs`: Fog of War locking on fresh save, 4 connected liberated regions (`Trại Tàn Tro`, `Rừng Sương Xám`, `Đầm Suối Đen`, `Phế Tích Cổ Đen`), pond/cliff/bridge collision, minimap journeys, follow/overview camera, AI return, walk-home. *(Ran before final campfire-coordinate & cached-fog polish.)*
- **PASS** `test-illustrated-icons.cjs`: offline self-contained `la-phong-offline.html` with auxiliary network requests blocked, 36-icon atlas embedded, 0 `<svg>`. *(Ran before final campfire-coordinate & cached-fog polish.)*
- **PASS** `test-survival-expansion.cjs`: survival clock Day → Night, fire/hunger/sanity decay without inventory mutation, `stoke-fire` (`-2 wood`), `feed-camp` (`-2 food`), locked frontier modal, Stage 1 victory liberating `Rừng Sương Xám`, rescued survivor added, outpost lit, forage node `wind-wood` harvested, Region 1 daily tribute (`+2 wood, +1 food`) verified in [survival-expansion-results.json](file:///home/antigravity/MinhNNHE176776/Outside-the-Village/production/qa/evidence/survival-expansion-results.json), 0 browser errors.
- **NOT RUN** (stopped early per user's token-saving playtest request): `test-camp-vfx.cjs`, `test-village.cjs`, `test-dungeon.cjs`, `test-battle-hud.cjs`, `test-clean-ui.cjs`.

## Agent Visual Inspection
- Inspected `dst-home-day.png`, `dst-home-night.png`, `dst-world-fog.png`, `dst-expanded-region1.png`, `dst-battle.png`, and `illustrated-offline-help.png` under `production/qa/evidence/`.
- Verified Don't Starve Together dark palette, crosshatched shadows, clean campfire/forage placement with zero label clipping, soft feathered Fog of War boundaries, warm night firelight holes around campfire/hearths/outposts/player lantern, and crisp 1440×900 HUD layout.

## Human Playtest
- **PENDING** — Live preview server started and offline HTML ready for user playtest.
