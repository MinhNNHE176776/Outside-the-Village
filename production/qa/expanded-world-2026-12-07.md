# Expanded forest world — desktop check

Request: expand the current forest map in the existing playable demo.

## Built

- 2400×2400 logical world and image export: four times the old 1200×1200 map area.
- Four connected areas: northwest camp, eastern grove, southern riverbank and southeastern ruins.
- Shared data describes traversable areas, water/cliff exclusions, bridge crossing and ruin pillars. Camp stations remain at their existing coordinates.
- Selected residents can explore with keyboard, ground clicks or minimap clicks. Camera follows and clamps to the map. M toggles an overview. Return-to-camp is real walking; released residents outside camp use a valid world route before resuming AI.
- Map export: assets/data/expanded-world.tmj, an image layer with navigation/collision objects. It is not a reusable terrain tileset. JSON/image dimensions checked; opening in the Tiled editor is NOT ASSESSED.

## Automated verification: PASS

`npm test` completed successfully:

1. Existing economy, recruitment, assignment exclusivity, upgrades, persistence, buff consumption, keyboard combat, pause, full victory, reward claiming and stage unlock.
2. Camp AI, 33 residents, all eight elemental VFX and pause/resume.
3. Direct Home control, collision, switching characters, click movement, unchanged jobs and resuming AI.
4. New expanded-world journeys: routes connect all four regions; pond/cliffs block movement; bridge permits crossing; minimap takes the player to each new area; camera follows beyond the old 1200 boundary; released An walks back; overview toggles correctly; return-home walking completes.

No JavaScript page errors in those flows.

## Agent visual inspection

Screenshots in evidence/: expanded-overview.png, expanded-east.png, expanded-riverbank.png and expanded-ruins.png. The controlled character is grounded on traversable grass in each visited area. The new terrain keeps the established grass, rock, forest, bridge and outline style.

Human playtest of exploration feel: NOT ASSESSED for this revision.
