# Launch plan: mvp

Everything to do before the public launch besides building the app. Android goes first; iPhone follows with its own steps. Written on 27 December 2026 and still open for additions.

**Who:** You = the owner. Claude = this workspace. Anything that costs money is asked first. Points marked "check" came from search results, so confirm them on the live page before acting.

## Step 1: start now, free

No account is needed for these.

- [ ] **Find testers.** 15 to 20 people with Android phones and a Google account. Google asks for 12 who stay 14 days in a row, so have spares. *You*
- [ ] **Decide what the public may see about you.** Google Play can show a seller's address and phone number, also for a personal account (check). Look into a business address or mailbox, and a separate phone number, if you do not want your home ones shown. *You*
- [ ] **Give the details for the legal pages:** name to show, postal address, support email. *You*
- [ ] **Check the name.** Search "Clipterval" in both stores, on the web and in trademark registers. *Claude searches, you decide*
- [ ] **Choose the final app ID.** It cannot change once the app is in a store. *You, from Claude's suggestion*
- [ ] **Set prices** for minutes and the subscription. *You, from Claude's suggestion*
- [ ] **Protect your own accounts.** A password manager, a different password for each service, and two-step sign-in on your email, GitHub and Expo first. *You*
- [ ] **Try the app for real.** A one-hour 4K session, an answered call, the reel editor and Suggested edit with real yoga video. *You*

## Step 2: open the accounts

In this order, because later ones need earlier ones. Two-step sign-in on every one. Keep the recovery codes somewhere safe, not only on your phone.

| # | Account | Needs | Cost |
|---|---|---|---|
| 1 | Web address | Your choice of name | Small yearly fee |
| 2 | Support email on that address | 1 | Depends on the provider |
| 3 | Supabase: one test and one live project | | Free now, 25 USD a month from launch |
| 4 | Resend, for sign-in emails | 1 | Free plan, decided |
| 5 | Google Cloud, for Google sign-in | | Free |
| 6 | Google Play, personal account | ID check, contact details (check) | 25 USD once |
| 7 | Google payments profile, with bank and tax details | 6 | Free |
| 8 | RevenueCat | 6 | Free to start (check) |
| 9 | AdMob | 1, 6 | Free |

*You open them, with Claude's step-by-step help. Keys go in through the secure form, never in chat.*

If you may build more apps, use a general business name for the web address, the support email and the store accounts, not "Clipterval".

## Costs

Prices come from search results of 27 December 2026. Confirm each on its own page before paying.

| Cost | Price | With a second app |
|---|---|---|
| Google Play account | 25 USD once | Nothing more |
| Apple membership, only for iPhone | 99 USD a year | Nothing more |
| Google sign-in, AdMob | Free | Nothing more |
| Supabase, from launch | 25 USD a month, with the first project | About 10 USD a month for each further project. This also counts for a test project under the same paid plan |
| Resend | Free to 100 emails a day, then 20 USD a month | Shares the same limit |
| Expo | Free to 1,000 users a month, then 19 USD a month for 3,000 | Probably shares the same limit |
| RevenueCat | Free to 2,500 USD of sales a month, then 1% | Probably shares the same limit |
| Support email, business registration | Depends on the provider, and SSM | Can be shared under one business name |
| Web address | Small yearly fee | Can be shared, each app under its own part of it |
| The stores' share of sales | Google from about 10%, plus a payment fee in some countries. Apple's to be checked | Taken from each app's own sales |
| Legal check | Ask for a price | Each app needs its own pages |
| Google's 14-day test | Free | Probably again for each app |

Fixed costs after launch are about 25 USD a month for Android alone, and about 8 more with iPhone.

**Expo's limit.** Quick updates reach 1,000 users a month on the free plan. Above that, the installed app should keep working, but some people may not get a quick update. Before launch, choose one:

- [ ] Stay free, and send important fixes through the Play Store, which has no such limit but waits for Google's review.
- [ ] Pay for the next plan when the number of users gets close. *You decide. Claude confirms the limit and what happens above it first*

## Step 3: connect and protect

- [ ] **Keep a test copy apart from the live one.** *Claude*
  - Test copy: the test app that is on your phone today, with its own Supabase project, made-up people and pretend purchases.
  - Live: the store app, with the live Supabase project.
  - The two never share data or keys. Every change goes to the test copy first, and to the live one only after you approve.
  - Before launch, prove that the test app cannot reach the live server.
- [ ] Connect sign-in, purchases and ads. *Claude*
- [ ] Set spending limits, or billing alerts where there is no limit. *You and Claude*
- [ ] Daily backups, with one practice restore. *Claude*
- [ ] Crash reports, server error logs, and a warning if the server stops. *Claude*

## Step 4: security

A paid penetration test is **not** planned for the first launch. Videos never leave the phone, there are no passwords, the stores handle card details, and the server holds little: email address, minutes, session times and purchases. The baseline checks of OWASP, the usual public standard for app security, fit this app.

Reconsider a paid test if the app starts storing videos online, a business customer asks for one, or the number of paying users makes a leak costly.

**Done:** a review of the plan, and one of the server code. **Not done:** a second look at the fixes from the server review, and anything on a live server.

- [ ] **Review the finished app and server,** and the earlier fixes. *`security-reviewer`*
- [ ] **Try to break into our own test server.** Read or change someone else's minutes, get free minutes, claim a purchase or ad twice, use an expired sign-in, delete another person's account. Only our own test project, never by flooding it. Supabase allows this without asking, but wants notice before automatic scanners (check). *`security-reviewer`*
- [ ] **Check the finished Android app** against OWASP's baseline: what it stores, asks permission for and sends, and that no secret is inside. *`security-reviewer`*
- [ ] **Packages with known problems.** On 27 December 2026 `npm audit` listed 25, 2 of them high. The high ones are in the part of the drawing package that reads styles of SVG files, and the app loads none from outside. Repeat on the final version. *Claude*
- [ ] **Search the code and its history for secrets.** Turn on GitHub's secret scanning and warnings about packages. The repository is public for now. *Claude and you*
- [ ] **Keep the app's signing key safe,** with a backup outside this computer. *You and Claude*
- [ ] **Decide about abuse of the sign-in emails.** A script could use up the 100 a day. This was accepted for testing only. Choose again: accept it, or add an "are you human" check. *You*
- [ ] **Load test the server once.** About 1,000 pretend people open the app, sign in, send finished sessions and ask for their minutes at the same time. *Claude*
  - Only on the test copy, with made-up people and no real emails.
  - Read Supabase's rules on load tests first, and ask the user if it would cost money.
  - Passes if no session is lost or counted twice, and the app still records and shows the last known balance while the server is slow or refuses.
- [ ] **Write a one-page plan for a leak:** how to shut things off, change the keys, and whom to tell and how fast, see [legal checks](#legal-checks). *Claude drafts, you check the legal part*

## Step 5: Google Play's 14-day test

- [ ] Write the store page: name, description, screenshots, age rating. *Claude drafts, you approve*
- [ ] Fill in the privacy answers. They must match the privacy page and what the app really sends. Choose 18 and over as the audience, so that Google's extra rules for children's apps do not apply (check). *Claude drafts, you approve*
- [ ] Full test on the virtual phone and on at least three real Android phones of different makes. *`qa-engineer`, you and friends*
- [ ] Start the closed test. Every tester joins, installs from the Play Store and stays all 14 days. *You*
- [ ] Ask what they think in week one and week two, and write down what was fixed. Google asks about this afterwards. *You and Claude*

## Step 6: launch

- [ ] Apply for public access, answer Google's questions, and wait for its decision. *You, with drafts from Claude*
- [ ] Move Supabase to the paid plan. *You*
- [ ] Release to a small share of people first, then to everyone. *Claude prepares, you approve*
- [ ] In the first week, look daily at crashes, server errors, emails sent and support messages. *You and Claude*

## Legal checks

Finish these before step 5, because Google Play asks for the privacy page. The app is run from Malaysia. The points below come from summaries by law firms and others found on 27 December 2026, not from the laws themselves, and Claude is not a lawyer.

**Before anyone checks**

- [ ] Fill in the gaps in the privacy page, terms and support page. They are marked in yellow. *You*
- [ ] Draft the privacy page in Bahasa Malaysia. The privacy law (PDPA) asks for it in Malay and English. *Claude, then a fluent person*
- [ ] Compare the pages with what the finished app and each company really do. *`security-reviewer`*

**For someone who knows Malaysian law.** You choose who, and ask the price first.

- [ ] The privacy page, terms, support page and account deletion page as a whole, also the limit on what we are responsible for.
- [ ] Users under 18: is the wording enough, or must the app itself ask for an age or a parent's permission?
- [ ] Data kept abroad: does the notice say enough about who receives data in other countries, and why? Suggested place for the server: Singapore.
- [ ] Whether a data protection officer is needed, and from how many users.
- [ ] Whether the 2024 rules for online sellers cover an app sold through the stores, and what must then be shown.
- [ ] Minutes, packs and the subscription: refunds, automatic renewal, and minutes that run out each month.
- [ ] Filming other people: is the user clearly the one who must ask their permission?
- [ ] A leak: tell the Commissioner within 72 hours if it could do significant harm or touches more than 1,000 people, and the people themselves within 7 days after that if it could do significant harm. Confirm, then it goes into the plan for a leak.
- [ ] Other countries, such as those of the EU, have their own rules. Which countries come first? A short list keeps this small. *You decide*

**For SSM and an accountant or LHDN**

- [ ] **Business registration (SSM).** One guide says anyone doing business must register, at about RM30 a year under your own name or RM60 under a trade name. Ask whether an app with ads and purchases counts, and from when. *You, before opening the Google Play account*
- [ ] **Income tax.** How to declare what the app earns. *You, before the first sale*

**After that**

- [ ] Change what they found, then you approve the pages. *Claude, you*
- [ ] Put them online and link them from the app and the store page. *Claude*

## iPhone, later

The screens and rules are shared with Android. The part that cuts, joins and measures video is not, and has to be written again for iPhone.

**Build.** No Apple account needed. *Claude*

- [ ] Get the app open on a simulated iPhone, and check every screen, swipe, pinch and ruler.
- [ ] Write the iPhone half of the video tools: cut, join, pictures, reels, Suggested edit, heat.
- [ ] An independent review. Then the whole main path on the simulated iPhone.

**Real iPhone.** A simulated one has no camera, heat or calls. *You and a friend with a Mac, with Claude's steps*

- [ ] Find out the Mac's macOS version and the iPhone model. The Mac must run Apple's newest Xcode. If it cannot, the Apple membership has to come first.
- [ ] Repeat the recording trial: smoothness in 4K, one hour, heat, battery, an answered call, a locked screen, sideways, sound. Free installs stop working after 7 days.
- [ ] Try at least two iPhone models, one of them older.

**Apple account.** 99 USD a year. *You open it, Claude connects*

- [ ] Membership, then tax and bank forms.
- [ ] Sign in with Apple, and its removal when an account is deleted.
- [ ] Purchases and the subscription through Apple, with refunds and restoring, tested with pretend money. Ads and Apple's rules on tracking.

**Apple's review**

- [ ] Try-out through TestFlight. There is no minimum number of testers.
- [ ] Store page with iPhone screenshots, age rating and Apple's own privacy answers.
- [ ] A way for the reviewer to try everything, and a note on why the app records by itself.
- [ ] Apple may refuse the first try. Fix and send again.

## Decided

- Minimum age: 18, or younger with a parent's permission, 27 December 2026.
- Google Play account in your own name, not a company, 27 December 2026.
- Sign-in emails stay on Resend's free plan. After 100 in a day, email codes stop until the next day. Google sign-in and guest use carry on. The owner is warned at 50.
