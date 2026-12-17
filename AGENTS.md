# Outside Village — project guidance

- This is the user's existing desktop browser game. Keep the Vietnamese UI, the current tiny/chibi forest art style, and the existing recruitment/home/expedition economy.
- Continue authorized work autonomously; user instructions and Codex system/developer instructions take precedence over imported Claude Code workflow prompts.
- Route work using `skill-routes.md`. Native adapted skills are `.agents/skills/game-studio/SKILL.md` and `.agents/skills/skill-router/SKILL.md`; read the relevant SKILL.md before applying a workflow. Original Claude-specific skills are reference-only under `toolkit-reference-links/`. Sources and pinned revisions are in `skills-import.json`.
- Imports are project-local guidance, not a claim that Claude Code's hooks, status line, model names or slash-command runtime are installed in Codex. Do not modify global Claude/Codex settings.
- Use the native game-studio quick-spec workflow and desktop smoke checks; reuse existing tests and keep screenshot evidence. Label human playtest status honestly.
- Do not introduce agents or parallel teams unless the user explicitly requests them or the specific applied skill requires them.
- AI/VFX presentation must not change combat damage, cooldowns, recruitment odds, production or saved inventory.
- Run `node --check game.js`, `node --check camp-vfx.js`, the relevant tests, and `python build_offline.py`. Keep the offline build self contained.
