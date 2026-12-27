# Account and looks

Sign in, minutes, and whether the app is light or dark.

## Sub-features

- `look-choose`: Light, Dark or Automatic. Light is the default
- `account-sign-in`, `account-minutes`: the screens, not connected yet
- `account-update`: Test version, Get the latest version

## How to get to it (user POV)

- Tap the person at the top left of the camera, or Account in Sessions.

## Driving it with the virtual phone

Preconditions: none.

- **Looks.** `phone` chooses Dark, Light and Automatic, and shows Account and the camera each time. The space around the camera is beige in light and black in dark.
- **The phone's own dark mode.** `phone` turns it on and shows the main screens. They follow only with Automatic.
- **Large text.** `easy-to-use` goes through Account, Get minutes and Sign in. No button may say `NO NAME`.

## Gotchas

- Signing in and buying only say "Not connected in this test version". That is right until the accounts exist.
- The phones are offline, so `account-update` cannot be tried here. It needs the user's phone.
