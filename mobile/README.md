# Clipterval app

The app itself, made with Expo. The workspace around it is explained in [AGENTS.md](../AGENTS.md).

| Command | Does |
|---|---|
| `npm ci` | Installs what the app needs |
| `npm run check` | Types, code rules and tests |

The app has its own camera and video code, so Expo Go cannot run it. GitHub builds an Android file on each push that changes this folder.
