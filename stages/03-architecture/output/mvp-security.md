# Security and privacy review: mvp

Reviewed on 25 December 2026: the [draft architecture](mvp-architecture.md) against the [approved design](../../02-design/output/mvp-design.md). There is no code yet, so these are gaps in the plan, not faults seen in a running app.

**Result.** The basic shape is sound: videos never leave the phone, the server holds little, and the app cannot grant itself saved minutes. Fix finding 1 in the plan before the database is built. Findings 2 to 9 should be written into the plan before approval. The rest can be rules for the build.

| # | Severity | Finding | Fix before piece |
|---|---|---|---|
| 1 | High | Database functions could be open to anyone | 6a |
| 2 | Medium | One person can use up everyone's sign-in emails | 6b |
| 3 | Medium | Two accounts on one phone get mixed up | 2, 7 |
| 4 | Medium | A guest's subscription can be lost when they sign in | 10 |
| 5 | Medium | The server will hold names, photos and internet addresses | 6b, launch |
| 6 | Medium | Packages ask for more permissions than the plan says | 1, 4 |
| 7 | Medium | Ad consent cannot be changed, and ad measuring can start at launch | 11 |
| 8 | Medium | Git would accept the server's secret files | 6a |
| 9 | Medium | A stranger could request someone else's account deletion | 6b |
| 10 to 14 | Low | See below | As noted |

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
