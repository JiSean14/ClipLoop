# Design: mvp

Status: approved by the user on 26 December 2026. It adds what the user chose in chat since the version of 25 December 2026, and details the app already has.

It follows the [approved brief](../../01-shape/output/mvp-brief.md). Where anything disagrees with this file, this file wins.

**Contents**

- [What changed since the version before](#what-changed-since-the-version-before)
- [How it looks](#how-it-looks)
- [Screens](#screens)
- [Main flow](#main-flow)
- [Choices](#choices)
- [Rules that hold everywhere](#rules-that-hold-everywhere)
- [Screens in detail](#screens-in-detail)
  - [1. Record setup](#1-record-setup)
  - [2. Recording](#2-recording)
  - [3. Session clips](#3-session-clips)
  - [4. Clip preview](#4-clip-preview)
  - [5. Make a reel](#5-make-a-reel)
  - [6. Sessions](#6-sessions)
  - [7. Sign in](#7-sign-in)
  - [8. Get minutes](#8-get-minutes)
  - [9. Account](#9-account)
- [Acceptance checks](#acceptance-checks)
- [Notes for builders and later stages](#notes-for-builders-and-later-stages): not for the user to approve

## What changed since the version before

- **Camera:** [full picture and small controls](#1-record-setup), [pinch to zoom](#zoom), and [the light](#light) during a session.
- **Recording:** no colored border, and [words for missed clips and camera trouble](#2-recording).
- **Sessions:** the [Deck](#deck), the [Grid](#grid) and the sizes of [Recent clips](#recent-clips).
- **Clips:** durations and [dates instead of times](#dates-and-times), and what happens to [emptied sessions](#clips-and-sessions).
- **Reels:** [clips left out](#clips-left-out) can be added back, and leaving an unsaved reel asks first.
- **Account:** [guests](#minutes), the [sign-in steps](#7-sign-in), and [light or dark](#light-or-dark).

## How it looks

These are the app's own screens on 26 December 2026, with drawn clips in place of real ones. The numbers match [Screens in detail](#screens-in-detail). "No limit" on Account and Get minutes is for [test builds](#test-build-only) only.

**Light mode**

![The app's screens in light mode](mvp-screens-light.png)

**Dark mode**

![The app's screens in dark mode](mvp-screens-dark.png)

## Screens

The app opens on the camera. There are no tabs.

| # | Screen | Purpose | Reached from |
|---|---|---|---|
| 1 | [Record setup](#1-record-setup) | Choose clip duration, interval gap and session length. See expected clips, storage saved and minutes left. Start | Opens first, or the camera icon on 6 |
| 2 | [Recording](#2-recording) | Camera, countdown or "Recording clip 3", Pause and Stop | Record button on 1 |
| 3 | [Session clips](#3-session-clips) | Mosaic of clips with their durations. Select, save to phone, make a reel | Stop on 2, or a session on 6 |
| 4 | [Clip preview](#4-clip-preview) | Play one clip, select or delete it | A clip on 3 |
| 5 | [Make a reel](#5-make-a-reel) | Compile by hand or start from a suggested edit, then edit, save or share | "Suggested edit", or select clips then "Compile", on 3 or 6 |
| 6 | [Sessions](#6-sessions) | Past sessions as a Deck of cards or a Grid, recent clips from all of them, storage used | Thumbnail beside the record button on 1 |
| 7 | [Sign in](#7-sign-in) | Create an account, sign in, or go on without an account | Second session, Get minutes, or Account |
| 8 | [Get minutes](#8-get-minutes) | Watch an ad, buy a pack, subscribe, restore purchases | Minutes button on 1, or Account |
| 9 | [Account](#9-account) | Minutes and renewal date, subscription, light or dark, privacy policy, sign out, delete account | Person icon on 1 or 6 |

## Main flow

Record setup → Recording → Session clips → save selected clips, or make a reel.

- The first run opens on Record setup, with sensible defaults and no tutorial.
- Camera and microphone access are asked for when the person taps "Turn on camera" or the record button.
- Photo access is asked for on the first save.

## Choices

1. **Session length is a setting.** The expected number of clips cannot be worked out without it. "Until I stop" is one of the [choices](#timing), and shows clips per hour instead.
2. **An account is optional.**
   - Sign-in is offered before the second session, and the person can go on as a guest.
   - People see the app work first, and Apple's review rules discourage forcing sign-in.
3. **The screen dims between clips** to save battery and heat, with the countdown still readable. A tap brings it back.
4. **Ads appear only on Get minutes,** when the user chooses one. Never during or right after recording.

**Not in this version:** clips that start when the person changes pose. The user keeps that idea for later.

## Rules that hold everywhere

### Timing

| Setting | Choices | Default |
|---|---|---|
| Clip duration | 5 to 60 seconds, by the second | 15 seconds |
| Interval gap | 30 seconds to 2 minutes in steps of 5 seconds, then 10 seconds up to 5 minutes, then 30 seconds up to 15 minutes | 5 minutes |
| Session length | 15 minutes to 3 hours in steps of 5 minutes, or until I stop | 1 hour |

- The last choices are remembered.
- The interval gap is measured from the start of one clip to the start of the next. 15 seconds every 5 minutes for 1 hour is 12 clips, or 3 minutes.
- The gap must be at least 15 seconds longer than the clip. A longer clip moves the gap up to the next choice that fits, and the summary changes with it.

### Minutes

- A guest gets 5 free minutes a month, an account 10.
  - The first session counts too.
  - Signing in raises the month's total to 10, less what was already used.
- A session can start with any minutes left, and always finishes.
- The balance stops at zero and never goes below.
- Compile and Suggested edit are free for everyone and use no minutes.

### Clips and sessions

- **Saved means saved.** Each clip is stored as soon as it ends, so a crash loses at most the clip being recorded.
- Clips live inside the app until saved to the phone's gallery. Deleting the app deletes them.
- **Emptied sessions**
  - After its last clip is deleted, a session stays until the user deletes it.
  - After its last clip is moved to another session, it goes, unless it has a name or the user created it.

### Dates and times

- No screen shows the time of day of a session or clip.
- Dates are written in full, "Thursday 25 December".
- A screen reader says a clip's time to the second, to tell clips apart. It follows the phone's 12 or 24-hour setting.

### If a screen fails

- "Something stopped working", "Try again. If it keeps happening, send us this message:", then the message itself and "Try again".

### iPhone and Android

- Sheets, alerts and menus use each platform's own component.
- The gallery is called "Photos" on iPhone and "Gallery" on Android.

### Accessibility

- At the largest text size, screens scroll, the mosaic becomes two equal columns, and the main button stays reachable.
- Main buttons sit in the lower half.
- With reduced motion on, nothing pulses, and cards in the Deck change without sliding.

### Look

#### Font and icons

- DM Sans on both platforms, bundled with the app (free license) and scaled with the user's text size.
- Icons: Lucide (free license).

#### App icon

Chosen by the user on 26 December 2026.

- Three balancing stones in 3D: dark green below, coral in the middle, yellow on top. The top stone has a camera lens as an eye.
- They stand on the light `background` color, also when the phone is dark.
- **Android:** the stones are a layer of their own, so any icon shape shows all of them.
- **One color:** the flat stones, with two circles for the lens. For Android's themed icons.
- **Opening screen:** the light `background` color, as Light is what people get first. Someone who chose Dark sees it briefly too.

#### Colors

The main color is sage: a dark green for buttons and cards in both modes. Chosen by the user on 27 December 2026.

| Value | Light | Dark | Used for |
|---|---|---|---|
| `text` | `#332C28` | `#F0E6DA` | Text |
| `background` | `#F0E6DA` | `#211B17` | Screens |
| `backgroundElement` | `#FBF7F1` | `#302823` | Cards |
| `backgroundSelected` | `#E3D5C5` | `#4F443C` | Pills, second buttons, slider tracks |
| `textSecondary` | `#5F534A` | `#C4B5A6` | Second lines |
| `border` | `#8A7B6E` | `#94857A` | Checkboxes and controls |
| `accent` | `#4C6B5C` | `#8FBBA5` | Ticks, rings around a chosen clip, progress. Small marks and lines, so lighter in dark mode |
| `onAccent` | `#FFFFFF` | `#211B17` | Text on `accent` |
| `highlight` | `#4C6B5C` | `#3F5C4E` | Main buttons and the Suggested edit card |
| `onHighlight` | `#FFFFFF` | `#F0E6DA` | Text and icons on `highlight` |
| `onHighlightSecond` | `#E4EDE6` | `#D5DDD2` | Second line on `highlight` |
| `chosen` | `#4C6B5C` | `#4F7D68` | The choice that is on: Week, Month, All, and rows of choices such as Light or dark. A little brighter than `highlight` in dark mode, to stand out from the others |
| `onChosen` | `#FFFFFF` | `#FFFFFF` | Text on `chosen` |
| `record` | `#B93A1E` | `#FF8A6B` | Recording states only |
| `onRecord` | `#FFFFFF` | `#211B17` | Text on `record` |
| `marker` | `#A8700A` | `#F2C14E` | Slider marker and finished-clip marks. On video, always the dark value |

- The palette follows the user's pet camera reference. Its cream is the background, and its charcoal is warmed towards brown.
- Its sage `#6D9A84` gives white text only 3.2:1, so light mode uses a deeper shade of it.
- The Apple and Google buttons follow those companies' own button rules.

#### Contrast

- Text pairs measure at least 4.5:1, and control borders at least 3:1.
- Text on a cover or tile always sits on a dark layer or a solid dark chip, so it stays readable over any footage.

#### Sizes

- Corners: 12 small, 20 cards, 28 session covers, panels, questions and the selection toolbar, full for pills.
- Touch targets: at least 48, also Pause and Stop.

### Test build only

None of this goes into the store version.

- A button whose service is not ready opens "Not connected in this test version", "Nothing is charged, and recording is not limited."
- Without a server, the balance reads "No limit", "Minutes are not counted in this test version."
- Account ends with a "Test version" card: its date and time, "Get the latest version" and "Show cameras".

## Screens in detail

### 1. Record setup

#### Layout

- **Picture**
  - The preview is the full 9:16 picture, exactly what is recorded, as large as the screen allows, with a thin grid.
  - It is not rounded, so nothing recorded is hidden.
  - Around it, the screen is the app's beige (`background`) in light mode and pure black (`#000000`) in dark mode.
- **Top row,** above the picture where the screen has room, otherwise on it
  - Person icon.
  - Small buttons for sound, grid, light (where the phone has one) and settings. A button that is on turns yellow.
  - Minutes button, with the minutes left, such as "5 min" for a new guest.
- **Over the lower part of the picture**
  - **One** slider, "One clip every 5 min".
  - "12 clips, 3 min of video" beside it.
- **Near the bottom,** below the picture where the screen has room, otherwise on it
  - Thumbnail of the last session.
  - Record button: a rounded square with a red dot, read out as "Start session".
  - Flip camera.
- **When adding to a chosen session**
  - The session's name shows at the top, or "Adding to a session" if it has none.
  - The minutes button gives way to a cross, read out as "Record a new session instead".

#### Controls

##### On the picture

These rules also hold on [Recording](#2-recording).

- Controls are small and sit straight on the picture, with no box or dark gradient behind the group.
- They never make the picture smaller, and they stay clear of its edges.
- Words have a tight, dark edge with a soft shadow around it, and thin lines a thin dark edge, so they can be read on a bright picture. The user chose this stronger edge on 27 December 2026, after trying the softer one.
- Only these have their own dark, see-through fill:
  - the thumbnail and flip camera
  - Pause and Lock
  - the top row's buttons when they lie on the picture
  - messages and the status, except while a clip records: then the status is the record-color pill

##### Slider

Chosen by the user on 27 December 2026 from four working concepts.

- The tall yellow marker stays in the middle, and a thin ruler slides under it.
- Every small tick is a [choice](#timing). The most used ones have a dot, and in the settings panel also a short label, such as "15s", "5m" or "1.5h".
- A slow drag is exact, one choice at a time. A flick goes far. A tap brings that spot to the marker. It always comes to rest on a choice.
- The large value above it changes while dragging. After a flick or a tap it shows at once where the ruler will come to rest. It reads "2 min 20 sec" or "1 h 25 min".
- When one setting moves another, that ruler slides to its new value by itself.
- The one on the picture works the same, but has no labels, to keep the picture free.
- It is custom, and must still work with a screen reader, which goes from one dot to the next.

##### Settings panel

- It opens by dragging the bottom area up, tapping the settings bar above that area, or tapping settings.
- It holds all three sliders, Quality and the summary.
- It has the screen's background color.

##### Quality

- It stands under the three sliders, with one pill for each choice this camera supports: "4K", "1080p", and "4K, 60 frames" and "1080p, 60 frames" where the phone can.
- The first choice is 4K at 30 frames, or the best the camera has.
- The size in the summary changes with it.
- The choice is remembered.

##### Zoom

- Pinch the picture to zoom. There are no fixed zoom buttons.
- It uses the phone's own lenses, as far as the phone lets other apps use them.
- **Before a session,** the zoom, such as "2x", stands between the two texts above the slider. A tap on it returns to "1x".
- **During a session**
  - Pinching works too, but not while locked or on the black screen.
  - The number stands under the status, unless it is 1x.
- Flipping the camera returns to 1x.
- A screen reader can zoom in and out in steps.

##### Light

- If the light was on before a session, it is on for every clip.
- It rests with the camera while paused and during longer waits on the black screen, and comes back shortly before the next clip.
- It goes off when the session ends.

#### Words

- Summary: "**12 clips** · 3 min of video", "About 180 MB instead of 3.6 GB".
- With "Until I stop": "**12 clips an hour**".
- The size is worked out from the real recording quality. The numbers in the pictures are examples.

#### States and messages

| State | Shows |
|---|---|
| Before camera access | "Set up your shot", "Your video stays on this device." Button "Turn on camera" |
| Access refused | "Clipterval needs the camera and microphone to record." Button "Open settings". Start is off |
| Microphone only refused | "Clips will have no sound." Start still works |
| Microphone allowed just now | "Sound is on. Tap the record button when you are ready." |
| Uses more than is left | "This session uses 3 min. You have 1 min left, and it will still finish." |
| No minutes left | "No minutes left until 1 January." Main button becomes "Get more minutes" |
| Not enough storage | "Not enough space for this session. Free up 200 MB or choose fewer clips." Start is off |
| Battery below 20%, not charging | "Low battery. Plug in for long sessions." Start still works |
| Offline | Works with the last known balance. No message |
| Start failed | "The session could not start. Try again." |
| Nothing saved | "No clips were saved this time." |
| Camera failed | "The camera had a problem. Close other apps that use it, then open Clipterval again." |
| No clip could be recorded | "The camera could not record, so no clips were saved. Close other apps that use it, then try again." |
| Camera stopped answering | "The camera stopped answering. Close Clipterval fully and open it again." Start is off |

#### Sideways

- Holding the phone upright records vertical video, holding it sideways records horizontal.
  - The camera's whole picture is always kept.
  - There is no shape button, because the user does not want the picture cropped.
  - The real app must do this even when the phone's rotation lock is on.
- The controls turn with the phone.
- The record button stays on the same physical edge, so it is on the right after turning left and on the left after turning right.
- The slider sits on one line along the bottom of the picture, with the settings bar just below it.
- The settings bar stands off from the phone's edge, so a thumb can pull it, but stays low.

### 2. Recording

#### Layout

The picture stays exactly where it was, with the same [rules for controls](#on-the-picture). From top to bottom:

- Status.
- Large countdown, over the lower part of the picture.
  - 56 on the picture and 96 on the black screen, smaller for long times.
  - Digits of equal width.
- Row of marks, one per clip.
- Pause, Lock and Stop.

There is no "Save this moment" button, and no border around the picture.

#### Controls

##### Pause

- Pause ends the current clip early and keeps it.
- Resume carries on the countdown.
- Paused time does not count towards the session length.

##### Lock

- A small lock button sits beside Pause and Stop.
- While locked, every touch is ignored except holding "Hold to unlock" for a second and a half. It then says "Keep holding".
  - On the black screen too, so a tap does not brighten it while locked.
- A screen reader can unlock with one double tap.
- Pausing for heat, a call or leaving the app shows Resume without unlocking first.
- Android's back button does nothing while locked.

##### Stop

- It asks: "End this session? Your 3 clips are saved." with "End session" and "Keep recording".
- Android's back button asks the same question.
- Its fill is the text color, dark in light mode and cream in dark mode, never the main color. On the camera picture it is cream in both modes.

[Zoom](#zoom) and the [light](#light) are described under Record setup.

#### What happens

- Only a call that is answered pauses the session. A ringing phone does not.
- A finished session opens Session clips by itself.
- The black screen between clips is pure black in both modes, to save battery. Pause and Stop are muted on it.

#### Words

- "Recording clip 3" leaves out the total with "Until I stop".
- The status is never shown by color alone.

#### States and messages

| State | Large number | Status line |
|---|---|---|
| Getting ready | 10, counting down | "First clip starts in" |
| Recording | Seconds left in the clip | Record-color pill with a dot: "Recording clip 3 of 12" |
| Waiting | Time to next clip, "4:32" | "Next clip in", "3 of 12 saved" |
| Waiting, after 10 seconds | Same, on a black screen at low brightness, no preview | "Tap to brighten". Brightens by itself when a clip starts |
| Paused | "Paused" | "3 clips saved". Pause becomes Resume |
| Call answered | "Paused" | "Paused because of a call." |
| App left | "Paused" | "Paused because the app was interrupted." |
| Too hot | "Paused" | "Your phone is too hot. Let it cool, then tap Resume." |
| Locked | Same as before | Pause and Stop give way to "Hold to unlock" |
| Clip missed | Time to next clip | "Clip 3 was not recorded.", then "Next clip in". The count adds "2 missed", and the mark of a missed clip stays thin and unfilled |
| Camera stopped answering | Time to next clip | "The camera stopped answering. Stop, then close Clipterval fully and open it again." |
| Ending | None | "Saving", "Saving the last clip" |
| Storage full | Session ends | On Session clips: "Session ended early because your phone is full. 7 clips saved." |

#### Sideways

- Recording works upright and sideways.
- Each clip keeps the direction it started in. Turning the phone changes the next clip.
- Pause and Stop stack in the column on the right.
- The row of marks is hidden to make room.
- The countdown is smaller.

#### Screen reader

- It announces the start and end of each clip and the last 10 seconds before one, not every second.

### 3. Session clips

#### Layout

- **Cover on top**
  - A frame from the session, its date, "12 clips · 180 MB".
  - A named session shows its name, with the date below.
  - A pencil beside the name.
  - Back, and "Add clips".
- **Heading:** "Select clips", or "3 selected" once clips are ticked, with "Select all".
- **Clips,** in a mosaic of rounded tiles
  - In time order, left to right.
  - Rows repeat a pattern: one wide and two narrow, two narrow and one wide, then two. Leftover clips share the last row.
  - Every tile is the same height. Tiles may be as narrow as 72 on the smallest phones.
- **Each tile**
  - Duration at the bottom left, such as "0:15".
  - Round checkbox at the top right.
  - Horizontal clips show a small wide rectangle.
  - Clips kept after saving show "Saved".
- **Toolbar,** floating over the bottom edge. The list scrolls clear of it.
  - With nothing selected: "Suggested edit".
  - Once a clip is selected: "Compile 2", "Move", "Save" and "Delete" instead.

#### Controls

- "Add clips" records more into this session.
- Tapping the name or the pencil opens [Edit session](#edit-session).
- Tapping a checkbox selects. Tapping elsewhere on a tile opens the preview.
- "Select all" becomes "Clear" once all are ticked.

##### Move

- It opens "Move 2 clips to": "New session", then every other session.
- Clips keep their time and are placed in time order.
- "New session" is not offered when every clip in a session is selected.

##### Edit session

- Name: up to 40 letters. Empty goes back to the date. Going back keeps a typed name too.
- Cover picture.
- "Rotate all clips".
- "Move all clips to another session", which joins the two.
- "Delete session".
- "Done".

#### Words

- Delete clips: "Delete 5 clips? This can't be undone."
- Delete session: "Delete this session? Its 12 clips will be deleted too. This can't be undone."
- After saving: "5 clips saved. Delete them from Clipterval to free up 75 MB?" with "Delete copies" and "Keep".

#### States and messages

| State | Shows |
|---|---|
| Loading | Plain tiles in the same pattern |
| Empty | "No clips yet." Buttons "Record into this session", "Move clips here" and "Add videos from this device" |
| Moving clips to an empty session | "Move clips here" first explains: "Choose the clips to move", "Select them, tap Move, then choose this session." Buttons "Choose clips" and "Cancel" |
| No session to move to | "There is no other session yet." |
| Photo access refused | "Allow photo access to save your clips." Button "Open settings" |
| Saving fails part way | "3 of 5 clips saved. The rest are still selected. Check that your phone has space, then try again." |
| Ended by a crash | "This session ended early. 5 clips saved." Stays until closed |
| Clips missed | "11 clips could not be recorded. Another app may have used the camera." Stays until closed |
| Adding videos fails | "2 videos could not be added.", or "Your videos could not be opened. Try again." |
| Moving fails | "The clips could not be moved. They are still where they were. Try again." |
| Deleting fails | "Some clips could not be deleted. Try again." |
| Another change fails | "That did not work. Nothing was changed. Try again." |
| Already gone | "This session is no longer here.", "This clip is no longer here." |

### 4. Clip preview

#### Layout

- Full-screen player, black in both modes.
- The date, the length, and the clip's place, such as "3 of 12".
- Select, Rotate and Delete.
- A clip whose shape does not match the screen is shown whole, with black around it.

#### Controls

- Swipe, or use the previous and next buttons, to move between clips.
- **Rotate** turns the video a quarter turn each tap, and four taps bring it back.
  - The turn is kept everywhere: thumbnail, reels, saving and sharing.
  - The original recording is not changed.

#### States and messages

| State | Shows |
|---|---|
| A clip cannot play | "This clip can't be played." with Delete |

### 5. Make a reel

There are two ways to start, and both end in the same editor. Compile, Suggested edit and adding clips that were left out are all in the full app.

#### Layout

- **5a. Start,** for Suggested edit only
  - "Choose one or more sessions. We pick the clear, lively moments and put them in order."
  - Length: 15, 30 (default) or 60 sec.
  - Sessions to tick, with "Using 20 clips from 2 sessions".
  - Button "Make suggested edit".
- **5b. Editor,** one screen for both ways, asked for by the user on 27 December 2026 in place of the earlier one. It works like the editors in Instagram and CapCut. From top to bottom:
  - Back, the title, and the main button "Make reel" at the top right.
  - The big picture, in the shape of the finished reel. Everything plays here.
  - Play or pause, the time as "0:07 / 0:57", Undo and Redo.
  - The timeline: a ruler in seconds, and under it the clips as film strips with small gaps. Each shows its length, such as "4.4s". A line stays in the middle: light in dark mode, dark in light mode.
  - The tools, as icons with a word under them:
    - With no clip chosen: "Add clips", "Left out" and "Rotate reel".
    - With a clip chosen: "Split", "Rotate" and "Remove".
- **5c. Finished reel**
  - Player.
  - "Save to Photos" or "Save to Gallery", "Share" and "Edit".

#### Controls

##### Suggested edit and Compile

- **Suggested edit** sits directly on Session clips and Sessions.
  - The session it was opened from is already ticked. The user ticks one or more.
  - It uses every clip in the ticked sessions, in time order.
- **Compile** appears only after clips are selected.
  - It uses only the selected clips, in time order, and goes straight to the editor.

##### Watching

- **The whole reel:** with no clip chosen, Play starts from the line in the middle and plays the reel to its end, with sound. The timeline moves along.
- **Slide the timeline** to move through the reel. The picture follows.
- **One clip:** tap it in the timeline. It plays on its own from its start and stops at its end, and the time counts only that clip. Tap it again, or tap beside the clips, to go back to the whole reel.
- Tapping the big picture also plays and pauses.

##### Trim, split, order and rotate

- **Trim:** a chosen clip has a green frame with a handle at each end. Drag a handle to make the clip shorter or longer. The picture shows the point where it will be cut.
  - The shortest piece is 1 second.
  - The clip saved in the session never changes.
- **Split** cuts the chosen clip in two at the line. Each part must be at least 1 second. Closer to an end, "Split" is off.
- **Order:** hold a clip until it lifts, then drag it. While it is held, all clips become small tiles of the same size, so a long reel is easy to reorder.
- **Remove** takes a clip out of the reel only.
- **Add clips** opens clips from any session, grouped by session.
- **Rotate reel** turns every clip a quarter turn, so a 16:9 reel becomes 9:16 and back.
- **Rotate** turns only the chosen clip.
- Neither way of rotating changes the clips in the session.
- **Undo** steps back, and **Redo** steps forward again until the next change.

##### With a screen reader

- Each clip in the timeline is a button: "Clip 2 of 9, 4.4 sec". It also has the actions "Move earlier" and "Move later", so nothing needs dragging.
- The handles are "Start of the clip" and "End of the clip". They move in steps of half a second.
- The timeline's place is read as "Place in the reel" and moves in steps of a second.

##### Clips left out

- After a suggested edit, the tool "Left out" has a green badge with the number of clips. It opens "Left out", which first says how the edit was chosen (see "States and messages"), then: "Add any clip you want to keep. It makes your reel a little longer."
- Each clip shows its duration, its date when the clips are from several days, and why:
  - "Too dark"
  - "Too blurry"
  - "Too shaky"
  - "Did not fit the length"
  - "Could not be read"
- "Add" puts it in the reel at its place in time, and the button then reads "Added".
- With nothing left out, the tool is not there.

##### Not in the editor

No music, text, captions, stickers or filters. The [brief](../../01-shape/output/mvp-brief.md) leaves them out of the first version.

#### What happens

##### Shape of the reel

- The reel is 16:9 or 9:16, whichever most of its clips are. On a tie, the first clip decides.
- Nothing is ever cropped: a clip of the other shape is shown whole, with black around it.
- Straight cuts, original sound, no watermark.

##### How Suggested edit picks

Simple rules on the phone, no AI and no upload.

1. Skip parts that are too dark, blurry or shaky.
2. In each clip, take the 2 to 5 seconds with the most movement and sound. How long depends on the reel length and the number of clips.
3. Use as many clips as fit the length, spread across all the chosen sessions, in time order.
4. If everything is weak, use the middle of the clips rather than failing.
5. If too few clips are left to fill the length, the reel is shorter, never padded.

#### Words

- Leaving the editor: "Discard this edit?" with "Discard" and "Keep editing".
- Leaving a finished reel before it is saved: "Discard this reel? It is not saved on this phone or shared yet." with "Discard" and "Keep it". After sharing, "or shared" is left out.

#### States and messages

**5a. Start**

| State | Shows |
|---|---|
| No clips at all | "No clips yet. Record a session first." |
| No session ticked | "Choose at least one session." The button is off |
| Fewer than 3 clips | Suggested edit is off: "Needs at least 3 clips." |
| Not enough video for a length | That length is off, with "Add more clips for a longer edit." |
| Choosing moments | "Looking through your clips, 5 of 12" and Cancel |
| Looking failed | "We could not look through your clips. They are safe." Button "Try again" |

**5b. Editor**

| State | Shows |
|---|---|
| Some clips left out, on "Left out" | "We chose 7 of 12 clips.", then what applies: "3 were too dark, blurry or shaky.", "1 could not be read.", "1 did not fit the length." |
| All clips weak | A note under the title until it is closed: "Your clips are dark, blurry or shaky, so we used the middle of each." |
| No clip could be read | The same kind of note: "We could not look through your clips, so we used the middle of each." |
| Film strip not ready yet | The clip's still picture, repeated |
| A clip cannot be played | On the big picture: "This clip can't be played." |
| Every clip removed from the reel | "No clips in this reel. Tap Add clips to add some." "Make reel" is off |

**5c. Making and finished reel**

| State | Shows |
|---|---|
| Making | "Making your reel, 40%", "Keep the app open", and Cancel |
| Failed | "Your reel couldn't be made. Your clips are safe." Buttons "Try again" and "Back to the edit" |
| Not enough storage | "Free up 200 MB to make this reel." Same buttons |
| Photo access refused | "Allow photo access to save your reel." Button "Open settings" |
| Saving failed | "Your reel could not be saved. Check that your phone has space, then try again." |
| Sharing failed | "Sharing did not work. Save the reel, then share it from there." |

### 6. Sessions

#### Layout

Three parts on one scrolling screen, in the style of the user's camera roll reference:

1. **Sessions:** heading with "4 sessions · 540 MB", "New" and "All", then the [Deck](#deck).
2. **Make a reel:** one card, "Suggested edit". It opens with the session on the front cover ticked.
   - The card is green, and so is "New". "All" and "Select" keep the color of second buttons. Chosen by the user on 26 December 2026.
3. **[Recent clips](#recent-clips):** heading with the number of clips and "Select".

#### Controls

##### New session

- "New" asks for a name, which can be left empty. The button is "Create session".
- It then opens the new session.

##### Deck

- Large cards stacked behind each other, the newest in front, with page dots below.
- Each card shows a frame from the session, its date, then length, size and "12 clips". A named session shows its name first.
- Swiping left or right flips through the 10 newest and goes round without an end, both ways.
- Tapping opens Session clips.
- Swiping up opens the Grid.

##### Grid

- Swiping up on the cards, or tapping "All", opens "All sessions".
- It shows every session, two across, or one with very large text.
- Each shows its name or date, number of clips and size, and a pencil that opens [Edit session](#edit-session). A named one shows a short date, "25 Dec".
- Below them: "Clipterval is using 540 MB", or "No clips on this phone."
- Pulling down at the top, the arrow, or Android's back button returns to the Deck.

##### Recent clips

- **What it shows**
  - Clips from every session, newest first.
  - Date headings: "Today", "Yesterday", then the date.
  - While scrolling, the date of the clips at the top floats over them.
  - It opens as the same mosaic as [Session clips](#3-session-clips).
- **Select**
  - It shows the checkboxes and the Session clips toolbar, without "Suggested edit".
  - The user can pick clips from more than one session, then "Compile", "Move", "Save" or "Delete" them.
- **Filter**
  - A floating bar filters by Week, Month or All.
  - The list scrolls clear of it, so the last clip is never hidden.
- **Sizes.** A pinch changes the size of the clips, as in a phone's gallery. The last size is remembered.

  | Size | Duration on each clip | A tap ticks it while selecting | Grouped by |
  |---|---|---|---|
  | One clip across | Yes | On its checkbox | Date |
  | Mosaic | Yes | On its checkbox | Date |
  | Four across | No | Anywhere on the tile | Date |
  | Six across | No | Anywhere on the tile | Month |

- **The goal** is one smooth pinch through all sizes, like iPhone Photos ([not proven yet](#not-built-or-not-proven-yet)).
  - The clip under the fingers keeps its place.
  - Letting go settles on the nearest size.

#### States and messages

| State | Shows |
|---|---|
| Loading | One plain cover and plain tiles |
| Empty | "No sessions yet. Your clips will show up here." Buttons "Record your first session" and "New session" |
| One session | The cover alone, no stack and no dots |
| Nothing in the filter | "No clips this week." or "No clips this month." |
| Creating a session fails | "The session could not be made. Try again." |

#### Screen reader

- Each card in the Deck has a label with its position.
- It can go to the next or previous card.
- "All" reaches every session without swiping.

### 7. Sign in

#### Layout

A full screen, from top to bottom:

- "Get 10 free minutes a month. Your account keeps your minutes and purchases. Your videos stay on this phone."
- Continue with Apple ([not built yet](#not-built-or-not-proven-yet)).
- Continue with Google.
- Continue with email.
- "Continue without an account", with "5 free minutes a month instead of 10." below it.

#### What happens

- "Continue without an account" closes the screen, and the person can go on recording as a guest.
- With email, there are two steps:
  1. "Your email address", "We send you a 6-digit code. There is no password." Button "Send code".
  2. "Enter the code", "We sent it to name@example.com. It works for 10 minutes." Buttons "Sign in", "Send a new code" and "Use another email address".

#### Words

The email with the code:

- Subject: "123456 is your Clipterval code"
- Text: "Your code is 123456. It works for 10 minutes. If you did not ask for it, you can ignore this email. Never give the code to anyone."

#### States and messages

| State | Shows |
|---|---|
| New code sent | "A new code is on its way." |
| Wrong code | "That code didn't work. Check it or send a new one." |
| Too many tries | "Too many tries. Wait a few minutes, then try again." |
| Offline | "Connect to the internet to sign in." |
| Server trouble | "Something went wrong on our side. Try again in a moment." The same words are used on Get minutes and Account |

### 8. Get minutes

#### Layout

It opens without signing in. From top to bottom:

- **Balance:** "4 min left", "10 free minutes come back on 1 January", or "5 free minutes" for a guest.
- **For a guest:** the button "Sign in for 5 more free minutes".
- **Three cards**
  - "Watch an ad": "+3 min · 5 left this month" (the number left is [not built yet](#not-built-or-not-proven-yet)).
  - "60-minute pack": price, "Never expires".
  - "Unlimited": monthly and yearly prices, "No limit, no ads". Below it: "Renews automatically until you cancel in your App Store settings", or Google Play.
- **At the bottom:** "Restore purchases", Terms and Privacy.

Prices come from the store in the person's own currency.

#### States and messages

| State | Shows |
|---|---|
| Balance not known yet | "Your minutes show here once you are online." |
| Ad closed early | "Watch to the end to get your minutes." |
| No ad available | "No ads right now. Try again later." |
| No ads left this month | "No ads left until 1 January." |
| Payment cancelled | Returns to the screen, no message |
| Payment failed | "The payment didn't go through. You weren't charged." |
| Payment waiting for approval | "Waiting for approval. Your minutes will appear when it's done." |
| Offline | "Connect to the internet to get more minutes." |
| Subscribed | "Unlimited", "Renews on 5 February", or "Ends on 5 February" once cancelled, and "Manage subscription" ([not built yet](#not-built-or-not-proven-yet)). No ads or packs |

### 9. Account

#### Layout

From top to bottom:

- Minutes left and renewal date.
- "Sign in" and "Get minutes": two slim buttons side by side, or one below the other when large text needs the room.
- [Light or dark](#light-or-dark).
- Manage subscription, Restore purchases, Privacy policy, Terms, Contact support.
- Sign out, Delete account.

What shows for whom:

- **Signed out:** "Sign in".
- **Signed in:** "Sign out" and "Delete account", with "Signed in as name@example.com" above them.
- **A guest whose minutes are on our server:** "Delete my data" instead.

#### Controls

##### Light or dark

- "Light or dark": "Automatic", "Light" or "Dark".
- Light is the default, also on a phone in dark mode. Asked for by the user on 26 December 2026.
- Automatic has "Follows your phone." below it.
- The choice applies to the whole app at once and is remembered.
- It is not among the session settings on the camera screen.

#### Words

- **Sign out:** "Sign out? Your clips stay on this phone. Your minutes are here again when you sign back in."
- **Delete account:** "Delete your account? You'll lose your remaining minutes. Clips on this phone are not deleted."
  - A subscriber also sees "Cancel your subscription in the store first, or you'll still be charged." ([not built yet](#not-built-or-not-proven-yet))
- **Delete my data:** "Delete your data? You'll lose any minutes you bought. Clips on this phone are not deleted."

#### States and messages

| State | Shows |
|---|---|
| Deleting | "Deleting" on the button |
| Deleted | "Your account is deleted", or "Your data is deleted", and "Your clips are still on this phone." |
| Offline while deleting | "Not deleted yet", "Connect to the internet and try again." |
| Sign-in ended while deleting | "You've been signed out", "If your account is still there, sign in again to delete it." For a guest: "Nothing left to delete here", "This phone no longer has access to any data on our server." |
| Signed out by the server | "You've been signed out. Sign in again to see your minutes." |

## Acceptance checks

Each check keeps its number for good, because other files point to it. That is why the numbers are not in order here.

### Checks for Record setup

- **1.** On a fresh install, the first screen is Record setup with 15 seconds, 5 minutes and 1 hour, and no permission question appears until "Turn on camera" or the record button is tapped.
- **2.** The summary reads 12 clips and 3 min. Changing the gap to 10 minutes makes it 6 clips.
- **3.** Choosing 60-second clips with a 30-second gap moves the gap to 2 minutes.
- **4.** "Turn on camera" or the first tap on the record button asks for camera and microphone. Refusing the camera shows "Open settings".
- **21.** With 0 minutes, the main button reads "Get more minutes".
- **52.** On first opening, "Quality" shows 4K chosen. Choosing 1080p gives 1080p clips and a smaller size in the summary, and is still chosen after the app is reopened.
- **54.** An object at the very edge of the preview is also at the edge of the recorded clip, upright and sideways.
- **55.** The slider, its words and the record button have no box or dark gradient behind them. The picture fills the width or the free height of the screen, also on a small phone.
- **56.** Pinching the camera picture zooms in and out, and the next clip is recorded at that zoom. There are no zoom buttons. Tapping the zoom number returns to 1x.
- **57.** With the phone sideways, the words and icons on the camera screen are upright, and the settings bar can be pulled up with a thumb.

### Checks for Recording

- **5.** A session of 15 seconds, 30 seconds and 15 minutes saves 30 clips, each 14 to 16 seconds long.
- **6.** While recording, the screen shows a red pill with the words "Recording clip" and its number. While waiting, it shows the time to the next clip.
- **7.** Ten seconds into a wait, the preview goes black and the countdown stays. A tap brings the preview back, and it returns by itself for the next clip.
- **8.** The countdown can be read from 3 meters away, dimmed and bright.
- **9.** Pausing during a clip keeps the shorter clip. Resume continues the countdown from where it stopped.
- **10.** An answered phone call during a session pauses it, and clips recorded before the call are in Session clips. A call that only rings does not pause it.
- **11.** Closing the app by force during a session, then reopening it, shows the clips saved so far.
- **12.** A one-hour session at the default settings ends by itself with 12 clips on an iPhone and on an Android phone.
- **20.** A session started with 1 minute left and 3 minutes of clips finishes, and the balance then shows 0.
- **45.** A clip recorded with the phone sideways is a 16:9 video, and one recorded upright is 9:16. Both play the right way up in the phone's gallery.
- **46.** Turning the phone between two clips changes the shape of the next clip only. Every clip plays the right way up.
- **47.** With rotation lock on, clips recorded with the phone sideways are 16:9 and the right way up.
- **53.** While locked, tapping anywhere changes nothing. Holding "Hold to unlock" brings Pause and Stop back.
- **58.** With the light on, starting a session leaves it on during every clip, and it is off when the session has ended.
- **64.** While a clip records, there is no colored border around the picture. Sound, grid, light and settings are in the row at the top before a session, and gone during one.
- **65.** If another app holds the camera during a clip, the screen says which clip was not recorded, and Session clips says how many are missing.

### Checks for Session clips

- **13.** "Select all" ticks every clip, and "Clear" unticks them. The button shows the number selected.
- **14.** Saving 3 clips puts exactly those 3 in Photos or Gallery, and photo access is first asked for then.
- **15.** Choosing "Delete copies" after saving lowers the storage shown on Sessions, and the clips remain in the phone's gallery.
- **42.** Moving 2 clips to another session lowers the first by 2 and raises the other by 2, and both clips still play.
- **43.** Moving clips to "New session" creates it and offers a name. Deleting every clip in a session leaves it in the list, also after reopening the app. Moving every clip out of a session that was never named or created by hand removes it.
- **44.** A renamed session shows its new name on Sessions, "All" and Session clips, also after the app is closed and reopened.
- **50.** "Record into this session" adds the new clips to that session and does not create another one.

### Checks for Clip preview

- **48.** Tapping "Rotate" once turns the clip a quarter turn in the preview, its thumbnail, a reel and the file saved to the gallery, at full length and with sound.

### Checks for Make a reel

- **16.** Compile appears only when at least one clip is selected. With no changes, it makes one video with every selected clip in time order, with sound, that plays in the phone's gallery.
- **34.** In the editor, trimming a clip to 3 seconds, moving it first and removing another gives a reel that matches. The session's clips are unchanged.
- **35.** With a screen reader, every reorder can be done with "Move earlier" and "Move later", without dragging.
- **36.** A 30-second suggested edit of a 12-clip session lasts 27 to 33 seconds and opens in the editor.
- **37.** In a session with 3 clips filmed in the dark, those 3 are left out of the suggested edit, and the screen says so.
- **38.** Suggested edit works in airplane mode.
- **39.** A reel of horizontal clips is 16:9. "Rotate reel" makes it 9:16 with the whole picture still visible, and a second tap makes it 16:9 again.
- **40.** A person with 0 minutes and no subscription can use Compile and Suggested edit, and the minutes left do not change.
- **41.** Ticking two sessions in Suggested edit gives a reel with clips from both, in time order.
- **51.** With no clip chosen, Play in the editor plays every clip of a suggested or compiled reel once, in order, with the trims, splits and turns made so far, and lasts as long as the length shown.
- **67.** Tapping a clip in the timeline plays that clip alone, and tapping beside the clips goes back to the whole reel.
- **68.** Splitting a clip and removing one part gives a reel without that part. Undo and Redo step through both.
- **62.** "Left out" lists each clip that a suggested edit did not use, with its duration and the reason, and no time of day. "Add" puts it in the reel in time order.
- **66.** Leaving a finished reel that was not saved asks "Discard this reel?". "Keep it" stays on the reel.

### Checks for Sessions

- **31.** With three sessions, swiping the cards three times the same way shows each one and comes back to the first, in both directions. Tapping a card opens that session's clips. No card shows a time of day.
- **32.** "Recent clips" shows clips from more than one session, under date headings. At the two larger sizes each tile shows its duration, at the two smaller ones none does. No size shows a time of day. "Week" hides clips older than 7 days.
- **33.** The date on a cover can be read when the footage behind it is bright white.
- **49.** "New" creates a session with the typed name. It stays in the list with no clips, also after the app is reopened.
- **60.** Swiping up on the cards opens a grid with every session, also with more than 10. Android's back button returns to the cards.
- **61.** One pinch in Recent clips goes through all four sizes and back. The clip under the fingers stays there, and the app does not close. The size is kept after reopening.

### Checks for Sign in

- **17.** The first session runs without signing in. Starting a second one opens Sign in, and after "Continue without an account" the person can record it.
- **18.** Signing in works with Apple, Google and an email code on each platform that offers them.
- **19.** A new guest has 5 minutes. A guest who used 3 and then signs in for the first time has 7. The balance falls by clip time, not session time.
- **24.** Signing in on a second phone shows the same minutes and subscription, and none of the first phone's videos.

### Checks for Get minutes

- **22.** Watching an ad to the end adds 3 minutes. Closing it early adds none. After the fifth in a month, the card is off.
- **23.** A test purchase of the pack adds 60 minutes. A test subscription shows "Unlimited", and no ad card appears.
- **30.** No ad appears anywhere except after tapping "Watch an ad".

### Checks for Account

- **25.** "Delete account" removes the account, signs out, and leaves the clips on the phone.
- **59.** Choosing "Light", "Dark" or "Automatic" in Account changes the app at once and is kept after reopening. Around the camera picture it is then beige in light mode and black in dark mode.

### Checks for the whole app

- **26.** In airplane mode, a signed-in person can record, review, save and make a reel.
- **27.** At the largest system text size, every button can be reached and no text is cut off.
- **28.** With VoiceOver or TalkBack, a person can start a session, stop it, select a clip and save it.
- **29.** Every screen can be read in light and dark mode.
- **63.** In the test build, each part that is not ready shows "Not connected in this test version". In the store build, those words and the "Test version" card appear nowhere.

## Notes for builders and later stages

Nothing here needs the user's approval.

### Not built or not proven yet

- Continue with Apple. It must be there before the App Store version.
- The number of ads left this month on Get minutes.
- "Manage subscription".
- The warning to a subscriber who deletes their account.
- The smooth pinch in [Recent clips](#recent-clips). This file describes what it should do, not that it works yet.

### Earlier look

- The [prototype](mvp-prototype.html) ([online copy](https://clipterval-prototype.vercel.app)) and [mvp-screens.html](mvp-screens.html) show the earlier look and are kept only for reference.
- The other main colors in the prototype were only for comparison.

### For 03-architecture

- How recording, storage and heat hold up over an hour, tested first on real phones.
- Counting minutes offline, and stopping repeat first sessions by reinstalling.
- Whether ads need a tracking question on iPhone or a consent form in some countries.
- Whether Apple allows sign-in to be required for buying minutes.
- Measuring darkness, blur, shake, movement and sound on the phone, and how long 12 clips take on an older phone.
- Turning Compile, Suggested edit, ads and each package on or off, and leaving them out of a build.
