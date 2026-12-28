# The Breadbin editor

The editor is a set of web pages in `editor\`. Start it with **`editor.bat`** (double-click it): a
small helper (`editor\helper.ps1`) opens the editor in your browser at `http://localhost:6464/` and
lets it start your game in VICE. Keep the helper's window open while you work; close it to stop.
Nothing is installed and nothing goes online.

The editor also works opened straight from the folder (`editor\index.html`), only without playing in
VICE. Work kept in the browser belongs to the way it was opened: to move it across, use Save project
in one and Open project in the other.

The helper answers only this PC, accepts only requests carrying a random key that it gives the page it
opens, serves only the files in `editor\` and writes only `build\play\game.prg` (or `game.d64`). It looks for VICE in
`tools\vice`, on the PATH and in the usual install folders. If port 6464 is taken:
`editor.bat -Port 6465`.

The editor needs `editor\generated\`, which a normal build (`.\build.ps1`, without `-Debug` or `-Auto`)
writes: the prebuilt engine, which the editor puts in front of every game it exports, the unpacker for
packed games, and the test level, which it opens as the example. `editor.bat` runs the build itself
when they are missing. Rebuild after changing the engine so the editor uses the new one.

## Files

* **New game** starts a game of one level with an empty map and ground along the bottom, using the
  example's tiles, sprites and settings. The **game name** (at the top) names the files and is shown
  on the title screen (in capitals; letters, digits, `! . -`, 21 at most). **Help** (F1) explains everything; it opens by itself the first time.
* Your work is kept in the browser after every change (the title shows • until it is saved to a
  file) and is back when the editor is opened again. **Save project** (Ctrl+S) makes the real copy.
* **Open example** opens the test level. **Import level.bin** reads any level block made by the
  assembler build.
* **Save project** saves everything as a `.c64proj` file (JSON, readable, one map row per line);
  **Open project** opens one. Browsers save into the Downloads folder.
* **Play** (F9) builds the game and starts it in VICE on the level being edited, playing at once (no
  title screen), about 3.5 seconds later; pressing it again closes the old VICE window first. In a game
  of several levels VICE gets a disk with all of them, so finishing the level goes on to the next. In the game: A / D run, W or Space jump (with shooting on, Space shoots), or a joystick in port 2. It needs the
  editor started with `editor.bat`; opened from the folder, Play saves the game file instead.
* **Export game.prg** makes a game file: drop it onto VICE to play, or share it. It starts on the title
  screen. In a game of several levels it holds only level 1 (the others load from a disk): export the disk.
* **Export disk** makes a 1541 disk image (`.d64`) with the game on it, named after the game, and in a game
  of several levels every level as a file of its own (`LEVEL 01`, `LEVEL 02`, ...), for a real C64
  (SD2IEC, Ultimate, Kung Fu Flash, or written to a floppy) and any emulator: `LOAD"*",8` then `RUN`.
* **Export cartridge** makes an EasyFlash cartridge image (`.crt`) with the game and all its levels.
  It starts at power-on, and the next level is there at once (copied from the cartridge, no drive).
  In VICE drop it onto the window; on a real C64 use an Ultimate 64 / 1541 Ultimate, a Kung Fu Flash,
  or an EasyFlash written with EasyProg. Up to 1008 KB of game (63 banks of 16 KB). On a disk and a
  cartridge the title picture's bitmap is a file of its own (`TITLE`, loaded at the start), so it
  takes no room from the first level; **Export game** makes one file, with the whole picture if the
  first level leaves room for it (else without, and it says so). Never packed: the
  game is copied from the cartridge in a moment anyway. How it works: `editor/js/crt.js` and
  `src/efboot.s`.
* **Pack** (ticked unless you untick it; the choice is remembered) packs both exports: the game file
  gets smaller and loads faster from a disk, then unpacks itself on the C64 (about a second) and
  starts as usual. The test game (with its tune): 34 blocks instead of 57, playing after about 28 s
  instead of 41 s from a plain 1541. Play never packs (VICE loads instantly anyway). How it works:
  `editor/js/pack.js` and `src/unpack.s`. The packer writes lengths and distances in as few bits as
  they need, with a short code for "copy again from the same distance", and picks the cheapest way
  through the whole file: the test game packs to 57% of its size (the first, byte-based packer: 68%).
  The price is a slower unpacker: 1.2 s instead of 0.6 s, more than made up from a disk (3 s sooner
  from a 1541).
* **Export level.bin** writes the block of the level being edited alone, for the assembler build.
* The overview on the left shows the colours (which can be changed), what the level contains, how
  much of the memory after the engine it uses, and any problems. A level with problems can't be
  exported; warnings (such as the player starting inside a wall) don't stop it.

## Levels

A game is a list of levels played in order. They share the sprites, the sprite colours and the
settings; each has its own name, map, enemies and player start. In the **Levels** panel: pick a level
to edit it, **Add** one with an empty map, **Duplicate** it, **Delete** it, and move it earlier or later
(the arrows). Undo covers all of these.

Each level uses a **tile set**: the characters, tiles, animations, blocks and pickups, and the colours
they are drawn in (background, border, shared colours 1 and 2). A new game has one, and new levels use
the set of the level they were made from. **Own copy** gives the level being edited a copy of its set,
to change without changing the other levels (a town, then a canyon, then a mine); the **Tile set** list
puts a level back on another set (if its map uses no tile that set lacks), and **Set name** names it.
A set no level uses any more is dropped. A set of its own costs a level nothing: every level file holds
the whole of its set anyway, so each level has the full room after the engine for its own tiles.

A level is finished when the player touches a tile with the **Goal** behaviour (the example's flag, at
the right end of its map). Problems warns about a level with no goal on its map. A **Goal, locked
until the enemies near it are beaten** finishes it only once every enemy starting within 20 tiles of
it is squashed, shot or fallen out (Problems warns if there are none); until then, touching it shows how many are left. A **Checkpoint** tile, once
touched or jumped over, is where the player starts again after losing a life. The status bar says CHECKPOINT, and its fourth colour (the cell colour) turns yellow, so draw it in
another one, with a good deal of it: the player should see it change. Checkpoint tiles on top of each other are one, and all light up: make it taller than the player. A goal can also need the **key**: a
tile with the *Pickup: the key* behaviour, anywhere in the level (Problems warns if there is none).

A **Hurts** cell takes a heart (or a life, in a game without hearts); the player bounces up and blinks, and nothing hurts while they do.
It isn't solid, so put ground under it. It counts where the player's middle touches it, near the top and the bottom of the body, so brushing past
its edge is forgiven. Give only the cells that look dangerous the behaviour (a fire's lower half). It doesn't hurt enemies. Leave a run-up
before it and room to land after it, and don't hide one below a ledge. The game:

* shows its **title picture** first, if it has one (Settings), with the title screen's song; fire goes on.
* starts on a **title screen**: level 1 runs without the player while the status bar shows the game's
  name and PRESS FIRE in turn; fire starts.
* **LEVEL COMPLETE!** after a goal, then the next level, which the game loads from its disk (a moment
  from an SD card or VICE, about 10 seconds from a real 1541) or its cartridge (at once). Lives, coins
  and score carry on.
* **WELL DONE - THE END!** after the last level, and **GAME OVER** after the last life; then the title.
* **CONTINUE - 5 LEFT** after a game over in level 2 or later, if the game gives **continues** (Settings, Game over: up to 9 a
  game): it counts down from 9, and fire starts the same level again with 3 lives and a score of 0.

## Map

| Tool | Key | What it does |
|---|---|---|
| Paint | B | paint the selected tile; drag to paint a line |
| Fill | F | fill the connected area of the same tile |
| Rectangle | R | drag to fill a rectangle |
| Pick | I | click a tile on the map to paint with it |
| Player start | P | click or drag to move where the player starts |
| Enemies | E | click to place the selected enemy type, drag one to move it, right-click to remove it; **Comes back** (under the enemy types) says how often the one clicked last comes back once beaten |
| Doors | D | click the two tiles a door joins; drag either to move it, right-click to remove the door |
| Rooms | O | click a column to start a new room there; click a room's edge to remove it |
| Play from here | G | click a spot: the game starts with the player there (the level is not changed). Shift+F9 does the same from the mouse with any tool |

* **Doors and rooms:** a level can have rooms the player can't walk to, such as the inside of a house.
  Draw the room to the right of the level's end (make the map wider first), then click its first column
  with the **Rooms** tool: the player and the camera stay inside a room, so neither sees the other. Then
  join two tiles with the **Doors** tool: where the player stands outside the door, and where inside. In
  the game, up in front of a door goes through it. Nothing is loaded, and what was taken or beaten stays
  so. A room is at least 20 tiles wide (a screen); a level has at most 8 rooms, the first included, and
  16 doors. A coin taken inside leaves what is most common beside the coins and pickups there (the wall). Keep checkpoints out of the
  rooms: only one further right than the last counts.
* With the tile tools, right-click picks up the tile under the mouse.
* Pick a tile from the **Tiles** panel; the letters show what it does: S solid, P platform, H hurts, C coin or pickup, B block, G goal, L locked goal (by enemies or the key), K checkpoint.
* **Undo / Redo** (Ctrl+Z, Ctrl+Y) cover every change, 200 steps back.
* **Screen size** shows a dashed frame of what fits on the C64 screen (38 x 22 characters) around
  the mouse.
* **Animate** plays animated tiles on the map at game speed.
* **Size** changes the level's map: width 20-1000 tiles, height 12-25 (each level has its own). Choose
  where columns are added or taken away (right or left) and rows (top or bottom), then **Resize**. New
  columns and rows repeat the edge next to them; the player start and the enemies move with the map,
  and enemies left outside it are taken away. Undo puts it back. A long map must fit: packed, and with
  the level's tiles, characters and sprites, at most 9,384 bytes for a map 14 tiles tall and 4,792 for one 25 tall (the lower the map, the more room; the Memory bar shows both, the level after the engine and these), so it
  should repeat its columns of tiles; the C64 unpacks only the part around the screen as it scrolls.
* **Enemies that come back** (0-7 times) keep a fight going with few on the screen at once, so the game stays fast: a
  beaten one comes back at once, from the left and the right of the screen in turn, or from its place if there is no way in there and it is off the screen. The map shows `+3` by one that comes back 3 times.
  A locked goal opens only when each is beaten for the last time.
* A level can have 48 enemies. The game moves 16 at a time, those starting near the screen: more than
  16 starting within 27 tiles of each other are warned about (some would not appear). Many on one
  screen also slow the game: 16 at once miss about 1 frame in 6 on NTSC, 1 in 11 on PAL
  (the README has the numbers). The line above the map says what is under the mouse.

## Tiles

Open the **Tiles** tab (or double-click a tile in the map view). Choose a tile on the left, then draw.

* **Colours to draw with:** background, shared colour 1, shared colour 2 (the same in every tile),
  and the cell colour. Keys 1-4 choose them. The right mouse button always draws background.
* **Cells:** a tile is four 8x8 cells. Each has its own colour (one of the first 8), a mode and a
  behaviour. **Multicolour** cells have wide pixels and can use all four colours; **hires** cells
  have thin pixels in background and the cell colour only. Behaviour is per cell because the game
  checks collisions per cell: empty, solid, platform (solid from above only), **hurts** (a cactus, spikes, fire: touching it is like touching an enemy), coin, a pickup (a coin
  that gives an extra life, the power-up or 1000 points), a block (solid; bumped from below it gives a
  coin or one of those items), goal (touching it finishes the level), locked goal or checkpoint.
* **A second background colour** (under Colours: *Upper background* and the row where it ends): the top
  of the map can have a background of its own, so a sky can go through more colours. The row of
  characters where it changes must not show any background: fill it with the other colours.
* **New / Duplicate / Delete** tiles. Deleting a tile used on the map asks first and puts tile 0
  (or 1) there instead; the map is renumbered for you.
* **Animation:** "Animate this tile" adds a second frame. Choose a frame below the preview to draw
  on it; add, delete and reorder frames; set the speed in game frames (50 a second). The preview
  plays at the speed the game will. Up to 8 animations; each frame costs 32 bytes.

The C64 draws tiles from 8x8 characters, at most 256 of them. You don't need to manage them: drawing
in a tile never changes another tile (a shared character is copied first), and characters that
end up identical are shared again automatically. The only exception is an animation shared by
several tiles, which the editor points out.

## Sprites

The **Sprites** tab holds every frame: the player (standing, running A and B, jumping), two frames
per enemy type, and the squashed enemy shared by all types.

* **Colours to draw with** (keys 1-4): transparent, sprite colour 1, the sprite's own colour and
  sprite colour 2. Sprite colours 1 and 2 are shared by all sprites (Colours panel); the own colour
  is set beside the drawing (the player's, or that enemy type's). Pixels are twice as wide as tall.
* **Flip**, **move** (arrows; what leaves one edge comes back at the other), **Copy/Paste** between
  frames, **Clear**.
* **Other frame faintly** shows the frame's partner in its animation behind it, to line them up.
* **Hitbox** shows the part that touches walls, coins and enemies: 12 x 20 in the middle for the
  player, 16 x 16 at the bottom for enemies.
* **In the game** previews the frames as the engine shows them: animated at its speed (a new
  running or enemy frame every 8 game frames) and mirrored for facing left.

A project can also have four frames per enemy type and a fine black **outline** (24 pixels a row) over
the player: `sprites.more` in the project file (docs/level-format.md, Extra sprite frames), as Sundown
Gulch's `make.js` writes it. The tab then shows all four enemy frames to draw in, and the outline over the player; the
outline itself can't be drawn there yet. These frames take 1536 bytes of the tune's 3584.

A tile set's colours can hold `far`: hills and mountains that move more slowly (1), a sky that stands still (2), or both (3), as in
Sundown Gulch's Hideout (docs/level-format.md, Far scenery). The editor keeps it and shows them as any tiles, but has no field for it yet.
Likewise `bandRow`, `bandLine`, `bandEnd` and `band`: a band of another background colour (docs/level-format.md); the Map tab shows it.
Don't draw in the tiles of those hills and mountains there: their characters have fixed places.

## Settings

* **Player movement:** sliders for running speed, speeding up and slowing down, jump strength, the
  short jump when the button is let go early, gravity, top falling speed, the bounce after a stomp,
  and the two forgiveness timers (jumping just after walking off a ledge, pressing jump just before
  landing). Each says in plain words what it means ("3.7 tiles high, 5.6 tiles across").
  **Start from** sets them all from a preset: Test level, Floaty, Snappy or Heavy.
* The **jump picture** draws a full jump and a quick tap over a grid of tiles, worked out exactly the
  way the engine moves the player, so you can see which gaps and ledges can be reached.
* **Enemy types** (up to 4): behaviour (walk, hop, fly, chase; ride is being tried out: see the level format), falls, turns at ledges, can be stomped,
  speed, own colour, points for a stomp. **Add** copies the last type; **Remove** also removes its
  enemies from the map (after asking). With shooting on, each also gets **Shots to beat it** (0-9;
  0: shots can't hurt it and stop at it), and the points are given for a shot as for a stomp.
* **Shooting:** **The player can shoot** turns it on: fire (or space) shoots the way the player faces,
  and the player jumps with up (or W) only. **Speed** (1/2 to 8 pixels a frame), **Range** (frames;
  it says how far that is), **At once** (1-3 shots in the air), **Own colour**, and the shot itself:
  4 x 4 wide pixels, each clicked through none, sprite colour 1, its own colour and sprite colour 2.
  A hit enemy flashes white; the last hit squashes it, with the stomp sound and its points.
  **Enemies shoot every** sets how often an enemy that shoots can fire; tick **Shoots at the player**
  on an enemy type (with shooting on) to make it shoot back: on the screen, facing the player at its
  height. Its shots fly at half the speed of the player's, as far, and cost a heart (or a life);
  jumping over one dodges it.
* **Coins:** what a collected coin turns into (the top-left cell of a tile, usually the sky).
* **Blocks and pickups:** tick it to use them. **A used block** is the tile a bumped block turns into;
  **Extra life**, **Power-up**, **1000 points**, **Heart** and **Ammunition** are the tiles that appear on
  top of a block giving them (make each of matching pickup cells). **Shoot only after taking the power-up** (with shooting
  on): the player can shoot only while it has the power-up, which is lost with a life. **The power-up gives
  rapid fire**: while the player has it, holding fire shoots again every 8 frames (as many in the air
  as Shooting allows, each costing a shot of ammunition). Problems point
  out a block whose item has no empty tile above it, an item tile of the wrong cells, a used block
  that is itself a block, and blocks on the map while this is off.
* **Hearts and ammunition:** **Hearts** (1-3) a life: a hit by an enemy takes one and the player blinks
  for 2 seconds, safe; the last one costs a life. **Shots at most** (0-99; 0: unlimited, not counted),
  **Shots to start with** each life, and what an ammunition pickup gives. The status bar then shows the
  hearts, the lives, the shots and the coins. The player leaves hearts and ammunition they have no room
  for; after losing a life, those taken since the last checkpoint are there again. Heart and ammunition pickups and blocks are cell behaviours
  (Tiles); Problems point out ones that give nothing (hearts off, or shots unlimited).
* **Sound effects:** one for each moment of the game: jump, coin, stomp, losing a life, level complete,
  game over, shooting. Pick one of three ready-made sounds for each (or none), press the play button to hear it,
  and open **Adjust** to change it: waveform, pitch and how it slides, how long the note is held, the
  envelope (attack, decay, sustain, release), pulse width, and a second note. Every change plays the
  sound. The editor's sound imitates the C64's; VICE (Play) gives the real thing. The engine plays one
  effect at a time on the third SID voice; a more important one (later in the list; shooting is the least
  important, so it never holds off the stomp of the enemy it hits) isn't cut off.
* **Music:** **Load .sid** imports a tune made with a music tracker (below). The editor runs it in its
  own 6502 emulator for 30 seconds of every song and says how much of each frame it takes (in raster
  lines), whether it stays in its memory and whether it uses the third voice. **Listen** plays it in
  VICE's SID player (with the helper, like Play). Then pick the song for the title screen and the
  song for each level (or none). **Remove** takes the tune out of the game.
* **Game over:** how many continues a game gives, 0 to 9 (see Levels).
* **Title picture:** a full-screen picture shown when the game loads, while the title screen's song
  plays; fire goes on to the title screen. **Load a picture** takes a Koala picture (`.kla`, `.koa`:
  the usual C64 format, from C64 paint programs and converters) as it is, or converts a PNG, JPEG or
  GIF: it is fitted into 320 x 200 (on black, keeping its shape) and turned into the C64's multicolour
  bitmap, 160 x 200 pixels each two wide, with at most 4 colours in every 4 x 8 block, one of them the
  background shared by all (the colour most of the picture comes nearest to). **Smooth shading** dithers
  it, which suits photos and gradients; pictures drawn for the C64 come out best. **Save as .kla**
  saves it to touch up in a C64 paint program. On a disk or a cartridge its bitmap is a file of its own
  (`TITLE`, 8 KB, loaded at the start), and the game file holds the rest: about 2 KB, nothing in the
  levels on the disk. Export game (one file) holds all 10 KB if the first level leaves room for it, else
  no picture. It is shown only when the game loads: after a game the title is as before.
* Problems lists settings that won't play well: running or falling faster than the camera scrolls
  (4 pixels a frame), enemies faster than 2 pixels a frame, a short jump stronger than the full one,
  and a tune that won't play (wrong address, too big, a song that isn't there) or costs too much.

### Making a tune

Any tracker that saves a .sid works; GoatTracker 2 is a good free one. Its packer/relocator asks for:

* the **start address `$5900`** (the editor refuses a tune at any other address), and at most
  3584 bytes (up to `$66FF`);
* **zero page `$F0`-`$FF`** (GoatTracker: zero page address `$F0`);
* **played once a frame** (PAL, 50 times a second, not by a CIA timer: "multispeed" tunes are refused;
  on an NTSC C64 the engine leaves out every sixth frame, so the tune keeps its speed);
* a tune that leaves the **third voice** free, so the sound effects don't cut into it. A tune that
  uses it still plays, but each effect replaces its third voice while the effect sounds.

The engine plays the music after the game logic in each frame, so it costs nothing visible while the
frame has time to spare. Measured on the test level (40 s of autopilot): the test tune (about 7 raster
lines a frame on average, 17 at most) adds no missed frames, and the share of frames where the
scrolling waits for the next one goes from 11.6% to 12.0%; with 20 lines more per frame it is 18.4%.
The editor warns when a tune takes more than 15 lines on average or 30 in its slowest frame.

## Plan

1. Foundation: project files, import, export, checks - **done**
2. Map editor: paint tiles, place the player start and enemies - **done**
3. Tile editor: drawing, cell colours and behaviour, animations - **done**
4. Sprite editor - **done**
5. Settings: player movement, enemy types, coins - **done**
6. Autosave, help text, polish (undo/redo came with step 2) - **done**

## Code

| File | What it is |
|---|---|
| `editor/js/format.js` | the level block layout; mirrors `src/level_format.inc` |
| `editor/js/levelio.js` | project <-> level block, packing the map by columns, the checks, building the game file |
| `editor/js/project.js` | saving and opening project files |
| `editor/js/sounds.js` | sound effects: presets, the bytes in a level block, the preview (an imitation SID) |
| `editor/js/music.js` | music: reading a .sid, the checks, the bytes in a level block, the cost report |
| `editor/js/picture.js` | the title picture: Koala files, converting a picture, drawing it |
| `editor/js/cpu6502.js` | a 6502 emulator, to run a tune and measure it |
| `editor/js/levels.js` | games of several levels: switching, adding, moving, the checks of every level; tile sets |
| `editor/js/render.js` | drawing characters, tiles, the map and sprites in C64 colours |
| `editor/js/palette.js` | the 16 C64 colours (Colodore palette) |
| `editor/js/mapops.js` | map changes: paint, fill, rectangle, resizing, enemies, player start, placement warnings |
| `editor/js/blockops.js` | blocks and pickups: the cell behaviours, their settings, their problems |
| `editor/js/app.js` | the page: files, undo, overview (the `Editor` object) |
| `editor/js/mapeditor.js` | the map view and its tools |
| `editor/js/tileops.js` | tile changes: pixels, cells, sharing characters, animations |
| `editor/js/tileeditor.js` | the tile view |
| `editor/js/spriteops.js` | sprite frame changes: pixels, flip, move, clear |
| `editor/js/spriteeditor.js` | the sprite view and its previews |
| `editor/js/settingsops.js` | presets, the jump simulation, enemy types, coin leftover, settings warnings |
| `editor/js/settingseditor.js` | the settings view |
| `editor/js/help.js` | the built-in help (Help button, F1) |
| `editor/js/vicelink.js` | talks to the helper: play a game in VICE, listen to a tune |
| `editor/js/d64.js` | 1541 disk images: writing one with the game and its levels, reading it back (tests) |
| `editor/js/crt.js` | EasyFlash cartridge images: the game and its levels, reading them back (tests) |
| `src/efboot.s` | the cartridge's start-up code, bank 0 (built into `editor/generated/efboot.js`) |
| `editor/js/pack.js` | packing games: the format, the packer (optimal parsing), an unpacker in JS for the tests |
| `src/unpack.s` | the 6502 unpacker put in front of packed games (built into `editor/generated/unpack.js`) |
| `src/picview.s` | the title picture's viewer, put after the picture (built into `editor/generated/picview.js`) |
| `editor/helper.ps1` | the helper: serves the editor, starts VICE (`editor.bat` runs it) |

The project format is described at the top of `levelio.js`. Plain scripts, no modules, so the page
works when opened from disk.

## Phase 5 plan: one-click play

1. The launcher and helper - **done**
2. Play button (F9) and Play from here - **done**
3. Disk image export (.d64) - **done**
4. Packing - **done**
5. Tests and docs - **done**

## Phase 6 plan: games

1. Game flow and several levels: goal, level complete, game over, title screen, levels loaded from disk - **done**
2. Sound effects: a SID effects player, presets and sliders in Settings - **done**
3. Music: an imported .sid, its cost measured, a song per level and one for the title - **done**
4. EasyFlash cartridge export: the game and its levels on a .crt, levels copied from the cartridge - **done**
5. A stronger packer: bits instead of bytes, 57% instead of 68% - **done**
6. Polish: measured again; NTSC plays the same game at the same speed (physics, timers, music and
   sounds scaled to 60 frames a second; the numbers are in the README), docs - **done**

## Phase 7 plan: larger levels

Long levels: any width up to 1000 tiles, any height from 12 to 25 tiles.

1. Level format version 5 and the editor: maps of other sizes (20-80 x 12-25 tiles for now), packed by
   columns; resizing a map; the engine reads the size from the header - **done**
2. The engine streams the map: only a strip around the camera unpacked, new columns unpacked as it
   scrolls; positions past 256 characters; taken coins remembered; maps up to 1000 tiles wide - **done**
3. More enemies per level: up to 48, 16 at a time near the screen - **done**
4. Tests, measurements on PAL and NTSC, docs and Help - **done** (and a fix: the player no longer
   locks the game up at character column 255, 511 or 767)

## Title picture

A full-screen picture when the game loads: Koala pictures, or PNG, JPEG and GIF converted in the editor
(Settings). Level format version 6: the picture and its viewer (`src/picview.s`) last in the game
file's level block; the engine copies the viewer to `$C400` and runs it before setting up the first
level, so the picture costs the engine 127 bytes and the levels nothing - **done**

## Phase 9 plan: shooting

The player shoots (fire or space) in the direction it faces, and jumps with up or W; games without
shooting keep fire for jumping.

1. Room: the code that only sets a level up (2.3 KB) runs under the KERNAL ROM (`$F6BB`-`$FFF9`),
   copied there when the game starts; every level has 2.3 KB more room. The title picture is shown in
   VIC bank 2 now, and a game with one must end below `$8C00` - **done**
2. Shots in the engine (`src/shots.inc`): firing, flying, stopping at walls and at the screen's edge,
   hitting enemies (white for a moment; squashed after the set number of hits; a type that can't be
   shot stops the shot), up to 20 sprites a frame (the player, 16 enemies, 3 shots); on in a test
   build (`build.ps1 -Shoot`); `tests\shoot.ps1`; measured - **done**
3. Level format version 7 and the editor: shooting on or off, the shot's sprite, colour, speed (at
   most 8 pixels a frame: the shots look for enemies every other frame), range and how many at once;
   for each enemy type, whether it can be shot and how many hits it takes; the shoot sound - **done**
4. Tests, measurements on PAL and NTSC, docs and Help: `tests\shoot.ps1` also checks the NTSC speed
   (5/6) and a level made by the editor with shooting on; the numbers are in the README - **done**

## Phase 10 plan: blocks and pickups

Blocks and pickups are tiles, like coins: they leave the map and stay gone (or used) through the same
list, so they cost no sprites and little memory.

1. Blocks in the engine (`src/blocks.inc`): a block character (behaviour bit 16), bumped from below,
   turns its 2 x 2 tile into the level's used-block tile and gives a coin; remembered when its column
   is filled again. Level format version 8 (the blocks section, two more sounds: a block bumped and a
   pickup); the test level's `?` blocks give coins; `tests\blocks.ps1` - **done**
2. Pickups in the engine: an extra life (up to 9), the power-up (shooting, in a level that shoots
   only after it; lost with a life; the player shows another colour while it has it), a bonus of
   1000 points; from a block (the item appears on top of it) or placed on the map; remembered;
   the test level has a block of each and a heart on the map; `tests\pickups.ps1` - **done**
3. Editor: Block and Gives in the Tiles view, the pickup kind of a coin; in Settings the used-block
   tile, each pickup's tile, shooting only after the power-up; problems (a block with
   no room above for its item); Help - **done** (also: deleting a tile renumbers the maps of the
   game's other levels, which it didn't before)
4. Tests, measurements on PAL and NTSC, docs: `tests\pickups.ps1` also on NTSC and with a game made
   by the editor's code (a new block giving the power-up, shooting only after it) - **done**

## Test

```powershell
.\tests\editor_roundtrip.ps1
```

Runs the editor's code in headless Edge: the test level is imported and exported again (directly and
through a saved project file), and both must give the assembler's `level.bin` byte for byte, and
the engine plus the exported level must equal `build\engine.prg`. It also checks that problems are
caught, that a level too big for memory is refused, the map renders, and the map operations
(fill, rectangle, the enemy rules, placement warnings) and tile operations (character sharing
and tidying, hires cells, per-cell behaviour, new/delete tiles, animation frames) and sprite
operations (pixels, flip, move, clear, frames exported to the right place) and settings (the
jump simulation against a hand calculation, presets, warnings, adding and removing enemy types) and disk images
(the game reads back from the image; a 100000-byte file across many tracks; names; 13 files) and games of
several levels (add, duplicate, switch, save and open, level numbers, move, delete, a level file's load
address; version 1, 2, 3 and 4 level blocks still read) and shooting (the assembler's test level
built with `-Shoot` reads and exports byte for byte, shooting switched on and off on the plain level,
an older project gains the shooting sound, out-of-range settings are refused) and maps of other sizes (resizing at each
side, enemies and the start moving with the map, packing by columns read back, the limits, a 1000-tile
map, a map that packs to too much; a 50 x 14 map the engine must unpack cell for cell in VICE, and a
300-tile level with 48 enemies in which VICE moves the player along: the map strips must hold the right
columns at the start, on a coin, at the right end and back, with the coin still taken; the game must run
on with the player in character column 255; the enemies near the screen must have slots, and on the
right end, where 20 start close together, all 16 slots must be in use and the rest wait) and sound effects (every preset is valid and makes a
sound, a changed sound reads back, a sound turned off is silent) and music (the test tune's .sid
imports, its cost is measured, wrong tunes are refused, the songs read back, level files on a disk
hold no tune) and title pictures (a .kla reads back, a picture the C64 can show converts back pixel
for pixel, the picture and its viewer go last in the game file's block and nowhere else) and packing (packed
and unpacked again in JS; empty, tiny, repetitive, far-copy and random inputs; the unpacker's
parameters). Last, it writes `build\editor-edited.prg`:
the test level edited by the editor's code (a brick wall above the start, an extra walker, blinking
? blocks, a hat on the player, floaty physics, fast yellow walkers, coins that leave a speck), to
play in VICE, and the same game with a second level on a disk image, `build\editor-test.d64`: VICE's `c1541`
must list it with `LEVEL 01` and `LEVEL 02`, read the game back byte for byte and find nothing to fix in
its block map, and VICE must boot the game from it with the 1541 emulated. The same game goes on an
EasyFlash cartridge, `build\editor-test.crt` (made and read back first, with files that cross banks),
and VICE must start it. A game with a title picture (a drawn sunset, converted with dithering;
`build\editor-picture.prg`) must show it in VICE from the game file, packed and on a cartridge: the
picture in VIC bank 2 byte for byte, the title song playing; fire must go on to the title with the
song still on. The
packed game (`build\editor-packed.prg`) runs in VICE until the 6502 unpacker finishes; the memory it
unpacked to must equal the game byte for byte. Then both disks, packed and not, load in VICE with the
1541 emulated and the packed one must start sooner (the times are printed). Finally
it opens `editor\index.html` itself and checks that every script ran.

```powershell
.\tests\helper.ps1
```

Starts the helper on a test port and tries to misuse it: requests without the key or with a wrong one,
from another site, under another host name, and for files outside `editor\` must all be refused. Then
it sends the test game the way the editor does and checks that VICE ran it (a screenshot,
`build\helper-test.png`), a disk image (a game of several levels), and a tune for Listen.

```powershell
.\tests\gameflow.ps1
```

The game around the levels, in VICE, driven through its monitor (`tests\vicemon.ps1`): the title
screen, fire, the goal (THE END), game over, and a game of two levels on a disk: level 1 complete,
`LEVEL 02` loaded and finished, back to the title with `LEVEL 01` loaded again; continues: how many are left, the
countdown, and level 2 started again. And the music: the
tune copied into place and still there after a level is loaded, the title's song and the level's
song playing, silence at THE END and GAME OVER. `-TrueDrive` loads through an emulated 1541 instead
of VICE's fast drive.

```powershell
.\tests\cartridge.ps1
```

The game on a cartridge (`build\editor-test.crt`: run `editor_roundtrip.ps1` first), in VICE: it starts
at power-on and knows it is on a cartridge; level 1 complete, `LEVEL 02` copied from the cartridge
(byte for byte as the disk holds it) with its song playing; game over, and back on the title with
`LEVEL 01` copied in again.

```powershell
.\tests\sfx.ps1
```

The sound effects, heard: VICE records its sound to `build\sfx-test.wav` while the test asks the engine
for each of the test level's six effects in turn. Each must be heard, start at the pitch the level gives
it, and, if it sustains, last as long as its note is held. (The title music is turned off first.)

```powershell
.\tests\music.ps1
```

The music, heard: VICE records the title screen and the start of the game to `build\music-test.wav`.
The title's first two bars must sound like F major, then G major, and the game's song must start on E
over C in the bass.
