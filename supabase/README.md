# Clipterval's server

What it does and why: [architecture](../stages/03-architecture/output/mvp-architecture.md). What is built and tested: [build note](../stages/04-build/output/mvp-build.md).

| Place | Holds |
|---|---|
| `migrations/` | Tables, the rules for minutes, and the daily job. Once one ran on the live project, never change it: add a new one |
| `functions/api/` | Answers the app, Supabase's email hook and the web page |
| `web/` | Plain pages for Expo Hosting: privacy policy, terms, support and account deletion. Drafts: none goes online while one still has a highlighted gap (`<mark>`), or before the user approves them |
| `config.toml` | Sign-in settings and limits |
| `tests/` | Everything runs on a throwaway Postgres on this computer. Nothing is sent anywhere |

Run the tests with `deno task check`. It needs Deno and Postgres.

The names of the secrets are in `functions/api/settings.ts`. Their values go only in Supabase's own settings.
