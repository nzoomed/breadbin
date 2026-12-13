# Tutorial: your first C64 game

This walks you through making a small platform game in Breadbin's editor and playing it in VICE, the C64
emulator. You don't need to write any code. It takes about an hour, and at the end you'll have a
game file you can share and a disk image for a real C64.

If anything in the editor is unclear, press **F1**: the built-in Help covers every button.
[editor.md](editor.md) is the full reference.

## 1. Before you start

You need:

* **Windows** (the editor is a web page, but its helper that starts VICE is a Windows script).
* **VICE**, the C64 emulator, to play your game. Put it in `tools\vice` inside this folder, or
  install it normally. The editor finds it either way.
* This folder, with the engine built once. If you downloaded it from GitHub, follow
  [Getting started](../README.md#getting-started) first; `editor.bat` builds the engine itself
  when it needs to, as long as the cc65 tools are in `tools\cc65`.

## 2. Start the editor

Double-click **`editor.bat`**. A black window opens (the helper) and the editor opens in your web
browser at `http://localhost:6464/`.

* Keep the black window open while you work. Closing it stops Play from working.
* The first time, Help opens by itself. Read "Getting started", then close it (Esc).
* Your work is saved in the browser after every change, so closing the page loses nothing. A file
  copy is still a good idea: see step 11.

> **"Running scripts is disabled"?** That message comes from typing `.\something.ps1` into
> PowerShell. Double-click `editor.bat` or `build.bat` instead; they run the scripts for you.

## 3. A new game

1. Press **New game**. You get one level: sky, a strip of grass and dirt along the bottom, and the
   player standing on the left. The tiles, sprites and settings come from the example game, so you
   have something to build with straight away.
2. Click the **Game name** box at the top and type a name, for example `MY FIRST GAME`. The title
   screen shows it in capitals, and your files are named after it. Letters, digits and `! . -` work,
   up to 21 characters.

The panel on the left is the **overview**: the colours, what the level contains, how much memory it
uses, and **Problems**. Right now Problems says the level has no goal. You'll fix that in step 4.

## 4. Build the level (Map tab)

The **Map** tab is open. On the right is the **Tiles** panel. Each tile is 2 x 2 characters
(16 x 16 pixels), and its letters say what it does:

| Letter | Meaning |
|---|---|
| S | solid: walls and floors |
| P | platform: you can jump up through it and land on it |
| C | coin, or a pickup (an extra life, the power-up, 1000 points) |
| B | block: bump it from below to get what's inside |
| G | goal: touching it finishes the level |

In the example tiles: 2 grass, 3 dirt, 4 brick, 5 the `?` block, 7 a platform, 8 a coin, 9 the goal
flag, 14 a heart, 15 a star, 16 a diamond.

1. **Paint** is the tool that is on (key **B**). Click a tile on the right, then click or drag on the
   map. Paint a few brick walls and platforms to jump between.
2. **Right-click** on the map picks up the tile under the mouse, so you can paint with it.
3. **Make a gap**: paint sky (tile 0) over part of the ground. Falling into it costs a life.
4. **Coins**: paint a row of coins (tile 8) above a platform.
5. **A `?` block**: paint tile 5 in the air, with room under it to jump. Bumping it from below gives
   a coin. Tiles 11-13 look the same but give a heart, a star or a diamond.
6. **The goal**: paint the flag (tile 9) near the right end of the map, standing on the ground.
   Problems no longer complains.
7. **Rectangle** (**R**) fills a box you drag, and **Fill** (**F**) fills an area of the same tile.
   **Undo** (Ctrl+Z) takes back any change.

Tips:

* Tick **Screen size** to see a dashed frame of what fits on the C64's screen around the mouse.
* Use the scroll bars to move along the map. The map is 80 tiles wide; **Size** makes it longer
  (up to 1000) or taller (up to 25).
* Check the jump: Settings says how high and how far the player jumps with the example
  settings, and step 8 shows exactly what can be reached.

## 5. Player and enemies

1. **Player start** (**P**): click where the player begins.
2. **Enemies** (**E**): pick an enemy type under Tiles on the right (walk, hop, fly or chase), then
   click on the map to place one. Drag an enemy to move it; right-click it to remove it.
3. Up to 48 enemies fit in a level. Don't crowd too many onto one screen: 16 at once slow the game.
   The editor warns you if you do.

The player beats an enemy by jumping on it (if that type can be stomped). Any other touch costs a
life.

## 6. Play it

Press **Play** (or **F9**). About 3.5 seconds later VICE opens with your level running.

* **A / D** run, **W** or **Space** jump (hold it for a higher jump), or use a joystick in port 2.
* Press Play again after a change: the old VICE window closes by itself.
* **Play from here** (**G**, or Shift+F9 with any tool): click a spot on the map and the game
  starts with the player there. This is handy for testing the end of a long level.

Play, change, play again. This loop is most of making a game.

## 7. Make it yours: tiles and sprites

### Tiles

Double-click a tile (or open the **Tiles** tab) to draw it.

* There are four **colours to draw with** (keys 1-4): the background, shared colour 1, shared
  colour 2, and the cell's own colour. The first three are the same in every tile; that is how the
  C64 works. Change them in the **Colours** panel on the left.
* Each tile is four 8 x 8 **cells**. Each cell has its own colour (one of the first 8), a mode and a
  behaviour. **Multicolour** cells have wide pixels and all four colours; **hires** cells have thin
  pixels but only two colours.
* The **behaviour** is set per cell: Empty, Solid, Platform, Coin, a Pickup, a Block or Goal. A
  floor tile needs Solid cells. Without that the player falls through, however it looks.
* **New** and **Duplicate** make tiles. Duplicate the brick tile and recolour it to get a second
  wall without starting from nothing.
* **Animation**: tick "Animate this tile" for a second frame (water, spinning coins, a flickering
  torch).

You never manage the C64's 256 characters yourself: the editor shares and copies them for you.

### Sprites

The **Sprites** tab holds the player (standing, running A and B, jumping), two frames for each
enemy type, and the squashed enemy.

* Pixels are twice as wide as they are tall: that's the C64's multicolour sprite mode.
* Tick **Other frame faintly** to line up the two frames of a walk.
* **In the game** previews the animation at the game's speed.

## 8. Settings: how the game feels

Open **Settings**.

* **Player movement**: **Start from** picks a preset (Test level, Floaty, Snappy or Heavy). Press
  **Use these**, then adjust the sliders. Each one says in plain words what it does.
* The **jump picture** draws a full jump and a quick tap over a grid of tiles. Make sure your
  gaps and ledges can be reached.
* **Enemy types**: how each type moves, whether it falls or turns at ledges, whether it can be
  stomped, its speed, colour and points.
* **Shooting**: tick "The player can shoot" and fire shoots (up or W jumps instead). Set the speed,
  range, how many shots at once, and how many hits each enemy type takes.
* **Blocks and pickups**: the tile a bumped block turns into, and the tiles that appear on blocks
  that give an extra life, the power-up or 1000 points. "Shoot only after taking the power-up" makes
  the star matter: try it with shooting on.
* **Sound effects**: pick a sound for each moment (jump, coin, stomp...), press play to hear it, and
  **Adjust** to change it.
* **Music**: **Load a .sid** made in a tracker such as GoatTracker 2. The tune must be built for
  address `$5900`; [editor.md](editor.md#making-a-tune) has the details.
* **Title picture**: a full-screen picture when the game loads. Load a PNG, JPEG or GIF and the
  editor converts it, or load a Koala picture drawn for the C64.

## 9. More levels

In the **Levels** panel on the left, **Add** makes a new level after the current one and
**Duplicate** copies it. Each has its own map, enemies and start; all levels share the sprites
and settings. They share the tiles too, until you press **Own copy** under **Tile set**: then the
level being edited has a tile set of its own, with its own tiles and colours (a desert, then a
cave). Every level needs a goal. Finishing the last level shows WELL DONE - THE END!

With more than one level, Play gives VICE a disk with all of them, so reaching the goal loads the
next level.

## 10. Check for problems

Look at the **Problems** panel before you share:

* **Problems** stop an export, for example a level too big for the memory after the engine,
  or a map, characters and sprites too big for theirs.
* **Warnings** don't stop it, but read them: a level with no goal, a player starting inside a wall, too many enemies
  together, a block with no room above it for its item.
* **Memory** shows how much of the room after the engine the level uses, and how much of their own room its
  map, characters and sprites take. Long levels should repeat
  their columns of tiles so the map packs small.

## 11. Save and share

* **Save project** (Ctrl+S) saves everything as a `.c64proj` file in your Downloads folder. Keep it
  safe: it is the only copy outside the browser. **Open project** opens it again, on any PC.
* **Export game.prg**: one file to share. Drop it onto VICE to play; it starts on the title
  screen. (A game of several levels needs the disk.)
* **Export disk**: a `.d64` disk image for a real C64 (SD2IEC, Ultimate, Kung Fu Flash, or written
  to a floppy) or any emulator. On a C64: `LOAD"*",8` then `RUN`.
* **Export cartridge**: an EasyFlash `.crt`. It starts at power-on and the levels load at once.
* Leave **Pack** ticked: the files get smaller and load faster from a disk.

## If something goes wrong

| What you see | What to do |
|---|---|
| PowerShell says "running scripts is disabled" | Double-click `editor.bat` / `build.bat` instead of typing `.\…ps1`. |
| Play saves a file instead of starting VICE | The editor was opened from the folder, not with `editor.bat`. Close the tab and double-click `editor.bat`. |
| "VICE was not found" | Put VICE in `tools\vice`, or install it. |
| The browser says access to localhost was denied | Open the editor with `editor.bat`, not from a bookmark: it gives the page a fresh key each time. |
| The player falls through a floor | That tile's cells need the Solid (or Platform) behaviour in Tiles. |
| A block gives nothing | Its cells need a Block behaviour, and Blocks and pickups must be ticked in Settings. |
| The game slows down in one place | Too many enemies on one screen. Spread them out. |
| Export is refused | Read Problems: each problem says what to fix. |

Have fun, and keep your games original: your own characters, art and music.
