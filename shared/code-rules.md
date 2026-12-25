# Code rules

`mobile/AGENTS.md` covers Expo itself. These are the additions.

- Colors, spacing and fonts come from `mobile/src/constants/theme.ts`. No hard-coded values in screens.
- Every screen handles loading, empty, error and offline, where they can occur.
- Every control has an accessibility label, and text still fits at large system font sizes.
- Data from a server, storage or a link is checked before the app trusts it.
- Anything prefixed `EXPO_PUBLIC_` ships inside the app and is readable by anyone. Secrets never go in the app.
- Ask for a device permission at the moment it is needed, never at launch.
- A new dependency needs a one-line reason in the build note.
