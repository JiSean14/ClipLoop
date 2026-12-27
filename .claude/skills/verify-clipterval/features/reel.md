# Make a reel

Clips become one upright video. Suggested edit chooses for the user, and Compile takes the clips the user picked. Both open the same editor.

## Sub-features

- `edit-play`: the timeline follows the video, and the video follows a slide
- `edit-one`: a tapped clip plays by itself, and a tap beside it brings back the whole reel
- `edit-trim`, `edit-move`, `edit-split`, `edit-rotate`, `edit-remove`: change a clip
- `edit-undo`: Undo and Redo for every change
- `edit-left-out`: add clips, also those Suggested edit left out
- `reel-save`: Make reel, then Save to Gallery

## How to get to it (user POV)

- In a session, tap Suggested edit.
- Or choose clips, or Select all, and tap Compile.
- From a finished reel, tap Edit.

## Driving it with the virtual phone

Preconditions: a session with at least three clips, which `phone` records itself. `edit_reel()` in `use-full-app.py` does the editing.

- **Tools fit.** `Rotate reel` must be on the screen in full.
- **Play and slide.** The words `Place in the reel, 0:04 of 1:30` must change.
- **Trim.** Drag `Start of the clip`. The clip gets shorter. Undo brings it back, and Redo trims it again.
- **Move.** Hold a clip, then drag it. Its number changes.
- **Split.** `Clip 1 of 7` becomes `Clip 1 of 8`. Undo makes it 7 again.
- **Make it.** `Make reel`, wait for `Your reel`, then `Save to Gallery`.
- **The file.** `compare-colors.sh` compares the saved reel with its clips.
- **Large text.** `easy-to-use` shows the editor at twice the text size. No word may break in the middle.

## Gotchas

- Slide on the ruler, not on the clips. A chosen clip's handles reach 24 beyond its ends, and a slide there trims.
- Keep away from the sides of the screen. Android takes a swipe there as Back.
- Only the clips near the screen are listed. Do not compare whole lists.
- Not covered: Remove, Add clips and Left out, moving a clip further than the screen, 4K, and real yoga footage in Suggested edit.
