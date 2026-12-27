# Decisions

Decided 25 December 2026. Change one by editing it here with the reason.

## App stack: Expo (React Native)
One codebase for both stores, iOS builds without a Mac, and skills maintained by the framework's own team. Flutter is a fair alternative, but uses Dart and has a smaller overlap with web skills. Separate Swift and Kotlin apps would double the work. Reconsider if the app becomes mostly heavy real-time video editing; a single native module inside Expo comes first.

## Process: ICM, following `_core/`
The folders decide what happens next and where a person approves it. Nothing else here is allowed to route work.

## Code discipline: nine skills from pstack, without its router
Copied one by one and named in the stage contracts. `poteto-mode`, pstack's router, is left out because it and ICM would both try to choose the workflow. So are skills that send work to several agents at once.

### Why not pstack for everything
pstack is strong on code and pull requests, but has no stage for shaping the product, no store release steps, and no fixed place where the user approves a stage. Its main mode also prefers to proceed without asking on reversible work, and expects someone who can judge the engineering. If ICM feels slow inside 04-build, try `poteto-mode` for that stage only.

## gstack: not installed
- It installs into the home folder and adds hooks there. Cloud sessions start with a fresh home folder, so it would have to be reinstalled each time.
- Its plan and ship commands do the same jobs as stages 01, 03 and 06, but keep their files elsewhere.
- Its own README says the current version is unmeasured, and most published results for older versions are ties, or gains at several times the cost.
- Its iOS testing skills are for SwiftUI apps, not Expo.

One idea was borrowed: 01-shape challenges the request first, like its `/office-hours`. Worth another look if this becomes a team project.

## Team: ten roles, some in the main chat
Makers who need the user work in the main chat. Code review, QA and security always run separately, so nobody clears their own work. This keeps ICM's one-agent approach where context matters. It is a judgment, not something measured here.

Each role is one file in `.claude/agents/`. The old spec stage was split into 02-design and 03-architecture so every stage has one owner. Two roles were added to the user's list: `security-reviewer`, because a builder should not clear their own work, and `release-manager`, because store release is its own job.

`code-reviewer` was added by the user on 25 December 2026, after separate reviews of the mvp architecture found mistakes its author had missed. Before that, the builder ran `/code-review` on their own work.

Skill packs looked at and rejected: `deanpeters/Product-Manager-Skills` (its license forbids commercial use) and `gdroz3r/mobile-security-review` (no license). Packs to add later are listed in `shared/team.md`.

## Touch and movement: two parts of Software Mansion's skill

Added on 27 December 2026, after the moving ruler needed many rounds. They make the touch and animation libraries this app uses. Only `gestures` and `animations` were copied, unedited. The parts for sound, AI, rich text, drawing and C++ are for things the app does not have. It would not have prevented every fault, so what we learned ourselves is a checklist in `verify-clipterval`.

Looked at the same day:

- `argent` (github.com/software-mansion/argent): taps, swipes and pinches a simulated iPhone. To be tried on GitHub's Macs with the iPhone version, not installed here. It reports use to its maker unless `argent telemetry disable` is run first, and some of its programs are closed.
- `dpearson2699/swift-ios-skills`: not taken. Nothing in it about joining and cutting video, which is what the iPhone version needs, and its license is not an open one.
- `expo-module` for the Swift code and `eas-app-stores` for the stores: already here, in the Expo plugin.

## Copied files

| What | From | Commit |
|---|---|---|
| `_core/` | github.com/RinDig/Interpretable-Context-Methodology | `02ba5d8` |
| `.claude/skills/icm-architect` | github.com/RinDig/icm-architect | `8bc2f56` |
| `tdd`, `typescript-best-practices`, `create-verification-skill`, `maintain-verification-skill`, five `principle-*` | github.com/backnotprop/pstack, a mirror of cursor/plugins | `8b6f0a1` |
| `gestures`, `animations` | github.com/software-mansion-labs/skills, `skills/react-native-best-practices/references` | `c957b4e` |

All are MIT licensed, with the license kept beside the files. Software Mansion's repository names the license but has no file with its text, so `LICENSE.md` beside those two says that. The ICM example workspaces (animation, course decks) were not copied.
