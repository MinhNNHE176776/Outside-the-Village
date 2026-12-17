# Clean Home and consolidated HP — 2026-12-11

Home now fills the viewport, with only resources, expedition/menu actions and a compact actor selector/AI button visible by default. Removed the outer app shell, welcome heading, weather, resident census, persistent minimap, tips, station cards and assignment sidebar. Features are opt-in through one popover. Building clicks open the existing assignment/collect controls in a compact dialog. The world map is now a larger on-demand dialog; selecting a destination closes it and retains actual route walking through four regions.

Combat no longer has a persistent feature column, instruction/time strip, resource row or separate party HP strip. Character HP/value/shield are in the corresponding skill card, above two active skills. Passive, cooldown, boss HP and collected loot remain. Empty loot feedback and the startup movement toast are hidden. One menu opens features and pauses/resumes the run; all game data, production, recruitment and battle calculations are preserved.

PASS syntax: game.js, camp-vfx.js, world-map.js and dungeon.js.
PASS test-clean-ui.cjs at 1440×900, 1920×1080 and 1000×800: full viewport Home/combat, quiet default scene, opt-in map, actual building click, assignment and production collection, three HP bars inside matching skill cards, damage/heal updates, menu pause/resume and party inspection.
PASS test-home-control.cjs: character selection, direct/manual/click walking, collision, preserved assignment, AI release and navigation cleanup.
PASS test-world-map.cjs: four-region journeys via on-demand map, bridges/collision, follow/overview camera, AI return and physical walk-home.
PASS test-demo.cjs: production/resources, job/team exclusivity, upgrades, summon/SSR/persistence, actual full six-room combat victory, pause, reward and unlock.
PASS test-camp-vfx.cjs: camp walking, state transitions/reassignment, inventory isolation, 33 residents, eight combat elements and pause/caps.
PASS test-village.cjs: newly summoned resident appears, locked actors excluded, all 33 actors, village camera and self-contained offline images.
PASS test-battle-hud.cjs: six skills and passives visible at three sizes, keyboard/pointer input, manual gate crossing, menu features and confirmed return to recruitment.
PASS independent offline check: full-screen Home, no persistent minimap, three in-card HP values and no old combat HUD with auxiliary requests blocked.

Agent visual inspection: clean-home-first.png / clean-home-final.png and clean-battle-first.png / clean-battle-final.png under evidence/. Reviewed default scenes and resource/skill legibility. UI tests now use test-ui.cjs to open menus and dialogs as a player would.

Human playtest and preference approval: pending. Browser-native fullscreen permissions are separate from the default CSS viewport layout.
