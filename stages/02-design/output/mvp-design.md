# Design: mvp

Status: draft. Step 1 only, waiting for the user to approve the screens and flow.

From the [approved brief](../../01-shape/output/mvp-brief.md).

## Screens

Three tabs: **Record**, **Sessions**, **Account**.

| # | Screen | Purpose | Reached from |
|---|---|---|---|
| 1 | Record setup | Choose clip duration, interval gap and session length. See expected clips, storage saved and minutes left. Start | Record tab, opens first |
| 2 | Recording | Framed camera, countdown or "Recording clip 3", Pause and Stop | Start on 1 |
| 3 | Session clips | Grid of clips with time and length. Select, save to phone, make a reel | Stop on 2, or a session on 6 |
| 4 | Clip preview | Play one clip, select or delete it | A clip on 3 |
| 5 | Reel | Stitch the clips, watch the result, save or share | "Export all as reel" on 3 |
| 6 | Sessions | Past sessions, and the storage each one uses | Sessions tab |
| 7 | Sign in | Create an account or sign in | See the proposals below |
| 8 | Get minutes | Watch an ad, buy a pack, subscribe, restore purchases | Minutes left on 1, or Account |
| 9 | Account | Minutes and renewal date, subscription, privacy policy, sign out, delete account | Account tab |

## Main flow

Record setup → Recording → Session clips → save selected clips, or make a reel.

First run opens on Record setup with sensible defaults and no tutorial. Camera and microphone access are asked for on the first Start, and photo access on the first save.

## Proposals to confirm

1. **Session length is a setting.** The expected number of clips cannot be worked out without it. Default 1 hour, with "Until I stop" as a choice, which shows clips per hour instead.
2. **The first session needs no sign-in.** Sign-in is asked for before the second session. People see the app work first, and Apple's review rules discourage forcing sign-in before an app can be used.
3. **The screen dims between clips** to save battery and heat, with the countdown still readable. A tap brings it back.
4. **Ads appear only on Get minutes,** when the user chooses one. Never during or right after recording.
