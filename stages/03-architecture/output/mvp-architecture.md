# Architecture: mvp

Status: approved by the user on 25 December 2026, after independent technical, functional and security reviews. Security review: [mvp-security.md](mvp-security.md).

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

The two databases share one thing: a finished recording run, as its ID, seconds and start time. Everything about sessions and clips stays on the phone.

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
**Guests**

- **Sign in (7):** add "Continue without an account", with "5 free minutes a month instead of 10". "Sign in to keep recording" is no longer true. Sign-in becomes optional in approved choice 2, the screens table and the main flow.
- **Guest minutes:** the first session counts towards the 5, so the rule "First-session minutes count once the person signs in" goes. Signing in raises the month's total to 10, less what was already used.
- **Record setup (1):** the minutes button reads "5 min" on a fresh install.
- **Get minutes (8):** opens without signing in. "5 free minutes come back" for guests. At 0, a guest sees "Sign in for 5 more free minutes" above the ad and the pack. Before a guest buys: "Sign in to keep these minutes if you lose or change your phone."
- **Account (9):** a guest version, with "Delete my data" and its own question, saying that bought minutes are lost.
- People can go on as a guest after signing out or deleting their account, with this phone's use this month still counted. Approved by the user on 25 December 2026.

**States with no words yet**

- **Get minutes:** "Adding your minutes", and what it says if the confirmation is slow. Restore purchases: restored, nothing found, failed. A server fault while online.
- **Subscription:** "Ends on 5 February" once cancelled. "Manage this in the App Store" or Google Play, if it was bought in the other store.
- **Sign-in:** signed out by the server: "You've been signed out. Sign in again to see your minutes." Too many codes requested.
- **Account:** which email or button was used to sign in, "Ad privacy choices" where Google's form requires it, and delete account when offline or failed. The sign-out message says clips stay visible on this phone.
- **Finished reel (5c):** leaving before saving or sharing loses the reel. Ask first. Approved by the user on 25 December 2026.

**Other changes**

- **Recording quality:** the user requires full camera quality. Record setup needs a quality choice, and its sizes, "About 180 MB instead of 3.6 GB", change with it.
- **Recording (2):** "End this session?" is drawn by the app, not the phone, so it turns with the controls when the phone is sideways.
- **Minutes** are rounded up, so 0 always means 0.
- **Checks:** 17 changes (the new button). 21 also applies to guests. **Add:** a guest gets 5 minutes; signing in after using 3 shows 7; a guest can buy a pack and keeps it after signing in.
- **Android:** Apple sign-in is offered on iPhone only. Someone who used it, above all with a hidden email, cannot reach that account from Android. The sign-in sheet should not promise otherwise.
- **Saving on Android:** Android 11 and later asks nothing when an app saves its own videos, so the question in check 14 appears on iPhone and older Android only.

## Data

### On the phone

Kept until the person deletes it or removes the app, unless stated.

| Data | Where | Notes |
|---|---|---|
| Clips and cover images | App's private documents folder | Left out of iCloud and Android backups and Android phone-to-phone transfer, so "Your videos stay on this phone" is true |
| Sessions, clips, recording runs, setup choices | `expo-sqlite` | See below. The database is left out of backups too, so a restored phone never lists missing clips |
| Last known balance | `expo-sqlite` | Marked with whose it is, removed on sign-out. The screen always shows it minus runs not yet sent |
| Account sign-in, guest sign-in (kept apart), minutes and ads used on this phone this month | `expo-secure-store`, this device only | On iPhone these usually survive a reinstall, on Android not. The first opening after an install clears the account sign-in, in case the phone changed hands, and keeps the rest |
| "Continue without an account", purchase waiting for approval, "ended early" message seen | `expo-sqlite` | So the app does not ask or show things twice |
| Reel being made | Cache folder | Removed when the reel screen closes. Unsaved edits are not kept |

- `sessions`: id, name, cover clip, created by user or not, created at. The date shown is the earliest clip's, or the creation date when empty. If the cover clip is moved or deleted, the first clip takes over.
- `clips`: id, session, run, file name, start time, length, width, height, quarter turns, size, cut short, recorded or added from the phone, saved at. Only the file **name** is stored, because the folder's full path changes on iPhone.
- `runs`: id, session, state, clips expected, seconds recorded, started at, ended at, end reason, owner (an account or "guest"), sent to server. One run is one press of Start. "Record into this session" adds a run to an existing session.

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
    datetime started_at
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

Minutes are counted on the run as each clip is saved, so deleting or moving clips never changes them. After a crash, a run ends when its last saved clip ended. Videos added from the phone cost nothing, and take their time from the date inside the video, or the time they were added if there is none.

### On the server

| Table | Holds | Kept |
|---|---|---|
| Supabase's own users table | Email, Apple or Google ID, and an internet address and device description for each sign-in, which Supabase stores itself | Until the account is deleted |
| `balances` | User, extra seconds (packs and ads, never expire) | Same |
| `free_use` | User, month, seconds used. For guests also the seconds and ads this phone had already used | 13 months |
| `usage` | Run ID, user, seconds, started at | 13 months |
| `grants` | Store transaction or ad ID, user, kind, seconds, test or real | Until the account is deleted |
| `subscriptions` | User, product, store, start, end, state, will renew | Same |
| `billing_customers` | Which RevenueCat customers belong to which user | Same |
| `merged_guests` | Guest, the account it joined | 30 days after joining, then the empty guest is deleted |
| `used_purchases` | Store transaction ID scrambled with a secret key, no user. Written in the same step as the minutes | Always, so a pack cannot be claimed again after deleting an account. Named in the privacy policy |
| `ad_tickets` | Random ID, user, created, used | 2 months, to count the monthly limit |
| `request_counts` | User or address, function, hour, count | 2 days |
| `settings` | Free seconds for accounts (600) and guests (300), ad seconds (180), ads a month (5), pack seconds (3,600) | Always. Changing one needs no app update |

No video information, and no location request. Google also sends a name and photo; the server removes both at every sign-in, because nothing uses them. Approved by the user on 25 December 2026. We do not ask Apple for a name. A daily job removes expired rows, and guests unused for 90 days who never bought anything and have no extra minutes. Supabase's own automatic guest clean-up stays off, because it would ignore paid minutes. So does its sign-in log in the database, which would keep email addresses after an account is deleted.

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
  users ||--o{ billing_customers : "pays as"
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
    int carried_seconds "guests: already used on this phone"
    int carried_ads "guests: already watched"
  }
  usage {
    uuid user_id PK, FK
    uuid run_id PK "from the phone"
    int seconds
    boolean unlimited "subscribed at the start"
    datetime started_at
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
    boolean will_renew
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
  billing_customers {
    text customer_id PK "RevenueCat's ID"
    uuid user_id FK
  }
```

- `users` is Supabase's own table; the rest are ours. Every relation points to it, so deleting a user deletes their rows everywhere.
- `usage.run_id` equals `runs.id` on the phone. User and run together are unique, so sending a run twice counts once.
- `grants.source_id` and `subscriptions.store_id` are unique, so one purchase or ad cannot count twice.
- `used_purchases`, `request_counts` and `settings` do not point to a user row, so they are not drawn.
- One user can have several `billing_customers`: their own, and one for each guest that joined them.
- `subscriptions` is a copy for quick answers. RevenueCat has the real state.

### What each company receives

The privacy policy and store answers are written from this table.

| Company | Receives |
|---|---|
| Supabase | The server data above, including when each run started and how long it was, for 13 months |
| Resend | Email address and the code, for email sign-in |
| RevenueCat | Our user ID, purchase history, basic device details. Starts only when Get minutes opens, or for a signed-in subscriber |
| Apple or Google | That the person signed in, and their purchases |
| Google AdMob | Internet address (which can show a rough location), device details, taps, video views and crash details, only after "Watch an ad" |
| Expo | Builds of the app, and the internet address of anyone who opens our three web pages |
| Support inbox | What the person writes, and the recording summary if they include it |

After "Delete account", email logs and database backups last a little longer. The privacy policy states how long, from each provider's current terms.

### Permissions

| Permission | When | Why |
|---|---|---|
| Camera | "Turn on camera" or first record tap | Recording |
| Microphone | Same moment | Sound. If refused, clips are recorded silent |
| Add to Photos on iPhone; storage on Android 10 and older | First save | Saving. On iPhone add-only, so we cannot see their photos |

"Add videos from this device" uses the phone's own picker, which needs no permission. No location, notification or tracking permission. Android's advertising ID permission is blocked in the build. `expo-media-library` adds rights to read photos, videos and audio by default, so it is set to save-only and those are blocked. The same goes for the old file-reading right from `expo-image-picker` and "modify system settings" from `expo-brightness`, which only dims our own app. Every release compares the finished builds with this table.

## How the hard parts work

### Recording for an hour

The biggest risk, so it is piece 1. The reading below is from the packages' source code, not yet from a phone.

- **Camera package.** `expo-camera` 58 was the first choice. Its Android code never tells the video recorder how the phone is held, so check 47 would fail with rotation lock on. It also reports no interruptions. `react-native-vision-camera` 5 does both. Cost: two helper packages, and Expo Go no longer runs the app.
- **Rotation.** The app's screens stay upright. The phone's own sensor sets each clip's direction when the clip starts, and turns the camera controls and every panel or question opened from them. On iOS 27 the system can ignore a screen lock when the app is resized, so layouts use the space they have.
- **Quality.** Set by the user on 25 December 2026: the app is for content creators, so video must be as smooth and sharp as the phone's own camera gives, and an export is never lower quality than the clip.
  - **Recording:** no data limit of our own. The phone uses its maker's setting for the chosen size. Piece 1 tries 1080p and 4K at 30 and 60 frames a second, with stabilisation only where it does not cost smoothness ([results](../../04-build/output/mvp-build.md)). The choices and the default are decided from those results, together with the user.
  - **Saving a clip** copies the file unchanged. "Rotate" changes only the note that says which way is up.
  - **Reels:** pieces are copied unchanged where the phone allows. A cut in the middle of a clip, a turned clip or black bars must be encoded again. That happens once, from the original clips, at the highest size and frame rate among them and at least their data rate. It is not an identical copy, so piece 9 compares it with the originals by measurement and by eye.
  - **Space estimates** come from measured sizes. The older figure of 60 MB a minute is too low.
- **Timing.** A pure state machine decides what happens next from the clock, not by counting ticks, so small delays do not add up. The recorder's own limit ends each clip.
- **Heat.** When the screen goes black, the camera is switched off and restarts 3 seconds before the next clip. A tap to brighten turns it on again. Gaps too short for this keep it on. The app watches the phone's heat level and pauses at "serious", before the system stops the camera.
- **Staying alive.** The screen is kept awake. Neither phone system lets a normal app start filming in the background, so leaving the app pauses the session. On Android the package reports camera errors, not calls, so leaving the app is watched for separately. Piece 1 tries a call during a clip and one while the camera is off.
- **Saving.** Each clip is moved into place, then its row and the run's seconds are written together. On opening, a run still marked "recording" becomes "ended early" and unfinished files are removed. A clip that a call cuts off is kept if it plays.
- **Storage.** Start is blocked unless the whole session fits with 500 MB to spare. With "Until I stop", one hour must fit. Space is checked again before each clip.

### Video tools

One small Expo module, `mobile/modules/video-tools`, using Apple's AVFoundation and Android's Media3. A ready-made package was considered, but the listed features of `react-native-video-trim` do not cover measuring clips, and we need our own code for that and for heat.

| Function | Does | Checks |
|---|---|---|
| `exportClip` | Copies a clip with its turn applied, without re-encoding where the phone allows | 48 |
| `exportReel` | Joins trimmed, turned pieces with sound, fits each whole on black, leaves out location details, reports progress, can be cancelled | 16, 34, 39 |
| `measureClip` | Brightness, sharpness, movement, shake and loudness, several times a second, from small frames | 36, 37 |
| `heat`, `keepOutOfBackup` | Heat level changes; leaves a file out of iCloud backup. Built first, in pieces 1 and 2 | 12 |
| `readDate` | The filming date inside an added video | Order in sessions and reels |

**Reel preview** (check 51) plays the original clips in order with two `expo-video` players, one playing while the next loads. Nothing is rendered until "Make reel".

**Suggested edit.** The module only measures. Choosing is plain TypeScript, so it can be tested without a phone. Shake is the whole picture jumping back and forth between frames; movement is what still differs after that shift is removed. Measurements are kept per clip, so a second try is quick. How long 12 clips take is unknown until piece 9 measures it. Our target is under 30 seconds on the older test phone; if missed, measure fewer frames.

### Minutes

- Free minutes are spent first, then extra ones. The balance stops at zero.
- A run counts in the month it **started** (UTC). A late run uses that month's free minutes first. A date in the future, or over 12 months old, counts as now.
- A run costs nothing if a subscription covered its start. Offline, "Unlimited" is trusted for 7 days past its end date, because renewal may have happened.
- The phone counts offline and sends finished runs when it can. Runs of 0 seconds are never sent. Sending a run twice counts it once.
- **Before an ad or a purchase, all unsent runs are sent first.** Otherwise a session that already ran past zero would be taken from minutes just paid for.
- Every server request that changes minutes is one database step that locks that person's balance first. It either finishes completely or changes nothing.
- Each run and balance belongs to one person. Runs from another account wait until that person signs in again. Signing out clears the sign-in and the balance, and signs out of RevenueCat.
- The same rules exist on the phone, for guests and offline use, and on the server, which has the last word.
- The app asks for the balance on opening, on coming back to it, and on opening Get minutes or Account. While "Adding your minutes" shows, it repeats this.

**Guests**

- A guest stays entirely on the phone until they open Get minutes. Only then does the server create a nameless account, which is needed for prices, purchases and ads. The phone sends its guest seconds used this month, at most 5 minutes, as one run.
- **Going past the 5 is forgiven,** approved by the user on 25 December 2026. A guest's month never counts for more than 5 minutes when they sign in.
- **After signing out,** guest minutes are 5 less everything used on this phone this month, not counting Unlimited. The server gets that figure, and the ads already watched, when the guest record is created. It lowers the guest's 5, but is not added to any account later.

**Signing in as a guest**

1. The guest's sign-in stays in secure storage, apart from the account's.
2. No server record: the phone sends the guest's month as one run to the account. Done.
3. With a server record: the phone sends the guest's unsent runs **as the guest**, then calls `merge-guest`.
4. The server moves everything in one step: monthly use, runs, extra minutes, grants, subscriptions, ad tickets and the RevenueCat customer link.
5. Only when the server confirms does the phone forget the guest. If anything fails, it tries again on the next opening. The guest is kept for 30 days, so a repeat gives the same answer.

RevenueCat itself moves nothing. The server knows which RevenueCat customers belong to the account, so a renewal or refund under the old guest ID still reaches the right person.

**Examples both the phone and the server are tested with.** A small model of these rules gave these answers on 25 December 2026, and stayed within limits in 3,000 random histories. The real code is still to be written.

| What happens | Balance after |
|---|---|
| Guest uses 3 min, signs in, message sent twice | 7 min |
| Guest uses 4, then a 3-minute session, signs in | 5 min, with or without a server record |
| Guest buys a pack, uses 6 in all, signs in, merge repeated | 5 free, 59 extra |
| That pack is then refunded, reported twice | 5 min |
| Account uses 8, signs out | 0 as a guest, 2 on signing back in |
| 1 min left, 3-minute session, then buys a pack | 60 min |
| Same session, but sent in January after the pack | 10 free, 58 extra |
| Subscription ends during a session | Session is free |
| Guest watches 5 ads, then signs in | 15 extra, no sixth ad |

**Repeat free use.** iPhone usually remembers a used first session after a reinstall. Android does not, and someone can also make a second account. We accept this: a reinstall deletes their clips, and free minutes cost us nothing. Tracking devices to stop it would collect more personal data. Someone with a modified app can also record without limits, because recording never needs the server.

### Sign-in

- **Apple:** the native button, iPhone only. **Google:** the system browser with a one-time proof (PKCE), so no extra package. **Email:** Supabase's 6-digit code.
- Apple requires a private sign-in option beside Google. Apple sign-in fills that role.
- **Staying signed in:** the phone decides from the saved owner, so a failed renewal offline never signs anyone out. Only a clear `signed_out` from the server does. A guest whose record is gone gets a new one when next needed.
- **Settings:** confirm email on, phone sign-in off, password sign-in off if Supabase allows it (its code shows no separate switch, so piece 6b tests this), codes last 10 minutes, only our exact return address allowed, a one-time value (nonce) with Apple. The app ignores links that carry tokens.
- **Limits,** counted in `request_counts`: per person each hour, 10 for `/purchases/sync`, 20 for `/ad-tickets`, 120 for the rest. Codes and new guest records use Supabase's own limits.
- **Emails** go through our own function, which Supabase calls to send each code. It counts them and emails the owner at 50 in a day.
- **Delete account** removes everything in the server tables, any guest that joined the account, all its RevenueCat customers, and that person's runs on the phone. Clips stay. For Apple accounts, the app asks Apple for a fresh code so the server can [revoke access](https://developer.apple.com/documentation/technotes/tn3194-handling-account-deletions-and-revoking-tokens-for-sign-in-with-apple). If that step fails, deletion still completes.
- Google Play also needs a [web page for deletion requests](https://support.google.com/googleplay/android-developer/answer/13327111). It goes through our server, sends a code to the address, deletes only once that is entered, and gives the same answer whether or not an account exists. People with a hidden Apple address enter that one, or delete in the app. The page sits beside the privacy policy and terms as three plain pages on Expo Hosting.

### Ads

- **Tracking question on iPhone:** planned without one. We ask only for non-personalized ads and never ask for the advertising ID. `release-manager` must confirm this against Google's current privacy disclosure before submission.
- **Consent form:** needed in the EEA, UK and Switzerland. Google's own form is used. It appears only after tapping "Watch an ad", never at launch. Ad code also starts only then, with the package's `delayAppMeasurementInit` setting on so Google measures nothing earlier. Consent is checked before every ad, and can be changed in Account.
- **Reward:** Google's signed message to our server adds the minutes, not the app.

### Turning parts off

- **While testing:** `mobile/src/constants/features.ts` switches Compile, Suggested edit and ads. Packs and subscriptions are switched in RevenueCat. The free amounts are server settings.
- **For the stores:** a part that was cut is deleted from the code in its own commit, with its package. Each part lives in one folder under `mobile/src/features/`, with one entry point, so this stays easy. Hiding alone breaks Apple's rule 2.5.19.

### Measuring success

No analytics service. The `runs` table already holds clips expected and saved. "Contact support" offers to add that summary to the email, visible before sending, for the current person's runs only. Whether testers came back, kept the suggestions or would pay is asked directly.

## Agreement between app and server

Supabase Edge Functions over HTTPS, JSON, times in UTC, amounts in seconds. The user is always taken from the sign-in token, never from the request, and the server confirms that the account still exists. Tables link to the users table, so a late request cannot recreate a deleted person. Every input is checked. Sign-in, codes and token renewal use Supabase's own library.

**Balance**, returned by most requests:

```json
{ "guest": false, "freeLeft": 420, "extraLeft": 3600, "renewsAt": "2027-01-01T00:00:00Z",
  "unlimitedUntil": null, "willRenew": false, "subscriptionStore": null, "adsLeft": 5, "adSeconds": 180, "freeAllowance": 600 }
```

| Request | Sends | Replies | Own errors |
|---|---|---|---|
| `GET /settings`, no sign-in | Nothing | Guest free seconds. The app has 300 built in for offline use | None |
| `POST /guest-start` | This phone's use this month: seconds as guest, other seconds, ads | Balance. Repeating it changes nothing | None |
| `GET /me` | Nothing | Balance | None |
| `POST /usage` | Up to 100 runs: `id`, `seconds` (1 to 86,400), `startedAt` | Balance, and the IDs of any refused runs. Each run is handled alone, so one bad run never blocks the rest. Known IDs are ignored | None |
| `POST /ad-tickets` | Nothing | `ticket`, valid 1 hour | `ad_limit`, `subscribed` |
| `POST /purchases/sync` | Nothing | Balance, after asking RevenueCat what this user owns | `store_unavailable` |
| `POST /merge-guest` | The guest's access token, in the body | Balance. Repeating it gives the same answer | `not_a_guest`, also if the guest joined another account |
| `DELETE /me` | Apple code, if an Apple account | Empty | None |
| `GET /ad-callback`, from Google | Signed ad result with our ticket | 200 | 403 if the signature is wrong |
| `POST /send-code`, from Supabase | Signed request with address and code | 200 | 401 if the signature is wrong |
| `POST /store-events`, from RevenueCat | Event and secret header | 200 | 401 if the secret is wrong |

Every signed-in request can also return `signed_out` (401), `too_many_requests` (429) or `server_error` (500). After the last two, the app keeps the last balance and tries again later. After `signed_out`, see "Staying signed in". Errors look like `{ "error": "ad_limit" }`.

- **`/ad-callback`** checks Google's signature, our ad unit, the ticket and the monthly limit, then adds a grant. Each ticket and each Google transaction works once. Unknown tickets get 200 and add nothing, so Google stops retrying.
- **`/store-events`** is only a nudge: the server asks RevenueCat for the real state of every customer linked to that user, as `/purchases/sync` does. A pack is added once per store transaction, whoever restores it.
- **Refunds** count only when RevenueCat clearly marks that exact transaction as refunded, which its newer API (version 2) is reported to do. A pack that is merely missing is never treated as refunded. The pack is found by its transaction, not its buyer, and removed once, down to zero.
- **Restore** runs only when someone taps "Restore purchases", never by itself, so signing in on a shared phone cannot take another person's subscription. Tapping it moves what the phone's store account bought to the current person. Both people's balances are then rechecked.
- **Test purchases** count, and are marked, because Apple's reviewers and TestFlight use them on the live server.
- **The guest's token** in `/merge-guest` must be genuine and belong to a guest. It is never logged.

**Secrets,** in Supabase's settings only: Supabase's own secret key and database password, RevenueCat secret key and event secret, Apple sign-in key, Google sign-in secret, Resend key, the secrets for `/send-code` and for scrambling purchase IDs. Piece 2 adds an ignore file at the top of the repository, also covering Google service account files, so none can be committed by accident. Every service account uses two-step sign-in. The app ships only keys made to be public: Supabase publishable key, RevenueCat app keys, AdMob IDs.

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
| 1 | **Recording trial.** Bare screen, real camera, one-hour default session on both phones. Log heat, battery, storage and clip lengths. Try rotation lock, a call during a clip and a call between clips. Starts the `video-tools` module with `heat`. Stop and rethink here if it fails | `frontend-engineer` | First evidence for 5, 10, 12, 47 |
| 2 | **Base.** Theme, font, icons, database, app settings. Repository ignore file for secrets. Remove the template's tabs and sample screens | `frontend-engineer` | Groundwork for 29, 44 |
| 3 | **Setup and recording** | `frontend-engineer` | 1 to 12, 45 to 47 |
| 4 | **Session clips and preview.** Includes `exportClip` | `frontend-engineer` | 13, 14, 48 |
| 5 | **Sessions.** Covers, names, moving clips, storage | `frontend-engineer` | 15, 31 to 33, 42 to 44, 49, 50 |
| | *Stop: `qa-engineer` tests pieces 1 to 5 on both phones before the server begins, as the brief requires* | | |
| 6a | **Server.** Tables and daily job | `data-engineer` | 19, 20, 24 |
| 6b | **Server.** Functions, sign-in settings, limits, delete account, with a refusal test for each. Web pages | `backend-engineer` | 18, 19, 20, 24, 25 |
| 7 | **Sign-in, guests and minutes in the app.** Includes a basic Get minutes with balance, return date and sign-in | `frontend-engineer` | 17 to 21, 24 (minutes), 25, 26. Also two accounts on one phone |
| 8 | **Compile.** `exportReel`, editor, preview, finished reel | `frontend-engineer` | 16, 34, 35, 39, 40, 51; reel part of 26 and 48 |
| 9 | **Suggested edit.** `measureClip` and choosing. Try real yoga footage early | `frontend-engineer` | 36 to 38, 40, 41 |
| 10 | **Purchases.** Server part first, then the screen. Test: buy as guest, sign in, renew, refund; two people on one phone | `backend-engineer`, then `frontend-engineer` | 23, 24 (subscription) |
| 11 | **Ads.** Same order | `backend-engineer`, then `frontend-engineer` | 22, 30 |
| 12 | **Whole-app pass.** Largest text, VoiceOver, TalkBack, both color modes | `frontend-engineer` | 27 to 29 |

The database and server code go in a new `supabase/` folder at the top of the repository. Piece 6a adds it to the folder map.

### Production basics

Added on 25 December 2026, approved by the user, after comparing the plan with a public checklist. Each item belongs to the piece or stage named, which is not finished without it.

| When | What | Role |
|---|---|---|
| Piece 2 | GitHub runs `npm run check` on every push that changes `mobile/` | `frontend-engineer` |
| Piece 6 | Two Supabase projects, test and live. Test builds never reach the live one | `backend-engineer` |
| Piece 6 | Spend caps where a service offers one, and billing alerts to the owner where not | `backend-engineer`, with the user |
| Piece 6 | SPF, DKIM and DMARC on the domain that sends sign-in codes. Test that a code reaches the inbox at Gmail, Outlook and iCloud | `backend-engineer` |
| Before real purchases | Daily database backups, and one practice restore into the test project. After any real restore, delete again the accounts deleted since that backup, and ask RevenueCat for purchases made since | `data-engineer` |
| Stage 05 | Try sign-in, sending minutes, purchases and ads on slow internet, not only with none | `qa-engineer` |
| Stage 06 | The app goes to a small share of people first, where the store allows it. The last working server version can be put back, and this is tried once | `release-manager` |
| Stage 06 | Crash reports, server error logs, and an alert to the owner if the server stops answering | `release-manager`, with the engineers |

**Crash reports** have no service chosen yet. First see whether the reports built into both stores are enough, since they need no new package. Another service would join "What each company receives" and the privacy policy. Reports never contain video, email addresses or sign-in tokens. The same goes for server logs.

**Left out:** search engine work, sharing images and cookie consent, because we have three plain web pages and no website; password reset, because there are no passwords; everything about AI models, because the app uses none; analytics, as in "Measuring success".

## Needed from the user

| Before piece | What | Cost |
|---|---|---|
| 1 | Expo account, and the app ID, which is hard to change once in a store | Free plan |
| 1, on iPhone | A friend's Mac, if it runs macOS Tahoe 26.6 or later for [Xcode 27](https://developer.apple.com/support/xcode/). Its specs are not known yet. Free installs last 7 days and cannot use Apple sign-in, purchases or TestFlight. Android goes first | Free |
| 7, or 1 if the Mac cannot be used | Apple Developer membership, for Apple sign-in, purchases, outside testers and iPhone builds without a Mac | 99 USD a year |
| 6 | Supabase account, a web domain, Resend account, a support email address | Free for testing, plus the domain |
| 7 | Google Cloud project, for Google sign-in | Free |
| 10 | Google Play account, RevenueCat account, store tax and bank forms, Apple's purchase notifications switched on | 25 USD once |
| 11 | AdMob account | Free |
| About a month before launch | 12 Android testers for 14 days in a row, see [store rules](../../../shared/store-rules.md) | Free |
| Launch | Supabase Pro | 25 USD a month |

## Reviews: what changed

| Review | Result |
|---|---|
| Technical, by a second `solution-architect` | 21 findings, all written into the plan. The guest merge was simplified instead of patched |
| Functional, against all 51 checks | 43 supported, 8 partly, none unsupported. 20 findings, all written into the plan or the list for 02-design |
| Security, two rounds | 23 findings. All are written into the plan except part of number 2, below. No reviewer has rechecked this latest version. The guest rules are rechecked before piece 6 |

The technical and functional reviews disagreed on the renewal date. It is shown in UTC, so it always reads "1 January" as designed. In some countries the minutes return a few hours before or after local midnight.

**Risk accepted by the user for testing, 25 December 2026:** someone could use up the 100 emails a day and block email sign-in and web deletion, and could repeat it daily. Apple and Google sign-in would still work. The owner is warned at 50. The other choices are a CAPTCHA, which is hard for some people to use, or a paid email plan, which only raises the limit. Decide again before launch.

`npm audit` found nothing that affects the shipped app. `qa-engineer` and `security-reviewer` repeat it on the installed packages in 05-verify. The app never loads SVG files from outside.

## Known limits

- Clips are lost if the phone is lost or the app is deleted. This follows from keeping videos on the phone.
- A guest's bought minutes can be lost with the phone. The app warns before the purchase.
- Nothing here has run on a phone yet. Piece 1 is where that starts.
