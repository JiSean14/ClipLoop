# 03-build

Write the code for an approved spec, one small working piece at a time.

## Inputs

| Source | File/Location | Section/Scope | Why |
|---|---|---|---|
| Previous stage | [02-spec/output](../02-spec/output/) | `[slug]-spec.md` | What to build |
| App rules | [mobile/AGENTS.md](../../mobile/AGENTS.md) | Full file | Expo commands and rules |
| Code rules | [code-rules.md](../../shared/code-rules.md) | Full file | House rules |
| Skill | [typescript-best-practices](../../.claude/skills/typescript-best-practices/SKILL.md) | Full file | Every `.ts` and `.tsx` edit |
| Skill | [subtract before you add](../../.claude/skills/principle-subtract-before-you-add/SKILL.md) | Full file | Keep the code small |
| Skill, bugs only | [tdd](../../.claude/skills/tdd/SKILL.md), [fix root causes](../../.claude/skills/principle-fix-root-causes/SKILL.md) | Full files | Failing test first, real cause |
| Skill, Expo | `expo-overview` from the Expo plugin | Start there, load what it names | Current Expo knowledge |

Do not load the brief, other slugs, or Expo skills the task does not need.

## Process

1. If `mobile/node_modules` is missing, run `npm ci` in `mobile/`.
2. Take the next piece from the spec's build order.
3. Look up any Expo API in the docs for the installed SDK before using it.
4. Build the piece, with tests for logic that can break.
5. Run `npm run check` in `mobile/`, look at the piece running, then commit.
6. Repeat until the build order is finished. If the spec proves wrong, stop and fix the spec with the user.

## Audit

| Check | Pass Condition |
|---|---|
| Clean | `npm run check` passes |
| Reviewed | `/code-review` was run and its findings fixed or answered |

## Outputs

| Artifact | Location | Format |
|---|---|---|
| Code | `mobile/` | Small commits |
| Build note | `output/[slug]-build.md` | What was built, spec changes, new dependencies, known gaps |
