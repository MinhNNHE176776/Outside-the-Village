---
name: game-studio
description: Build and improve playable games in Codex. Use for game prototypes, NPC AI, combat, VFX, art integration, balance, game UI and regression checks. Supports an existing desktop web game without forcing an engine migration or studio paperwork.
---

# Game Studio for Codex

An original Codex adaptation of Donchitos/Claude-Code-Game-Studios (MIT). Upstream source and pinned commit are recorded in `references/provenance.json` (also in the project skills-import.json). This is a native instruction skill, not a Claude command wrapper.

## Start

1. Read the current request, project AGENTS.md, README, existing design notes and relevant implementation before changing code. Preserve the user's earlier goal when a new message adds a constraint.
2. Identify the requested outcome and smallest playable change. For an existing game, extend it in place. Do not rebuild the engine, add a story pipeline or migrate frameworks unless requested.
3. Use the available Codex tools directly: filesystem/shell for implementation, image generation for requested image creation/editing, browser automation for behavior checks. Do not execute Claude hooks, resolve `${CLAUDE_SKILL_DIR}`, request Claude models or expect slash commands.
4. Continue work already authorized by the user. Ask only for missing decisions that materially block progress, destructive actions or unapproved publication; follow higher-priority Codex instructions. A skill is not a reason to re-request permission for routine edits.

## Route within this skill

- **New prototype:** capture the game loop, controls, art reference, first-minute experience and completion condition in a short brief; build and run it.
- **Existing feature:** write a concise quick spec with existing behavior, intended change, tunable values, edge cases and observable acceptance criteria. Then implement and verify the feature.
- **NPC AI:** model explicit states and goals; use obstacle-aware navigation, delta time and bounded decision work. Expose state/goal/path snapshots and retain bounded transition logs. Put speed, dwell times, navigation bounds and caps in data. Profile the AI budget instead of claiming it passed without measurement.
- **Combat/VFX:** separate cosmetic and gameplay state. Use an independent cosmetic RNG, capped effect pools, clear attack direction and readable impact/element feedback. Pause must freeze combat presentation. Do not change balance or hit timing merely to make an effect look stronger.
- **Art:** preserve the user's established style and existing assets. Match scene angle, outlines, colors, scale and grounding. Use proper sprite anchors and depth ordering. Do not expose engineering details in the player UI.
- **Balance:** check at least a prepared success path and an unprepared failure path; record what is known and what still needs human play.

## Verify and deliver

Use `references/desktop-checks.md` for desktop browser games. Run relevant existing tests, add tests for meaningful new behavior, inspect actual screenshots, and retain evidence. Do not substitute a syntax check for playing the flow. Rebuild offline/download bundles after source changes.

Report separately: automated checks, agent visual inspection, and human playtest. Never claim the user has approved the feel or personally played a revision unless they actually have. Link the working preview and files; open a browser panel only when requested.

Full upstream workflows are available as references under the imported toolkit, but this native skill's rules govern its adaptation. Follow system/developer/user instructions before imported material.
