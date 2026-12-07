# C64 side-scroller engine

A Commodore 64 engine for 2D side-scrolling games. The aim is that artists and designers build games
in a PC editor without writing code. This repository holds the 6502 engine and the editor (start it with `editor.bat`,
see [docs/editor.md](docs/editor.md)).

## Phases

1. **Scrolling core** - done: 8-way smooth scrolling at 50 fps, test level, runs in VICE
2. **Player and level** - done: run/jump physics, tile collision, one-way platforms, coins,
   camera follow, respawn, sprite status bar
3. **Sprites and enemies** - done: sprite multiplexer (16 sprites on 8), 4 enemy behaviours from a type
   table, enemies placed by a level object list, stomping, losing a life, blinking invulnerability
4. **Editor** - done: open, save, check and export levels as playable game files; map, tile and sprite
   editing with C64 colour rules enforced; player and enemy settings; autosave and built-in help
5. **One-click build** - done: `editor.bat` starts the editor with a helper; Play (F9) and Play from here
   run the level in VICE; Export disk makes a 1541 disk image; exports are packed so they load faster
6. **Games** - in progress: done so far: a game of several levels (a goal tile, LEVEL COMPLETE, the next level
   loaded from disk, GAME OVER, a title screen with the game's name); sound effects (a SID player, presets
   and sliders in the editor); music (a .sid from a tracker, a song per level and one for the title, its
   cost measured in the editor); EasyFlash cartridge export (the game and its levels on a .crt, levels
   copied from the cartridge at once); a stronger packer (games packed to 57% instead of 68%).
   Still to come: polish

## Build and run

```powershell
.\build.ps1 -Run          # build and start in VICE
.\build.ps1 -Debug -Run   # border colours show CPU time: red = colour RAM, green = screen prep, blue = logic
.\build.ps1 -Auto -Run    # the player follows a scripted test run instead of the joystick
.\build.ps1 -Level test   # build with levels\<name>\level.s (default: test)
.\editor.bat              # start the level editor (with playing in VICE)
.\tests\editor_roundtrip.ps1  # editor: import + export the test level, must match the assembler build
.\tests\helper.ps1        # editor helper: refuses other sites and wrong keys, runs a game in VICE
.\tests\gameflow.ps1      # title, goal, game over, and a two-level game loading its levels from a disk
.\tests\cartridge.ps1     # the same on an EasyFlash cartridge (after editor_roundtrip.ps1)
.\tests\sfx.ps1           # the sound effects, recorded from VICE: each heard, at its pitch
.\tests\music.ps1         # the music, recorded from VICE: the title's chords, the game's first notes
.\tests\measure.ps1       # autopilot at warp speed: missed frames, camera waits, logic time, dropped sprites
.\tests\histogram.ps1     # when the game logic finished each frame, with and without colour RAM work
.\tests\check_colour.ps1  # stops the autopilot at intervals and checks colour RAM cell by cell
.\tests\colourmix.ps1 -Run  # test screen for flicker and PAL line colour mixing
.\tests\peek.ps1 -Labels px,py   # print engine variables from a running build
```

Controls: joystick in port 2, or **A / D** to run and **W / SPACE** to jump (hold for a higher jump).

The tools are in `tools\`: cc65 (snapshot) and VICE 3.10 (GTK3, win64), both portable and not in git.

## Source

| File | What it is |
|---|---|
| `src/main.s` | start-up, main loop, raster IRQ, scroller, camera |
| `src/player.inc` | player physics, tile collision, coins, respawn, changing level cells |
| `src/hud.inc` | status bar (lives, coins, score, messages) drawn into 7 sprites |
| `src/sfx.inc` | sound effects on SID voice 3: one for each game event, from the level block |
| `src/music.inc` | music: copies the game's tune to `$5900`, starts and stops songs, plays it once a frame |
| `src/game.inc` | the game around the levels: title screen, level complete, game over, loading the next level from disk or cartridge |
| `src/efboot.s` | the start-up code of an EasyFlash cartridge (bank 0): copies the game to `$0801` and starts it |
| `src/mux.inc` | sprite multiplexer and the raster IRQ chain (flip, sprite reuse, status bar) |
| `src/enemies.inc` | enemy behaviours, stomp and damage |
| `src/anim.inc` | animated characters: timers, and copying frames into the character set |
| `src/level.inc` | reads the level block at start-up: colours, physics, enemy types, characters, sprites |
| `src/level_format.inc` | the level block layout: header offsets, physics, enemy flags, character behaviour bits, animations |
| `src/engine.inc` | memory map, screen layout, enemy and camera settings |
| `src/font.inc` | status-bar font, drawn as text |
| `levels/test/level.s` | the test level: colours, characters, tiles, map, enemies, sprite frames, physics, coin animation, sounds, the test tune |
| `music/test-tune.s` | an original test tune (two songs) and its small player, built into `build\test-tune.sid` |
| `levels/level.cfg` | linker config that turns a level source into a level block |

The game file is the engine with a **level block** appended: `engine.prg = engine + level.bin`.
The engine finds the block at its own end and reads everything level-specific from it, so a new level
never needs the engine rebuilt. The format is described in [docs/level-format.md](docs/level-format.md).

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

**Sprites**
* Each frame the game adds up to 16 sprites to a list. The multiplexer sorts them top to bottom and
  hands out the 8 hardware sprites in turn. A hardware sprite is reused further down once its previous
  sprite has been drawn, by a raster IRQ timed just after it. If there isn't time, the sprite is left
  out for that frame (counted in debug builds).
* The list is double-buffered: the game builds the next one while the IRQs show the current one.
* One IRQ chain per frame: the flip (bottom border, scroll registers + first 8 sprites), sprite reuse
  as needed, then the status strip: from line 232 the screen is blanked to black (an invalid VIC mode,
  switched in the right border of the line before so the edge is clean) and sprites 0-6 become the
  status bar (7 hires sprites). The playfield is the 177 lines above the strip; every sprite in it is
  shown. An enemy that isn't on screen can't hurt the player.

**Enemies**
* An enemy type is one row of a table: behaviour (walk, hop, fly, chase), flags (gravity, turns at
  ledges, can be stomped), speed, colour, score. The level has a list of (type, tile X, tile Y).
  The editor writes both.
* Enemies near the screen are updated every second frame, half of them each frame, moving twice as
  far. They look for walls and ledges only when their front edge enters a new 8x8 cell.
* Jumping on a stompable enemy squashes it and bounces you (higher if you hold jump). Any other
  touch costs a life; you then blink for 2 seconds and the enemies go back to their start.

**Frame budget:** colour RAM first (it races the beam), then the game logic, then screen preparation
with whatever time is left, until the next flip starts. Frames with no colour work also prepare
before the logic, so a finished screen can be used in the same frame. Frames that shift colour RAM
are the busiest, so enemy moves are held back from them and the next frame catches up.

**Animated characters**
* A level can list up to 8 runs of characters with frames (waterfalls, water, spinning coins). The
  engine copies a due frame into the character set right after the flip, on frames without colour
  RAM work, so every copy on screen changes at once and the cost doesn't depend on how many there are.

## Measured (VICE, PAL, autopilot run through the level with 9 enemies)

* 20,374 frames: **18 missed frames** (0.09%). Respawns redraw the whole screen and are counted apart.
* Worst frame: the logic ended 296 raster lines after the flip (a frame is 312).
* Camera waits: 14.6% of frames (8.6% in phase 2). The enemies take CPU time from screen preparation,
  so the camera more often holds one axis for a frame, mostly in diagonal moves. It catches up after.
* No sprites had to be dropped. Colour RAM checked cell by cell: correct.
* The autopilot isn't hurt by enemies, so it gets through the level; stomps and pit deaths still count.
## Known limits / next optimisations

* Frames that move the camera up are near the limit (about 11,000 cycles of colour work).
* Camera waits could be reduced further with a faster screen preparation, for example an unrolled
  char shift like the colour one.
* The flat maps limit levels to 256 characters wide and 8 KB each. Larger levels will stream from tiles.
* PAL only so far. NTSC has fewer cycles per frame and needs its own timing check.
* Placeholder art. The `?` blocks are solid but don't react yet.
* Camera waits went up with the enemies. The next gain is a faster screen preparation (generated copy
  code, which needs memory to be rearranged).
* A sprite only partly above the status strip isn't shown (it pops in/out at the strip edge, like
  at the sides).
* Only screen rows 0-22 are kept up to date (`SCR_ROWS` = 23): rows 23-24 are always under the
  status strip, so screen preparation and colour shifting skip them (about 8% less scrolling work),
  and the camera can go two rows lower, so the whole map can be seen.
* After the black status strip, the mid-screen culling fix and skipping the hidden rows: a 25-second
  run gave 1 missed frame in 10,590 (11 before skipping the rows), worst logic frame 299 lines (307
  before), no sprites dropped, colour RAM correct. Camera waits 11.9%: the autopilot route now
  scrolls further down, so this isn't directly comparable. The status IRQ waits about 1.5 lines to
  time the blanking.
* With the spinning coins (animated characters): 1 missed frame in 10,805, worst logic frame 302 lines.
* Enemies far from the screen are frozen, not simulated. No game over yet: lives go back to 3.
