# Sessions and clips

All sessions as a deck of cards or a grid, and below them the newest clips under their dates.

## Sub-features

- `sessions-grid`: swipe up, or All, for every session at once
- `clips-pinch`: two fingers make the clips larger or smaller, in four sizes, without a blink or a jump
- `clips-size-kept`: the size is the same after the app was closed
- `clip-open`: a tap plays a clip, and shows how long it is, never the time of day

## How to get to it (user POV)

- Tap Sessions at the bottom of the camera.
- Scroll down to the clips and pinch. Tap one to play it.
- After a session its clips open by themselves.

## Driving it with the virtual phone

Preconditions: `pinch` records a short session for its first part, then puts its own numbered pictures in place of the clips.

- **Pinching.** `pinch-clips.py` pinches slowly, quickly, while scrolling and again and again, and compares how wide the clips are. It must say `Pinching worked.`
- **No blink.** `pinch-film.py` films 39 pinches and looks at every frame. It must say `Every pinch was smooth.`
- **Grid.** `easy-to-use` opens `All sessions` and goes back.
- **Playing.** `phone` opens a clip after recording. See the picture `Clip player`.

## Gotchas

- When a pinch fails, look at its strip of pictures. One jump among frames that are 100 ms apart can be the slow phone. Run it again before you change the app, and say so.
- A pinch that ends at the size it began with is not a fault.
- Not covered: swiping through the deck, and how smooth it feels at 120 frames a second.
