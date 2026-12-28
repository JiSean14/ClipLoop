# Build note: mvp

Plan: [mvp-architecture.md](../../03-architecture/output/mvp-architecture.md), "Build order".

The user approved the updated [design](../../02-design/output/mvp-design.md) on 26 December 2026. Notes below from before then that say something is not in the design yet, or replaces it, are settled by it: the design wins. Still without a design are the app icon, and a way to change the size of the recent clips without pinching.

For the iPhone version, start with [mvp-iphone-start.md](mvp-iphone-start.md).

## Piece 1: recording trial

Status: 3-minute check passed on an Honor X9d. Rotation works with rotation lock on. 4K is smooth without stabilisation in two 10-second clips, still to be confirmed by a quick check. Shake test complete, its look still for the user to judge. One-hour trial and calls still to do.

**What it is.** A bare screen with "Quick check, 3 minutes" and "One-hour trial" (15 seconds every 5 minutes, 12 clips). It writes a report with each clip's length, late start, shape and size, and the phone's battery, heat, storage and calls. The report can be shared, and the clips saved to the gallery.

**Where**

- `mobile/src/recording/session.ts`: the timing rules. Kept for piece 4.
- `mobile/src/trial/`, `mobile/src/trial-app/`: the trial itself. Kept as its own app since 25 December 2026, see "Two test apps".
- `mobile/modules/video-tools`: reads heat, battery, calls and a saved clip's details.
- `.github/workflows/android-test-builds.yml`: builds the Android files on each push that changes `mobile/`.

**Decisions**

- The user chose on 25 December 2026 to decide the app ID and Expo account later. The trial uses `com.clipterval.trial` and is built by GitHub. The final app will install separately.
- A call pauses the session when it is answered, not while it rings, so one missed call does not end an unattended session. Approved by the user on 25 December 2026. The design still says only "call", so its owner should update "2. Recording" and check 10.
- **Touch lock,** asked for by the user on 25 December 2026. "Lock" hides Pause and Stop and ignores taps and the back button until its "Hold to unlock" button is held for 1.5 seconds. It cannot stop calls, the home gesture, the power button or the notification shade. It comes back after Resume. Not in the design yet: its owner should add it to "2. Recording" before piece 4. Reviewed the same day: it cannot trap anyone. A hold that failed while walking, a resting thumb that unlocked it, and weak tests were fixed.
- `video-tools` reads the battery, so `expo-battery` is not installed yet.
- The template's tabs and Explore screen went now instead of in piece 2, because the trial needs the whole screen.

**New dependencies**

| Package | Why |
|---|---|
| `react-native-vision-camera`, `react-native-nitro-modules`, `react-native-nitro-image` | Recording. Reasons are in the architecture |
| `expo-file-system` | Clips and the report on the phone |
| `expo-media-library` | Save clips to the gallery |
| `expo-keep-awake`, `expo-brightness` | Screen stays on, and goes dark between clips |

**Review, 25 December 2026**

`code-reviewer` found 8 problems before the first phone test: 3 high, 3 medium, 2 low. All are fixed. The fixes have tests where logic changed, but were not reviewed again.

| Found | Now |
|---|---|
| A camera that failed to start would crash the app at the next clip | The stuck recording is closed first. No second one starts while one is open |
| One tap on Stop ended the session | Stop asks first |
| A new trial hid the older report and clips | Every trial is listed |
| Stuck clips were missing from the summary | Counted on their own |
| A failed report line could stop the app | It is skipped, and recording goes on |
| Clips could go into Google backup | Android backup is off. Phone-to-phone copying is handled in piece 2 |
| Saving twice copied clips twice | Saved clips are remembered |
| A double tap on start could show a false refusal | The second tap is ignored |

The quality change was reviewed on the same day: no crash or lost-clip path, and the earlier fixes hold. Four findings about the report were fixed: stabilisation is asked for only at 30 frames, because on Android it is settled before frame rate; the report says "asked", since the phone does not confirm it; uneven pictures are counted; and the space check is tested at 4K.

**Phone results**

| Date | Phone | Test | Result |
|---|---|---|---|
| 25 December 2026 | Honor X9d | Quick check, 6 clips of 5 s every 30 s | 6 of 6 saved, all 5.0 s, H.264 with sound, 0.1 to 0.3 s late. Camera went off and on between clips each time. Battery 98% throughout, hottest 30 C. 41 MB |
| 25 December 2026 | Honor X9d | Quick check, phone sideways | 6 of 6 saved, all 5.0 s, up to 0.2 s late. Clip 1 sideways one way, clips 2 to 6 the other way. Leaving the app paused it, and Resume carried on the countdown correctly. Hottest 33 C. 40 MB |
| 25 December 2026 | Honor X9d | Quick check, 4K at 30 frames | True 4K, 6 of 6 saved, but **not smooth**: 20.8 to 29.7 frames a second, 2 to 27 uneven pictures a clip, longest gap 99 to 726 ms. 56 to 65 megabits a second, 230 MB. Hottest 28 C |

- **Quality is not settled:** both checks used 1080p at 30 frames with a limit of 8 megabits a second. On 25 December 2026 the user required full camera quality, so the limit is gone, stabilisation is on only for 1080p at 30 frames, and the trial offers 1080p and 4K at 30 and 60 frames. The report now shows frames a second, the longest gap between pictures, and megabits a second. 4K at 30 frames is the target. The phone's own camera offers 4K only at 30.
- **4K drops pictures when stabilisation and the preview run together.** Found with a test of six setups on the Honor X9d, 25 December 2026, 10-second clips. The phone overheated ("serious") after about 4 minutes of nearly constant camera use and the app stopped itself, so 10 full clips and one short one were recorded, not 18.

  | 4K setup | Frames a second after the first second | Pictures lost |
  |---|---|---|
  | Stabilised, with preview | 26.6 | 49 |
  | Stabilised, with preview, less data (44 megabits) | 29.5, 26.4 | 10, 46 |
  | Stabilised, no preview | 30.3, 30.3 | 3, 2 |
  | Not stabilised, with preview | 30.3 (and a 1.3 s clip, 30.3) | 0 (0) |
  | Not stabilised, no preview | 30.3, 30.3 | 0, 0 |

  1080p, stabilised with preview: 30.3 twice, 0 lost. All six earlier 4K clips, stabilised with preview, also dropped pictures. Without the preview, stabilised 4K still lost a few pictures. So 4K now records without stabilisation. That exact setup had one full clip behind it, on one phone that was already warm (33 C). The cost may be shakier walking footage: the "Shake test" records 4K without it, 4K with it but no preview, and 1080p with it, to compare by eye. Heat over a real session is for the one-hour trial to show.
- **First shake test, same day, started warm at 37 C and stopped by heat after two of three clips:** 4K without stabilisation, with preview, was smooth again (30.3 frames a second, 0 lost). 4K stabilised without preview was not (23.4 after the first second, 60 lost in 6.7 s) and reached "serious" heat during the clip. So hiding the preview does not reliably fix stabilised 4K, at least on a hot phone. The user watched clip 1 and called the shake okay, so 4K without stabilisation is the setup to test further. The room was hot and the phone had been in use all day, so this says little about heat in a normal session.
- **Second shake test, 26 December 2026, complete,** one 10-second clip each, 33 C: 4K without stabilisation 30.0 frames a second after the first second, 3 lost, longest gap 0.1 s. 4K stabilised without preview 26.5, 50 lost, longest gap 0.7 s, and heat rose to "warm". 1080p stabilised 29.9, 1 lost. So 4K stays without stabilisation. How shaky the three look is for the user to say. In the copy the user sent of the first clip (shrunk to 720p) the picture froze and broke into blocks about 7 seconds in. The user looked at the original in the phone's gallery and it is clean there, so the recording is fine. The app's own check reads only when pictures come, not whether they are whole. The clips were filmed in different ways, so they say nothing yet about shake.
- **Heat rule while testing:** keep pausing at "serious" (user, 25 December 2026). Look at it again after the one-hour trial.
- **The phone can do it.** On the same Honor X9d, a 10-second 4K clip from Honor's own camera app, filmed in a dim room, had 29.4 frames a second and 2 uneven pictures, one of them at the very start. (Timing measured on a copy shrunk to 720p when it was sent; the user confirmed it was filmed in 4K.) So smooth 4K at 30 is the standard to match on this phone, and dropping to 1080p is a last resort.
- **Size is far above plan:** 4K takes about 475 MB a minute, against 60 planned (1080p at full quality about 185; the old limited 1080p was 82). The one-hour trial needs about 1.4 GB. The clips were short, so measure again on the hour before changing the storage estimates.
- **Rotation works on Android:** upright and both sideways directions were detected with rotation lock on, and the direction changed between two clips. The user confirmed on 25 December 2026 that the clips look right in the gallery. First evidence for checks 45 to 47.

**Movement tracker trial**

Asked for by the user on 25 December 2026, for yoga and pilates: keep each transition into a pose, not only the held pose, and leave no long video behind. An experiment inside the trial app, not part of the approved plan. If it works, it starts at 01-shape before it becomes a feature. Not tried on a phone yet.

- **How:** the camera keeps recording. Five times a second a small copy of the picture on the screen goes to a body tracker on the phone. When the person leaves a held pose and settles again, the piece around it is copied out without encoding, from 1 second before to 2 seconds after, and the rest is deleted. With no movement, the recording is renewed every 30 seconds while the person holds still.
- **Where:** `mobile/src/recording/movement.ts` (the rules), `mobile/src/trial/tracker-*.ts*`, and `BodyFinder.kt` and `ClipCutter.kt` in `video-tools`.
- **Known limits:** a clip may start up to a second early. Nothing is recorded for a moment between recordings, and the report shows how long. One person at a time. Android only.
- **The report shows** how often the body was seen, how long each look took, movements, lost pictures, heat, and speeds while holding, to set the rules from.
- **Reviewed the same day,** before any phone test: 3 high, 7 medium and 3 low findings, all fixed, with tests where logic changed. The main ones: the picture given to the tracker was probably squashed; very slow transitions were dropped; and hiding for 2 to 3 seconds, as in a fold, lost the clip. The fixes were checked again by the same reviewer.
- **A hold must last about 3 seconds** to count as settled. Shorter would mistake a slow move for a hold. Flowing without holds is saved in pieces of 20 seconds.
- **New dependency:** `com.google.mlkit:pose-detection` (Google ML Kit, beta), for finding joints. It runs on the phone and sends no pictures, but Google says ML Kit [collects device, app and performance information](https://developers.google.com/ml-kit/android-data-disclosure). Before it becomes a feature, `security-reviewer` decides whether to accept that or use a tracker without it.

**Known gaps**

- iPhone: `video-tools` has no iPhone half yet. It will be written when the Mac is available to build it.
- Android 10 and older: saving to the gallery may fail, because the trial does not ask for the storage permission.
- The trial file is signed with a public test key and can never go to a store.

## Piece 2: base

Status: built on 25 December 2026, while the phone tests for piece 1 were still running, because the user asked to go on. It depends on none of those results. Not looked at on a phone yet.

**What it is.** The colors, DM Sans and icons from the design; the phone database; the last setup choices; checks on GitHub; an ignore file for secrets. The trial app now uses these colors and this font.

**Where**

- `mobile/src/constants/theme.ts`, `mobile/src/components/`: colors, font, sizes and text styles.
- `mobile/src/data/`: the database and how it is updated. Its tests run on a real SQLite database.
- `mobile/src/recording/setup.ts`: the choices and defaults of Record setup.
- `mobile/plugins/keep-off-other-phones.js`: leaves the app out of Android's phone-to-phone copying, not only out of backups. For `security-reviewer` to check.
- `.gitignore` at the top, and `.github/workflows/check.yml`.

**Decisions**

- The database has sessions, clips, runs and setup. `balance` and `clip_measurements` come with pieces 7 and 9, which first use them.
- If the database cannot be opened, nothing is deleted. The person sees "Something stopped working", the error's own message and "Try again". The same screen covers any screen that fails. These words are not in the design, so `ux-designer` should check them.
- Removed: the template's leftover components, pictures and web styles, and `expo-device`, `expo-glass-effect` and `expo-web-browser`, which nothing used. Google sign-in may bring `expo-web-browser` back in piece 7.

**Review, 25 December 2026**

`code-reviewer` found nothing that stops the app from opening: 2 medium and 5 low findings. All are fixed, except the digits above. The important one: a later database update that remakes the sessions table would have deleted every clip row. Updates now run with links between tables off and check them afterwards, with a test. The fixes were checked again by the same reviewer.

For piece 3: round lengths before saving, because the tables refuse fractions. For piece 7: `expo-secure-store` may set its own copying rules, so check that ours are still used.

**New dependencies**

| Package | Why |
|---|---|
| `expo-sqlite` | The phone database |
| `@expo-google-fonts/dm-sans` | The design's font files, free license |
| `lucide-react-native`, `react-native-svg` | The design's icons. First used in piece 3 |
| `@types/node`, for development only | Tests use Node's own SQLite |

**Known gaps**

- **Countdown digits:** DM Sans has no digits of equal width, which the design asks for. Piece 3 draws each digit in a box of fixed width.
- The app icon is still Expo's. The design has none, so `ux-designer` should make one before stage 06.
- iPhone: leaving files out of iCloud backup (`keepOutOfBackup`) waits for the Mac, like the rest of the iPhone half of `video-tools`.

## Two test apps

Asked for by the user on 25 December 2026. Both come from this code, and both install side by side.

| App | ID | Opens | For |
|---|---|---|---|
| Clipterval trial | `com.clipterval.trial` | `mobile/src/trial-app/` | Measuring recording and trying the movement tracker |
| Clipterval | `com.clipterval.preview`, temporary, approved by the user | `mobile/src/app/` | The app itself |

`mobile/app.config.js` chooses between them from `APP_VARIANT` (`trial` or `full`). GitHub builds both on each push. They share the recording code, so a trial result holds for the full app. Only the trial contains Google ML Kit.

**The trial app of 25 December did not open.** The virtual phone showed why: the build step R8, which leaves out code that seems unused, took a part of Android's WorkManager database (`WorkDatabase`), and the app closed on opening. Test builds no longer use R8, and GitHub now opens each app on a virtual phone after building. **Before a store build**, R8 must go back on with the rule noted in `.github/workflows/android-test-builds.yml`, and be tested the same way. ([A like report](https://github.com/firebase/firebase-android-sdk/issues/7367))

**Order changed:** the user agreed on 25 December 2026 to build reels (pieces 8 and 9) before the server, sign-in and minutes (pieces 6 and 7).

**Quick updates,** set up on 26 December 2026 at the user's request. The user has a free Expo account, `jisean14`, with the project `clipterval`. The full app (not the trial) looks for a new version each time it opens and shows it the next time. "Get the latest version" on the Account screen gets it at once. That card is for testing only and goes before a store release.

To send one, from `mobile/`: `EXPO_TOKEN=proxy-injected npx eas-cli update --channel preview --platform android --environment preview --non-interactive --message "What changed"`. Screens, wording and other TypeScript can go this way. Anything native needs a new build: the fingerprint keeps an update from reaching an app that does not match it. An update skips the phone check, so run that before larger changes. The access token is a network secret for `api.expo.dev`, never in the repository.

For the security review: `expo-updates` contacts Expo each time the app opens. This belongs in the privacy forms if it stays for the store version.

## Pieces 3 to 5: setup, recording, clips and sessions

Status: built on 25 December 2026. Not run on a phone yet. The screens were looked at in a browser with a pretend camera, upright, sideways, light and dark.

**What works.** Record setup with settings, quality, sound, grid and light; a whole recording session, with the touch lock; saving each clip as it ends; the clips player; Sessions, All sessions, a session, editing, moving, rotating, deleting, saving to the gallery, and adding videos from the phone. After a crash, clips that were finished are found again on the next opening.

**What only looks finished.** Sign in, Account, Minutes, buying and ads open, but their buttons say "Not connected in this test version". Recording has no limit. The user chose this on 25 December 2026.

**Where**

- `mobile/src/camera/`: setup and recording, on one camera.
- `mobile/src/recording/`: the timing and clip rules, shared with the trial.
- `mobile/src/library/`: sessions, clips and the player.
- `mobile/src/data/`: the database, files, and what can be done with clips.
- `video-tools`: `makePicture` makes the still picture of a clip. `cutClip` can now also turn a clip without encoding it again.

**Decisions**

- The app stays upright, and only words and buttons turn. That is what lets it follow the phone with rotation lock on.
- Rotating a clip changes a note in the database. The video itself is untouched, and a saved copy gets the turn without losing quality.
- Sideways, the row of clip marks is hidden, because the buttons need the room.
- While dark between clips, Stop is gray like Pause. Its own dark color would vanish.
- "The camera is stuck on a clip. Close the app fully and open it again." is not in the design, so `ux-designer` should check it.

**New dependencies**

| Package | Why |
|---|---|
| `expo-video` | Plays clips |
| `expo-battery` | Low battery message before starting |
| `expo-localization` | 12- or 24-hour times, as on the phone |
| `expo-image-picker` | Add videos from the phone, without asking to see them all |
| `expo-crypto` | Names for sessions and clips |

**Review, 25 December 2026**

`code-reviewer` found 3 high, 8 medium and 4 low findings. `security-reviewer` found that the copying rule from piece 2 passes for Android backup and Android-to-Android copying, from reading only, with 1 medium and 4 low findings. All are fixed except the two gaps below. The fixes were checked again by the same reviewer.

| Found | Now |
|---|---|
| A good clip that could not be listed was deleted on the next opening | Only a video that does not play is deleted. Others are listed, with tests |
| Held sideways, everything on the camera screen was upside down | Turned the other way. Check both ways on the phone |
| A session could be silent without saying so | It says so, and starting asks for the microphone once more |
| Allowing the microphone during a paused session could break later clips | Quality and sound are fixed from start to end |
| Leaving and coming back forgot that the camera was stuck | It is remembered until the app closes |
| "End this session?" could show on a dark screen | The screen brightens and stays bright |
| Saving always failed on Android 10 | It asks for permission there |
| "4K, 60 frames" could be offered where only 1080p reaches 60 | Each size is tried with its speed |
| Added videos left a hidden copy behind, even after deleting | The copy is moved, and leftovers are cleared on opening |

"Sound is on. Tap start when you are ready." is not in the design, so `ux-designer` should check it.

**Known gaps**

- Tablets have not been looked at.
- A clip whose file could not be deleted, for example because the app closed at that moment, comes back in the list on the next opening. The other choice was to risk losing good clips.
- Android 16 can move apps to an iPhone. Whether our rule covers that is not confirmed. It needs the iPhone app's ID, so finish it when that is chosen.

**Camera screen, changed on 26 December 2026 at the user's request.** Tested on the Honor, the picture looked darkened and smaller than in the phone's own camera. Two causes:

- The preview was 3:4 while clips are 9:16, so it did not show exactly what is recorded. The camera library fixes that shape and has no setting for it, so `mobile/patches/` changes one place in it. `npm install` applies the patch. When the library is updated, check that the patch still applies.
- The dark gradient, round corners, record-color border and large controls covered the picture.

Now the whole 9:16 picture is as wide as the screen, and the controls lie straight on it, small and without a box. Sound, grid, light and settings moved to the row above the picture. The camera screen is black in light mode too. This replaces the rounded frame, the frame's border and the place of the small buttons in the design, for `ux-designer` to take over. Not yet known: whether the larger preview keeps 4K smooth on the Honor.

**Zoom,** added on 26 December 2026 at the user's request: a pinch, no fixed buttons. It goes as far as the phone's camera says it can. The number between the two texts above the ruler shows the zoom, and a tap on it goes back to 1x. It also works while recording, not while locked. Android puts the zoom back to 1x when the camera rests between clips, so the app sets it again. The Honor X9d lists only its main camera (1x to 8x) and its front camera for other apps, so there is no 0.6x on it. "Show cameras" under Test version lists them, and from the next full build also asks for cameras the phone leaves out of its list. Phones that let other apps use the wide lens through the main camera go below 1x with the same pinch.

## Pieces 8 and 9: reels

Status: built on 25 December 2026. Not run on a real phone yet. The screens were tried in a browser with sample videos, light and dark.

**What works.** Compile from ticked clips. Suggested edit from one or more sessions. The editor: trim, order, rotate, remove, add and undo, since 27 December 2026 on [a timeline](#timeline-editor). Making the reel with progress and Cancel, then playing, saving, sharing or going back to edit it.

**Where**

- `mobile/src/reel/`: `reel.ts` holds the rules of a reel, `choose.ts` picks the moments, `reel-player.ts` plays the preview, `export.ts` makes the file. The rest are screens.
- `video-tools`: `ReelJoiner.kt` joins whole clips, `ReelMaker.kt` encodes the rest, `ClipMeasurer.kt` measures. Their tests run on a virtual phone in GitHub.

**Decisions**

- **Quality:** whole clips of the same kind, even all turned the same way, are copied into the reel without encoding, so nothing is lost. A trimmed reel, or one of mixed clips, is encoded once: at the size of its largest clip, with at least 1.25 times the picture and sound data of its richest. If the phone cannot do that, it fails instead of quietly making a poorer reel. A clip of the other shape is shown whole with black around it, so it does get smaller. A 4:3 video larger than 4K is the other exception, because phones cannot write a frame that large.
- **Playing the reel:** two players take turns, so there is no gap between clips. A phone that cannot hold two videos open uses one, with short gaps.
- **Where it was filmed** is left out of every reel.
- **The reel file** is removed when its screen closes. After sharing it stays until the next reel or opening, because the other app may still be reading it. Android does not say whether sharing was called off, so only saving ends the question on leaving.
- **Added videos** now get the date they were filmed, when the file says it.

**When a moment is too dark, blurry or shaky.** The limits come from five real clips, and copies of them made worse on purpose. They are lenient.

| Measure | Clear, steady clips | Handheld, walking | Made worse | Limit |
|---|---|---|---|---|
| Light | 0.41 to 0.50 | 0.42 to 0.51 | 0.10 to 0.12, at a quarter of the light | 0.10 |
| Sharpness | 0.36 to 0.49 | 0.22 to 0.27 | 0.25, blurred | 0.258 |
| Shake | 0 to 0.01 | 0.05 to 0.07 | 0.09 to 0.11 | 0.055 |

They should be checked again with real yoga clips.

**Clips left out of a suggested edit,** added on 26 December 2026 at the user's request. "See 2 clips left out" lists each clip with its reason, and "Add" puts it back at its place in time. The message now also says when clips did not fit the length. New words for `ux-designer` to check: "We chose 10 of 12 clips.", "3 did not fit the length.", "Left out", "Add any clip you want to keep. It makes your reel a little longer.", and the reasons "Too dark", "Too blurry", "Too shaky", "Could not be read" and "Did not fit the length".

**New dependencies**

| Package | Why |
|---|---|
| `expo-sharing` | The Share button |
| `androidx.media3` transformer and effect | Makes the reel. Same version as the one inside `expo-video` |

**Known gaps**

- iPhone: the same functions still have to be written there.
- Looking through many 4K clips can take minutes the first time. It is remembered after that.
- The edit is lost if the phone closes the app while it is open. The design says reels are not kept.
- Not in the design, for `ux-designer` to check: "Discard this reel? It is not saved or shared yet.", "Add more clips for a longer edit.", "Back to the edit".
- HDR videos added from the phone lose their HDR when a reel is encoded. The app's own clips have none. The user accepted this for the first version on 26 December 2026.
- Whole clips over 4 GB together, about 8 minutes of 4K, are encoded instead of copied.

**Review, 25 December 2026**

`code-reviewer` found 3 high, 7 medium and 11 low findings in the reels and in the earlier fixes. All are fixed except HDR, which the user accepted, above.

| Found | Now |
|---|---|
| Sound in an edited reel was cut to 128 kbps, and a first clip in mono made the whole reel mono | Sound follows the richest clip, with tests |
| Clips that are not 16:9 were made smaller | The frame is large enough for them at full size |
| The place in videos from an iPhone could stay in the reel | Only the date is kept, with a test. `security-reviewer` should look again |
| Preview could jump to a wrong clip | Old times from a player are ignored after a jump |
| Calling off "Share" counted as keeping the reel | It still asks before leaving |
| Clips that could not be read were called too dark, blurry or shaky | They are counted by themselves |
| Clips that could not be copied never became a reel | They are encoded instead |
| A good clip could be deleted after one failed reading on opening | It gets another try for a day |
| An old video added to a session moved the session down the list | A session has the date of its first recorded clip |

**Found by the virtual phone, 25 December 2026**

- The app sent "light off" to the camera before it ran, and filled the setup screen with a technical error. The light is now left alone until it is used, and a camera problem is told in one plain sentence.
- Some added videos start their sound a moment before 0. Joining them made an empty reel. Fixed.

## Timeline editor

Asked for and approved by the user on 27 December 2026, after a concept picture. It replaces the editor, the trimmer, the strip and the separate preview of pieces 8 and 9. The design is in [Make a reel](../../02-design/output/mvp-design.md#5-make-a-reel).

Status: built. Used in a browser with sample videos, in light, dark and at the largest text. Passed on a virtual phone on 27 December 2026: the whole walk-through, 39 of 39 pinches, and the largest text. Sent to the user the same day as a quick update. **Not yet tried on a real phone.**

**Where,** in `mobile/src/reel/`

- `timeline.tsx`: the clips, the ruler and the line. `use-follow.ts` keeps the timeline and the picture at the same point. `piece.tsx` draws a clip and its handles, and `mover.tsx` picks a clip up.
- `film.ts` reads the pictures for the film strips from the video, only for what is on the screen, one group at a time. They are kept in memory, not on the phone.
- `reel-player.ts` now also plays one piece alone, and takes changed pieces without starting again.

**Decisions**

- **While a finger slides,** the picture may be up to half a second off, because an exact one takes too long in 4K. At rest it is exact.
- **Pictures for the strips** come from `expo-video`, so there is no new native code. This can be a quick update.
- **After a split** the second part is chosen.

**Review, 27 December 2026,** before any phone test. `code-reviewer` found 3 high, 6 medium and 8 low findings. All are fixed, with tests where logic changed, except one: after a cut near the end of the reel, the timeline can jump a little instead of gliding. The main ones: on Android the timeline could stop following the video after a slide that the phone broke off; each film strip opened a player that read up to 140 MB; and dragging an end that could go no further left the wrong picture. The fixes were checked again by the same reviewer. For iPhone, still to try: a film strip may keep its still picture when the phone is busy.

**Found on the virtual phone, 27 December 2026,** and fixed: the picture could push the tools off the screen, a word in the title broke at the largest text, and a screen reader met two buttons without a name. Also, outside the editor: the panel with the session settings sometimes stayed below the screen (4 of 72 openings). It now uses the phone's own animations, and came 450 of 450 times. How to run these checks: the `verify-clipterval` skill.

**To watch on a real phone**

- How fast the film strips fill with 4K clips while a video plays. Until then the clip's still is shown.
- Whether the picture keeps up with a fast slide.
- That dragging a handle, sliding, and holding a clip never take each other's place.

**Dark green, 27 December 2026.** In dark mode the main buttons, the Suggested edit card and the chosen pill are now dark green, as in light mode. The user chose this from two pictures and has it since that day as a quick update. The film check of the clips screen did not run for it, for the same GitHub reason.

## Independent test, 25 December 2026

`qa-engineer` tried the app and found one high, three medium and six low problems. The findings, and a checklist for the Honor X9d, are in [mvp-verify.md](../../05-verify/output/mvp-verify.md).

| Finding | Now |
|---|---|
| 1. Clips could go missing without a word | The session says which clip was not recorded and counts the missed ones. If the camera stops answering, it says what to do. Session clips says it too, until closed |
| 2. The light goes off at the start | It stays on for every clip, as the user decided on 26 December 2026. When the camera rests between clips, the light rests too, and both come back 3 seconds before the next clip. It goes off when the session ends |
| 3. Good clips could be called blurry | A clip must also be clearly less sharp than the sharpest of its session, so a plain room is no longer "blurry". The other side: if every clip is equally blurry, nothing says so |
| 4. A failed save could leave a hidden half copy | Free space is checked before each copy |
| 5. Emptied sessions vanished later | They stay until deleted, and so does any session with a name |
| 6. A typed name was lost on Back | It is kept |
| 7. Clips in the same minute sounded the same | Screen readers hear the seconds |
| 8. Pause and Stop were hard to read in the dark | They are brighter |
| 9. Long dates were cut on covers at the largest text | The title on covers grows less |
| 10. "Move clips here" gave no hint | It explains the steps first |

New words for `ux-designer` to check: "Clip 3 was not recorded.", "2 missed", "The camera stopped answering. Stop, then close Clipterval fully and open it again.", "The camera could not record, so no clips were saved. Close other apps that use it, then try again.", "11 clips could not be recorded. Another app may have used the camera.", and "Choose the clips to move".

`code-reviewer` then found 4 medium and 4 low problems in these fixes, all fixed since: most clips being blurry hid that they were, the "stopped answering" message stayed after the camera recovered, the count of missed clips was lost when the app closed, and a long wait ended by a call was not counted. The last fixes were not reviewed again.

**Colors of an edited reel are not proven on a real phone.** On the virtual phone they shift a little: a green of 48,186,102 became 60,210,102. That is exactly what happens when HD color (BT.709) is read as the older standard (BT.601). Android does that reading, not the app, and the virtual phone's graphics are the likely cause. To check on the Honor: make a reel with one clip trimmed, save the reel and that clip, and compare the two files. Reels of whole clips are copied, so their colors cannot change.

## Fit and colors of the camera screen, 26 December 2026

Asked by the user after trying it on the Honor X9d. Both came as quick updates.

- **Fit.** Each row of controls lies wholly on the picture or wholly beside it. `camera/layout.ts` decides which, and its tests try five screen sizes. The picture never gets smaller for it.
- **Beige.** Around the picture it is the app's beige in light mode and black in dark mode. The user approved a concept image first. The screen between clips stays pure black in both, to save battery.
- **Light or dark.** The Account screen has Automatic (follows the phone), Light and Dark. The user asked for it there, not among the clip settings. New words for `ux-designer`: "Light or dark", "Automatic", "Follows your phone.".
- **Sideways.** The bar that opens the session settings then lies below the ruler, and is pulled up as the phone is held. It stands off from the phone's edge with a 48 dp high area to pull, because the user found it hard to pull at the edge, and too high looked wrong.
- **Known gap.** If the choice differs from the phone's own mode, Android's back and home buttons keep the phone's color until the next full build adds a small native part.

## Piece 6: server, 26 December 2026

Written and tested without any account. Nothing is online. Code: [`supabase/`](../../../supabase/README.md).

**Built.** Tables, minutes rules, daily job, sign-in settings, the requests `/settings`, `/guest-start`, `/me`, `/usage`, `/merge-guest`, `DELETE /me` and `/send-code`, and the web page for deleting an account. The database rules for packs, refunds and ads are there too, because they share the same balance. Their requests come in pieces 10 and 11.

**Tested** on a real Postgres 16 and with Deno 2.1.4, the version Supabase runs, 57 tests, repeated by GitHub on every change:

- All nine examples from the architecture, and 300 random histories compared with the same rules written a second way.
- Repeats and races: one run sent ten times at once, one pack claimed twice, one guest claimed by two accounts.
- Every signed-in request refuses no token, a false one, an expired one, one from another project and the older kind of public key. A deleted person stays out.
- The public key and an ordinary signed-in person can use none of our tables and functions, nor ones added later.
- After "Delete account" the whole database is searched for the person's ID and email address, and those of the guests that joined.
- 23 rules were broken on purpose, one at a time. The tests noticed every one.

**Choices the plan did not make**

- All requests are one Supabase function, `api`.
- `usage` also keeps how much of a run came from free and from extra minutes, so a run that both the guest and the account sent can be given back.
- A refund that arrives before its purchase marks the pack as used, so it is never added.
- The web page allows 3 codes and 5 tries an hour for one visitor and one email address together, 20 for one visitor, and 60 for one email address. Who asked is kept only scrambled, for 2 days.
- One person may send 300 sessions a day. The phone sends the rest the next day.
- Two answers beside the architecture's list: `guest_token_expired` (409) from `/merge-guest` means "renew the guest's token and try again". `not_a_guest` also covers a guest that no longer exists. Neither says anything about the account's own sign-in.
- Ads watched above the month's limit under several guests bring no minutes when those guests join.

**Not proven yet.** These need the Supabase account:

- `config.toml` was written without Supabase's tool, so its first push may need corrections.
- Whether our database user may add the step that removes Google's name and photo, and may delete guests. If not, the server does both itself.
- That the function deploys with its package list in `supabase/deno.json`.
- Which visitor's address arrives in `x-forwarded-for`. Send a false one and look. If a caller can choose it, the limits for one visitor do not hold.
- That a password cannot be set, and that the daily job runs.
- The real project runs Postgres 17, the tests here 16.

**By hand on both projects:** email limit 30 an hour, "IP address forwarding" on, sign-in log off, Supabase's own clean-up of guests off, and a warning when the database fills up.

**For the next pieces**

- Piece 7: forget a guest only after a clear `not_a_guest`, never after `server_error` or `guest_token_expired`. Send `/guest-start` before `/usage`.
- Piece 10: a session sent before the server knew about a renewal is charged. Give it back from `from_free` and `from_extra` when the period is stored. The daily job deletes unused guests, so their RevenueCat customers must go too.

**Left for later:** Apple's "revoke access" on deletion (needs the Apple membership), deleting the RevenueCat customers (piece 10), and the privacy policy and terms (need the support address and each company's terms). The deletion page's sentence about what is kept must match the privacy policy.

**Privacy policy, terms and support page: drafted 27 December 2026, not online and not linked in the app.** They are in `supabase/web/`, written from the architecture's tables and the code, purchases and ads included. Before they go online:

- The user fills in the highlighted gaps: support email, name, address, server region and date.
- The user chose the minimum age on 27 December 2026: 18, or younger with a parent's permission.
- Someone who knows the law where the user lives reads them.
- Check again how long copies last. Search results on 27 December 2026 said [7 days of backups and logs](https://supabase.com/docs/guides/platform/backups) on Supabase's Pro plan and [30 days of emails](https://resend.com/docs) at Resend. Their own pages could not be opened from here.
- Pieces 10 and 11 must do what the pages say: RevenueCat starts only at Get minutes, ads only after the tap, and "Ad privacy choices" exists.

**Reviews, 26 December 2026.** `code-reviewer` found 10 points and `security-reviewer` 13, some of them the same. The code is fixed for all of them, except what stands above under "Not proven yet" and "By hand". The reviewers have not looked at the fixes.

New words for `ux-designer`: the code email, the warning email and the web page.

## Piece 7: sign-in and minutes in the app, 26 December 2026

Built and tested without any account. The test apps have no server address, so for now they say "No limit" and count nothing.

**Built.** Email code, Google, "Continue without an account", sign out, delete account, minutes on the camera, "Get more minutes" at zero, balance on Account and Get minutes. Code: `mobile/src/account/` and `mobile/src/data/minutes.ts`.

**To connect it:** set `EXPO_PUBLIC_SUPABASE_URL` and `EXPO_PUBLIC_SUPABASE_KEY` (the public key) for the build. `clipterval://sign-in` must be allowed as a return address in Supabase.

**Tested**

- Rules, repeats, lost answers, offline, a slow clock, a busy server, failing secure storage, reinstall and deletion against a small stand-in server, also with every message's answer lost once.
- The real screens in a browser against the real sign-in server (Supabase's own program), our own database and our own requests: email code, wrong code, Google's round with a stand-in for Google, zero minutes, server down, deletion.

**New packages**

| Package | Why |
|---|---|
| `@supabase/auth-js` | Only the sign-in part of Supabase's library |
| `expo-secure-store` | Keeps the sign-in in the phone's secure storage |
| `expo-web-browser` | Opens Google's page. The architecture asked for no extra package, but React Native alone cannot close that page or tell that it was closed |
| `expo-navigation-bar` | Android's navigation buttons follow light and dark, also when chosen in the app |

**Changes from the plan**

- Apple sign-in is left out until the Apple membership exists: it would stop free installs on an iPhone. It must be added before the App Store.
- The phone gives the sign-in library real random numbers (`crypto.ts`). Without them the library silently uses weak ones.

**Known gaps**

- Minutes used as a guest that the server never knew are sent as one session when signing in. They come off the account's free minutes first, then bought ones.
- "10" and "5" free minutes in the words on Sign in are fixed. If the server's settings change, change them too.
- Secure storage, Google's page and the return to the app have not run on a phone.
- Purchases, packs, ads, support, privacy policy and terms still say "Not connected".

New words for `ux-designer` and the user to approve: Sign in, "Get more minutes", the notices about minutes, and the deletion questions.

**Review, 26 December 2026.** `code-reviewer` found 11 points, 5 of them serious: a busy sign-in server or a slow phone clock could sign people out or lose a guest's bought minutes, a deletion could be called done when it was not, and an answer that stopped halfway or one failed read of secure storage blocked the account until a restart. All 11 are fixed, each with a test or, for the Google page, a check of the answer. When the answer to a deletion is lost, the app now says that the sign-in ended instead of claiming that the account is gone. The reviewer has not looked at the fixes.

## Flipping through sessions, 26 December 2026

Chosen by the user from an interactive concept. It replaces two things in the design: the cover cards on Sessions, and the plain list behind "All".

- **Deck.** The front card follows the finger, tilts and leaves at the left while the next one grows into its place. It goes round without an end, both ways. With two to four sessions the pile repeats them, so it always looks full.
- **Grid.** Swiping up on the cards, or "All", spreads the pile out into a grid of every session, each with its pencil. Pulling down, the arrow or Android's Back closes it. The separate screen `/sessions/all` is gone; moving clips still uses the plain list.
- **Scrolling.** A swipe up on the cards opens the grid, so the page itself scrolls from anywhere below them.
- **Reduced motion.** With the phone's setting for it, the cards change at once. A screen reader gets "Next session" and "Previous session" on the front card.
- **Fixed with it.** Bars that float at the bottom of a screen, such as Week, Month and All, lay partly under Android's buttons. They now stay above them on every screen.

Where the cards lie is worked out in `src/library/pile-places.ts`, with tests. Not yet tried on a phone: how smooth it is there.

**Recent clips, asked for by the user the same day.**

- **Pinch.** Four sizes: one clip across, the usual mosaic, four across and six across. The clip under the fingers keeps its place, and the size is remembered. Lengths show on the two larger sizes. One pinch goes through all four sizes, as in iPhone Photos in a recording the user sent. The sizes blend into each other with the same clip in the same place, and letting go glides to the nearest. The user's recording of the version before showed two faults on the Honor X9d: Android's list leapt when the second finger came down, so it now lets go of the touch at that moment, and every tile loaded its picture anew, so all sizes now share one small picture from memory and a size shows only once its pictures are there. The first version of this closed the app at the first pinch on the user's phone: React Compiler had moved a small function out of the code that draws while the fingers move, where the phone may not call it. It had only been tried in a browser, which cannot show that. A test (`src/worklets.test.ts`) now finds this fault anywhere in the app, and `android-pinch-check.yml` pinches on a virtual phone with each change in `src/library/`. How smooth it is on a real phone is not proven yet.
- **Dates.** Clips stand under Today, Yesterday or their date, and under their month at the smallest size. While scrolling, the date also floats at the top.
- **Length instead of time.** Every clip tile, also in Session clips and when adding clips to a reel, now shows the clip's length. A screen reader still says the time, to tell clips apart. Sessions and the clip preview show only the date.
- **Where the date comes from.** The app's own recordings know theirs. For a video added from the phone it is the date inside the file, then the day in the file's name, then the moment it was added. Videos added before this keep the date they had.

Where the lines of clips lie is worked out in `src/library/clip-lines.ts`, with tests.

**Review, 26 December 2026.** `code-reviewer` looked at the deck, the grid and the pinch after they had already gone to the user as quick updates, which was too late: it belongs before. It found 1 high, 6 medium and 7 low points. Fixed: Back did nothing on a session opened from the grid, a very quick pinch could snap back, dates were written out for every clip at each pinch, a screen reader lost the deck after one round with 2 to 4 sessions, a tap during the change could reach another clip than the one that shows, "Today" stayed after midnight, changing Week, Month or All leapt to the top, the floating date vanished with reduced motion, and bars stayed under the grid. The two checks above were made stricter. The reviewer then checked the fixes, called them safe for Android, and found two leftovers, fixed as well: the floating date still did not show with reduced motion, and on iPhone two fingers that rest on the clips without pinching would have left them stuck.

Still open: how much memory the smallest size takes with thousands of clips, to be measured on the Honor X9d. The user does not want another way than pinching to change the size.

**Blink and leap after a pinch, 26 December 2026.** The user's recording showed an empty frame at the end of some pinches, the list leaping back to the top after pinching out from the smallest size, and half the screen empty while the next size was not ready. The checks before that update had missed it: they compared still pictures from before and after a pinch, with three clips.

- **Causes.** The list was scrolled before it had its new length, and its wait for pictures passed at once, because rows of all sizes had the same keys. The drawn sizes also went in the same moment as the list came back, and the phone can draw those two changes a frame apart.
- **Fix.** The list takes over once it is scrolled and has its own pictures, and shows before the other size goes. Shrinking clips wait a little for a size that is not ready. `code-reviewer` found no crash, but asked for changes to the fix and to the check. Those are made.
- **Check.** `.github/scripts/pinch-film.py` films a virtual phone and judges every frame. On the user's recording it finds the leap, the three blinks and the empty half screen.
- **What the check found later.** Reanimated hands finished animations back to React and could drop them too early on a busy phone (`FORCE_REACT_RENDER_FOR_SETTLED_ANIMATIONS`, now off in `mobile/package.json`; changing it needs a new full build, and the update fingerprint does not notice it). The old size faded before the new one was drawn. The list drew far more rows than show. Waiting limits ran out while the phone was frozen.
- **How it works now.** Each size has its own background and comes in over the one before, which stays and makes way only once it is covered. The next sizes are drawn ahead, too faint to see.
- **Results of the check.** 37 of 39 pinches failed at first. All 39 were smooth on 26 December (run 51984466520), though in two of them the slow virtual phone saw too little of the fingers to change the size. The check itself waits for the end of each pinch since then, so a second pinch right after the first is not covered: it can be ignored for a moment.
- **Second review.** `code-reviewer` found nothing that must be fixed. Fixed: the heading staying covered, a long wait with no pictures at all, and an old pinch counting for the next. Left: pinching hard beyond the smallest size may show old rows at the edges, and no test in the repository runs the whole pinch.
- **In the full build of 26 December** (run 51984466586, fingerprint `7529a606f4f22f80348aba3d4eba1feb2c279690`), with the new icon, the green buttons, light as the default and the large-text fixes. The walk through the whole app passed on a virtual phone. Not yet tried on the user's phone.

## Moving ruler, 27 December 2026

The user wanted finer settings and chose this from four working concepts. The design is in [Slider](../../02-design/output/mvp-design.md#slider) and [Timing](../../02-design/output/mvp-design.md#timing).

- `mobile/src/camera/ruler.tsx`: the ruler follows the finger without waiting for the rest of the app. The app hears of at most one new choice for each picture on the screen, always the newest.
- `mobile/src/recording/setup.ts`: all choices, and the ones with a dot.
- `rememberSetup` in `mobile/src/data/setup.ts` saves one choice at a time and leaves out old ones, as a flick makes many.
- The ruler on the camera's picture is the same one, so that both always show the same value. It has no labels.
- An older version of the app that finds a value it does not know, such as 17 seconds, goes back to the defaults.

- After a flick the app gets the value where the ruler will come to rest at once, not the ones it passes. So a session that starts meanwhile records what the person sees.
- A screen reader goes from dot to dot. Single ticks would take 25 swipes from 1 hour to "Until I stop".

**Review, 27 December 2026.** `code-reviewer` found 9 points, 3 of them serious: a busy phone could stop a flick, two rulers moving at once could undo each other, and the ruler could rest beside the value the app had. All 9 are fixed, the serious ones with tests. The reviewer looked again and agreed, and found one rare case more, also fixed.

**Found on the virtual phone:** Android forgets how far the finger went before it counts as a drag. On a slow phone that was half the drag. The ruler now adds it. A quick flick lost its last part in the same way. The small labels were cut off at the largest text. In 2 of 432 openings the first tap after the app started did nothing, so all ticks are now one shape instead of 57 views with a shadow each. That was not the cause: it came back. About 600 cold starts, half with the old settings, showed one miss and where it went: to the phone's own status bar. As the app opens, its top buttons stand too high for a moment and then move down, and the check had tapped the first place. The check now waits until the button rests. The buttons moving as the app opens is older than the ruler, and still has to be fixed.

The reviewer read those changes too, and found that a second finger made the ruler jump. It now takes one finger only. The virtual phone then showed that Android also takes a quick pinch for a tap by the last finger, so a tap now has to end where it began.

Status: built and tested on this computer, in a browser and on the virtual phone. Not tried on an iPhone.

## Darker edge around the words, 27 December 2026

On a bright picture the white words were hard to read, seen on the virtual phone and by the user on a stone floor. The user chose the stronger edge from a concept.

- `mobile/src/components/text-on-picture.tsx`: a text can have only one shadow, so two copies with a tight one lie behind the words. A screen reader does not see them. On the dimmed screen there are none, as they would draw for nothing.
- Android counts a shadow's size in the screen's own dots, not in the app's. `OUTLINE` in `mobile/src/constants/theme.ts` corrects that.
- The ruler's lines, the pull bar and the record button got a thinner, darker edge.

Status: works on the virtual phone, [run 52094523566](https://github.com/JiSean14/ClipLoop/actions/runs/52094523566), also with the largest text, sideways and while recording. Not looked at by the reviewer, as only the look changes. The check's picture called "Dimmed" is taken while a clip records, when the screen is bright, so the dimmed screen itself was not seen.

## Top buttons as the app opens, 27 December 2026

As the app opened, the top buttons stood under the phone's own bar for a moment, then jumped down. "Session settings" also moved sideways when the light button arrived. A quick first tap could miss, once in about 600 openings.

- `mobile/src/components/safe-area.tsx` takes the size of the phone's bars before the first drawing. The camera screen, a running session and the session settings use it.
- The light button's room is kept until the camera is known.
- The camera screen drew itself for a phone of 360 by 712 first and was measured after that. So the picture grew and the record button jumped up. `roomIn` in `layout.ts` now gives the real room before the first drawing.
- The settings check films ten openings on each of three phones, and follows the two yellow switches and the record button. Before all this the top buttons jumped in 15 of 15 openings.
- That film first caught the closed app as it slid away, and called it moving buttons. It now waits until the app is gone.

Status: with both changes nothing moved in 30 of 30 filmed openings, the settings came 450 of 450 times (run 52106824889), and the whole walk-through passed (run 52106824820), all on virtual phones. The user tried it on their phone the same day and approved it. No separate review, as it is a small fix.
