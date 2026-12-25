# Verify note: mvp

Tested by `qa-engineer` on 25 December 2026, app code of commit `0e17e1d`. Pieces 1 to 5, 8 and 9.

**Verdict: good enough to try on your own phone, not finished.** The main path works from start to saved reel. One serious fault should be fixed first: the app does not tell you when clips are missing. Checks that need a real phone or an iPhone are still open.

## How it was tested

| Short name | What it is |
|---|---|
| Tests | 165 automatic tests, types and lint. All pass |
| Browser | The real screens with a pretend camera and pretend video tools. Good for words, buttons and rules, not for video |
| Virtual phone | The real app on a virtual Android 14 phone, [run 51860784481](https://github.com/jisean14/cliploop/actions/runs/51860784481), whole walk-through passed. It has only 1080p, no real scene and no sound check |
| Your phone | Your Honor X9d results with the trial app, from the [build note](../../04-build/output/mvp-build.md). The full app has not run on it |

Video tools: 8 of 8 passed in run 51857429282.

## Not tested, first

- **iPhone:** nothing. The iPhone half is not written.
- **A real phone with the full app:** real calls, heat, 4K, an hour of recording, sound, the light, turning the phone, TalkBack, sharing, adding videos from the phone, and how long a 4K reel takes.
- **On the virtual phone:** refusing camera or photos, force-closing during a session, and the largest text on the reel screens. Permissions were given beforehand.
- **Security review** of the finished code (step 5) is a separate job, not done here.

## Findings

### High

**1. Clips can go missing without a word.** If the camera fails or is taken by another app, the session carries on and ends as if all went well.
- Steps (browser): start a default session, make the camera fail after clip 1, wait for the end.
- Happened: "0 of 12 saved. Next clip in 4:57" with no reason, or a finished session that shows 1 clip of 12 and no message. The marks below the picture also color a missed clip like a saved one.
- Worse, from reading the code: once a clip never closes, **every** later clip of that session fails too, for the same silent reason. The "camera is stuck" message comes only after the session.
- Should: say so during the session, and on Session clips, for example "11 of 12 clips could not be recorded."
- Where: `mobile/src/recording/runner.ts:190` and `:213`, `mobile/src/camera/recording-view.tsx:124`, `mobile/src/library/session-screen.tsx:86`. A camera error is kept in a message that is hidden while recording: `mobile/src/camera/camera-ready.tsx:208`.

### Medium

**2. The light goes off when you press start.** Turn on Light, press record: it is switched off on purpose and the clips are dark, with no message. Found by reading, `mobile/src/camera/camera-ready.tsx:135`. Either keep it on for clips, or say that it is only for setting up. The design does not say which.

**3. Good clips can be called "dark or shaky".** On the virtual phone, 6 bright clips of a simple drawn scene gave "Your clips are dark or shaky, so we used the middle of each." The likely cause is the blur limit, which plain scenes fail. Your own handheld clips also measured 0.22 to 0.27, around the limit of 0.258. In a studio with plain walls, Suggested edit may leave out good clips or stop choosing at all. Where: `mobile/src/reel/choose.ts:18`, words at `mobile/src/app/reel.tsx:57`. Try it with real yoga clips before trusting it. The sentence also never mentions blur.

**4. A failed save can use up space on a full phone.** From reading: when copying to the gallery runs out of space, the half copy is not removed, because the library cleans up only after another kind of error. It is hidden, so you cannot delete it. Android removes such leftovers itself after some days. Your clips stay safe in the app. Where: `mobile/src/data/clip-actions.ts:36`, and `AssetModernFactory.kt` in `expo-media-library`.

### Low

**5. Emptied sessions behave oddly.** Delete every clip of a recorded session: it stays as "0 sec · 1 MB · 0 clips", then disappears when you move other clips or record, even if you gave it a name. Seen in the browser. `mobile/src/data/library.ts:288`, `mobile/src/format.ts:20`.

**6. A typed name is lost if you go Back** instead of tapping Done in Edit session, without a question. `mobile/src/app/sessions/[id]/edit.tsx:62`.

**7. Clips in the same minute sound the same.** With a 30-second gap, two clips both read "Clip from 11:07 PM", so with TalkBack you cannot tell which one you select or delete. Seen on the virtual phone. `mobile/src/library/clip-row.tsx:59`.

**8. Pause and Stop are hard to read on the dark waiting screen.** Dark gray words on gray. They still work. `mobile/src/camera/recording-view.tsx:220`.

**9. Largest text on a narrow phone cuts long dates and names on covers,** for example "Friday, Decemb...". Browser copy at double size, 360 wide. The virtual phone, which is wider, showed "Friday, December 25" in full. `mobile/src/library/sessions-screen.tsx:190`.

**10. "Move clips here" on an empty session** only opens Sessions, with no hint about what to do next. `mobile/src/library/session-screen.tsx:122`.

**The two old faults are fixed:** the shade behind words and the phone's status bar are right on the virtual phone, light and dark.

## Acceptance checks

"Part" means it passed where it could be tried, and the rest needs what is named.

| # | Result | How |
|---|---|---|
| 1 | Part | Defaults and no question before a tap: browser and tests. Not on a freshly installed phone |
| 2 | Part | "12 clips, 3 min" on the virtual phone. 6 clips at 10 minutes: tests |
| 3 | Pass | Tests |
| 4 | Part | Asking and "Open settings" in the browser. The phone's own question not tried |
| 5 | Part | Virtual phone: this exact setting, stopped after 6 clips. Five show 15 seconds, the last was cut by Stop. Not run to 30 |
| 6 | Pass | Virtual phone |
| 7 | Pass | Black screen on the virtual phone. Tap, and coming back by itself: browser and tests |
| 8 | Could not check | Needs a person 3 meters away |
| 9 | Pass | Browser, with a fast clock |
| 10 | Part | Pretend call in the browser. A ringing phone did not pause. Needs a real call |
| 11 | Part | Tests only. Needs a force-close on a phone |
| 12 | Part | Browser with a fast clock: 12 of 12, ended by itself. Needs a real hour, on both kinds of phone |
| 13 | Part | Browser. The number is in the heading and on Compile |
| 14 | Part | Browser: 3 saved, stopped part way and told so. The reel was saved on the virtual phone. The gallery itself was not opened. Android 11 and newer never ask, which is allowed |
| 15 | Part | Browser. The gallery was not opened |
| 16 | Part | Virtual phone: 6 clips became one reel that plays. Order and sound: video tool tests. Gallery not opened |
| 17 to 25 | Not built | Sign-in, minutes, purchases. The buttons say so |
| 26 | Could not check | No part built so far uses the internet, but airplane mode was not tried |
| 27 | Part | Virtual phone: three screens good. Browser: all main screens reachable. See finding 9 |
| 28 | Could not check | Labels are there, but nobody used TalkBack. See finding 7 |
| 29 | Pass | Browser, both modes, and three dark screens on the virtual phone. See finding 8 |
| 30 | Pass | There are no ads |
| 31 | Could not check | Three sessions show and open in the browser. Swiping not tried |
| 32 | Part | Clips from several sessions in the browser. "Week" not tapped |
| 33 | Pass | Virtual phone, white picture, normal text |
| 34 | Part | Tests for each step, and removing a clip in the browser. The full combination was not made on a phone |
| 35 | Pass | Buttons in the browser, rule in tests |
| 36 | Part | 30.0 seconds for 12 clips in the rules. Virtual phone: 29 seconds from 6 clips |
| 37 | Part | 3 dark clips left out, 9 used, in the rules. Wording seen in the browser. Real clips needed, see finding 3 |
| 38 | Could not check | As 26 |
| 39 | Part | Tests, and one turned clip on the virtual phone. The full reel was not turned twice there |
| 40 | Part | Both work without limit. Minutes are not built |
| 41 | Part | Rules and tests |
| 42, 43 | Pass | Browser and tests. Playing after a move not tried |
| 44 | Part | Tests. Not reopened on a phone |
| 45 to 47 | Part | Passed on your phone with the trial app, both ways, rotation lock on. Repeat with the full app |
| 48 | Part | Turned reel seen on the virtual phone. A turned clip saved to the gallery was not checked |
| 49 | Part | Browser. Not reopened on a phone |
| 50 | Pass | Browser: the clip joined "Morning", no second session |
| 51 | Part | Tests, and preview playing on the virtual phone. Not watched to the end |
| 52 | Part | 4K first in the browser. The virtual phone has no 4K. The time between clips was remembered after closing |
| 53 | Pass | Browser: taps and a short hold did nothing, a full hold unlocked |

## Awkward cases that held up

- **Full phone before starting:** "Not enough space for this session. Free up 738 MB or choose fewer clips." Start was off (virtual phone).
- **Full phone during a session:** it ended, kept its clips and said why (browser).
- **Too hot:** paused, and Resume did not start again while hot (browser).
- **Back at each step of a reel:** edit, preview, making and finished either went back one step or asked first. No reel was lost (browser).
- **Reel could not be saved or made:** plain message, and trying again worked (browser).
- **Odd clips for Suggested edit:** 4,000 random mixes of short, dark and unreadable clips never gave an empty reel, one that was too long, or a piece outside its clip.
- **Quality, from reading and the video tool tests:** whole matching clips are copied, not encoded. If the phone cannot keep the quality of an edited reel, it fails and says so, but "Try again" will then fail each time.

## Checklist for your Honor X9d

Install the "Clipterval" test app. Write down anything odd and the time.

1. **First opening.** No question should appear by itself. Tap "Turn on camera" and refuse. You should see "Open settings". Allow it there and come back.
2. **Short test.** Quality 4K, a clip every 30 seconds, 15 seconds each, 15 minutes long. Hold the phone sideways for two clips, then upright. The words must turn with you. At the end count the clips: 30.
3. **Watch three clips** in the app. Are they smooth, with sound, and the right way up?
4. **Call.** During a session let someone ring without answering: it must go on. Then answer: it must pause. Hang up and tap Resume.
5. **Close by force.** During a clip, swipe the app away. Open it again. The earlier clips must be there.
6. **Lock.** Lock the session, touch everywhere, then hold to unlock. Also look from 3 meters: can you read the numbers on the black screen?
7. **Light.** Turn it on and start. It will probably go off (finding 2). Tell us if you want it to stay on.
8. **Save.** Save three clips, one of them turned with Rotate. Check in the Gallery that exactly three are there, the right way up and as sharp as in the app. Only then choose "Delete copies".
9. **Reel.** Make one with Compile and one with Suggested edit, from real yoga clips. Note how long each takes, whether good clips were called dark or shaky, and whether the picture and sound match the clips. Share one.
10. **Airplane mode.** Repeat a short recording and a reel.
11. **One full hour** with the normal settings, plugged in. At the end: 12 clips? How hot is the phone?
12. **If you have time:** the largest text size, and TalkBack to start, stop, select and save.

## Notes for the team

- No reusable verification skill was made, because this run could write only this file. The walk-through script `.github/scripts/use-full-app.py` is the best start for one. It should next cover refusing permissions, force-closing during a session, and Move.
- Temporary tests and browser copies were kept outside the repository.
