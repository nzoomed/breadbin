# C64 side-scroller engine

A Commodore 64 engine for 2D side-scrolling games. The aim is that artists and designers build games
in a PC editor without writing code. This repository holds the 6502 engine. The editor comes in phase 4.

## Phases

1. **Scrolling core** - done: 8-way smooth scrolling at 50 fps, test level, runs in VICE
2. Player physics, tile collision, status bar (raster split)
3. Sprite multiplexer, enemies and behaviours
4. Editor: sprites, tiles, maps, objects, with C64 colour rules enforced
5. One-click build: export, pack, launch in VICE
6. Music and sound, EasyFlash cartridge output, polish

## Build and run

```powershell
.\build.ps1 -Run          # build and start in VICE
.\build.ps1 -Debug -Run   # border colours show CPU time: red = colour RAM, green = screen prep, blue = logic
.\build.ps1 -Auto -Run    # camera follows a test path instead of the joystick
.\tests\measure.ps1       # runs the -Auto -Debug build at warp speed and reports missed frames
```

Controls: joystick in port 2, or **W A S D**. **Fire / SPACE** doubles the speed.

The tools are in `tools\`: cc65 (snapshot) and VICE 3.10 (GTK3, win64), both portable.

## How the scroller works (phase 1)

* The level is 2x2 meta-tiles (80 x 25 tiles in the test level). At start-up it is expanded into a flat
  character map (`$8000`) and colour map (`$A000`), one byte per 8x8 cell.
* Two screens (`$4000`, `$4400`) are double-buffered in VIC bank 1, and the charset is at `$4800`.
* Fine scrolling uses XSCROLL/YSCROLL in the 38x24 window.
* The engine predicts the next coarse step from the camera speed and direction. It prepares the
  hidden screen for that step a few rows per frame (13 rows, or 3 rows on frames that also rewrite colour RAM).
* At a character boundary the screens flip in the bottom border (raster IRQ at line 250). Colour RAM
  cannot be double-buffered, so it is rewritten from the colour map, racing ahead of the beam.
* If the hidden screen is not ready (usually right after a change of direction), the camera holds on
  that axis for a frame or two instead of tearing.

## Measured (VICE, PAL, autopilot path)

* 11,868 frames, **0 missed frames**
* 258 frames (2.2%) where the camera held one axis, almost all at changes of direction

## Known limits / next optimisations

* The colour RAM rewrite costs about 14,000 cycles on a coarse-step frame. An unrolled colour *shift*
  would cost about 8,500, which leaves more time for game logic.
* The flat maps limit levels to 256 characters wide and 8 KB each. Larger levels will stream from tiles.
* PAL only so far. NTSC has fewer cycles per frame and needs its own timing check.
