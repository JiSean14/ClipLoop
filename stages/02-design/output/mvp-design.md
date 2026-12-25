# Design: mvp

Status: approved by the user on 25 December 2026, with sage as the main color and no box around the camera controls. The user starts 03-architecture in a new session.

From the [approved brief](../../01-shape/output/mvp-brief.md). The look to build is the working [prototype](mvp-prototype.html): open the file in a browser, or use the [online copy](https://clipterval-prototype.vercel.app) on a phone. The [light](mvp-screens-light.png) and [dark](mvp-screens-dark.png) drawings show an earlier look and are kept only for history. If the prototype and this file disagree, this file wins.

## Screens

The app opens on the camera. There are no tabs: the thumbnail beside the record button opens Sessions, the person icon opens Account, and the minutes button opens Get minutes. Changed on 25 December 2026 after the user asked for a sleeker first screen.

| # | Screen | Purpose | Reached from |
|---|---|---|---|
| 1 | Record setup | Choose clip duration, interval gap and session length. See expected clips, storage saved and minutes left. Start | Opens first, or the camera icon on 6 |
| 2 | Recording | Framed camera, countdown or "Recording clip 3", Pause and Stop | Record button on 1 |
| 3 | Session clips | Mosaic of clips with their times. Select, save to phone, make a reel | Stop on 2, or a session on 6 |
| 4 | Clip preview | Play one clip, select or delete it | A clip on 3 |
| 5 | Make a reel | Compile by hand or start from a suggested edit, then edit, save or share | "Suggested edit", or select clips then "Compile", on 3 or 6 |
| 6 | Sessions | Past sessions as stacked covers, recent clips from all of them, storage used | Thumbnail on 1 |
| 7 | Sign in | Create an account or sign in | Second session, or Get minutes |
| 8 | Get minutes | Watch an ad, buy a pack, subscribe, restore purchases | Minutes left on 1, or Account |
| 9 | Account | Minutes and renewal date, subscription, privacy policy, sign out, delete account | Person icon on 1 or 6 |

## Main flow

Record setup → Recording → Session clips → save selected clips, or make a reel.

First run opens on Record setup with sensible defaults and no tutorial. Camera and microphone access are asked for when the person taps "Turn on camera" or the record button, and photo access on the first save.

## Approved choices

1. **Session length is a setting.** The expected number of clips cannot be worked out without it. Default 1 hour, with "Until I stop" as a choice, which shows clips per hour instead.
2. **The first session needs no sign-in.** Sign-in is asked for before the second session. People see the app work first, and Apple's review rules discourage forcing sign-in before an app can be used.
3. **The screen dims between clips** to save battery and heat, with the countdown still readable. A tap brings it back.
4. **Ads appear only on Get minutes,** when the user chooses one. Never during or right after recording.

## Rules behind the screens

- **Interval gap** is measured from the start of one clip to the start of the next. 15 seconds every 5 minutes for 1 hour is 12 clips, or 3 minutes.
- **Choices.** Clip duration: 5, 10, 15, 30 or 60 seconds. Interval gap: 30 seconds, 1, 2, 5, 10 or 15 minutes. Session length: 15 or 30 minutes, 1, 1.5, 2 or 3 hours, or until I stop. Defaults: 15 seconds, 5 minutes, 1 hour. The last choices are remembered.
- The gap must be at least 15 seconds longer than the clip. A longer clip moves the gap up to the next choice that fits, and the summary changes with it.
- **Minutes.** A session can start with any minutes left, and always finishes. The balance stops at zero and never goes below. First-session minutes count once the person signs in.
- **Pause** ends the current clip early and keeps it. Resume carries on the countdown. Paused time does not count towards the session length.
- **Saved means saved.** Each clip is stored as soon as it ends, so a crash loses at most the clip being recorded.
- Clips live inside the app until saved to the phone's gallery. Deleting the app deletes them.

## Screens in detail

### 1. Record setup

The camera preview fills almost the whole screen in a rounded frame, with a thin grid. Over its lower edge sit **one** slider, "One clip every 5 min", with "12 clips, 3 min of video" beside it, and small buttons for sound, grid, light (where the phone has one) and settings.

**No box around the controls,** chosen by the user on 25 December 2026. The record button and the buttons beside it sit straight on the screen background. The prototype can still show the box version, for comparison only.

Below the frame: thumbnail of the last session, record button, flip camera. Dragging this area up, tapping its handle or tapping settings raises a panel with all three sliders and the summary. The panel grows out of the controls and keeps the screen's background color.

**Upright or sideways.** There is no shape button, because the user does not want the picture cropped. Holding the phone upright records vertical video, holding it sideways records horizontal, and the camera's whole picture is always kept. The real app must do this even when the phone's rotation lock is on.

The camera screen turns with the phone. The record button stays on the same physical edge, so it is on the right after turning left and on the left after turning right. The slider sits on one line along the bottom of the picture.

**Slider.** A thin ruler line with small ticks, a dot at each choice and a tall yellow marker at the current one. The large value above it changes while dragging.

**Quality.** Approved by the user on 25 December 2026. Under the three sliders in the panel, "Quality" shows one pill for each choice this camera supports: "4K", "1080p", and "4K, 60 frames" and "1080p, 60 frames" where the phone can. The first choice is 4K at 30 frames, or the best the camera has. The size in the summary changes with it. The choice is remembered.

- Summary: "**12 clips** · 3 min of video", "About 180 MB instead of 3.6 GB". With "Until I stop": "**12 clips an hour**". The size is worked out from the real recording quality; the drawing's numbers are examples.
- Main button: a rounded square with a red dot, read out as "Start session". Minutes button: "10 min".

| State | Shows |
|---|---|
| Before camera access | "Set up your shot", "Your video stays on this device." Button "Turn on camera" |
| Access refused | "Clipterval needs the camera and microphone to record." Button "Open settings". Start is off |
| Microphone only refused | "Clips will have no sound." Start still works |
| Uses more than is left | "This session uses 3 min. You have 1 min left, and it will still finish." |
| No minutes left | Main button becomes "Get more minutes" |
| Not enough storage | "Not enough space for this session. Free up 200 MB or choose fewer clips." Start is off |
| Battery below 20%, not charging | "Low battery. Plug in for long sessions." Start still works |
| Offline | Works with the last known balance. No message |

### 2. Recording

The camera frame stays exactly where it was. The status is at the top, the large countdown sits over the lower part of the frame, and below it are a row of marks, one per clip, then Pause and Stop. No other controls. Works upright and sideways; each clip keeps the direction it started in, and turning the phone changes the next clip. Sideways, Pause and Stop stack in the column on the right.

| State | Large number | Status line |
|---|---|---|
| Getting ready | 10, counting down | "First clip starts in" |
| Recording | Seconds left in the clip | Record-color pill with a dot: "Recording clip 3 of 12". The frame gets a record-color border |
| Waiting | Time to next clip, "4:32" | "Next clip in", "3 of 12 saved" |
| Waiting, after 10 seconds | Same, on a black screen at low brightness, no preview | "Tap to brighten". Brightens by itself when a clip starts |
| Paused | "Paused" | "3 clips saved". Pause becomes Resume |
| Call answered | "Paused" | "Paused because of a call." |
| App left | "Paused" | "Paused because the app was interrupted." |
| Locked | Same as before | Pause and Stop give way to "Hold to unlock" |
| Too hot | "Paused" | "Your phone is too hot. Let it cool, then tap Resume." |
| Storage full | Session ends | On Session clips: "Session ended early because your phone is full. 7 clips are saved." |

**Lock.** Approved by the user on 25 December 2026. A small lock button sits beside Pause and Stop. While locked, every touch is ignored except holding "Hold to unlock" for a second and a half. It then says "Keep holding". A screen reader can unlock with one double tap. Pausing for heat, a call or leaving the app shows Resume without unlocking first. Android's back button does nothing while locked.

Only a call that is answered pauses the session. A ringing phone does not.

"Recording clip 3" leaves out the total with "Until I stop". Stop asks: "End this session? Your 3 clips are saved." with "End session" and "Keep recording". A finished session opens Session clips by itself. The status is never shown by color alone.

### 3. Session clips

A cover on top shows a frame from the session, "Thursday 25 Dec", "9:00 AM · 12 clips · 180 MB", Back and "Add clips", which records more into this session. A named session shows its name, with the date below. Tapping the name, or the pencil beside it, opens "Edit session". Below it, "3 selected" and "Select all", which becomes "Clear" once all are ticked.

Clips fill a mosaic of rounded tiles in time order, left to right. Rows repeat a pattern: one wide and two narrow, two narrow and one wide, then two. Leftover clips share the last row. Every tile is the same height. Tiles may be as narrow as 72 on the smallest phones. Each has its start time at the bottom left and a round checkbox at the top right; clips cut short also show their length, and horizontal clips show a small wide rectangle. Tapping the checkbox selects, tapping elsewhere opens the preview. The toolbar floats over the bottom edge, and the list scrolls clear of it.

- Heading "Select clips" with "Select all". With nothing selected, the floating bar shows "Suggested edit". Once a clip is selected, it shows "Compile 2", "Move", "Save" and "Delete" instead. Delete asks: "Delete 5 clips? This can't be undone."
- **Move** opens "Move 2 clips to": "New session", then every other session. Clips keep their time and are placed in time order. A session left with no clips is removed, unless the user created it. "New session" is not offered when every clip in a session is selected.
- **Edit session** has: name (up to 40 letters, empty goes back to the date), cover picture, "Rotate all clips", "Move all clips to another session", which joins the two, and "Delete session".
- After saving: "5 clips saved. Delete them from Clipterval to free up 75 MB?" with "Delete copies" and "Keep". Kept clips show "Saved".

| State | Shows |
|---|---|
| Loading | Plain tiles in the same pattern |
| Empty | "No clips yet." Buttons "Record into this session", "Move clips here" and "Add videos from this device" |
| Photo access refused | "Allow photo access to save your clips." Button "Open settings" |
| Saving fails part way | "3 of 5 clips saved. Your phone is full." The unsaved clips stay selected |
| Ended by a crash | "This session ended early. 5 clips are saved." |

### 4. Clip preview

Full-screen player, dark in both modes like Recording, with time, length, Select, Rotate and Delete. **Rotate** turns the video a quarter turn each tap, and four taps bring it back. The turn is kept everywhere: thumbnail, reels, saving and sharing. The original recording is not changed. A clip whose shape does not match the screen is shown whole, with black around it. Swipe, or use the previous and next buttons, to move between clips. If a clip cannot play: "This clip can't be played." with Delete.

### 5. Make a reel

Both ways end in the same editor. "Suggested edit" sits directly on Session clips and Sessions. "Compile" appears only after clips are selected, as the user asked.

**5a. Start.** Suggested edit opens a sheet, where the user ticks one or more sessions: "Using 20 clips from 2 sessions". The session it was opened from is already ticked. It uses every clip in the ticked sessions, in time order. Compile uses only the selected clips, in time order, and goes straight to the editor.

- "Suggested edit": "Choose one or more sessions. We pick the clear, lively moments and put them in order." Length: 15, 30 (default) or 60 sec. Button "Make suggested edit".
- "Compile": "Choose, order and trim the clips yourself."

**5b. Editor.** The chosen clip plays on top, with "Preview 0:30" and "Rotate reel" below it, then a strip of clips in order, and controls for the chosen clip.

- Shape: the reel is 16:9 or 9:16, whichever most of its clips are. On a tie, the first clip decides. Nothing is ever cropped: a clip of the other shape is shown whole, with black around it.
- **Rotate reel** turns every clip a quarter turn, so a 16:9 reel becomes 9:16 and back. "Rotate", beside "Remove", turns only the chosen clip. Neither changes the clips in the session.
- Trim: two handles over the clip, with "Using 3.3 of 15 sec". The shortest piece is 1 second. The clip saved in the session never changes.
- Order: drag in the strip, or use "Earlier" and "Later". "Remove" takes a clip out of the reel only. The plus tile adds clips from any session, grouped by session. "Undo" steps back.
- **Preview** plays the whole reel from start to finish, with sound, before it is made. It shows "Clip 2 of 9" and the time, with a slider to skip to any point, play and pause, and buttons for the previous and next clip. It stops at the end. Closing it returns to the editor with the clip just seen already chosen. "Make reel" is there too.
- Main button: "Make reel". Leaving asks "Discard this edit?" with "Discard" and "Keep editing".

**5c. Finished reel.** Player, "Save to Photos" or "Save to Gallery", "Share" and "Edit". Straight cuts, original sound, no watermark. Compile and Suggested edit are free for everyone and use no minutes.

**How Suggested edit picks.** Simple rules on the phone, no AI and no upload.

1. Skip parts that are too dark, blurry or shaky.
2. In each clip, take the 2 to 5 seconds with the most movement and sound. How long depends on the reel length and the number of clips.
3. Use as many clips as fit the length, spread across all the chosen sessions, in time order.
4. If everything is weak, use the middle of the clips rather than failing. If too few clips are left to fill the length, the reel is shorter, never padded.

| State | Shows |
|---|---|
| Choosing moments | "Looking through your clips, 5 of 12" and Cancel |
| Some clips skipped | In the editor: "9 of 12 clips used. 3 were too dark, blurry or shaky." |
| All clips weak | "Your clips are dark or shaky, so we used the middle of each." |
| No session ticked | "Choose at least one session." The button is off |
| Fewer than 3 clips | Suggested edit is off: "Needs at least 3 clips." |
| Not enough video for a length | That length is off |
| Making | "Making your reel, 40%", "Keep the app open", and Cancel |
| Failed | "Your reel couldn't be made. Your clips are safe." Button "Try again" |
| Not enough storage | "Free up 200 MB to make this reel." |

### 6. Sessions

Three parts on one scrolling screen, in the style of the user's camera roll reference.

- **Sessions.** Heading with "4 sessions · 540 MB", "New" and "All". "New" asks for a name, which can be left empty, and opens the new session. While recording into a chosen session, the camera screen shows its name at the top. A large cover card for the newest session: a frame from it, "Thursday 25 Dec", time, length, size and "12 clips". Older sessions show as cards stacked behind it, with page dots below. Swiping moves between the 10 newest, tapping opens Session clips.
- **Make a reel.** One card, "Suggested edit". It opens with the session on the front cover ticked.
- **Recent clips.** "Select" lets the user pick clips, from more than one session if they like, then "Compile", "Move", "Save" or "Delete" them. The heading shows the number of clips. The same mosaic as Session clips, newest first, with clips from every session. "Select" shows the checkboxes and the Session clips toolbar, without the reel button. A floating bar filters by Week, Month or All, and the list scrolls clear of it, so the last clip is never hidden.

"All" opens a plain list of every session with thumbnail, date, clip count, length and size. A pencil on each opens "Edit session", where it can also be deleted, after asking.

| State | Shows |
|---|---|
| Loading | One plain cover and plain tiles |
| Empty | "No sessions yet. Your clips will show up here." Button "Record your first session" |
| One session | The cover alone, no stack and no dots |
| Nothing in the filter | "No clips this week." or "No clips this month." |

### 7. Sign in

Sheet: "Sign in to keep recording. Your account keeps your minutes and purchases. Your videos stay on this phone." Buttons: Continue with Apple, Continue with Google, Continue with email (a 6-digit code). "Not now" closes it; saved clips stay usable. Offline: "Connect to the internet to sign in." Wrong code: "That code didn't work. Check it or send a new one."

### 8. Get minutes

Balance at the top: "4 min left", "10 free minutes come back on 1 January". Then three cards.

- "Watch an ad": "+3 min · 5 left this month".
- "60-minute pack": price, "Never expires".
- "Unlimited": monthly and yearly prices, "No limit, no ads". Below it: "Renews automatically until you cancel in your App Store settings", or Google Play.
- "Restore purchases", Terms and Privacy at the bottom. Prices come from the store in the person's own currency.

| State | Shows |
|---|---|
| Ad closed early | "Watch to the end to get your minutes." |
| No ad available | "No ads right now. Try again later." |
| No ads left this month | "No ads left until 1 January." |
| Payment cancelled | Returns to the screen, no message |
| Payment failed | "The payment didn't go through. You weren't charged." |
| Payment waiting for approval | "Waiting for approval. Your minutes will appear when it's done." |
| Offline | "Connect to the internet to get more minutes." |
| Subscribed | "Unlimited" with the renewal date and "Manage subscription". No ads or packs |

### 9. Account

Minutes left and renewal date, Get minutes, Manage subscription, Restore purchases, Privacy policy, Terms, Contact support, Sign out, Delete account. Signed out: the sign-in buttons, plus the privacy, terms and support links.

Delete account: "Delete your account? You'll lose your remaining minutes. Clips on this phone are not deleted." A subscriber also sees "Cancel your subscription in the store first, or you'll still be charged."

## iPhone and Android

- Sheets, alerts and menus use each platform's own component. The ruler slider is custom and must still work with a screen reader. Android's back button on Recording asks the same question as Stop.
- "Photos" on iPhone, "Gallery" on Android. Times follow the phone's 12 or 24-hour setting.

## Look

DM Sans on both platforms, bundled with the app (free license) and scaled with the user's text size. Icons: Lucide (free license). New theme values:

**Main color: sage,** chosen by the user on 25 December 2026. The other colors in the prototype were only for comparison.

| Value | Light | Dark | Used for |
|---|---|---|---|
| `text` | `#332C28` | `#F0E6DA` | Text |
| `background` | `#F0E6DA` | `#211B17` | Screens |
| `backgroundElement` | `#FBF7F1` | `#302823` | Cards |
| `backgroundSelected` | `#E3D5C5` | `#4F443C` | Pills, second buttons, slider tracks |
| `textSecondary` | `#5F534A` | `#C4B5A6` | Second lines |
| `border` | `#8A7B6E` | `#94857A` | Checkboxes and controls |
| `accent` | `#4C6B5C` | `#8FBBA5` | Main buttons, ticked clips, active filter |
| `onAccent` | `#FFFFFF` | `#211B17` | Text on `accent` |
| `record` | `#B93A1E` | `#FF8A6B` | Recording states only |
| `onRecord` | `#FFFFFF` | `#211B17` | Text on `record` |
| `marker` | `#A8700A` | `#F2C14E` | Slider marker and finished-clip marks. On video, always the dark value |

The palette follows the user's pet camera reference: its cream is the background, and its charcoal is warmed towards brown. Its sage `#6D9A84` gives white text only 3.2:1, so light mode uses a deeper shade of it. Stop uses the text color as its fill, dark in light mode and cream in dark mode, never the main color. On the dimmed screen both buttons are muted. The Apple and Google buttons follow those companies' own button rules. The dimmed waiting screen stays pure black to save battery.

Text on a cover or tile always sits on a dark layer or a solid dark chip, so it stays readable over any footage. The stack of covers has a screen reader label with its position, and "All" reaches every session without swiping.

Text pairs measure at least 4.5:1, and control borders at least 3:1. Corners: 12 small, 20 cards, 28 camera frame, full for pills. Touch targets: at least 48, Pause and Stop at least 64 high. Countdown: 72, tabular digits.

**Accessibility.** At the largest text size, screens scroll, the mosaic becomes two equal columns, and the main button stays reachable. The screen reader announces the start and end of each clip and the last 10 seconds before one, not every second. Sliders can be adjusted by a screen reader. Main buttons sit in the lower half. With reduced motion on, nothing pulses.

## Acceptance checks

1. On a fresh install, the first screen is Record setup with 15 seconds, 5 minutes and 1 hour, and no permission question appears until "Turn on camera" or the record button is tapped.
2. The summary reads 12 clips and 3 min. Changing the gap to 10 minutes makes it 6 clips.
3. Choosing 60-second clips with a 30-second gap moves the gap to 2 minutes.
4. "Turn on camera" or the first tap on the record button asks for camera and microphone. Refusing the camera shows "Open settings".
5. A session of 15 seconds, 30 seconds and 15 minutes saves 30 clips, each 14 to 16 seconds long.
6. While recording, the screen shows a red pill with the words "Recording clip" and its number. While waiting, it shows the time to the next clip.
7. Ten seconds into a wait, the preview goes black and the countdown stays. A tap brings the preview back, and it returns by itself for the next clip.
8. The countdown can be read from 3 meters away, dimmed and bright.
9. Pausing during a clip keeps the shorter clip. Resume continues the countdown from where it stopped.
10. An answered phone call during a session pauses it, and clips recorded before the call are in Session clips.
11. Closing the app by force during a session, then reopening it, shows the clips saved so far.
12. A one-hour session at the default settings ends by itself with 12 clips on an iPhone and on an Android phone.
13. "Select all" ticks every clip, and "Clear" unticks them. The button shows the number selected.
14. Saving 3 clips puts exactly those 3 in Photos or Gallery, and photo access is first asked for then.
15. Choosing "Delete copies" after saving lowers the storage shown on Sessions, and the clips remain in the phone's gallery.
16. Compile appears only when at least one clip is selected. With no changes, it makes one video with every selected clip in time order, with sound, that plays in the phone's gallery.
17. The first session runs without signing in. Starting a second one opens Sign in, and "Not now" still lets the person view and save clips.
18. Signing in works with Apple, Google and an email code on each platform that offers them.
19. A new account shows 10 minutes less the first session's clips. The balance falls by clip time, not session time.
20. A session started with 1 minute left and 3 minutes of clips finishes, and the balance then shows 0.
21. With 0 minutes, the main button reads "Get more minutes".
22. Watching an ad to the end adds 3 minutes. Closing it early adds none. After the fifth in a month, the card is off.
23. A test purchase of the pack adds 60 minutes. A test subscription shows "Unlimited", and no ad card appears.
24. Signing in on a second phone shows the same minutes and subscription, and none of the first phone's videos.
25. "Delete account" removes the account, signs out, and leaves the clips on the phone.
26. In airplane mode, a signed-in person can record, review, save and make a reel.
27. At the largest system text size, every button can be reached and no text is cut off.
28. With VoiceOver or TalkBack, a person can start a session, stop it, select a clip and save it.
29. Every screen can be read in light and dark mode.
30. No ad appears anywhere except after tapping "Watch an ad".
31. With three sessions, swiping the cover shows each one, and tapping it opens that session's clips.
32. "Recent clips" shows clips from more than one session. "Week" hides clips older than 7 days.
33. The date on a cover can be read when the footage behind it is bright white.
34. In the editor, trimming a clip to 3 seconds, moving it first and removing another gives a reel that matches. The session's clips are unchanged.
35. Every reorder can be done with "Earlier" and "Later", without dragging.
36. A 30-second suggested edit of a 12-clip session lasts 27 to 33 seconds and opens in the editor.
37. In a session with 3 clips filmed in the dark, those 3 are left out of the suggested edit, and the screen says so.
38. Suggested edit works in airplane mode.
39. A reel of horizontal clips is 16:9. "Rotate reel" makes it 9:16 with the whole picture still visible, and a second tap makes it 16:9 again.
40. A person with 0 minutes and no subscription can use Compile and Suggested edit, and the minutes left do not change.
41. Ticking two sessions in Suggested edit gives a reel with clips from both, in time order.
42. Moving 2 clips to another session lowers the first by 2 and raises the other by 2, and both clips still play.
43. Moving clips to "New session" creates it and offers a name. Moving every clip out of a session removes that session.
44. A renamed session shows its new name on Sessions, "All" and Session clips, also after the app is closed and reopened.
45. A clip recorded with the phone sideways is a 16:9 video, and one recorded upright is 9:16. Both play the right way up in the phone's gallery.
46. Turning the phone between two clips changes the shape of the next clip only. Every clip plays the right way up.
47. With rotation lock on, clips recorded with the phone sideways are 16:9 and the right way up.
48. Tapping "Rotate" once turns the clip a quarter turn in the preview, its thumbnail, a reel and the file saved to the gallery, at full length and with sound.
49. "New" creates a session with the typed name. It stays in the list with no clips, also after the app is reopened.
50. "Record into this session" adds the new clips to that session and does not create another one.
51. "Preview" in the editor plays every clip of a suggested or compiled reel once, in order, with the trims and turns made so far, and lasts as long as the length shown.
52. On first opening, "Quality" shows 4K chosen. Choosing 1080p gives 1080p clips and a smaller size in the summary, and is still chosen after the app is reopened.
53. While locked, tapping anywhere changes nothing. Holding "Hold to unlock" brings Pause and Stop back.

## For 03-architecture

- How recording, storage and heat hold up over an hour, tested first on real phones.
- Counting minutes offline, and stopping repeat first sessions by reinstalling.
- Whether ads need a tracking question on iPhone or a consent form in some countries.
- Whether Apple allows sign-in to be required for buying minutes.
- Measuring darkness, blur, shake, movement and sound on the phone, and how long 12 clips take on an older phone.
- Turning Compile, Suggested edit, ads and each package on or off, and leaving them out of a build.
