# Record a session

The app records a short clip every so often, by itself, until the session is over.

## Sub-features

- `settings-open`: the panel comes up every time
- `settings-change`: how often, how long, how long in all, and the quality
- `record-run`: clips are saved while the screen is dimmed
- `record-stop`: Stop asks first, then shows the clips

## How to get to it (user POV)

- Open the app. Tap Session settings, or pull up the bar above the red button.
- Tap the red button to start.
- While recording, tap the dimmed screen, then Stop, then End session.

## Driving it with the virtual phone

Preconditions: the app was just opened, with permission for the camera and the microphone.

- **Rulers.** `phone` drags a ruler slowly, flicks it, checks that a short gap shortens the clip, and does the same with the phone on its side. Read the lines that start with `SLID` and `FLICKED`. A flick with a longest wait of 35 ms or more is not counted. `TWO FINGERS` must show the same value twice.
- **Settings.** `phone` taps `Session settings`, waits for `Close settings` and chooses 30 seconds. The picture `Settings changed` must show it.
- **Settings, every time.** `settings` opens the panel 150 times on each of three phones. It must say `The panel did not come 0 of 150 times.`
- **Recording.** `phone` taps `Start session` and waits until three clips are saved.
- **Stopping.** `Stop`, `End session`, then the clips appear with `Suggested edit` above them.

## Gotchas

- The panel once stayed below the screen in about 1 of 20 openings, because an animation was lost. One good opening proves nothing.
- The clock on the screen keeps moving, so reading the screen while recording takes long. Wait by the clock.
- The virtual phone has little space. Use 1080p and a short session.
- Not covered: heat, a call that is answered, 4K, the zoom, recording with the phone sideways, pulling up the bar. `NOT COVERED` in the log means the virtual phone did not turn.
