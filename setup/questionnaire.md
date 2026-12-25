# Setup questionnaire

Agent: ask everything in one message. Write the answers into [shared/product.md](../shared/product.md), replacing each `{{PLACEHOLDER}}`. The user can say "skip" to take the default. Questions 6 and 7 may be left open, but 06-release cannot run without them.

1. What does Clipterval do, in one sentence? `{{ONE_LINER}}`
2. Who is it for, and what do they use today instead? `{{AUDIENCE}}`
3. How will it make money? Default: free, decide later. `{{BUSINESS_MODEL}}`
4. Does it need accounts, a server or syncing between devices? Default: no, data stays on the phone. `{{BACKEND_NEEDS}}`
5. Two or three apps whose look you like, and one you dislike. `{{LOOK}}`
6. The app's permanent ID, in the form `com.yourname.clipterval`. It cannot change after the first store upload. `{{APP_ID}}`
7. Do you have Apple Developer, Google Play Console and Expo accounts? Is the Play account personal or organization? `{{ACCOUNTS}}`
8. What do you test on: iPhone, Android phone, Mac? `{{DEVICES}}`

## After the answers

1. Search `shared/` for any `{{` that is left and ask about it.
2. If question 6 was answered, set `ios.bundleIdentifier` and `android.package` in `mobile/app.json`.
3. Tell the user the next step is [01-shape](../stages/01-shape/CONTEXT.md) with the slug `mvp`.
