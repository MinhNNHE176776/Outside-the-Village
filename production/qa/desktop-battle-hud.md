# Desktop battle HUD — 2026-12-11

Active combat fills the browser viewport. All scene controls are overlays: feature menu, resources, party HP, auto-skill/pause/retreat/fullscreen controls, collected loot, six active skills and each party member's passive. The external app sidebar/topbar/footer are hidden only during an active run and restored afterward. Removed battle minimap, room progression strip/count badge, next-room control/E shortcut and phone movement pad. Players walk through open doors with WASD/arrows or click-to-walk.

Feature menu: party inspection, bag and help pause the run and resume on close. Home and recruitment request a loot-preserving retreat and open the selected page after the result is acknowledged. Closing a confirmation cancels its return destination. Existing saved resources, combat math, loot rules, Home and recruitment odds are unchanged.

PASS syntax: game.js, camp-vfx.js, dungeon.js.
PASS test-battle-hud.cjs at 1440×900, 1920×1080 and 1000×800: canvas equals viewport at origin (0,0); all six skills, three passives, features and resources in bounds; no page scroll; removed HUD elements absent; pointer and keyboard skill activation; removed E shortcut inert; pause/resume in panels; real WASD gate crossing; confirmed retreat returns to recruitment and restores sidebar. The skill-input fixture gives enemies ample HP so they do not die during layout assertions.
PASS test-demo.cjs: Home economy/recruitment/persistence, buffs, movement/pause, real six-room victory, completion bonus and unlock. The progression fixture now requests a walking route rather than clicking the removed next-room button.
PASS test-camp-vfx.cjs: camp movement, reassignment, inventory isolation, 33 residents, eight combat elements, VFX caps and pause/resume.
PASS separate self-contained offline battle check with auxiliary requests blocked: full viewport, six skill buttons and no removed HUD elements.

Evidence: battle-desktop-overlay-final.png and battle-desktop-hud-results.json under evidence/. Agent visually inspected the 1440×900 layout and manual crossing scene. Browser-native fullscreen button support depends on the client allowing the Fullscreen API; CSS viewport filling does not require that API. Phone optimization was not performed.

Human playtest/readability approval: pending.

PASS updated test-dungeon.cjs: all six rooms via walking-route requests, integer combat/regen, prepared victory, solo defeat with retained resources after reload, pause/retreat and no duplicate completion bonus.
