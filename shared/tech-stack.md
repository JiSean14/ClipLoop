# Tech stack

| Part | Choice | Notes |
|---|---|---|
| Framework | Expo SDK 58, React Native, React | Move to a new SDK only as its own run, using the `expo-upgrade` skill |
| Language | TypeScript, strict | |
| Navigation | Expo Router | Files in `mobile/src/app/` are routes and nothing else |
| UI | `@expo/ui` and React Native | Look for a native component before writing or installing one |
| Tests | Jest with `jest-expo`, React Native Testing Library | |
| Store builds | EAS Build and EAS Submit | Builds iOS in the cloud, so no Mac is needed |
| Accounts and server | Supabase, with an email sender (Resend) for sign-in codes | Chosen by the user on 25 December 2026 |
| Purchases | RevenueCat | Chosen by the user on 25 December 2026 |
| Ads | Google AdMob, rewarded ads only, non-personalized | Chosen by the user on 25 December 2026 |
| Recording | `react-native-vision-camera` | `expo-camera` misses rotation lock on Android and interruptions. Reasons in the [mvp architecture](../stages/03-architecture/output/mvp-architecture.md) |
| Video editing | Our own small Expo module | Uses each phone's built-in video tools |
| Analytics | None | Choose in 03-architecture if a feature needs one |

Exact versions live in `mobile/package.json`. Install packages with `npx @expo/agent-cli install <package>`, never plain `npm install <package>`.
