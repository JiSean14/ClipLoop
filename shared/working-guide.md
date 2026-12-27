# Working guide

What we learned building Clipterval. Read it before any new work on the app, in a new chat above all. It holds only what is not obvious from the code, and links to the rest.

Building for iPhone? Read this first, then [the iPhone start](../stages/04-build/output/mvp-iphone-start.md).

## Start of a chat

1. Start from the newest `main`, with the cloud environment called `cliploop`. It holds the Expo key and the allowed websites. The other one does not.
2. Look at the open pull requests, `gh api 'repos/JiSean14/ClipLoop/pulls?state=open'`. Some wait on purpose. Do not merge or close one because it looks old.
3. Find what is built and what is open in the [build note](../stages/04-build/output/mvp-build.md). What a screen must do is in the [design](../stages/02-design/output/mvp-design.md), and the design wins.
4. In `mobile/`, run `npm ci`.

## Working with the user

- They are not an engineer. Plain words, short answers, a clear next step. Explain a choice by what they would notice.
- **Show a noticeable change as a picture first,** and wait for their choice. One or a few real options, on the app's own screens. They dislike generic looks and unasked variants.
- For anything that must be felt, such as a slider, make something they can try.
- They test every change on their own phone. Say how to get it, what to look at, and what could not be checked here.
- **Find it before they do.** The same fault coming back after "fixed" costs the most trust. See "Proof" below.
- Say it when a step was skipped or something was not seen. Do not say "fixed" for a cause that was only guessed.
- Their pictures and recordings are private. The repository can be public, so never put one, or a part of one, in it.
- They decide on anything that costs money, the app IDs, and the stores. Every time.

## One feature, from start to end

1. A branch from the newest `main`, and one pull request into `main`.
2. Design document first, then the code.
3. With pinching, dragging or several fingers: look for skills for iPhone and Android before building, as [the guide](../.claude/skills/verify-clipterval/SKILL.md#before-building-look-for-skills) says.
4. `npm run check` in `mobile/`, and a look in the [browser copy](../.claude/skills/verify-clipterval/SKILL.md#a-quick-look-in-a-browser).
5. `code-reviewer` for new features and anything that touches recording, touch, minutes, purchases or sign-in. **Before** the user gets it, never after.
6. The virtual phone, and look at its pictures.
7. A quick update to the user's phone, or a new build when something native changed.
8. Merge when they say so and the checks have passed.
9. The build note says what was built, why, what is open and what was tried.

A small fix to something the user is still trying goes in the same pull request.

## Proof

- **Tests and a browser are not proof.** Real faults showed only on a virtual phone, and some only on the user's phone.
- **Film what moves.** Still pictures from before and after a pinch missed a blink that the user saw at once.
- **Count what fails now and then.** Run the old and the new code many times each. One pass proves nothing when it fails 1 time in 600.
- **Doubt the check as well.** Three times the check was wrong and not the app: a finger that stopped before lifting, a phone that had fetched an older version, a tap before the button had come to rest.
- **Look for the cause before changing code.** Lighter drawing was built against a missed first tap. The cause was a button that had not yet reached its place.

## Learned the hard way

### Touch and movement

The checklist is in [verify-clipterval](../.claude/skills/verify-clipterval/SKILL.md#before-testing-the-checklist). In the code:

- Code that runs with the finger (a worklet) must not call a plain function. The app then closes. `src/worklets.test.ts` looks for it.
- An animation that starts together with a view that was just added can get lost in Reanimated. The settings panel uses React Native's own `Animated` for that reason.
- `FORCE_REACT_RENDER_FOR_SETTLED_ANIMATIONS` stays off in `mobile/package.json`. Changing it needs a new build, and nothing warns about that.
- Many small views with a shadow each are heavy. The ruler's ticks are one drawn line.

### Camera and recording

- Quality is the user's first demand: as smooth and sharp as the phone's own camera, and an export never poorer than its clip.
- On the Honor X9d, 4K with stabilisation drops pictures. 4K records without it.
- `mobile/patches/` changes the camera library so that the picture on the screen has the shape of the clip. Check it when that library is updated.
- The camera refuses even "light off" before it runs, and goes back to 1x whenever it rests. Zoom and light are set again each time.
- Quality and sound must not change during a session.
- Only an answered call pauses. Heat pauses at "serious".
- Phones hide cameras from other apps. The Honor has no 0.6x for us, and no app can change that.

### Screens

- Words on the picture have a tight dark edge and never a box or a gradient: `components/text-on-picture.tsx`. A text can have only one shadow, and Android measures its size differently.
- The app stays upright. Only words and buttons turn, so that it works with rotation lock on.
- Check every new screen in light and dark, sideways, and with the largest text.
- Colors, sizes and fonts come only from `constants/theme.ts`.

### Reels

- Whole clips are copied and lose nothing. A cut or turned one is encoded once. If the phone cannot reach the quality, it must fail and say so, never make a poorer reel quietly.
- Where a video was filmed is left out of every reel.

### Server

- It is written and tested, but not connected to a real project. What is not proven is listed in the build note under "Piece 6".
- Counting minutes is one step in the database, so a repeat or a lost answer never counts twice.

## Tools

**Quick updates.** The command is in the build note under "Two test apps". They carry screens and TypeScript only.
- The files must be committed first, so that the update names the right commit.
- `EXPO_PUBLIC_FILM` must not be set. It is only for filming pinches.
- To go back to an earlier one: `eas update:republish --group <id>`.
- An installed app takes an update only when its fingerprint matches. After a native change the user needs a new file to install.

**GitHub, from a cloud chat.**
- Only `gh api` works, not `gh pr` or `gh run`.
- Deleting a branch is refused. The user does it at github.com/JiSean14/ClipLoop/branches.
- Watch out for the push that starts a full build of an hour. Cancel it when only screens changed: [Launch](../.claude/skills/verify-clipterval/SKILL.md#launch).
- Virtual phones are free while the repository is public. In a private one they use up the free minutes. Tell the user when it can go back to private.

**Keys** go in through the secure form and never through the chat or the repository. The word `proxy-injected` in a command stands in for the real key.

**Code from elsewhere** is read, never run. Check its license, and ask the user before adding it.

## Keep this true

Add a line when something cost more than one try, and take out what no longer holds. What belongs to one feature goes in the build note.
