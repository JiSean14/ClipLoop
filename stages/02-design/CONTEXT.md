# 02-design

Turn the approved brief into screens and behavior a person can see and try. Owner: `ux-designer`.

## Inputs

| Source | File/Location | Section/Scope | Why |
|---|---|---|---|
| Previous stage | [01-shape/output](../01-shape/output/) | `[slug]-brief.md` | What was approved |
| Product | [product.md](../../shared/product.md) | Audience, look | Who and what style |
| Stores | [store-rules.md](../../shared/store-rules.md) | Full file | Catch rejections before building |
| Theme | [theme.ts](../../mobile/src/constants/theme.ts) | Full file | Colors and spacing that exist |

## Process

1. List the screens and how a person moves between them.
2. For each screen: purpose, content, actions, and its loading, empty, error and offline states.
3. Say where iOS and Android should differ, and list any new theme values.
4. Write numbered acceptance checks, each something a person can do and see.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|---|---|---|
| 1 | Screen list and flow | Whether the flow is right |

## Audit

| Check | Pass Condition |
|---|---|
| Traceable | Every screen serves something in the brief |
| Testable | No acceptance check uses "fast", "nice" or "easy" |
| Usable | Works with large text, a screen reader and one hand |

## Outputs

| Artifact | Location | Format |
|---|---|---|
| Design | `output/[slug]-design.md` | Flow, screens, states, acceptance checks |
