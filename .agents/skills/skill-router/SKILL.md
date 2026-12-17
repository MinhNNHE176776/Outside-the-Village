---
name: skill-router
description: Select the best applicable Codex skill and tool for a request. Use when the user asks to route work through skills, imports a skill collection, or a game-development task spans design, AI, VFX and verification.
---

# Skill Router for Codex

Adapted from duckop102/skill-router. This native skill uses instructions and a local routing script; it does not require Claude hooks or a Claude status line.

## Workflow

1. Inspect the request and active goal, not isolated keywords. Discover available skills and connector tools before asking for information a connected source may already provide.
2. Read `skill-routes.md` in the project when present. Use the bundled `scripts/route.py` (resolve its path relative to this SKILL.md) as a suggestion, then confirm the route against the actual task.
3. Open the chosen skill's SKILL.md. For a game feature, use the native `game-studio` skill; read only the references needed for that feature.
4. Briefly tell the user which skill is being applied the first time it is used. Do not repeatedly print routing banners or invent automatic host status-line integration.
5. Use native Codex tools and the existing user authorization. No dependency on `Skill`, `AskUserQuestion`, Claude model names, `${CLAUDE_PLUGIN_ROOT}`, or shell hooks.
6. If a requested skill is absent, inspect its source and import/adapt it in the authorized project scope. Keep provenance and licenses. Do not claim global installation, automatic discovery or hook activation unless verified.
7. If no skill adds value, work directly. Do not manufacture a missed-skill warning or add unrelated process.

## Routes

- Games / existing prototype / AI / NPC / combat / VFX / game art / balance → `game-studio`.
- Skill import / conversion / routing → this skill plus repository read tools.
- Other work → consult the active session's available skill catalog and connector tool descriptions.

The routing script performs deterministic text matching and writes no files. It is a local aid, not a remote API or a background service.
