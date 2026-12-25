# 02-spec

Turn the approved brief into screens and behavior that can be built and tested. Say what, not how.

## Inputs

| Source | File/Location | Section/Scope | Why |
|---|---|---|---|
| Previous stage | [01-shape/output](../01-shape/output/) | `[slug]-brief.md` | What was approved |
| Product | [product.md](../../shared/product.md) | Full file | Audience, look, backend |
| Tech | [tech-stack.md](../../shared/tech-stack.md) | Full file | What is already chosen |
| Stores | [store-rules.md](../../shared/store-rules.md) | Full file | Catch rejections before building |

## Process

1. List the screens and how a person moves between them.
2. For each screen: purpose, content, actions, and its loading, empty and error states.
3. List data kept, where it lives, and each device permission with its reason.
4. If a service is needed (backend, payments, video), compare two options with their costs.
5. Write numbered acceptance checks, each something a person can do and see.
6. Order the work into small pieces that each leave the app working.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|---|---|---|
| 1 | Screen list and flow | Whether the flow is right |
| 4 | Service options and costs | Which to use. Record it in `tech-stack.md` |

## Audit

| Check | Pass Condition |
|---|---|
| Traceable | Every screen serves something in the brief |
| Testable | No acceptance check uses "fast", "nice" or "easy" |

## Outputs

| Artifact | Location | Format |
|---|---|---|
| Spec | `output/[slug]-spec.md` | Screens, data, checks, build order |
