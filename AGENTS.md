# Clipterval

An ICM workspace that takes a mobile app from idea to the App Store and Google Play. Folders are the process: each stage reads files, does one job, writes a file, and stops for a check.

## Folder map

| Folder | Holds |
|---|---|
| `stages/` | The pipeline, 01 to 06. One contract (`CONTEXT.md`) and one `output/` each |
| `shared/` | Stable rules every run follows: product, tech, code, done, stores, and the working guide |
| `setup/` | One-time questionnaire that fills in `shared/product.md`, and the store accounts checklist (PDF) |
| `mobile/` | The app itself. It has its own `AGENTS.md`: read it before touching code there |
| `supabase/` | The server: database, functions, sign-in settings and web pages. See its `README.md` |
| `_core/` | ICM rules and templates, copied from Jake Van Clief's repo. Do not edit |
| `_meta/` | Decisions about this workspace and where copied files came from |
| `.claude/agents/` | The team: one file per role, with its limits and skills |
| `.claude/skills/` | Agent skills. The stage contracts say which to read and when |

## Triggers

| Keyword | Action |
|---|---|
| `setup` | Run [setup/questionnaire.md](setup/questionnaire.md) |
| `status` | List each stage's `output/` files by slug, and say which stage each slug is waiting on |

## Routing

Before any work on the app, read the [working guide](shared/working-guide.md): what we learned, and how work goes with this user. Then read [CONTEXT.md](CONTEXT.md) to pick a stage, then only that stage's contract and the files it lists. [shared/team.md](shared/team.md) says whether its owner works in this chat or as a separate agent.

## Rules

- A stage does not start until the previous stage's output for that slug is approved by the user.
- One home per fact. Link to it, do not copy it.
- Stage folders and files follow `_core/CONVENTIONS.md`. If the `icm-architect` skill suggests different names, keep the ones here.
- Bundle ID, package name, store submissions and anything that spends money: ask the user every time.
- One branch and one pull request into `main` per feature. Start the branch from the newest `main`. Merge only when its checks have passed and the user has approved the feature, then delete the branch.
- Never commit signing keys, store credentials or `.env` files.
