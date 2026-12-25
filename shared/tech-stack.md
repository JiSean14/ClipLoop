# Tech stack

| Part | Choice | Notes |
|---|---|---|
| Framework | Expo SDK 58, React Native, React | Move to a new SDK only as its own run, using the `expo-upgrade` skill |
| Language | TypeScript, strict | |
| Navigation | Expo Router | Files in `mobile/src/app/` are routes and nothing else |
| UI | `@expo/ui` and React Native | Look for a native component before writing or installing one |
| Tests | Jest with `jest-expo`, React Native Testing Library | |
| Store builds | EAS Build and EAS Submit | Builds iOS in the cloud, so no Mac is needed |
| Backend, payments, analytics | Not chosen | Choose in 03-architecture when a feature needs one, then record it here |

Exact versions live in `mobile/package.json`. Install packages with `npx @expo/agent-cli install <package>`, never plain `npm install <package>`.
