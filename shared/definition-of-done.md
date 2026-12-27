# Definition of done

A run is done when every line is true and the verify note shows the evidence.

1. `npm run check` passes in `mobile/` (types, lint, tests).
2. Every acceptance check in the design was tried in the running app, not inferred from code. The [verify-clipterval](../.claude/skills/verify-clipterval/SKILL.md) skill says how.
3. It was tried on iOS and on Android. A web preview does not count for either.
4. Anything not tested is listed as not tested, with the reason.
