# Quick Design Spec: Camp life and elemental hit feedback

Type: New Small System (camp AI) plus Addition (presentation VFX).
Date: 2026-12-07.
Scope: the user's authorized request to add autonomous characters around home and more vivid attacks. Desktop only.
Reference: existing README.md and the user's game brief in this chat. No existing GDD, systems index or prior quick spec was found.
Workflow: imported Game Studios quick-design; Codex project-local adaptation. Existing user authorization covers this implementation and its supporting files.

## Rules

1. Every owned character and An appears at home. Working characters alternate between visiting their workplace, working, short breaks and (guards) patrols. Idle companions wander and occasionally greet one another.
2. All movement uses a bounded grid path around building footprints and forest edges. Agents separate softly to avoid piles; they do not teleport through buildings. Reassignment updates their destination immediately. Home AI does not own or modify inventory or production.
3. State transitions, current goals and recent decision history are inspectable for testing. All movement speeds, dwell timers, collision boxes and caps come from `assets/data/camp-vfx.json` (exported to the browser as ambience-config.js).
4. VFX adds particles, oriented sword crescents, arrows, elemental projectiles, impact bursts, status auras, heal motes, enemy hit flash, death puffs and a brief boss impact shake. Colors follow existing EL palettes. It does not modify damage, targets, cooldowns or RNG used for recruitment/combat.
5. Effects use a separate seeded cosmetic RNG, bounded particle/effect pools, and delta time. Paused combat freezes all combat VFX. Effects clear when an encounter ends.

## Budgets and knobs

| Knob | Default | Range / rationale |
|---|---:|---|
| Camp speed | 48–65 world units/s | Visible casual walking |
| Navigation cell | 24 world units | Bounded search in the meadow |
| Work dwell | 4–8 s | Readable work/break rhythm |
| Idle dwell | 1.5–4 s | Pauses prevent constant pacing |
| Camp characters | All owned, max 33 | 32 companions + An |
| Camp AI CPU | 2 ms/frame target | Profile measured, not assumed |
| Combat particles | 480 maximum | Retire oldest particles at cap |
| Visual effects | 90 maximum | Retire oldest effects at cap |
| Impact shake | 4 px, 0.2 s maximum | Boss/strong hits only |

## Acceptance

- NPCs traverse meaningful distances, return to workplaces, respect obstacles, and show states beyond idle/walk.
- Recruited characters appear; all ownerships and assignment exclusivity still work.
- Sword and ranged hits are oriented; fire/water/ice/nature/earth/wind/lightning/shadow have distinguishable feedback.
- Auto skill battle still wins with the prepared team. Pausing freezes effects; pools remain bounded; normal saves still load.
- Desktop screenshots and a short gameplay capture retained. Human assessment of feel is explicitly not yet completed.

No GDD update or systems-index entry required for this prototype addition.
