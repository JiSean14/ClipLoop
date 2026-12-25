# 06-release

Get an approved build to testers, then to the stores. Owner: `release-manager`.

## Inputs

| Source | File/Location | Section/Scope | Why |
|---|---|---|---|
| Previous stage | [05-verify/output](../05-verify/output/) | `[slug]-verify.md` | Only release what passed |
| Product | [product.md](../../shared/product.md) | App ID, store accounts | Identity |
| Stores | [store-rules.md](../../shared/store-rules.md) | Full file | Requirements |
| Skill, Expo | `eas-app-stores` from the Expo plugin | Full skill | Build, sign and submit commands |

## Process

1. If the App ID or an account is missing, stop and ask.
2. Confirm every store rule marked "check" on its live page.
3. Draft the listing: name, description, keywords, screenshots needed, privacy answers.
4. After approval, build and send to TestFlight and Google Play closed testing.
5. Collect tester feedback. Problems go back to 04-build.
6. After approval, submit for production, then record versions and review status.

## Checkpoints

| After Step | Agent Presents | Human Decides |
|---|---|---|
| 3 | Listing and privacy answers | Whether they are true and good |
| 3 | The exact build commands and any cost | Whether to run them |
| 5 | Tester feedback | Whether to submit for production |

## Outputs

| Artifact | Location | Format |
|---|---|---|
| Release note | `output/[slug]-release.md` | Versions, listing text, store status, next steps |
