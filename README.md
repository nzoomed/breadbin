# Breadbin

*Commodore 64 game engine, built entirely with Claude Opus 5.5.*

Breadbin is a Commodore 64 engine for 2D side-scrolling games, named after the C64's nickname. The aim is that artists and designers build games
in a PC editor without writing code. This repository holds the 6502 engine and the editor (start it with `editor.bat`,
see [docs/editor.md](docs/editor.md)).

![Breadbin's editor with Main Street, the first level of Sundown Gulch, open](docs/images/breadbin-editor.png)

## Made with it: Sundown Gulch

A western in 16 levels, the demo game that comes with Breadbin ([about the game](games/sundown-gulch/README.md)).
Download `sundown-gulch.d64` from [Releases](https://github.com/nzoomed/breadbin/releases) and open it in any C64 emulator.

| | |
|---|---|
| ![The title picture](docs/images/sundown-gulch-1-title.png) | ![Main Street: the hotel and the baths](docs/images/sundown-gulch-2-main-street.png) |
| ![Inside the saloon](docs/images/sundown-gulch-3-saloon.png) | ![Red Rock Canyon](docs/images/sundown-gulch-4-red-rock-canyon.png) |
| ![The Silver Mine](docs/images/sundown-gulch-5-silver-mine.png) | ![The Hideout](docs/images/sundown-gulch-6-hideout.png) |

## Documentation

| | |
|---|---|
| [docs/tutorial.md](docs/tutorial.md) | **Start here**: make your first game in the editor, step by step |
| [docs/editor.md](docs/editor.md) | the editor, every tab and button; its tests |
| [docs/level-format.md](docs/level-format.md) | the level block the editor writes and the engine reads |
| [games/sundown-gulch](games/sundown-gulch/README.md) | Sundown Gulch, a western made with the engine (work in progress) |
| [docs/roadmap.md](docs/roadmap.md) | known bugs and what to build next |
| [docs/names.md](docs/names.md) | ideas for the engine's name |
| this README | the engine: how it works, how to build and test it, what it was measured at |

## Getting started

**The easy way:** download `breadbin-0.7.0.zip` (or the latest) from
[Releases](https://github.com/nzoomed/breadbin/releases), unzip it and double-click `editor.bat`. The
zip has the engine already built, so only VICE is needed (step 2 below, to play). Releases also have
demo games to try in any emulator, among them Sundown Gulch (`games\sundown-gulch`), a western
in 16 levels made with the engine (a work in progress).

**From the repository** (to change the engine too), you need Windows, and two free tools in `tools\`
(they are not in git: about 200 MB):

1. **cc65** (the 6502 assembler): download the Windows snapshot,
   [cc65-snapshot-win64.zip](https://sourceforge.net/projects/cc65/files/cc65-snapshot-win64.zip/download),
   and unzip it into `tools\cc65` (so that `tools\cc65\bin\ca65.exe` exists). Built and tested with
   ca65 V2.19.
2. **VICE 3.10** (the C64 emulator): download
   [GTK3VICE-3.10-win64.zip](https://sourceforge.net/projects/vice-emu/files/releases/binaries/windows/GTK3VICE-3.10-win64.zip/download)
   (or the "64bit GTK3" download on [VICE's Windows page](https://vice-emu.sourceforge.io/windows.html))
   and unzip it into `tools\vice` (any folder depth: `x64sc.exe` is searched for). An installed VICE
   works too.

Then double-click **`editor.bat`** to make games (it builds the engine the first time), or
**`build.bat`** to build the test level. The [tutorial](docs/tutorial.md) goes on from there.

Windows stops PowerShell scripts typed as `.\build.ps1` unless you allow them ("running scripts is
disabled on this system"). The `.bat` files get round that for one run without changing any setting:
use `build.bat` with the same options as `build.ps1` (`build.bat -Run`), and `tests\run.bat` for a
test (`tests\run.bat shoot`, `tests\run.bat measure -Ntsc`).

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
6. **Games** - done: a game of several levels (a goal tile, LEVEL COMPLETE, the next level
   loaded from disk, GAME OVER, continues, a title screen with the game's name); sound effects (a SID player, presets
   and sliders in the editor); music (a .sid from a tracker, a song per level and one for the title, its
   cost measured in the editor); EasyFlash cartridge export (the game and its levels on a .crt, levels
   copied from the cartridge at once); a stronger packer (games packed to 57% instead of 68%);
   measured again on PAL; NTSC plays the same game at the same speed (colour RAM split around the
   flip, physics and timers scaled to 60 frames a second)
7. **Larger levels** - done: maps of 20-1000 x 12-25 tiles (resized in the editor, packed by
   columns in the level block, unpacked by the engine only around the camera as it scrolls; taken coins
   stay taken); up to 48 enemies a level, 16 of them moving at a time near the screen; measured on a
   300-tile level on PAL and NTSC
8. **Title picture** - done: a full-screen multicolour picture shown when the game loads, with the
   title song; a Koala picture used as it is, or a PNG, JPEG or GIF converted in the editor (optionally
   dithered)
9. **Shooting** - done. Step 1: the code that only sets a level up (2.3 KB) now runs
   under the KERNAL ROM at `$F6BB`, copied there when the game starts, so every level has 2.3 KB more
   room (the test level: 4,366 bytes after the engine instead of 2,041). Step 2: shots in the
   engine (`src/shots.inc`: fire shoots, up jumps; walls, range, hits, a white flash, several hits per
   enemy type; up to 20 sprites a frame); the engine grew by 833 bytes. Step 3: level format
   version 7 holds the shooting settings (speed, range, shots at once, colour, the shot's 4 x 4 pixels,
   hits for each enemy type) and a seventh sound, the least important; the editor sets them all in
   Settings, and `build.ps1 -Shoot` builds the test level with them. Step 4: `tests\shoot.ps1` also
10. **Blocks and pickups** - done (plan: `docs/editor.md`). Step 1: blocks bumped from
   below (`src/blocks.inc`) turn into the level's used-block tile and give a coin, and stay used when
   the map scrolls back; level format version 8; the test level's `?` blocks give coins. Step 2:
   pickups - an extra life (up to 9), the power-up (the player takes its colour; in a level that
   shoots only after it, fire shoots only while the player has it; lost with a life) and a bonus of
   1000 points - stand on top of the block that gave them, or are placed on the map; the test level
   has a block of each and a heart above a platform. Step 3: the editor - block and pickup
   behaviours in Tiles, a Blocks and pickups section in Settings, their problems, Help. Step 4: tested on
   NTSC and with a game made by the editor; measured (below)
11. **Hearts and ammunition** - done (for Sundown Gulch, step 3). A level may give the player 1-3
   hearts a life (a hit takes one, the player blinks, safe for 2 seconds; the last costs a life) and
   count the shots (a number to start each life with, the most carried, what a pickup gives); heart
   and ammunition pickups and blocks; the status bar shows them (`src/hearts.inc`, level format
   version 9). The editor: a Hearts and ammunition section in Settings, the new behaviours and item
   tiles, their problems. So that levels lose little room, the status bar's setup and the hearts' code
   are copied at start-up to `$BF50` and `$C080`, like the setup code under the KERNAL (`c64.cfg`)
12. **Enemies that shoot back** - done (for Sundown Gulch, step 4). An enemy type can shoot at the
   player (with shooting on): on the screen, facing the player at its height, every so many steps;
   its shots fly at half the speed of the player's and cost a heart or a life; jumping dodges them
   (`src/shots.inc`, level format version 9). The editor: **Shoots at the player** on each enemy
   type, **Enemies shoot every** under Shooting. The code is copied at start-up to `$0400` (the
   screen BASIC uses, free once the engine runs), so it costs a level no room
13. **Checkpoints and locked goals** - done (for Sundown Gulch, step 5). A goal tile can be a
   checkpoint (touched, the player starts there again after a life) or a goal that opens only once
   every enemy starting within 20 tiles of it is beaten (`src/goals.inc`, level format version 9, also
   at `$0400`). The editor: two more cell behaviours, and a warning for a locked goal with no enemies
   near it
14. **Rapid fire** - done (for Sundown Gulch, step 6). The power-up can give rapid fire: fire held
   shoots again every 8 frames (a blocks flag, level format version 9; the editor: **The power-up gives
   rapid fire** under Blocks and pickups). Released as 0.2.0, with Sundown Gulch as a demo game
15. **Hazards** - done (0.6.0). A cell behaviour, **Hurts**: touching it is like touching an enemy. In Sundown Gulch
   the cacti and campfires hurt, and there are spikes in the mines
16. **Rides, waterfalls and drips** - done (0.7.0). Something to ride on, to and fro or up and down (`src/rides.inc`), and a drop that
   falls, splashes and waits (`src/anim.inc`). In Sundown Gulch an ore cart, a timber lift, four waterfalls and dripping water. The
   editor keeps and shows rides and drips, but can't make them yet

## Build and run

From PowerShell, write `build.bat` for `.\build.ps1` and `tests\run.bat <name>` for
`.\tests\<name>.ps1` (see Getting started), unless you have allowed scripts with
`Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

```powershell
.\build.ps1 -Run          # build and start in VICE
.\build.ps1 -Debug -Run   # border colours show CPU time: red = colour RAM, green = screen prep, blue = logic
.\build.ps1 -Auto -Run    # the player follows a scripted test run instead of the joystick
.\build.ps1 -Shoot -Run   # the test level with shooting on (fire shoots, up jumps)
.\build.ps1 -Level test   # build with levels\<name>\level.s (default: test)
.\build.ps1 -LevelBin build\measure-long.bin   # build with a level block the editor made
.\editor.bat              # start the level editor (with playing in VICE)
.\tests\editor_roundtrip.ps1  # editor: import + export the test level, must match the assembler build
.\tests\helper.ps1        # editor helper: refuses other sites and wrong keys, runs a game in VICE
.\tests\gameflow.ps1      # title, goal, game over, continues, and a two-level game loading its levels from a disk
.\tests\cartridge.ps1     # the same on an EasyFlash cartridge (after editor_roundtrip.ps1)
.\tests\sfx.ps1           # the sound effects, recorded from VICE: each heard, at its pitch
.\tests\music.ps1         # the music, recorded from VICE: the title's chords, the game's first notes
.\tests\shoot.ps1         # the shots, frame by frame in VICE: firing, speed, walls, range, hits, NTSC, an editor-made level (after editor_roundtrip.ps1)
.\tests\blocks.ps1        # blocks, frame by frame in VICE: a bump from below, the used tile, a coin, still used after scrolling away
.\tests\pickups.ps1       # pickups, frame by frame in VICE: an item on top of its block, taken: a life (up to 9), the power-up (its colour, lost with a life), 1000 points; on the map; remembered; on NTSC; a game with a block made by the editor (after editor_roundtrip.ps1)
.\tests\hearts.ps1        # hearts and ammunition, frame by frame in VICE: a hit takes a heart (bounce, blink), the last a life, every heart again; shots counted, none left; heart and ammunition pickups (up to their most); the status bar
.\tests\eshots.ps1        # enemies that shoot back, frame by frame in VICE: facing the player at its height, half speed, a heart lost; how often; facing away, the player above, a jump over it: no hit; waiting when it comes on screen
.\tests\sky.ps1           # a second background colour for the sky, in VICE, PAL and NTSC: it changes on the right line at every height of the screen
.\tests\goals.ps1         # checkpoints and locked goals, frame by frame in VICE: locked while enemies near it are not beaten, open once they are; a checkpoint becomes the start, a life lost starts there
.\tests\sundown.ps1       # Sundown Gulch (games\sundown-gulch) built and played in VICE: the title picture and song, hearts and shots, gunmen that shoot, a jump in each of the first 4 levels, a chasm, the saloon's door, the room behind it and the key upstairs, each level's goal locked until the ambush is beaten, the Hideout's gang coming back 4 at a time, a lamp post (checkpoint)
.\tests\levels.ps1        # Sundown Gulch's levels 5 to 16 (after make.ps1): the start, every door, a jump upstairs, the ambush, the locked way out (-Levels 5,6 -Port n: some of them; two runs at once halve the time)
.\tests\through.ps1       # Sundown Gulch's disk (after make.ps1) from the title to THE END, every level loaded by the one before it (-From, -To, -Port: part of it)
.\tests\colours.ps1       # every colour on the screen against the map, frame by frame, in Sundown Gulch's ambushes (after make.ps1)
.\tests\rides.ps1         # the ore cart in the Silver Mine (after make.ps1): on, over, a jump on it, off, and into the shaft without it
.\tests\drips.ps1         # the water dripping in the Ice Caverns: each drop down to its splash, and the rock behind left as it was
.\tests\lift.ps1          # the timber lift in the Copper Mine: up, down, jumps on it, off onto the cliff, and under it
.\tests\chase.ps1         # a bandit doesn't wait right where the sheriff lands (level 7)
.\tests\hazards.ps1       # every cactus, campfire and spike in Sundown Gulch (after make.ps1): run into, a heart lost, and jumped over, none
.\tests\camera.ps1        # the view on diagonal jumps and falls in Sundown Gulch (after make.ps1): it moves evenly, both ways at once
.\tests\speed.ps1         # Sundown Gulch's ambushes (after make.ps1), the sheriff fighting in them: the frames the game misses; the music must not miss any
.\tests\where.ps1         # the same fights: where each frame's time goes, part by part, and in the late frames (a table, and build\where-*.csv); about 25 minutes
.\tests\measure.ps1       # autopilot at warp speed: missed frames, camera waits, logic time, dropped sprites (-Ntsc: on NTSC; -Level build\measure-long.bin: a long level; -Shoot: shooting on)
.\tests\histogram.ps1     # when the game logic finished each frame, with and without colour RAM work (-Ntsc too)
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
| `src/picview.s` | the title picture's viewer: stored after the picture, copied to `$C400` and run when the game loads (on a disk or cartridge loads the bitmap, `TITLE`; shows it, plays the title song, waits for fire) |
| `src/far.inc` | far scenery: hills that move more slowly, a sky that stands still |
| `src/mux.inc` | sprite multiplexer and the raster IRQ chain (flip, sprite reuse, status bar) |
| `src/sky.inc` | a second background colour for the top of the map, changed by a timer when the beam gets there |
| `src/enemies.inc` | enemy behaviours, stomp and damage |
| `src/shots.inc` | the player's shots: firing, flying, walls, hits on enemies; enemies that shoot back (at $0400) |
| `src/blocks.inc` | blocks bumped from below: the used tile, what they give; pickups (a life, the power-up, a bonus, a heart, ammunition) |
| `src/hearts.inc` | hearts and ammunition: a hit takes a heart, the last a life; shots counted; their pickups (format 9) |
| `src/goals.inc` | checkpoints, and goals locked until the enemies near them are beaten or the player has the key (format 9, at $0400) |
| `src/doors.inc` | doors (up goes through), and the rooms of a level: the limits the camera and the player stay in (format 10) |
| `src/anim.inc` | animated characters: timers, and copying frames into the character set |
| `src/stream.inc` | the map around the camera: unpacks the packed map column by column into the map strips as the camera moves, remembers taken coins |
| `src/level.inc` | reads the level block at start-up: colours, physics, enemy types, characters, sprites |
| `src/level_format.inc` | the level block layout: header offsets, physics, enemy flags, character behaviour bits, animations |
| `src/engine.inc` | memory map, screen layout, enemy and camera settings |
| `src/font.inc` | status-bar font, drawn as text |
| `levels/test/level.s` | the test level: colours, characters, tiles, enemies, sprite frames, physics, coin animation, sounds, the test tune |
| `levels/test/map.s` | the test level's map, row by row (`build.ps1` packs it by columns for `level.s`) |
| `music/test-tune.s` | an original test tune (two songs), built into `build\test-tune.sid` |
| `music/player.inc`, `player-data.inc` | the small music player the test tune and Sundown Gulch's tune use |
| `levels/level.cfg` | linker config that turns a level source into a level block |

The game file is the engine with a **level block** appended: `engine.prg = engine + level.bin`.
The engine finds the block at its own end and reads everything level-specific from it, so a new level
never needs the engine rebuilt. The format is described in [docs/level-format.md](docs/level-format.md).

## How it works

**Scrolling**
* The level is 2x2 meta-tiles (80 x 25 tiles in the test level; 20-1000 x 12-25 allowed), packed by
  columns in the level block (`levels/test/map.s`, packed by `build.ps1`) and copied after the two strips at the
  start, with the tiles, characters and sprites. Only 64 character columns around the camera are unpacked (`src/stream.inc`), into a character
  strip (`$8000`) and a colour strip (from the next page), each 208 bytes for a row of tiles, one byte per 8x8 cell: map column c in place c & 63,
  places 0-39 again in 64-103 so any 40 columns read in one piece. As the camera moves, the column at
  the end it moves towards is unpacked into a buffer, then copied in by generated straight-line code
  (two steps of about 25 raster lines, in frames with time to spare). Coins taken are listed, and
  written in again when their column is unpacked later. Enemies are updated only where the strips
  hold what they look at.
* Two screens (`$4000`, `$4400`) are double-buffered in VIC bank 1, and the charset is at `$4800`.
  Fine scrolling uses XSCROLL/YSCROLL in the 38x24 window.
* The engine predicts the next coarse step from the camera's speed and direction, and prepares the
  hidden screen for it a few rows per frame.
* At a character boundary the screens flip in the bottom border (raster IRQ at line 250). Colour RAM
  cannot be double-buffered, so it is rewritten row by row, top to bottom, split around the flip:
  in the frame that takes the step (when there is no screen to prepare), each row as soon as the
  beam has read it for the old frame; right after the flip, the rows that are left (usually one
  or two), ahead of the beam.
  * **right / down / left:** a generated, fully unrolled routine (one part per row) shifts colour
    RAM by one cell (about 8.5 cycles per cell), then fills the new edge from the colour map.
  * **up:** every row is rewritten from the colour map.
* If the hidden screen is not ready, the camera holds on that axis for a frame instead of tearing.
* Only screen rows 0-22 are kept up to date (`SCR_ROWS` = 23): rows 23-24 are always under the
  status strip, so screen preparation and colour shifting skip them (about 8% less scrolling work),
  and the camera can go two rows lower, so the whole map can be seen.

**Player**
* 12x20 hitbox with 1/256-pixel positions. Moves X then Y, and resolves each against the character map.
* Characters have attributes: solid, one-way platform (land on it from above, jump up through it), hurts (spikes, fire), coin.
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
  ledges, can be stomped), speed, colour, score. The level has a list of up to 48 (type, tile X,
  tile Y). The editor writes both.
* The engine sorts the list by X and keeps 16 enemies in slots: an enemy takes a slot when its start
  comes within the area around the screen (64 pixels left of it, 48 right). It looks at the list only
  when an end of that area passes an enemy's start, so most frames cost four compares. An enemy that
  walks out of the area stops there and keeps its slot until another enemy needs it; then it starts
  again from its start the next time. More than 16 starting within about 27 tiles: the rest wait for a
  slot (the editor warns).
* Enemies near the screen are updated every second frame, half of them each frame, moving twice as
  far. They look for walls and ledges only when their front edge enters a new 8x8 cell.
* Jumping on a stompable enemy squashes it and bounces you (higher if you hold jump). Any other
  touch costs a life; you then blink for 2 seconds and the enemies go back to their start.

**Frame budget:** the colour RAM rows left from the step (they race the beam), then the game logic,
then screen preparation with whatever time is left, until the next flip starts. Frames with no colour
work also prepare before the logic, so a finished screen can be used in the same frame. On a frame
that takes a step there is nothing to prepare after the logic, so that time goes to colour RAM.
Enemy moves are held back from frames with colour work, and from a frame that will probably take a
step (the prepared screen is ready and the camera reaches the next cell); a later frame catches up.

**Animated characters**
* A level can list up to 8 runs of characters with frames (waterfalls, water, spinning coins). The
  engine copies a due frame into the character set right after the flip, on frames without colour
  RAM work, so every copy on screen changes at once and the cost doesn't depend on how many there are.

## Measured

`tests\measure.ps1`: the autopilot runs through the test level (9 enemies, spinning coins, the test
tune and the sound effects) in VICE at warp speed, here for 60 seconds. The test level is 80 tiles wide, so
the map is streamed (phase 7) all the way. Respawns redraw the whole screen and
are counted apart. The autopilot isn't hurt by enemies, so it gets through the level; stomps and pit
deaths still count.

| | PAL | NTSC |
|---|---|---|
| Frames run | 30,056 | 34,272 |
| Missed frames | **1** (0.003%) | **7** (0.02%) |
| Camera waits (the camera holds one axis for a frame) | 9.9% | 19.3% |
| Latest end of the game logic, raster lines after the flip | 302 of 312 | 260 of 263 |
| Sprites dropped | 0 | 0 |
| Moves where colour RAM fell behind the beam (`up moves late`) | 0 | 0 |

* Colour RAM checked cell by cell (`tests\check_colour.ps1`): correct, on PAL and on NTSC.
* The test tune takes about 7 raster lines a frame on average, 17 at most; a sound effect about 1.5.
* Camera waits come from screen preparation running out of time, mostly in diagonal moves; the
  camera catches up after. NTSC has fewer cycles a frame, so it waits more.
* Streaming the map (phase 7) costs 2 more missed frames in 12,000 on PAL (none on NTSC), and camera
  waits go from 10.8% to 11.1% (PAL) and from 19.3% to 22.1% (NTSC). The latest end of the logic is a
  single frame; the rest end as before.

**A long level** (`-Level build\measure-long.bin`, which `tests\editor_roundtrip.ps1` writes): 300 x 25
tiles, 150 different columns above the ground, 48 flyers spread along it every 6 tiles (4 or 5 near
the screen at a time). The autopilot gets to the right end within the minute and stays
there. The same level without enemies, and with 16 of the flyers on the right end's screen
(`measure-crowd.bin`: the most the game moves at once), show what the enemies cost.

| 60 seconds | PAL | NTSC |
|---|---|---|
| No enemies: missed frames | **0** | **0** |
| No enemies: camera waits, latest end of the logic | 5.6%, line 221 | 8.3%, line 188 |
| 48 spread out: missed frames | **15** of 30,521 (0.05%) | **90** of 35,112 (0.26%) |
| 48 spread out: camera waits | 9.0% | 15.3% |
| 16 on one screen: missed frames | **2,455** of 26,807 (9%) | **4,639** of 28,896 (16%) |
| Sprites dropped | 0 | 0 |
| `up moves late` (spread out, crowded) | 0, 0 | 0, 50 |

* Streaming a 300-tile map costs nothing measurable: every miss above comes from the enemies.
* Enemies close together cost: 4 or 5 near the screen miss a frame now and then on NTSC, and 16 on one
  screen slow the game (to about 45 frames a second on PAL, 50 on NTSC).
* Enemy speed-up (after phase 7): a flyer's move went from about 570 cycles to 380, the check against
  the player from 1,350 cycles a frame to 500 (16 enemies), so missed frames went from 108 to 15 (PAL)
  and 245 to 90 (NTSC) spread out, and from 14% to 9% and 45% to 16% crowded. Enemies now also skip
  their move in a frame that will probably take a step, so colour RAM keeps its time after the logic:
  that costs NTSC about 10% more missed frames spread out, and saves three in four late colour rows
  crowded (209 without it, 50 with it).
* Shooting (phase 9; `measure.ps1 -Shoot` for the test level, `-Level build\measure-crowdshoot.bin`
  for the crowd: the autopilot fires 8 frames in 16, so 2 shots are nearly always in the air), 60 s each:

  | | PAL | NTSC |
  |---|---|---|
  | Test level, no shooting: missed frames | **2** of 29,013 | **14** of 33,498 |
  | Test level, shooting: missed frames | **20** of 29,121 (0.07%) | **261** of 33,144 (0.8%) |
  | 16 on one screen, no shooting | **2,519** of 26,060 (10%) | **4,236** of 28,513 (15%) |
  | 16 on one screen, shooting | **2,352** of 26,090 (9%) | **3,613** of 29,885 (12%) |

  A shot costs about 300 cycles a frame (moving, its cell, the screen edges) and, every other frame,
  about 30 more per enemy on the screen; drawing it adds one more sprite to sort. Crowded, the shots
  beat enemies, so there is less to move. The enemies on the screen are now listed as they are drawn,
  and the player's touch check and the shots look only at those.
* Blocks (phase 10 step 1), 60 s each, the same four runs:

  | | PAL | NTSC |
  |---|---|---|
  | Test level, no shooting | **2** of 28,731 | **9** of 32,646 |
  | Test level, shooting | **22** of 28,580 | **251** of 32,003 |
  | 16 on one screen, no shooting | **2,524** of 26,109 (10%) | **5,149** of 26,614 (19%) |
  | 16 on one screen, shooting | **2,464** of 25,128 (10%) | **3,456** of 28,965 (12%) |

  The crowd on NTSC without shooting went from 15% to 19% (over 110 s: 16.7% before, 19.2% after).
  Blocks don't cost it: it stays at 19% with the level's blocks turned off, without the restore code
  and without the bump check. Two 9-byte sound tables changed alone bring it back. That level sits at
  the frame limit on NTSC, so a few cycles here or there tip many frames over. Ordinary levels don't
  change.
* Blocks and pickups done (phase 10 step 4; the engine 13,730 bytes, 554 more than after phase 9),
  60 s each:

  | | PAL | NTSC |
  |---|---|---|
  | Test level, no shooting | **1** of 29,881 | **12** of 34,201 |
  | Test level, shooting | **19** of 30,070 | **268** of 33,858 (0.8%) |
  | 16 on one screen, no shooting | **2,596** of 26,606 (10%) | **4,349** of 29,092 (15%) |
  | 16 on one screen, shooting | **2,444** of 26,929 (9%) | **3,620** of 30,344 (12%) |

  The NTSC crowd is back at 15%, as after phase 9, with 250 bytes more code in front of it: the
  layout effect above, not the blocks. The autopilot never bumps a block, so a bump was timed on its
  own (a debug build, frame by frame): over the frames of a bump the game logic ends at most 138
  raster lines after the flip on PAL and 137 on NTSC, and taking an item 188 and 205, against 215 and
  179 for a plain jump (camera work). A frame has 312 lines on PAL, 263 on NTSC.
* 0.2.0 (hearts, enemy shots, checkpoints, locked goals, rapid fire; the engine 14,652 bytes, of which
  844 new ones copied at start-up out of the level's way), 60 s each:

  | | PAL | NTSC |
  |---|---|---|
  | Test level, no shooting | **2** of 29,455 | **12** of 33,812 |
  | Test level, shooting | **27** of 29,956 | **313** of 34,150 (0.9%) |
  | 16 on one screen, no shooting | **2,622** of 26,736 (10%) | **4,418** of 29,253 (15%) |

  About as before. The test level's enemies don't shoot (the autopilot isn't hurt, so they
  wouldn't matter), so these runs don't time enemy shots; each one is one more sprite, as a
  player's shot is.
* 0.2.1: music in the frames the game misses, and a status bar that redraws
  only the digits that change. `tests\speed.ps1`, 400 game frames fighting in each of Sundown Gulch's
  four ambushes (6-9 enemies near, shooting):

  | Frames the game misses | PAL | NTSC |
  |---|---|---|
  | Before | 1.7%, 3.4%, 3.6%, 3.4% | 2%, 5.4%, 7.6%, 8% |
  | After | 1.7%, 2.7%, 2.9%, 3.1% | 2%, 4.8%, 5.9%, 7% |

  The music missed the same frames before, and none now.
* 0.4.0: in the Hideout's ambush 4 enemies at a time, each place's next one coming once the last is beaten,
  instead of all 8 at once. It misses 2% of its frames on PAL instead of 5.9%, and 5.4% on NTSC instead of 11.5%.
  The camera's steps are prepared more cleverly too (diagonal steps, starting early, slowing down instead of
  stopping: roadmap B7), and the four ambushes miss 1.7%, 2.7%, 2.2% and 1.7% of their frames on PAL,
  2.7%, 8.3%, 6.8% and 5.2% on NTSC.
* 0.4.1: less work for the sprite list, the player's collisions and the colours after a step (roadmap F18). The four
  ambushes miss 0.7%, 1.2%, 1% and 0.7% of their frames on PAL, 1.5%, 3.8%, 2.9% and 2.2% on NTSC.
* 0.5.0: Sundown Gulch's 16 ambushes miss 0.2% to 5% of their frames on PAL (the worst: Snowbound and Pine Ridge),
  1.2% to 8.5% on NTSC (the worst: The Furnace). The music misses none.
* 0.6.0: a step up or down rewrites only the rows whose colours change (roadmap F18). 0% to 5.2% on PAL (Snowbound), 0% to 4.5%
  on NTSC (The Furnace and Badlands).
* 0.7.0: 0% to 5% on PAL (Snowbound), 0% to 4.8% on NTSC (Badlands).

**NTSC** (America, Japan) has 263 lines of 65 cycles: 13% fewer cycles a frame, 60 frames a second, and
less time in the bottom border before the beam reaches the top of the screen. The engine tells PAL and
NTSC apart at start-up (`ntsc` in `src/main.s`) and plays the same game at the same speed:
* colour RAM is mostly rewritten before the flip (above), so the short NTSC border is enough;
* at level setup the player physics are scaled to 60 frames a second (speeds x 5/6, accelerations
  x 25/36; the jump, short-jump and stomp-bounce speeds are fitted to the rounded gravity, so jumps
  stay within about 2% of their PAL height), and so are the enemy speeds, their gravity and hops,
  and the coyote and jump-buffer frames (`speed_init` in `src/level.inc`);
* timers kept by the main loop (blinking, animations, the waits between game states, the autopilot)
  count five frames in six (`pal_tick`), and the music and sound effects leave out every sixth frame.

## Known limits / next optimisations

* Camera waits: the next gain is a faster screen preparation (generated copy code, which needs memory
  to be rearranged). On NTSC the camera waits about twice as often as on PAL.
* On NTSC the game logic can end as late as 2 lines before the flip in the busiest frames.
* Rounding: on NTSC very small speeds (an enemy speed under 10) can be up to 5% off, and a flyer's bob
  is 5% quicker.
* A level's packed map, tiles, characters and sprites share the memory after the map strips, to `$BC9D`:
  9,384 bytes for a map 14 tiles tall, 4,792 for one 25 tall. A 1000-tile level must
  repeat its columns (at most 256 different ones) enough to fit. At most 255 coins a level are remembered as taken.
* A sprite only partly above the status strip isn't shown (it pops in/out at the strip edge, like
  at the sides).
* Enemies far from the screen are frozen, not simulated.
* Enemies near the screen are the costliest part of a frame: 16 on one screen miss about 1 frame in 6
  on NTSC (Measured). With 16 flyers there, a frame spends about 3,000 cycles on their moves, 2,300 on
  drawing them and 1,000-2,000 on sorting the sprites.
* Placeholder art.
* More bugs and plans: [docs/roadmap.md](docs/roadmap.md).
* The title picture is shown only when the game loads, not when the title comes back after a game
  (it would need 10 KB of memory that the game uses), and it adds 10 KB to the game file. Pictures
  converted in the editor keep at most 4 colours in each 4 x 8 block: ones drawn for the C64 look best.
* A packed game takes 1.2 s to unpack (a fast loader would make that the longer part of starting it).

## Licence

Breadbin is under the zlib licence ([LICENSE](LICENSE)): use it, change it and share it freely.
Keep the notice in copies of the source, and mark changed versions as changed. **Games you make
with Breadbin are yours**: their levels, art, music and names belong to you, and you may sell them
or give them away. A game file contains a copy of the engine, and the licence asks nothing for that:
a mention of Breadbin in your game's notes is welcome but not required.
