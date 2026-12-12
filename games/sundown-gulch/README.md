# Sundown Gulch

A western for the Commodore 64, made with Breadbin to show what the engine can do.

The Gallows Gang has taken over the town of Sundown Gulch. You're the new sheriff. Ride in,
clear them out, and free the people they've locked up. Each level ends with an ambush.

**Work in progress.** Level 1, Main Street, is playable. Still to come:

1. ~~Main Street, on today's engine~~
2. Levels 2-4 (Red Rock Canyon, the silver mine, the gang's hideout), a western tune, sounds
   and a title picture
3. Hearts and ammunition (the engine)
4. Enemies that shoot back
5. The rescue opens only when the ambush is beaten, and checkpoints
6. Power-ups, testing on NTSC, and a release

## Play it

Run `make.bat` in this folder (double-click it, or `games\sundown-gulch\make.bat -Run` to play
it in VICE straight away). It writes `build\sundown-gulch\sundown-gulch.d64`: drop it onto
VICE. Run `build.bat` first if you have never built the engine.

Controls: joystick in port 2. Left and right to walk, up to jump, fire to shoot.

## Change it

Open `sundown-gulch.c64proj` in the editor (`editor.bat`, then Open). Everything can be
changed there. But that file is made from the sources here, so the next `make.bat` overwrites
it: change the sources instead, or keep your edited copy under another name.

| File | What it holds |
|---|---|
| `art.js` | the sprites (drawn as text) and their colours, enemy types, shooting, sounds: shared by every level |
| `town.js` | the Town tile set: its tiles (drawn as text), their colours, and the symbols for its maps |
| `level1.js` | Main Street's map, drawn as text, with its enemies and the player's start |
| `make.js`, `make.html`, `make.ps1` | turn the sources into the project and the game, with the editor's own code (in Microsoft Edge, without a window) |

`make.bat` also draws `build\sundown-gulch\map.png` (every level, with its enemies) and
`sheet.png` (the tiles and sprites). Look at them after changing the art.

`tests\sundown.ps1` plays the game in VICE: the title, jumps onto an awning and a roof, and
the jail door that ends the level.
