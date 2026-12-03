# C64 side-scroller engine

A Commodore 64 engine for 2D side-scrolling games. The aim is that artists and designers build games
in a PC editor without writing code. This repository holds the 6502 engine. The editor comes in phase 4.

## Phases

1. **Scrolling core** - done: 8-way smooth scrolling at 50 fps, test level, runs in VICE
2. **Player and level** - done: run/jump physics, tile collision, one-way platforms, coins,
   camera follow, respawn, sprite status bar
3. Sprite multiplexer, enemies and behaviours
4. Editor: sprites, tiles, maps, objects, with C64 colour rules enforced
5. One-click build: export, pack, launch in VICE
6. Music and sound, EasyFlash cartridge output, polish

## Build and run

```powershell
.\build.ps1 -Run          # build and start in VICE
.\build.ps1 -Debug -Run   # border colours show CPU time: red = colour RAM, green = screen prep, blue = logic
.\build.ps1 -Auto -Run    # the player follows a scripted test run instead of the joystick
.\tests\measure.ps1       # autopilot at warp speed: missed frames, camera waits, respawns
.\tests\check_colour.ps1  # stops the autopilot at intervals and checks colour RAM cell by cell
.\tests\peek.ps1 -Labels px,py   # print engine variables from a running build
```

Controls: joystick in port 2, or **A / D** to run and **W / SPACE** to jump (hold for a higher jump).

The tools are in `tools\`: cc65 (snapshot) and VICE 3.10 (GTK3, win64), both portable and not in git.

## Source

| File | What it is |
|---|---|
| `src/main.s` | start-up, main loop, raster IRQ, scroller, camera |
| `src/player.inc` | player physics, tile collision, coins, respawn, changing level cells |
| `src/hud.inc` | status bar (lives, coins, score) drawn into 7 sprites |
| `src/engine.inc` | memory map, physics and camera settings (future editor sliders) |
| `src/gfx.inc` | test charset, tile definitions, what each character does (solid, platform, coin) |
| `src/sprites.inc` | player sprite frames and status-bar font, drawn as text |
| `src/level.s` | test level, drawn as text |

## How it works

**Scrolling**
* The level is 2x2 meta-tiles (80 x 25 tiles in the test level). At start-up it is expanded into a flat
  character map (`$8000`) and colour map (`$A000`), one byte per 8x8 cell.
* Two screens (`$4000`, `$4400`) are double-buffered in VIC bank 1, and the charset is at `$4800`.
  Fine scrolling uses XSCROLL/YSCROLL in the 38x24 window.
* The engine predicts the next coarse step from the camera's speed and direction, and prepares the
  hidden screen for it a few rows per frame.
* At a character boundary the screens flip in the bottom border (raster IRQ at line 250). Colour RAM
  cannot be double-buffered, so it is updated right after the flip, racing ahead of the beam:
  * **right / down / left:** a generated, fully unrolled routine shifts colour RAM by one cell
    (about 8.5 cycles per cell), then fills the new edge from the colour map.
  * **up:** the bottom half is shifted bottom-up first (the beam is still in the border), then the
    top half is rewritten from the colour map ahead of the beam.
* If the hidden screen is not ready, the camera holds on that axis for a frame instead of tearing.

**Player**
* 12x20 hitbox with 1/256-pixel positions. Moves X then Y, and resolves each against the character map.
* Characters have attributes: solid, one-way platform (land on it from above, jump up through it), coin.
* Game-feel features: acceleration and friction, variable jump height (let go early for a short hop),
  coyote time (jump just after walking off a ledge), jump buffering (press just before landing).
* Camera follows with a dead zone. A respawn jumps the camera straight to the start, which costs one frame.

**Status bar:** 7 hires sprites over the bottom of the playfield, so no raster split is needed.

## Measured (VICE, PAL, autopilot run with jumps, coins and falls into the pit)

* 13,283 frames: **1 missed frame** in play. There were also 11 respawns, which cost one frame each by design.
* Camera waits: 8.6% of frames. The camera held one axis for a frame, mostly during jumps when the vertical
  direction keeps changing. It catches up in the next frames.
* Colour RAM checked cell by cell against the map at random moments: correct whenever no update was in progress.

## Known limits / next optimisations

* Frames that move the camera up are near the limit (about 11,000 cycles of colour work).
* Camera waits could be reduced further with a faster screen preparation, for example an unrolled
  char shift like the colour one.
* The flat maps limit levels to 256 characters wide and 8 KB each. Larger levels will stream from tiles.
* PAL only so far. NTSC has fewer cycles per frame and needs its own timing check.
* Placeholder art. The `?` blocks are solid but don't react yet.
