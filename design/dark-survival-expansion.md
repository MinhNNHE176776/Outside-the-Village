# Dark Whimsical / Gothic Survival & Territory Expansion (Don't Starve Together Style)

## Goal
Transform **Outside Village** into a **2D hand-drawn dark whimsical/gothic survival and territory-expansion game** inspired by *Don't Starve Together*: a group of stranded survivors must tend their central campfire, manage hunger and sanity across a Day/Dusk/Night cycle, rescue lost survivors, and gradually liberate foggy outer regions from their starting settlement.

## Existing Behavior vs. Intended Change
- **Visual Style:** Bright lime/cream pastoral aesthetic → dark whimsical/gothic 2D hand-drawn cartoon look with sketchy ink outlines, shadow crosshatching, aged parchment texture, and muted moody tones (`#1a1410`, dark olive-sepia, charred timber, tarnished gold, eerie twilight) with warm glowing campfires/lanterns.
- **Home Settlement & Campfire:** Preserve all 6 village buildings (`hall`, `kitchen`, `forge`, `guard`, `store`, `lodge`) and existing production/assignment/buff mechanics. Add a central **Đống lửa trại** (`assets/campfire.webp`) at `(520, 472)` with dynamic flame/ember rendering and night light radius.
- **Survival Gauges (`state.survival`):**
  - `clock` (`0..1`): Day (`0..0.55`), Dusk (`0.55..0.78`), Night (`0.78..1.0`). Crossing `1.0` advances `state.day` and refreshes daily forage nodes.
  - `fire` (`0..100`): Decays over time (faster at dusk/night). Stoke with `2 gỗ` (`+40 fire`, `+10 sanity`).
  - `hunger` (`0..100`): Decays over time. Feed camp with `2 thức ăn` (`+40 hunger`, `+12 sanity`).
  - `sanity` (`0..100`): Recovers near lit fire during day, decays at dusk/night or when fire/hunger are low; low sanity (`<40`) shows dark shadow tendrils at screen edges.
  - Survival simulation does **not** automatically spend or grant `state.res` while idle.
- **Territory Expansion & Fog of War (4 Regions):**
  - Region 0 (`Trại Tàn Tro`, `stageId: 0`): Unlocked at start.
  - Region 1 (`Rừng Sương Xám`, `stageId: 1`): Locked by dark gothic Fog of War until Stage 1 is cleared. Liberating lights an **Outpost Beacon** (`assets/outpost.webp`), grants daily tribute on `restDay()` (`+2 gỗ, +1 thức ăn`), rescues lost survivor `goblins-3` (Rêu) or fallback unowned companion, and opens daily forage nodes.
  - Region 2 (`Đầm Suối Đen`, `stageId: 2`): Locked until Stage 2 cleared. Outpost beacon, tribute (`+2 quặng, +20 vàng`), rescues `skeletons-2` (Ivory), daily forage nodes.
  - Region 3 (`Phế Tích Cổ Đen`, `stageId: 3`): Locked until Stage 3 cleared. Outpost beacon, tribute (`+25 tinh thạch, +2 gỗ`), rescues `ogres-2` (Moro), daily forage nodes.
- **Combat & Economy Compatibility:**
  - Preserve integer damage/heal/regen, 6-room dungeon layout, 32-character catalog, recruitment rates/pity, production rates, and offline packaging (`build_offline.py`).
  - Keep existing DOM contracts (`10` `.home-feature-dock .feature-button`, `5` `#homeResources .resource`, `0` `<svg>`, fullscreen `#scene`, inline `.skill-pair` HP above `.skill-buttons`, `6` `.skill-btn`, `3` `.skill-passive`).

## Tunable Values (`assets/data/camp-vfx.json`)
- `survival`: `daySeconds` (`120`), `duskAt` (`0.55`), `nightAt` (`0.78`), decay/regen rates, `stokeWood` (`2`), `stokeFire` (`40`), `stokeSanity` (`10`), `feedFood` (`2`), `feedHunger` (`40`), `feedSanity` (`12`).
- `village.campfire`: `{ x: 520, y: 472, width: 116, footprint: [492, 452, 548, 488] }`.
- `world.regions`: `id`, `stageId`, `name`, `outpost`, `borderGate`, `tribute`, `rescueId`, `forage` nodes.

## Edge Cases & Acceptance Criteria
- Backward-compatible save migration: older saves without `state.survival` or `state.foraged` get defaults seamlessly via `normalizeState()`.
- Rest day (`restDay()`) still costs exact `20 vàng` when no outer territory is conquered (`state.cleared.length === 0`), preserving `test-demo.cjs`.
- All syntax checks (`node --check`), existing Playwright desktop tests (`test-demo`, `test-camp-vfx`, `test-home-control`, `test-world-map`, `test-village`, `test-dungeon`, `test-battle-hud`, `test-clean-ui`, `test-illustrated-icons`), and new `test-survival-expansion.cjs` pass with zero JS errors.
- Standalone `la-phong-offline.html` loads cleanly with network blocked and renders all restyled/new assets.
