# Security and privacy review: mvp

First reviewed on 25 December 2026 as a draft, and rechecked the same day after the [architecture](mvp-architecture.md) was changed and its tables and diagrams were added. Compared with the [approved design](../../02-design/output/mvp-design.md). There is no code yet, so these are gaps in the plan, not faults seen in a running app.

**Result after the recheck.** The plan is much stronger, and nothing of high severity is left. Of the 14 first findings, 9 are resolved in the plan and 5 are partly resolved. The new parts bring 9 new findings: 5 medium and 4 low. The medium ones are mostly about paid minutes and subscriptions going missing, and privacy statements that would not be true. Write findings 15 to 19 and the "still missing" items into the plan before approval. "Resolved" means the plan is right, not that it has been built or tested.

| # | First severity | Finding | Now |
|---|---|---|---|
| 1 | High | Database functions could be open to anyone | Resolved |
| 2 | Medium | One person can use up everyone's sign-in emails | Partly. Needs the user's decision |
| 3 | Medium | Two accounts on one phone get mixed up | Resolved |
| 4 | Medium | A guest's subscription can be lost when they sign in | Partly. See 15 and 17 |
| 5 | Medium | The server will hold names, photos and internet addresses | Partly. See 18 and 19 |
| 6 | Medium | Packages ask for more permissions than the plan says | Resolved |
| 7 | Medium | Ad consent cannot be changed, and ad measuring can start at launch | Resolved |
| 8 | Medium | Git would accept the server's secret files | Resolved in the plan. The file does not exist yet |
| 9 | Medium | A stranger could request someone else's account deletion | Resolved |
| 10 | Low | Sign-in passes outlive the account | Resolved |
| 11 | Low | A pack might be claimed twice | Partly |
| 12 | Low | Sign-in settings to write down | Partly |
| 13 | Low | Shared reels could reveal a location | Resolved |
| 14 | Low | Backups cover more than clips | Resolved |

| # | Severity | New finding | Fix before piece |
|---|---|---|---|
| 15 | Medium | An unfinished guest merge can lose what the person paid for | 6a, 7 |
| 16 | Medium | A refund and a moved purchase can look the same | 10 |
| 17 | Medium | Signing in can take another person's subscription | 10 |
| 18 | Medium | "Delete account" leaves the email address in Supabase's sign-in log | 6a |
| 19 | Medium | The "what each company receives" table is incomplete | 10, launch |
| 20 | Low | Merging guests can reset the monthly ad limit | 6b |
| 21 | Low | An old sign-in can come back after reinstalling on iPhone | 7 |
| 22 | Low | Anyone can test whether an email address has an account | 6b |
| 23 | Low | A deleted account's ID and recording history stay on the phone | 7 |

## Recheck, 25 December 2026

### The first 14 findings

- **1. Resolved.** Private schema, no public rights, including for later additions, and refusal tests.
- **2. Partly.** Limits, an alert and two other ways to sign in are now planned. Still missing:
  - The user's agreement. The plan already calls this an "accepted risk", but the user has not confirmed it.
  - An accurate description. "For a day" is too mild: a script can repeat it every day, and 30 such days use up Resend's 3,000 a month. The web deletion page would stop too, because it also sends codes. Someone who only ever used email could not get into their account.
  - The actual limits, where the counts are kept (no table holds them), and who builds the alert.
- **3. Resolved.** Runs and balances carry their owner, only guest runs move, and signing out clears the balance.
- **4. Partly.** The guest is now kept until RevenueCat shows the subscription on the account, and both accounts are rechecked. Findings 15 and 17 are the remaining gaps. RevenueCat's restore setting is still not chosen.
- **5. Partly.** Name and photo are removed, internet addresses are stated, and there is a company table. Findings 18 and 19 are the remaining gaps.
- **6. Resolved.** Save-only, reading blocked, and every finished build is compared with the table. That comparison matters: `expo-image-picker` also [adds](https://github.com/expo/expo/blob/main/packages/expo-image-picker/android/src/main/AndroidManifest.xml) the right to read files on Android 12 and older, which should be blocked too.
- **7. Resolved.** Consent is checked before every ad and can be changed, and early measuring is off. In 05, confirm with a network capture that nothing reaches Google before the tap.
- **8. Resolved in the plan.** The ignore file comes in piece 2, before any server secret exists. Today Git still accepts `.env` files and a Google key file, so create no secrets before then. Include Google's service account file, which ends in `.json`: my first list missed it. The repository is private, which limits who could see a mistake, but a leaked key must still be replaced. A pattern search of the full history found no secrets.
- **9. Resolved.** Deletion needs a code sent to that address.
- **10. Resolved.** The server checks that the account exists, late rows are refused, and the guest's pass is checked and never logged.
- **11. Partly.** `used_purchases` exists. Still missing: say it is scrambled with a secret key (a keyed hash), add that key to the secrets list, write the row in the same step that adds the minutes, and tell people in the privacy policy that it is kept after deletion.
- **12. Partly.** The settings are written down, but "password sign-in off" may not be possible. Supabase's [settings code](https://github.com/supabase/auth/blob/master/internal/conf/configuration.go) has one switch for email, with none for passwords alone. This is low risk with "Confirm email" on, because the current code clears a password set before the address was confirmed. Correct the sentence, and test in 6b that a password set by a stranger does not work.
- **13. Resolved.** Test with a video that contains a location.
- **14. Resolved.** The database is left out of backups too.

### New: medium

**15. An unfinished guest merge can lose what the person paid for.**

- **Where:** "Merging and subscriptions", `merged_guests` and the daily job.
- **How it could go wrong:**
  - The daily job deletes guests unused for 90 days "who have no extra minutes or subscription". After a merge, those have moved to the account, so a guest still waiting on RevenueCat looks empty. Deleting it also deletes its `merged_guests` row, and the link to the paid subscription is gone.
  - If the person deletes their account while the merge is waiting, the guest's record and its RevenueCat customer are left behind.
  - The app may close, or lose its connection, between signing in and merging. If the new sign-in has replaced the guest's, nothing can prove who owned the bought minutes.
  - A run may have reached the server as the guest without the phone knowing. The phone then sends it to the account as well, and it is charged twice.
- **Fix:** The daily job skips any guest listed in `merged_guests`. "Delete account" also deletes guests that joined it, on our server and in RevenueCat. Keep the guest's sign-in in secure storage until the server confirms the merge, and retry when the app opens. Count each run ID once across guest and account. Refuse to merge one guest into a second account.
- **Also confirm:** Supabase's guide says it [does not delete](https://github.com/supabase/supabase/blob/master/apps/docs/content/guides/auth/auth-anonymous.mdx) guests by itself, but its code has an optional [30-day cleanup](https://github.com/supabase/auth/blob/master/internal/models/cleanup.go), off by default. Make sure it stays off, because it would delete guests with paid minutes.

**16. A refund and a moved purchase can look the same.**

- **Where:** `/store-events` "is only a nudge", and "A refunded pack removes its minutes".
- **How it could go wrong:** According to a [RevenueCat community answer](https://community.revenuecat.com/sdks-51/clarification-on-webhooks-and-error-handling-for-in-app-purchases-non-subscription-7073), a refunded pack disappears from the older version of its customer data instead of being marked as refunded. A pack can also be missing because it moved to another account. If missing counts as refunded, paid minutes are wrongly removed. If it does not, refunds are never noticed and people keep free minutes.
- **Fix:** Never treat a missing pack as a refund. Remove minutes only on a clear refund for that exact transaction, once, and record it even if it arrives before the purchase. In piece 10, check which RevenueCat version reports refunds, and turn on Apple's purchase notifications, which it needs to see them.

**17. Signing in can take another person's subscription.**

- **Where:** "the app signs RevenueCat in to the new account and restores".
- **How it could go wrong:** A restore covers everything bought with the phone's store account, not only what this guest bought. By [default](https://www.revenuecat.com/docs/projects/restore-behavior) it moves purchases to whoever restores. Ana subscribes and signs out. Ben uses her phone as a guest, watches an ad, then signs in. The automatic restore can move Ana's "Unlimited" to Ben.
- **Fix:** Move only purchases recorded under that guest, preferably from the server if RevenueCat offers it. Never restore automatically for a guest who bought nothing. Choose the restore setting on purpose. Add this case to the piece 10 tests.

**18. "Delete account" leaves the email address in Supabase's sign-in log.**

- **Where:** "deleting a user deletes their rows everywhere", and the users table, kept "until the account is deleted".
- **Why it matters:** Supabase can keep a separate [sign-in log](https://github.com/supabase/auth/blob/master/internal/models/audit_log_entry.go) in the same database. It holds the user ID, the email address and sometimes the name, and it is [not linked](https://github.com/supabase/auth/blob/master/migrations/00_init_auth_schema.up.sql) to the users table. Deleting the user does not clear it, so the plan's promise would be untrue. It could also keep the Google name we say we remove.
- **Fix:** Turn off "Write audit logs to the database", and clear rows already there. Supabase also keeps a copy in its own logs, so find out for how long and add that to the "last a little longer" list. Test: delete an account, then search the whole database for its email address.

**19. The "what each company receives" table is incomplete.**

- **Where:** "What each company receives". The store answers are written from it, so a gap becomes a false answer.
- **Fix:** Correct these lines:
  - **AdMob:** Google's [disclosure](https://developers.google.com/admob/ios/privacy/data-disclosure) says the internet address may be used to estimate a rough location. It also lists taps, video views and crash details. "No location request" is true of the app, but the store answers must still cover this.
  - **RevenueCat:** say when it starts. If it starts when the app opens, every guest's phone contacts it, and "Guests stay entirely on the phone" is false. Start it only when Get minutes opens, or when a signed-in person needs it. Prices come from it, so change the sentence to "until they open Get minutes".
  - **Expo:** missing. It hosts the three web pages, so it sees visitors' internet addresses, and it builds the app if its build service is used.
  - **Supabase:** name the recording history (when each run ended, and its length, for 13 months) and the kept purchase IDs. Consider a shorter time for the runs, because the monthly totals already hold what the balance needs.

### New: low

**20. Merging guests can reset the monthly ad limit.** The plan moves "minutes and purchases", not ad tickets. Someone could sign out, watch five ads as a guest, sign in, and repeat. That breaks check 22 and could look like ad abuse to Google. *Fix:* move the guest's tickets too, and count used ones together.

**21. An old sign-in can come back after reinstalling on iPhone.** Secure storage there [survives](https://docs.expo.dev/versions/latest/sdk/securestore/) deleting the app. If Ana deletes the app without signing out and Ben later installs it on that phone, he may open her account, and could delete it. *Fix:* on the first opening after an install, clear account sign-ins. Keep the guest's sign-in and the used-minutes count.

**22. Anyone can test whether an email address has an account.** The deletion page "never says whether an account exists", but Supabase's [own code](https://github.com/supabase/auth/blob/master/internal/api/otp.go) answers differently for unknown addresses when asked not to create an account. Anyone can ask it directly with the app's public key. For this app that reveals little. *Fix:* the page should go through our server and always give the same answer. Limit the promise to the page. A CAPTCHA would slow bulk checking.

**23. A deleted account's ID and recording history stay on the phone.** Unsent runs wait "until that person signs in again", which never happens after deletion. The support summary could also include runs of someone else who used the phone. *Fix:* "Delete account" and "Delete my data" also remove that owner's runs. The summary includes only the current person's.

### Checked and fine in the new parts

- All relations lead back to the user, and each run, purchase and ad has a unique ID, so repeats within one account count once.
- A person cannot name another user in any request. Merging needs the guest's own valid pass.
- A refund cannot push the balance below zero. Someone can use a pack and then get a refund, which costs us sales only.
- Test purchases counting on the live server is acceptable, because they are marked.
- **`npm audit` repeated** with the packages now planned, at today's newest versions: 30 known issues. They are in testing and build tools, or in the SVG style reader described below. I found no way to reach them in the app if SVG files never come from outside.

### Questions for the user

1. May someone go on as a guest after signing out or deleting their account? I recommend yes. The plan is already written this way.
2. May we discard the name and photo Google sends? I recommend yes. The plan is already written this way.
3. Do you accept that someone could block email sign-in, for a day at a time and possibly repeatedly? Apple and Google sign-in would still work. The other choices are a CAPTCHA, or a paid email plan, which raises the limit but does not stop an attack. I recommend accepting it while testing and deciding again before launch.

Until the user answers, the plan should not describe these as decided.

### Not reviewed in the recheck

- Live behavior of Supabase, RevenueCat or Google. Statements about RevenueCat and AdMob come from search results, because their pages are blocked here. Statements about Supabase and Expo come from public source code and guides, which may differ from the hosted service.
- How long each provider keeps logs and backups.
- Permissions added by the camera, ad and purchase packages. The finished builds will show them.
- Any code or service settings: none exist yet.

---

# First review of the draft

Kept as written. Its questions 1 and 2 are repeated above, and question 3 is answered: the repository is private.

## High

### 1. Database functions could be open to anyone

- **Where:** "On the server" and "Merging ... runs as one step in the database".
- **How it could be used:** The plan locks the tables, but not functions stored in the database. Supabase can offer those to the internet, using the public key that ships in the app. If the merge function runs with owner rights and accepts two user IDs, someone who knows another person's ID could move that person's minutes and purchases to themselves. A function that adds minutes would need only their own ID.
- **Fix:** Keep our tables and functions in a private schema that is not offered to the internet. Remove the right to run them from `PUBLIC`, `anon` and `authenticated`, including for functions added later. Test that the public key and an ordinary signed-in person are both refused.

## Medium

### 2. One person can use up everyone's sign-in emails

- **Where:** "Sign-in", the email sender's limit of 100 a day, and `too_many_requests`.
- **How it could be used:** Asking for a code needs only the public key and any email address. A script could send 100 requests to strangers, and then nobody could sign in by email that day. It could also create large numbers of empty guest accounts, or call `/purchases/sync` until RevenueCat slows us down. The plan names a "too many requests" error but not the limits, or who builds them.
- **Fix:** Set Supabase's limits on codes and guest accounts, and add a CAPTCHA check on both. Add a per-person limit to each of our functions, strictest on `/purchases/sync` and `/ad-tickets`. Alert at 50 emails a day. Use a paid email plan at launch, or accept in writing that email sign-in can stop for a day.

### 3. Two accounts on one phone get mixed up

- **Where:** `runs` and "Last known balance" on the phone, and "Signing in sends the phone's unsent runs to the account".
- **How it could be used:** Neither record says whose it is. If Ana signs out while offline and Ben signs in, Ben is charged for Ana's recordings. Ana's "Unlimited" could also stay in use after she signs out, for up to 7 days past its end date.
- **Fix:** Store the account ID, or "guest", with every run and balance. Send only that person's runs. Only true guest runs move to a new account. On sign out and delete account, clear the tokens and balance, and sign out of RevenueCat.
- **Know this:** Clips stay visible to whoever uses the phone next. That follows the design, but the sign-out message should say so.

### 4. A guest's subscription can be lost when they sign in

- **Where:** `POST /merge-guest`, then "deletes the guest".
- **How it could go wrong:** The merge moves our records but not the customer in RevenueCat, which the plan calls the real state. Renewals could keep arriving for a deleted guest, and the next check could find that the new account owns nothing. The person pays and loses "Unlimited". The reverse is also possible: when a subscription moves between accounts, the old one could stay "Unlimited" if only the new one is rechecked.
- **Fix:** Name the RevenueCat transfer as a step in the merge, and delete the guest only after RevenueCat shows the purchase on the new account. On a transfer event, recheck both accounts. Set RevenueCat's restore setting on purpose. Test: buy as guest, sign in, renew, refund.
- RevenueCat's pages were blocked here, so confirm its exact behavior first.

### 5. The server will hold names, photos and internet addresses

- **Where:** "No names, phone details, locations", and the users table, "Email if given, Apple or Google ID".
- **Why it matters:** This is not accurate. Supabase's [sign-in code](https://github.com/supabase/auth/blob/master/internal/api/provider/google.go) always asks Google for the profile, which includes name and photo. It also [stores](https://github.com/supabase/auth/blob/master/internal/models/sessions.go) an internet address and device description for each sign-in. A privacy policy or store answer copied from the plan would be false, which risks rejection.
- **Fix:** Remove name and photo as soon as an account is created, and check they do not return at the next sign-in. Do not ask Apple for a name. Correct the plan's sentence. Add one table of what each company receives: Supabase, Resend, RevenueCat, Google (sign-in and ads), Expo, and the support inbox. Include purchase history and the internet address AdMob sees. The store answers and privacy policy should come from that table.
- "Delete account" should also say what remains for a while, such as email logs and backups, and for how long.

### 6. Packages ask for more permissions than the plan says

- **Where:** "Permissions", against "New packages".
- **Why it matters:** `expo-media-library` adds Android permission to read the person's photos, videos and audio [by default](https://github.com/expo/expo/blob/main/packages/expo-media-library/plugin/src/withMediaLibrary.ts). Google Play [does not allow](https://support.google.com/googleplay/android-developer/answer/14115180) the photo and video ones for occasional use. On iPhone it adds a text for reading the whole photo library, though we only add to it. If the app or a package were ever compromised, that access would be there to misuse.
- **Fix:** Set the package to save-only, with no read permissions, and block the leftovers in `app.json`. At every release, list the permissions in the finished Android and iPhone builds and compare them with the plan's table.

### 7. Ad consent cannot be changed, and ad measuring can start at launch

- **Where:** "Consent form ... appears only after tapping 'Watch an ad'" and "Ad code also starts only then".
- **Why it matters:** Someone who agrees has no way to change their mind. Google's form [reports when](https://developers.google.com/admob/ios/privacy) the app must offer one. Separately, Google's ad package can start its own measuring when the app opens, before any consent, unless a setting delays it.
- **Fix:** Add "Ad privacy choices" to Account, shown where Google's form requires it. This is a small design change. Turn on the package's `delayAppMeasurementInit` setting. Check consent before every ad request. Confirm with a network capture that nothing goes to Google before the tap.

### 8. Git would accept the server's secret files

- **Where:** The new `supabase/` folder, and "Secrets".
- **How it could be used:** There is no ignore file at the top of the repository, and the one in `mobile/` skips only `.env*.local`. I checked: `mobile/.env`, `supabase/functions/.env` and an Apple `.p8` key in `supabase/` would all be accepted. One careless commit gives every reader of the repository full access to the database or RevenueCat, and it stays in the history.
- **Fix:** Add an ignore file at the top covering `.env*` (except an example file), `*.p8`, `*.p12`, `*.jks` and `*.key`, before piece 6a. Turn on GitHub secret scanning. Complete the secrets list: it is missing Supabase's own secret key, the database password and the Google sign-in secret. Turn on two-step sign-in for every service account.
- No secrets are in the repository's current files. I did not search its history.

### 9. A stranger could request someone else's account deletion

- **Where:** The web page for deletion requests.
- **How it could be used:** The plan does not say how the page proves who is asking. If typing an email address is enough, anyone could delete another person's account and paid minutes.
- **Fix:** Send a code to that address and delete only after it is entered. Do not reveal whether an account exists. People who used Apple's hidden email must be told to enter the hidden address or delete in the app.

## Low

**10. Sign-in passes outlive the account (6b).** A pass can stay valid for a short time after deletion. A late `/usage` could then recreate data for a deleted person. *Fix:* check with Supabase that the user still exists, and link every table to the users table so such rows are refused. Do not rely only on the built-in pass check, because the older style of public app key can satisfy it. `/merge-guest` must confirm that the second pass is genuine and belongs to a guest, and never log it.

**11. A pack might be claimed twice (10).** Deleting an account also deletes the record that a store purchase was used. If the store still reports it, a new account could restore the same pack. *Fix:* keep only a scrambled (keyed hash) store transaction ID, with no user, and mention it in the privacy policy.

**12. Sign-in settings to write down (6b).** Keep "Confirm email" on, otherwise someone can open an account with another person's address. Turn off password and phone sign-in if the settings allow it. Codes last 10 minutes. Allow only our exact return address. Use a one-time value (nonce) with Apple sign-in. Ignore any link that carries tokens, because only the one-time proof flow is expected.

**13. Shared reels could reveal a location (8).** Videos added from the phone can contain the place they were filmed. If the reel maker copies those details, sharing the reel shares the place. *Fix:* write reels without location details, and test with a video that has them.

**14. Backups cover more than clips (2).** The plan leaves clips out of backups, but not the database with session names and dates. A restored phone would also list clips that are gone. *Fix:* leave the database out too, including Android phone-to-phone transfers, or say in the privacy policy that it is backed up.

## Checked and fine

- The user is taken from the sign-in pass, not the request. App keys in the plan are ones made to be public.
- Sign-in tokens are in the phone's secure storage, for this device only.
- Ad rewards need Google's signature, our ad unit and an unused ticket. Purchase messages only trigger a recheck with RevenueCat.
- **Accepted risk:** a changed app can record without limits or under-report its minutes, and a reinstall can reset free use. This costs us sales, not anyone's data. I agree that tracking devices to stop it would be worse.
- **Package check (`npm audit`):** 24 known issues today, all in testing and build tools. Adding the planned packages brings 5 more through `react-native-svg`, in the part that reads styles inside SVG files. With only our own bundled icons, I found no way to reach it. Never load SVG files from the internet or from users. Versions were the newest available, so repeat this in 05-review with the installed ones.

## Questions for the user

1. After signing out or deleting an account, may someone go on as a guest? The draft hides that choice. Then deleting an account means making a new one to keep recording, which weakens the reason for the guest option under Apple's rule. I recommend allowing it, with the month's used minutes still counted on that phone.
2. May we discard the name and photo Google sends? I recommend yes, because nothing in the design uses them.
3. Is the GitHub repository public or private? It decides how serious finding 8 would be.

## Not reviewed

- Any app or server code, database rules or service settings: none exist yet. Finding 1 and the sign-in settings need checking again in 05-review.
- The insides of the camera, purchase and ad packages, and the planned video module.
- Live pages of Supabase, RevenueCat and Google: blocked here. Statements about them come from search results, or from public source code where linked. Source code shows the latest version, which may differ from the hosted service.
- The privacy policy, terms and store answers: not written yet. This is not legal advice on privacy law, children or consent rules.
