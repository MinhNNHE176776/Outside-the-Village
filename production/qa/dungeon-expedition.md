# Six-room expedition — verified 2026-12-11

Implemented a continuous 3540×1920 serpentine dungeon, with three ordinary rooms, two vanguard rooms and one boss room. Gates/corridors enforce progression; the next-room action gives a physical route. Party companions use bounded grid navigation with a cached decision interval. Room art is generated in the existing tiny-character style. Home and recruitment data/schema are preserved.

Pickups credit and save immediately. Defeat and retreat retain collected loot; completion bonus and next-stage unlock require all rooms/boss and can be claimed once. A surviving party recovers 8% max HP between rooms. Damage/healing/shield/HP values are integers at application; continuous healing accumulates frame time and pays whole units.

PASS syntax checks: game.js, camp-vfx.js, dungeon.js.
PASS test-demo.cjs: economy, job/team exclusivity, upgrade, roll/SSR, persistence, buffs, movement/pause, actual six-room victory, one completion reward and stage unlock. Updated the old three-wave completion assertion to traverse actual rooms.
PASS test-camp-vfx.cjs: camp AI/inventory isolation, 33 residents, all eight elements and pause. The VFX fixture now gives targets enough HP to exercise all skills even when the new early rooms clear quickly.
PASS test-dungeon.cjs: locked gates, six-room order, physical routes, integer damage/heal/HP and timed regeneration, prepared victory, natural solo defeat, retained loot on loss/reload, voluntary retreat, frozen pickups on pause, no duplicate pickup or bonus.
PASS test-village.cjs: Home presentation, new recruit appears, 33 residents and offline images.
PASS separate offline dungeon check with all auxiliary network requests blocked.

Observed outcomes are in evidence/dungeon-results.json: prepared team cleared all six rooms; solo lost in room 3 with collected resources retained. The healing example rounded 12.6 to 13; fractional-frame regeneration paid 2 HP over about 2.2 simulated seconds. Test fixtures use isolated browser contexts; no user's live save was edited.

Agent visual review: inspected normal combat, the boss HUD, corridor progression and the defeat reward modal. See evidence/dungeon-room-combat.png, dungeon-boss-final.png, dungeon-victory.png and dungeon-defeat.png. A real-time clip is evidence/dungeon-walking.mp4. Route profiling on this Cloud machine is in evidence/dungeon-realtime-profile.json; it is not a guarantee across hardware. Removed repeated empty-path replans after inspecting the profile.

Human playtest/balance approval: pending. The six-room route is currently fixed, not a randomized branching dungeon generator. Existing three stages reuse this route with different enemies and difficulty scaling.

Additional PASS: a pickup was verified in localStorage before finishing or claiming a run, followed by reload with the same gold.
Published at the existing Site URL with commit 339d4062a3380af861413deff09b5ea593e327c4; native deployment status succeeded.
