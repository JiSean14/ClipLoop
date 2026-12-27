# Working guide

What we learned building Clipterval, and how work goes with this user. The base for any new work: read it at the start of a chat.

**What goes in here?**

| If it is | It goes in |
|---|---|
| A rule that must always hold | The other pages of `shared/` |
| Something we learned, or how the user likes to work | This page |
| About one feature | Its design or build note |

Written somewhere else already? Link to it, do not repeat it.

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

## One feature, from start to end

1. A branch and one pull request, as [AGENTS.md](../AGENTS.md) says. A small fix to something the user is still trying goes in the same one.
2. Design document first, then the code.
3. With pinching, dragging or several fingers: look for skills for iPhone and Android before building, as [the guide](../.claude/skills/verify-clipterval/SKILL.md#before-building-look-for-skills) says.
4. `npm run check` in `mobile/`, and a look in the [browser copy](../.claude/skills/verify-clipterval/SKILL.md#a-quick-look-in-a-browser).
5. `code-reviewer` for new features and anything that touches recording, touch, minutes, purchases or sign-in. **Before** the user gets it, never after.
6. The virtual phone, and look at its pictures.
7. A quick update to the user's phone, or a new build when something native changed.
8. The build note says what was built, why, what is open and what was tried.

## Proof

- **Tests and a browser are not proof.** Real faults showed only on a virtual phone, and some only on the user's phone.
- **Film what moves.** Still pictures from before and after a pinch missed a blink that the user saw at once.
- **Count what fails now and then.** Run the old and the new code many times each. One pass proves nothing when it fails 1 time in 600.
- **Doubt the check as well.** Three times the check was wrong and not the app: a finger that stopped before lifting, a phone that had fetched an older version, a tap before the button had come to rest.
- **Look for the cause before changing code.** Lighter drawing was built against a missed first tap. The cause was a button that had not yet reached its place.

## Learned the hard way

**Any app with touch and movement.** The checklist is in [verify-clipterval](../.claude/skills/verify-clipterval/SKILL.md#before-testing-the-checklist). In the code:

- Code that runs with the finger (a worklet) must not call a plain function. The app then closes. `mobile/src/worklets.test.ts` looks for it.
- An animation that starts together with a view that was just added can get lost in Reanimated. The settings panel uses React Native's own `Animated` for that reason.
- One line in `mobile/package.json` keeps finished animations in place. Changing it needs a new build, and nothing warns about that. See the build note, "Blink and leap after a pinch".
- Many small views with a shadow each are heavy. Draw them as one.

**This app's camera and video**

- Smooth and sharp comes first for the user: a clip as good as the phone's own camera, and an export never poorer than its clip. When a phone cannot do that, fail and say so.
- `mobile/patches/` changes the camera library so that the picture on the screen has the shape of the clip. Check it when that library is updated.
- Phones hide cameras from other apps. The user's has no 0.6x for us, and no app can change that.

## Tools

**Quick updates.** The command is in the build note under "Two test apps". They carry screens and TypeScript only: after a native change the user needs a new file to install.
- Commit first, so that the update names the right commit.
- `EXPO_PUBLIC_FILM` must not be set. It is only for filming pinches.
- To go back to an earlier one: `eas update:republish --group <id>`.

**GitHub, from a cloud chat**
- Only `gh api` works, not `gh pr` or `gh run`.
- Deleting a branch is refused. The user does it at github.com/JiSean14/ClipLoop/branches.
- Virtual phones are free while the repository is public. In a private one they use up the free minutes. Tell the user when it can go back to private.

**Keys** go in through the secure form, never through the chat. The word `proxy-injected` in a command stands in for the real key.

## Keep this true

Add a line when something cost more than one try, and take out what no longer holds.
