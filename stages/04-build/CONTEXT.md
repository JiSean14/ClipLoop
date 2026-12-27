# 04-build

Write the code for an approved architecture, one small working piece at a time. Owner: `frontend-engineer`, with `backend-engineer` and `data-engineer` for the pieces that name them.

## Inputs

| Source | File/Location | Section/Scope | Why |
|---|---|---|---|
| Previous stage | [03-architecture/output](../03-architecture/output/) | `[slug]-architecture.md` | How it works and the build order |
| Design | [02-design/output](../02-design/output/) | `[slug]-design.md` | What each screen must do |
| App rules | [mobile/AGENTS.md](../../mobile/AGENTS.md) | Full file | Expo commands and rules |
| Code rules | [code-rules.md](../../shared/code-rules.md) | Full file | House rules |
| Skill | [typescript-best-practices](../../.claude/skills/typescript-best-practices/SKILL.md) | Full file | Every `.ts` and `.tsx` edit |
| Skill | [subtract before you add](../../.claude/skills/principle-subtract-before-you-add/SKILL.md) | Full file | Keep the code small |
| Skill, bugs only | [tdd](../../.claude/skills/tdd/SKILL.md), [fix root causes](../../.claude/skills/principle-fix-root-causes/SKILL.md) | Full files | Failing test first, real cause |
| Skill, touch and movement only | [gestures](../../.claude/skills/gestures/SKILL.md), [animations](../../.claude/skills/animations/SKILL.md), and the checklist "Anything that moves under a finger" in [verify-clipterval](../../.claude/skills/verify-clipterval/SKILL.md) | `SKILL.md`, then one reference for the question | Before building anything a finger moves |
| Skill, Expo | `expo-overview` from the Expo plugin | Start there, load what it names | Current Expo knowledge |

Do not load the brief, other slugs, or Expo skills the task does not need.

## Process

1. If `mobile/node_modules` is missing, run `npm ci` in `mobile/`.
2. Take the next piece from the build order.
3. Look up any Expo API in the docs for the installed SDK before using it.
4. If the piece has intricate touch behaviour (pinching, dragging, flicking, or one finger doing something else than several), first search GitHub and other open source platforms for skills about it, for both iOS and Android. Do this each time, before any code. Read what you find, check its license, and ask the user before adding it. Note in the build note what you searched, found and used, also when it was nothing.
5. Build the piece, with tests for logic that can break.
6. Run `npm run check` in `mobile/`, look at the piece running, then commit. Have `code-reviewer` review it, and fix or answer its findings.
7. Repeat until the build order is finished. If the design or architecture proves wrong, stop and send it back to its owner.

## Audit

| Check | Pass Condition |
|---|---|
| Clean | `npm run check` passes |
| Touch skills looked for | For intricate touch behaviour, the build note says what the search for iOS and Android found before the code was written |
| Reviewed | `code-reviewer` ran `/code-review` on each piece as a separate agent, and its findings are fixed or answered in the build note |

## Outputs

| Artifact | Location | Format |
|---|---|---|
| Code | `mobile/` | Small commits |
| Build note | `output/[slug]-build.md` | What was built, changes from the plan, new dependencies, known gaps |
