# Expedition rooms and retained loot

Replace the three waves on one field with a continuous six-room serpentine dungeon: three ordinary rooms, two vanguard rooms, one boss room. Physical corridors connect rooms; the forward gate opens when current enemies are defeated. Walking and companions continue through corridors, without teleporting the party. HUD shows room track, enemy count, saved loot and the boss HP. Use an original generated dungeon plate in the established tiny art style.

Ordinary/vanguard/boss enemies have distinct integer stats. Surviving party members recover 8% HP after a cleared room. Manual skills and existing auto-skill toggle remain. A next-room button routes the player through the real corridor after clearing; WASD and click walking also work. Pause freezes combat, routing and pickups.

Enemy loot is collected by nearby party members; clearing a room attracts leftover drops. Pickup credits persistent resources exactly once and is visible in the run bag. Defeat and voluntary retreat retain already collected loot. Only boss victory grants the completion bonus and next-stage unlock; the bonus can be claimed once. An interrupted browser session retains pickups already saved, but not the unfinished run. Keep Home and recruitment unchanged.

Damage, heals, shields and HP are integer values on application. Per-second healing accumulates fractional frame time and pays whole units, so 60 fps does not erase or inflate regeneration. All numeric combat floats show whole units.

Acceptance: all six rooms reachable in sequence; forward gate closed during combat; normal/vanguard/boss order enforced; prepared team can clear, unprepared team can lose; partial loot persists on defeat, retreat and reload; no duplicate collection/bonus; pause freezes drops/regen; integer HP, damage and heal floats; offline build includes art and module; deploy updated game at the existing Site URL. Retain screenshots and motion evidence. Human playtest pending.
