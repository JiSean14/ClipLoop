# Start of the iPhone version: mvp

Read the [working guide](../../../shared/working-guide.md) first. This is only what is special to iPhone. Written on 27 December 2026, before any iPhone work.

**Nothing here was tried on an iPhone or a simulated one.** "In our code" was read in this repository. "To find out" is a starting point, not a fact.

## Agreed with the user

- Own branch from the newest `main`, own pull request. Android goes to the stores first and must keep working.
- First look for touch skills for iPhone and Android. Try `argent` on GitHub's Macs, after `argent telemetry disable`. See [decisions](../../../_meta/decisions.md).
- No Apple account and nothing paid for now. The simulated iPhone needs neither.
- The repository stays public until these tests are done, because Macs cost far more of the free minutes in a private one. Tell the user when they are.
- After that a friend's Mac and a real iPhone. The user is asking which macOS and which iPhone. What the Mac needs is in the [architecture](../../03-architecture/output/mvp-architecture.md), "Needed from the user".

## Order

1. A GitHub workflow that builds the app for a simulated iPhone and opens it. Nobody has seen it open yet.
2. Enough of `video-tools` for the app to open, then all screens, rulers, swipes and pinches.
3. The rest of `video-tools`, each function with its test.
4. Calls, heat, backup and saving.
5. Independent review, then the list of what to try on a real iPhone.

## Why the app cannot open yet

`mobile/modules/video-tools` has only an Android half. `requireNativeModule` in its `index.ts` stops the app on an iPhone at once. `expo-module.config.json` names only Android.

`mobile/app.config.js` also sets an ID for Android only. For the test app the user approved `com.clipterval.preview`. Ask before using it for iPhone, and for any other ID.

## What the Swift half must do

`index.ts` says what each function takes and gives. The Android files are in `android/src/main/java/expo/modules/videotools/`, about 950 lines.

| Function | Android file | Must hold |
|---|---|---|
| `readPhone` | `VideoToolsModule.kt` | Heat in our five words. A call is "active" only when answered. An iPhone gives no battery temperature: null |
| `readClip` | `VideoToolsModule.kt` | Rejects a video that is broken or without a picture. Such files are cleaned away on opening, so a wrong "no" **deletes a good clip** |
| `makePicture` | `PictureMaker.kt` | From the middle, right way up. Written under another name first |
| `cutClip` | `ClipCutter.kt` | No encoding. Gives back where it really begins |
| `joinClips` | `ReelJoiner.kt` | No encoding. False when clips differ too much. No picture lost between clips. Some sounds start before 0 |
| `makeReel` | `ReelMaker.kt` | Never smaller or poorer than asked: it rejects. Sound follows the richest clip, silent clips get silence. No place left in the file |
| `measureClip` | `ClipMeasurer.kt` | The same sums as on Android, on the brightness of the picture. The limits in `src/reel/choose.ts` were set with them |
| `reelProgress`, `stopWork` | `VideoToolsModule.kt` | A stopped job rejects, also one that had not started |
| `findBody`, `unlistedCameras` | | Only for the Android test tools. Null and an empty list are enough |
| `keepOutOfBackup` | None yet | New. Clips, stills and the database stay out of iCloud, because the app promises "Your videos stay on this phone" |

`ReelTest.kt` and its small videos in `android/src/androidTest/assets/` show what must hold. Use the same videos for the Swift tests, `placed.mp4` for the place too.

Starting points, to find out: AVFoundation's passthrough export or reader and writer for copying; `ProcessInfo.thermalState` for heat; `CXCallObserver` for calls. The `expo-module` skill of the Expo plugin explains the module itself.

## Likely trouble

**In our code**

- `active-session.tsx` pauses, and `camera-ready.tsx` turns the camera off, whenever the app is not `active`. An iPhone also says `inactive` when Control Center opens or a call rings. Then a ringing call would pause, against the user's rule.
- The questions for camera, microphone and Photos are Expo's standard English lines, and one asks to see all photos. We only add videos. Write our own, and leave out what we do not use.
- `patches/` fixes the shape of the camera's picture on Android only. Compare the picture and the clip on iPhone.
- The database keeps only file names, because the folder of an app moves on an iPhone. Keep it so.
- Signing in after a reinstall: an iPhone keeps saved sign-ins when the app is deleted. The first opening is meant to clear them. Try it.
- The film strips of the timeline wait for the video first, because an iPhone gives no pictures before. If the phone is busy, a strip may keep its still picture.
- The size of the dark edge around words on the picture was only worked out for iPhone.

**To find out**

- Whether an iPhone records in HEVC or HDR by itself. Our clips have no HDR on Android, and the user accepted losing it only for videos added from the phone.
- Whether 4K at 30 with stabilisation is smooth there. It was not on the Honor. The recording trial decides again for iPhone.
- Lenses: a wide lens may allow 0.5x with the same pinch.
- When a drag begins, second fingers, and a finger from the edge for Back, which could take the deck's swipe. None of what we learned on Android can be assumed. Use the whole [checklist](../../../.claude/skills/verify-clipterval/SKILL.md#before-testing-the-checklist).
- Whether adding to Photos works with permission to add only.

## What a simulated iPhone cannot show

It has no camera, no heat and no calls. For clips, put sample videos in its Photos and add them to a session. Recording needs a real iPhone: smoothness, one hour, heat, battery, an answered call, the locked screen, sideways, sound.

The scripts in `.github/scripts/` drive Android. Their steps and what they expect can be used again, the way they touch the phone cannot.

## Quick updates

The command names `--platform android`. An iPhone needs its own with `--platform ios`, and its own build first. Never publish for both by accident.
