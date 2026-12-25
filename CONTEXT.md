# ClipLoop pipeline

One run is one slug: the first release (`mvp`), then one slug per feature. Files are named `[slug]-[artifact].md`.

| Task | Go to | Output |
|---|---|---|
| A new idea, or "should we build this?" | [01-shape](stages/01-shape/CONTEXT.md) | `[slug]-brief.md` |
| Turn an approved brief into screens and behavior | [02-spec](stages/02-spec/CONTEXT.md) | `[slug]-spec.md` |
| Write the code | [03-build](stages/03-build/CONTEXT.md) | code in `mobile/`, `[slug]-build.md` |
| Prove it works on devices | [04-verify](stages/04-verify/CONTEXT.md) | `[slug]-verify.md` |
| Ship to testers or the stores | [05-release](stages/05-release/CONTEXT.md) | `[slug]-release.md` |

**Shortcuts.** A bug fix starts at 03 and still goes through 04. A typo or copy change needs no stage at all.
