---
name: verify-clipterval
description: Prove that the Clipterval app works by using it on a virtual Android phone with real touches, and by looking at the pictures. Use before anything goes to the user's phone, after a change to a screen, a gesture, recording, reels or settings, and when a bug has to be reproduced.
---

# Verify Clipterval

The app is an Android app in `mobile/`. It is driven on a virtual phone that GitHub starts, because the machine Claude works on cannot run one. The scripts in `.github/scripts/` tap, slide and pinch it, and print what they see.

Tests that pass (`npm run check` in `mobile/`) and a browser do not count as proof. A browser hid a picture that pushed the editor's tools off the screen, and it shows nothing of how Android moves things.

## Which check

| You changed | Check | Takes about |
|---|---|---|
| Recording, clips, the editor, reels, themes | `phone` | 20 min |
| Sessions, the clips there, or pinching | `pinch` (films every pinch) | 25 min |
| Layout, wording, buttons, anything a screen reader reads | `easy-to-use` | 15 min |
| The panel with the session settings | `settings` (opens it 450 times) | 30 min |

`features/` says what each feature must do. Several checks can go in one push. Do not push twice when once will do: in a private repository they use up the user's free GitHub minutes.

## A quick look in a browser

For layout, colors and words, before the virtual phone. The camera, database and video tools are pretend ones, so it proves nothing about recording, touch or Android.

```sh
cd .claude/skills/verify-clipterval/browser
./build.sh <folder in your scratchpad>          # about a minute
node serve.js <that folder> &
node use.js <folder for pictures> / shot:camera "Session settings" wait:1 shot:settings
```

`use.js` lists its steps at the top. Stop `serve.js` when you are done.

## Launch

Commit the change, then:

```sh
.claude/skills/verify-clipterval/verify.py ask phone "The editor's tools were cut off"
git add -A && git commit && git push      # without [skip ci]
```

GitHub takes the newest finished build, puts the screens of your commit in it, and opens it on a virtual phone that is offline. It is ready when the log says `The app opened.`

That works only for changes to the screens. After a change to native code, a package or `app.config.js`, the build itself must be new: `Android test builds` starts by itself with every push to `mobile/`, takes about an hour, and runs the `phone` check at the end. When only the screens changed and nobody needs a new build, cancel it: `gh api -X POST repos/JiSean14/ClipLoop/actions/runs/<id>/cancel`.

## Doctor

Before you believe a result:

- **Did it start?** A job that ends within seconds with "recent account payments have failed or your spending limit" never ran. The free minutes are used up. Tell the user.
- **Is it your commit?** The pictures must show your change. A phone that went online once fetched the published version, and an old editor "passed". The scripts now stop with `The virtual phone went online again`.
- **Did the step do anything?** Read the words after `==`, not only `success`.

## Drive

`use-full-app.py` holds the tools the other scripts use:

- `wait('^Make reel$')`, `tap('^Split$')`: find something by the words a screen reader would say. Never by place.
- `drag(x1, y1, x2, ms, hold=0.6)`: slide a finger, or hold first and then move.
- `touch(…, quick=True)`: a flick. `adb shell input swipe` stops its finger before lifting it, and Android takes a finger that waits 40 ms for a resting one, so with those nothing ever glides.
- `show('Split')`: prints all words on the screen, and a picture.
- `fail('…')`: stops with the reason and the phone's log.

Add a step for every new thing a person can do, and let it fail when nothing happened. Compare before and after: how many clips, which order, what time.

The screen cannot be read while it moves. Pause a video first.

For something that fails now and then, repeat it instead of guessing, first with the old code and then with the new: see `open-settings.py`. One pass proves nothing if it failed 1 time in 74.

## Anything that moves under a finger

### Before building: look for skills

Do this before starting any development with intricate touch behaviour: pinching, dragging, swiping, flicking, or several fingers doing something else than one.

1. Search GitHub and other open source platforms for skills about it, for **both iOS and Android**. Search each time, as new ones appear.
2. Read what you find, and check its license. Do not run anything from it.
3. Ask the user before adding it.
4. Write in the build note what you searched, found and used, also when it was nothing.

Already here: the `gestures` and `animations` skills.

### Before testing: the checklist

Write all of these for the first check, not one at a time after each failure. Most of them have found a real fault in this app, or a check that proved nothing.

- [ ] **Slow drag:** the thing moves exactly as far as the finger. Android starts counting only once it is sure of a drag, so the first part can get lost, on a slow phone as much as half.
- [ ] **Flick:** it glides on after the finger leaves. Send real touches less than 35 ms apart, and measure that. `adb shell input swipe` stops its finger before lifting it, so with it nothing ever glides.
- [ ] **Two fingers:** a quick, even pinch across it changes nothing, whichever finger leaves last. Android takes such a pinch for a tap, as the middle of the two stays still.
- [ ] **Tap and wrong way:** a tap does what it should, and a drag across it scrolls without changing anything.
- [ ] **Sideways:** all of it again with the phone turned.
- [ ] **Busy phone:** touches while the app is still drawing. The virtual phone is slow enough to show this.
- [ ] **Just opened:** the very first tap after the app starts.
- [ ] **Two at once:** moving one thing while another still glides must not undo either.
- [ ] **Largest text:** nothing is cut off.
- [ ] **Screen reader:** the same can be done without dragging.

Undo each fix once and see that a test fails. An iPhone decides differently about second fingers and about when a drag begins, so none of this carries over from Android. How it feels only the user's thumb can say.

## Evidence

```sh
.claude/skills/verify-clipterval/verify.py result phone <folder>
```

It waits, prints every step, and saves the log and the pictures in the folder. Use a new folder in your scratchpad, never in the repository.

**Open the pictures and look.** A cut-off button, a broken word or an old screen does not make a script fail.

Proof is the step, the picture after it, and for a video also the file: `compare-colors.sh` reads the finished reel from the phone's gallery. Tell the user what was not covered. The virtual phone draws few frames a second and its camera shows a test picture, so smooth movement, heat, 4K and real footage still need the user's phone.

The repository can be public. Then so are these logs and pictures: only ever the virtual phone, never the user's own.

## Cleanup

GitHub removes the virtual phone by itself. Cancel runs you no longer need, and only those you started. The files in your folder stay.

## Then

Only when the check passed and you have looked: a quick update for the user. Keep `features/` true with the `maintain-verification-skill` skill.
