# Build note: mvp

Plan: [mvp-architecture.md](../../03-architecture/output/mvp-architecture.md), "Build order".

## Piece 1: recording trial

Status: built, not yet tried on a phone.

**What it is.** A bare screen with "Quick check, 3 minutes" and "One-hour trial" (15 seconds every 5 minutes, 12 clips). It writes a report with each clip's length, late start, shape and size, and the phone's battery, heat, storage and calls. The report can be shared, and the clips saved to the gallery.

**Where**

- `mobile/src/recording/session.ts`: the timing rules. Kept for piece 4.
- `mobile/src/trial/`, `mobile/src/app/index.tsx`: the trial itself. Replaced in piece 4.
- `mobile/modules/video-tools`: reads heat, battery, calls and a saved clip's details.
- `.github/workflows/android-trial.yml`: builds the Android file on each push that changes `mobile/`.

**Decisions**

- The user chose on 25 December 2026 to decide the app ID and Expo account later. The trial uses `com.clipterval.trial` and is built by GitHub. The final app will install separately.
- A call pauses the session when it is answered, not while it rings, so one missed call does not end an unattended session. Approved by the user on 25 December 2026. The design still says only "call", so its owner should update "2. Recording" and check 10.
- `video-tools` reads the battery, so `expo-battery` is not installed yet.
- The template's tabs and Explore screen went now instead of in piece 2, because the trial needs the whole screen.

**New dependencies**

| Package | Why |
|---|---|
| `react-native-vision-camera`, `react-native-nitro-modules`, `react-native-nitro-image` | Recording. Reasons are in the architecture |
| `expo-file-system` | Clips and the report on the phone |
| `expo-media-library` | Save clips to the gallery |
| `expo-keep-awake`, `expo-brightness` | Screen stays on, and goes dark between clips |

**Known gaps**

- iPhone: `video-tools` has no iPhone half yet. It will be written when the Mac is available to build it.
- Android 10 and older: saving to the gallery may fail, because the trial does not ask for the storage permission.
- The trial file is signed with a public test key and can never go to a store.
