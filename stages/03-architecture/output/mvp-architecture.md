# Architecture: mvp

Status: reviewed for security, waiting for the user's approval. Security review: [mvp-security.md](mvp-security.md).

From the [approved design](../../02-design/output/mvp-design.md). Numbers like "check 12" are its acceptance checks.

**In short.** Recording, editing and saving happen on the phone and work offline. A small server knows only who someone is, their minutes and their purchases. It never receives video.

## The system

```mermaid
flowchart LR
  subgraph phone["On the phone: works offline"]
    db[("Phone database<br/>sessions, clips, runs")] --- app["Clipterval app<br/>screens, recorder,<br/>video tools"]
    files[["Clip files<br/>copied to the gallery on save"]] --- app
    keys["Secure storage<br/>sign-in tokens"] --- app
  end
  app -->|"watch an ad"| ads["AdMob"]
  app -->|"buy"| rc["RevenueCat,<br/>App Store, Google Play"]
  app -->|"minutes used"| fn["Server functions"]
  app -->|"sign in"| auth["Sign-in"]
  ads -->|"ad finished"| fn
  rc -->|"purchase changed"| fn
  subgraph server["Supabase: never receives video"]
    fn --> sdb[("Server database<br/>accounts, minutes,<br/>purchases")]
    auth --> sdb
  end
  auth --> helpers["Apple, Google,<br/>Resend for email codes"]
```

The app and the server share one thing: a finished recording run, as its ID, seconds and end time. Everything about sessions and clips stays on the phone.

## Decisions by the user, 25 December 2026

| Question | Choice | Other option | Cost | Leaving it |
|---|---|---|---|---|
| Accounts and server (checks 18, 19, 24, 25) | Supabase | Firebase: near free at small scale, but no built-in 6-digit email code was found | [Free](https://supabase.com/pricing) for testing, but it pauses after a quiet week. Pro is 25 USD a month from launch | Moderate: standard Postgres database, but sign-in would need moving |
| Purchases (check 23) | RevenueCat | `expo-iap`: no fee, but we build receipt, renewal and refund checks for two stores | [Free](https://www.revenuecat.com/pricing) to 2,500 USD of sales a month, then 1% | Moderate: the stores hold the purchases, our server holds the minutes |
| Ads (check 22) | AdMob | Unity LevelPlay: more networks, more companies receiving data | No fee | Easy: one screen and one server address |
| Using the app without an account | Guest option, 5 minutes a month. Accounts keep 10 | Require sign-in | None | Easy |

Sign-in codes also need an email sender, because Supabase's own is limited to [2 emails an hour](https://supabase.com/docs/guides/auth/rate-limits). Resend is [free](https://resend.com/pricing) to 3,000 a month and 100 a day. Brevo also works, and switching is one setting. It needs a web domain we own, usually 10 to 20 USD a year.

Prices came from search results, because the providers' pages are blocked here. Check each live page before paying.

## Send back to 02-design

The guest option changes the approved design. `ux-designer` should update these, and the user approves them, before piece 6 is built.

- **Why:** Apple's [guideline 5.1.1(v)](https://developer.apple.com/app-store/review/guidelines/#data-collection-and-storage) says an app without significant account features must work without a login. Requiring one to keep recording or to buy risks rejection.
- **Sign in (screen 7):** add "Continue without an account", with "5 free minutes a month instead of 10". It is also offered after signing out or deleting an account, with this phone's use this month still counted.
- **Guest minutes:** the first session counts towards the 5. Signing in raises the month's total to 10, less what was already used.
- **Get minutes (8):** opens without signing in. Before a guest buys: "Sign in to keep these minutes if you lose or change your phone."
- **Get minutes, after an ad or purchase:** an "Adding your minutes" state is missing. The server's confirmation can take a moment.
- **Account (9):** a guest version, with "Delete my data" once a guest has a server record. Add "Ad privacy choices", shown where Google's form requires it. The sign-out message says clips stay visible on this phone.
- **Checks to change:** 17 (the new button) and 21 (0 minutes also applies to guests). **Add:** a guest gets 5 minutes; signing in after using 3 shows 7; a guest can buy a pack and keeps it after signing in.
- **Android:** Apple sign-in is offered on iPhone only. Someone who used it, above all with a hidden email, cannot reach that account from Android. The sign-in sheet should not promise otherwise.
- **Android photo permission:** Android 10 and later asks nothing when an app saves its own videos, so the question in check 14 appears on iPhone only.

## Data

### On the phone

Kept until the person deletes it or removes the app, unless stated.

| Data | Where | Notes |
|---|---|---|
| Clips and cover images | App's private documents folder | Left out of iCloud and Android backups and Android phone-to-phone transfer, so "Your videos stay on this phone" is true |
| Sessions, clips, recording runs, setup choices | `expo-sqlite` | See below. The database is left out of backups too, so a restored phone never lists missing clips |
| Last known balance | `expo-sqlite` | Marked with whose it is. Replaced at each server reply, removed on sign-out |
| Sign-in tokens, "first session used", minutes used on this phone this month | `expo-secure-store`, this device only | On iPhone these usually survive a reinstall. On Android they do not |
| Reel being made | Cache folder | Removed when the reel screen closes. Unsaved edits are not kept |

- `sessions`: id, name, cover clip, created by user or not, created at.
- `clips`: id, session, run, file name, start time, length, width, height, quarter turns, size, cut short, recorded or added from the phone, saved at. Only the file **name** is stored, because the folder's full path changes on iPhone.
- `runs`: id, session, state, clips expected, seconds recorded, ended at, end reason, owner (an account or "guest"), sent to server. One run is one press of Start. "Record into this session" adds a run to an existing session.

#### Tables and relations on the phone

```mermaid
erDiagram
  sessions ||--o{ clips : "holds"
  sessions |o--o{ runs : "recorded in"
  runs |o--o{ clips : "produced"
  clips ||--o| clip_measurements : "measured as"
  sessions {
    text id PK
    text name "empty shows the date"
    text cover_clip_id FK "can be empty"
    boolean made_by_user
    datetime created_at
  }
  runs {
    text id PK "also sent to the server"
    text session_id FK "empty if session deleted"
    text owner "account ID or guest"
    text state "recording, ended"
    int clips_expected "empty for until I stop"
    int clips_saved
    int seconds_recorded
    text end_reason
    datetime ended_at
    datetime sent_at "empty until sent"
  }
  clips {
    text id PK
    text session_id FK
    text run_id FK "empty if added from phone"
    text file_name
    datetime started_at
    int length_ms
    int width
    int height
    int quarter_turns "0 to 3"
    int size_bytes
    boolean cut_short
    datetime saved_at "saved to gallery"
  }
  clip_measurements {
    text clip_id PK, FK
    json samples "light, blur, shake, movement, sound"
  }
  balance {
    text owner PK "account ID or guest"
    json last_balance
    datetime updated_at
  }
  setup {
    int clip_seconds
    int gap_seconds
    int session_minutes "empty for until I stop"
  }
```

- A clip belongs to one session. Moving it changes only its `session_id`; its run stays the same.
- Deleting a session deletes its clips and files. Its runs stay until the server has them, so minutes are still counted.
- Reels are not stored. They are built in the editor from clips.

Minutes are counted on the run as each clip is saved, so deleting or moving clips never changes them. Videos added from the phone cost nothing.

### On the server

| Table | Holds | Kept |
|---|---|---|
| Supabase's own users table | Email, Apple or Google ID, and an internet address and device description for each sign-in, which Supabase stores itself | Until the account is deleted |
| `balances` | User, extra seconds (packs and ads, never expire) | Same |
| `free_use` | User, month, seconds used | 13 months |
| `usage` | Run ID, user, seconds, ended at | 13 months |
| `grants` | Store transaction or ad ID, user, kind, seconds, test or real | Until the account is deleted |
| `subscriptions` | User, product, store, start, end, state | Same |
| `merged_guests` | Guest, the account it joined | Until its subscription has moved, see Merging |
| `used_purchases` | Scrambled store transaction ID, no user | Always, so a pack cannot be claimed again after deleting an account |
| `ad_tickets` | Random ID, user, created, used | 2 months, to count the monthly limit |
| `settings` | Free seconds for accounts (600) and guests (300), ad seconds (180), ads a month (5), pack seconds (3,600) | Always. Changing one needs no app update |

No video information, and no location request. Google also sends a name and photo; the server removes both at every sign-in, because nothing uses them. We do not ask Apple for a name. A daily job removes expired rows, and guests unused for 90 days who have no extra minutes or subscription.

**Locked by default.** Our tables and database functions sit in a private schema that Supabase does not offer to the internet. The rights to use them are removed from everyone except our server functions, also for anything added later. Tests prove that the app's public key and an ordinary signed-in person are both refused.

#### Tables and relations on the server

```mermaid
erDiagram
  direction LR
  users ||--|| balances : "has"
  users ||--o{ free_use : "one per month"
  users ||--o{ usage : "recorded"
  users ||--o{ grants : "received"
  users ||--o{ subscriptions : "pays for"
  users ||--o{ ad_tickets : "asked for"
  users ||--o{ merged_guests : "took over"
  users {
    uuid id PK "made by Supabase"
    text email "empty for guests"
    boolean is_anonymous "true for guests"
  }
  balances {
    uuid user_id PK, FK
    int extra_seconds "never below 0"
  }
  free_use {
    uuid user_id PK, FK
    date month PK
    int seconds_used
  }
  usage {
    uuid user_id PK, FK
    uuid run_id PK "from the phone"
    int seconds
    boolean unlimited "recorded while subscribed"
    datetime ended_at
  }
  grants {
    uuid id PK
    uuid user_id FK
    text kind "pack or ad"
    int seconds
    text source_id UK "store or ad transaction"
    boolean is_test
    datetime created_at
    datetime refunded_at
  }
  subscriptions {
    uuid id PK
    uuid user_id FK
    text store_id UK
    text product "monthly or yearly"
    text store
    text state
    datetime starts_at
    datetime ends_at
    boolean is_test
  }
  ad_tickets {
    uuid id PK
    uuid user_id FK
    datetime created_at
    datetime used_at
  }
  merged_guests {
    uuid guest_id PK, FK
    uuid account_id FK
    datetime merged_at
  }
```

- `users` is Supabase's own table; the rest are ours. Every relation points to it, so deleting a user deletes their rows everywhere.
- `usage.run_id` equals `runs.id` on the phone. User and run together are unique, so sending a run twice counts once.
- `grants.source_id` and `subscriptions.store_id` are unique, so one purchase or ad cannot count twice.
- `used_purchases` (one scrambled ID per row) and `settings` (one row) link to nobody, so they are not drawn.
- `subscriptions` is a copy for quick answers. RevenueCat has the real state.

### What each company receives

The privacy policy and store answers are written from this table.

| Company | Receives |
|---|---|
| Supabase | The server data above |
| Resend | Email address and the code, for email sign-in |
| RevenueCat | Our user ID, purchase history, basic device details |
| Apple or Google | That the person signed in, and their purchases |
| Google AdMob | Internet address, device details and ad activity, only after "Watch an ad" |
| Support inbox | What the person writes, and the recording summary if they include it |

After "Delete account", email logs and database backups last a little longer. The privacy policy states how long, from each provider's current terms.

### Permissions

| Permission | When | Why |
|---|---|---|
| Camera | "Turn on camera" or first record tap | Recording |
| Microphone | Same moment | Sound. If refused, clips are recorded silent |
| Add to Photos, iPhone only | First save | Saving. Add-only, so we cannot see their photos |

"Add videos from this device" uses the phone's own picker, which needs no permission. No location, notification or tracking permission. Android's advertising ID permission is blocked in the build. `expo-media-library` adds rights to read photos, videos and audio by default, so it is set to save-only and those are blocked. Every release compares the finished builds with this table.

## How the hard parts work

### Recording for an hour

The biggest risk, so it is piece 1. The reading below is from the packages' source code, not yet from a phone.

- **Camera package.** `expo-camera` 58 was the first choice. Its Android code never tells the video recorder how the phone is held, so check 47 would fail with rotation lock on. It also reports no interruptions. `react-native-vision-camera` 5 does both. Cost: two helper packages, and Expo Go no longer runs the app.
- **Rotation.** The app's screens stay upright. The phone's own sensor sets each clip's direction when the clip starts and turns the camera controls. From iOS 27 a screen lock is only a preference, so layouts use the space they have.
- **Quality.** 1080p, 30 frames a second, H.264, about 8 megabits a second: roughly 60 MB per minute of video. This matches the design's 180 MB for 3 minutes. Estimates switch to the real average once clips exist.
- **Timing.** A pure state machine decides what happens next from the clock, not by counting ticks, so small delays do not add up. The recorder's own limit ends each clip.
- **Heat.** When the screen goes black, the camera is switched off and restarts 3 seconds before the next clip. Gaps too short for this keep it on. The app watches the phone's heat level and pauses at "serious", before the system stops the camera.
- **Staying alive.** The screen is kept awake. Neither phone system lets a normal app start filming in the background, so leaving the app pauses the session.
- **Saving.** Each clip is moved into place, then its row and the run's seconds are written together. On opening, a run still marked "recording" becomes "ended early" and unfinished files are removed. A clip that a call cuts off is kept if it plays.
- **Storage.** Start is blocked unless the whole session fits with 500 MB to spare. With "Until I stop", one hour must fit. Space is checked again before each clip.

### Video tools

One small Expo module, `mobile/modules/video-tools`, using Apple's AVFoundation and Android's Media3. A ready-made package was considered, but the listed features of `react-native-video-trim` do not cover measuring clips, and we need our own code for that and for heat.

| Function | Does | Checks |
|---|---|---|
| `exportClip` | Copies a clip with its turn applied, without re-encoding where the phone allows | 48 |
| `exportReel` | Joins trimmed, turned pieces with sound, fits each whole on black, leaves out location details, reports progress, can be cancelled | 16, 34, 39 |
| `measureClip` | Brightness, sharpness, movement, shake and loudness, several times a second, from small frames | 36, 37 |
| `heat`, `keepOutOfBackup` | Heat level changes; leaves a file out of iCloud backup | 12 |

**Reel preview** (check 51) plays the original clips in order with two `expo-video` players, one playing while the next loads. Nothing is rendered until "Make reel".

**Suggested edit.** The module only measures. Choosing is plain TypeScript, so it can be tested without a phone. Shake is the whole picture jumping back and forth between frames; movement is what still differs after that shift is removed. Measurements are kept per clip, so a second try is quick. How long 12 clips take is unknown until piece 9 measures it. Our target is under 30 seconds on the older test phone; if missed, measure fewer frames.

### Minutes

- The phone keeps counting offline and sends finished runs when it can. Sending a run twice counts it once.
- Free minutes are spent first, then extra ones. The balance stops at zero.
- A run counts in the month it ended (UTC). A late run from last month uses last month's free minutes first.
- Runs recorded while subscribed cost nothing. Offline, "Unlimited" is trusted for 7 days past its end date, because renewal may have happened.
- The balance rule exists on the phone, for guests and offline use, and on the server, which has the last word. Both are tested against the same list of examples.
- **Guests stay entirely on the phone** until they open an ad or a purchase. Only then is a nameless server account created.
- **Signing in** sends the phone's unsent guest runs to the account. Runs belonging to another account wait until that person signs in again. If a server guest exists, `merge-guest` moves its minutes and purchases across.
- **Signing out or deleting the account** clears the tokens and balance and signs out of RevenueCat.

**Repeat free use.** iPhone usually remembers a used first session after a reinstall. Android does not, and someone can also make a second account. We accept this: a reinstall deletes their clips, and free minutes cost us nothing. Tracking devices to stop it would collect more personal data. Someone with a modified app can also record without limits, because recording never needs the server.

### Sign-in

- **Apple:** the native button, iPhone only. **Google:** the system browser with a one-time proof (PKCE), so no extra package. **Email:** Supabase's 6-digit code.
- Apple requires a private sign-in option beside Google. Apple sign-in fills that role.
- **Settings:** confirm email on, password and phone sign-in off, codes last 10 minutes, only our exact return address allowed, a one-time value (nonce) with Apple. The app ignores links that carry tokens.
- **Limits:** Supabase's own limits on codes and guest accounts, plus a limit per person on each of our functions, strictest on `/purchases/sync` and `/ad-tickets`. An alert is sent at 50 emails in a day.
- **Delete account** removes everything in the server tables and the RevenueCat customer. For Apple accounts, the app asks Apple for a fresh code so the server can [revoke access](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple). If that step fails, deletion still completes.
- Google Play also needs a [web page for deletion requests](https://support.google.com/googleplay/android-developer/answer/13327111). It sends a code to the address and deletes only once that is entered, and never says whether an account exists. People with a hidden Apple address enter that one, or delete in the app. The page sits beside the privacy policy and terms as three plain pages on Expo Hosting.

### Ads

- **Tracking question on iPhone:** planned without one. We ask only for non-personalized ads and never ask for the advertising ID. `release-manager` must confirm this against Google's current privacy disclosure before submission.
- **Consent form:** needed in the EEA, UK and Switzerland. Google's own form is used. It appears only after tapping "Watch an ad", never at launch. Ad code also starts only then, with the package's `delayAppMeasurementInit` setting on so Google measures nothing earlier. Consent is checked before every ad, and can be changed in Account.
- **Reward:** Google's signed message to our server adds the minutes, not the app.

### Turning parts off

- **While testing:** `mobile/src/constants/features.ts` switches Compile, Suggested edit and ads. Packs and subscriptions are switched in RevenueCat. The free amounts are server settings.
- **For the stores:** a part that was cut is deleted from the code in its own commit, with its package. Each part lives in one folder under `mobile/src/features/`, with one entry point, so this stays easy. Hiding alone breaks Apple's rule 2.3.1.

### Measuring success

No analytics service. The `runs` table already holds clips expected and saved. "Contact support" offers to add that summary to the email, visible before sending. Whether testers came back, kept the suggestions or would pay is asked directly.

## Agreement between app and server

Supabase Edge Functions over HTTPS, JSON, times in UTC, amounts in seconds. The user is always taken from the sign-in token, never from the request, and the server confirms that the account still exists. Tables link to the users table, so a late request cannot recreate a deleted person. Every input is checked. Sign-in, codes and token renewal use Supabase's own library.

**Balance**, returned by most requests:

```json
{ "guest": false, "freeLeft": 420, "extraLeft": 3600, "renewsAt": "2027-01-01T00:00:00Z",
  "unlimitedUntil": null, "subscriptionStore": null, "adsLeft": 5, "adSeconds": 180, "freeAllowance": 600 }
```

| Request | Sends | Replies | Own errors |
|---|---|---|---|
| `GET /me` | Nothing | Balance | None |
| `POST /usage` | Up to 100 runs: `id`, `seconds` (1 to 86,400), `endedAt` | Balance. Known run IDs are ignored. A date in the future or over 35 days old counts as now | `invalid_run` |
| `POST /ad-tickets` | Nothing | `ticket`, valid 1 hour | `ad_limit`, `subscribed` |
| `POST /purchases/sync` | Nothing | Balance, after asking RevenueCat what this user owns | `store_unavailable` |
| `POST /merge-guest` | The guest's access token, in the body | Balance. Repeating it is safe | `not_a_guest` |
| `DELETE /me` | Apple code, if an Apple account | Empty | None |
| `GET /ad-callback`, from Google | Signed ad result with our ticket | 200 | 403 if the signature is wrong |
| `POST /store-events`, from RevenueCat | Event and secret header | 200 | 401 if the secret is wrong |

Every app request can also return `signed_out` (401), `too_many_requests` (429) or `server_error` (500). The app keeps the last balance and tries again later. Errors look like `{ "error": "ad_limit" }`.

- **`/ad-callback`** checks Google's signature, our ad unit, the ticket and the monthly limit, then adds a grant. Each ticket and each Google transaction works once. Unknown tickets get 200 and add nothing, so Google stops retrying.
- **`/store-events`** is only a nudge: the server asks RevenueCat for the real state, as `/purchases/sync` does. A pack is added once per store transaction, whoever restores it. A refunded pack removes its minutes, down to zero.
- **Test purchases** count, and are marked, because Apple's reviewers and TestFlight use them on the live server.
- **Merging and subscriptions:** the app signs RevenueCat in to the new account and restores. Until RevenueCat shows the subscription there, the server checks both customers and counts it for the new account. Only then is the guest deleted. When RevenueCat reports a transfer, both accounts are rechecked. Its exact transfer behavior could not be confirmed here, so piece 10 starts by testing: buy as guest, sign in, renew, refund.
- **The guest's token** in `/merge-guest` must be genuine and belong to a guest. It is never logged.
- **Merging** adds the guest's use this month to the account's, so nobody gets 5 plus 10. It runs as one step in the database.

**Secrets,** in Supabase's settings only: Supabase's own secret key and database password, RevenueCat secret key and event secret, Apple sign-in key, Google sign-in secret, Resend key. Piece 2 adds an ignore file at the top of the repository so none can be committed by accident. Every service account uses two-step sign-in. The app ships only keys made to be public: Supabase publishable key, RevenueCat app keys, AdMob IDs.

## New packages

| Package | Needed for |
|---|---|
| `react-native-vision-camera`, with `react-native-nitro-modules` and `react-native-nitro-image` | 5, 10, 45 to 47 |
| `expo-sqlite`, `expo-file-system` | 11, 44, 49 |
| `expo-video` | Playing clips and making thumbnails: 34, 51 |
| `expo-media-library` | 14 |
| `expo-sharing`, `expo-image-picker` | "Share" on a finished reel; "Add videos from this device" |
| `expo-keep-awake`, `expo-brightness`, `expo-battery` | 7, 12; low battery message |
| `expo-localization` | 12 or 24-hour times |
| `lucide-react-native`, `react-native-svg` | The design's icons |
| `@supabase/supabase-js`, `expo-secure-store`, `expo-apple-authentication` | 18, 24 |
| `react-native-purchases` | 23 |
| `react-native-google-mobile-ads` | 22 |

`expo-network` was left out: a failed request already tells us we are offline.

## Build order

Each piece leaves the app working. Every piece includes its screens' loading, empty and error states, labels, and light and dark mode.

| # | Piece | Role | Checks |
|---|---|---|---|
| 1 | **Recording trial.** Bare screen, real camera, one-hour default session on both phones. Log heat, battery, storage and clip lengths. Try rotation lock and a call. Stop and rethink here if it fails | `frontend-engineer` | First evidence for 5, 10, 12, 47 |
| 2 | **Base.** Theme, font, icons, database, app settings. Repository ignore file for secrets. Remove the template's tabs and sample screens | `frontend-engineer` | Groundwork for 29, 44 |
| 3 | **Setup and recording** | `frontend-engineer` | 1 to 12, 45 to 47 |
| 4 | **Session clips and preview.** Includes `exportClip` | `frontend-engineer` | 13, 14, 48 |
| 5 | **Sessions.** Covers, names, moving clips, storage | `frontend-engineer` | 15, 31 to 33, 42 to 44, 49, 50 |
| | *Stop: `qa-engineer` tests pieces 1 to 5 on both phones before the server begins, as the brief requires* | | |
| 6a | **Server.** Tables and daily job | `data-engineer` | 19, 20, 24 |
| 6b | **Server.** Functions, sign-in settings, limits, delete account, with a refusal test for each. Web pages | `backend-engineer` | 18, 19, 20, 24, 25 |
| 7 | **Sign-in, guests and minutes in the app** | `frontend-engineer` | 17 to 21, 24 (minutes), 25, 26. Also two accounts on one phone |
| 8 | **Compile.** `exportReel`, editor, preview, finished reel | `frontend-engineer` | 16, 34, 35, 39, 40, 51; reel part of 26 and 48 |
| 9 | **Suggested edit.** `measureClip` and choosing. Try real yoga footage early | `frontend-engineer` | 36 to 38, 40, 41 |
| 10 | **Purchases.** Server part first, then the screen | `backend-engineer`, then `frontend-engineer` | 23, 24 (subscription) |
| 11 | **Ads.** Same order | `backend-engineer`, then `frontend-engineer` | 22, 30 |
| 12 | **Whole-app pass.** Largest text, VoiceOver, TalkBack, both color modes | `frontend-engineer` | 27 to 29 |

The database and server code go in a new `supabase/` folder at the top of the repository. Piece 6a adds it to the folder map.

## Needed from the user

| Before piece | What | Cost |
|---|---|---|
| 1 | Expo account, and the app ID, which is hard to change once in a store | Free plan |
| 1, on iPhone | A friend's Mac, if it runs macOS Tahoe 26.6 or later for [Xcode 27](https://developer.apple.com/support/xcode/). Its specs are not known yet. Free installs last 7 days and cannot use Apple sign-in, purchases or TestFlight. Android goes first | Free |
| 7, or 1 if the Mac cannot be used | Apple Developer membership, for Apple sign-in, purchases, outside testers and iPhone builds without a Mac | 99 USD a year |
| 6 | Supabase account, a web domain, Resend account, a support email address | Free for testing, plus the domain |
| 10 | Google Play account, RevenueCat account, store tax and bank forms | 25 USD once |
| 11 | AdMob account | Free |
| Launch | Supabase Pro | 25 USD a month |

## Security review: what changed

The reviewer saw the draft before these fixes and has not rechecked them.

| Finding | Result |
|---|---|
| 1, open database functions | Fixed: private schema, no public rights, refusal tests |
| 2, flooding | Partly fixed: limits and an alert. A CAPTCHA is left out for now, because it needs an extra web view and is hard for some people to use. It is added if the alert shows abuse. **Accepted risk:** until then someone could block email sign-in for a day. Apple and Google sign-in would still work |
| 3 to 9 | Fixed in the sections above |
| 10 to 14 | Fixed in the sections above |

`npm audit` found nothing that affects the shipped app. `qa-engineer` and `security-reviewer` repeat it on the installed packages in 05-verify. The app never loads SVG files from outside.

## Known limits

- Clips are lost if the phone is lost or the app is deleted. This follows from keeping videos on the phone.
- A guest's bought minutes can be lost with the phone. The app warns before the purchase.
- Nothing here has run on a phone yet. Piece 1 is where that starts.
