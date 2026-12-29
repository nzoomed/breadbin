# Level block format (version 11)

A level is one block of bytes. The game file is the engine with the level block appended:

```
engine.prg  =  engine (from build\engine-only.prg)  +  level block
```

The engine finds the block at its own end (label `level_file`). When it starts, it first copies
the code that only sets a level up (2.3 KB) to `$F6BB`-`$FFF9`, under the KERNAL ROM, and then moves
the block down over that code's image to `level_data`, the address in the engine's word at `$0810`.
It reads everything that belongs to the level from there. So an editor can make a playable game
without an assembler: take the prebuilt engine and append its level block. The level up to its map
must end below `$4000` (screen memory), counted from `level_data`. What comes from the map on may
reach past `$4000`, in this order (version 10 and 11): the map; the characters, their behaviour and the
sprites and the tiles; the music; the title picture. When a level has been loaded the engine copies the
map, tiles, characters, behaviour and sprites together to just after its two map strips, and the music
to `$5900`, before it writes above `$4000`, so none of them takes any of the room after the engine.
The strips take 208 bytes for each row of tiles, so the room after them depends on the map's height:
9,384 bytes for a map 14 tiles tall, 4,792 for one 25 tall (`LF.mapDataMax` in the editor,
`strip_layout` in `src/level.inc`). When that is too little, the behaviour, the sprites and then the
tiles may come before the map instead (the editor moves as many there as needed): the engine finds
them in both places.
`build.ps1` and the editor check this.

All 16-bit values are little-endian. Offsets are counted from the start of the block.
The authoritative definition is `src/level_format.inc`; `levels/test/level.s` is a complete example.

## Header (82 bytes)

| Offset | Size | Meaning |
|---|---|---|
| 0 | 3 | `"LVL"` |
| 3 | 1 | format version, 10 |
| 4 | 1 | border colour |
| 5 | 1 | background colour (`$D021`, character bit pair 00) |
| 6 | 1 | shared multicolour 1 (`$D022`, bit pair 01) |
| 7 | 1 | shared multicolour 2 (`$D023`, bit pair 10) |
| 8 | 1 | shared sprite colour 1 (`$D025`, sprite bit pair 01) |
| 9 | 1 | shared sprite colour 2 (`$D026`, sprite bit pair 11) |
| 10 | 1 | player's own sprite colour (sprite bit pair 10) |
| 11 | 1 | map width in tiles, low byte (high byte at 72); the engine plays 20-1000 |
| 12 | 1 | map height in tiles, 12-25 |
| 13 | 1 | player start: tile column, low byte (high byte at 73) |
| 14 | 1 | player start: tile row the player stands in |
| 15 | 1 | character left behind when a coin is taken |
| 16 | 1 | colour RAM value left behind when a coin is taken |
| 17 | 1 | number of characters, 1-255 (0 = 256) |
| 18 | 1 | number of tiles, 1-255 (0 = 256) |
| 19 | 1 | number of enemy types, 1-4 |
| 20 | 2 | offset of the characters |
| 22 | 2 | offset of the character behaviour table |
| 24 | 2 | offset of the tile tables |
| 26 | 2 | offset of the map |
| 28 | 2 | offset of the object list |
| 30 | 2 | offset of the enemy type tables |
| 32 | 2 | offset of the player sprite frames |
| 34 | 2 | offset of the enemy sprite frames |
| 36 | 2 | offset of the squashed-enemy sprite frame |
| 38 | 2 | offset of the physics block |
| 40 | 2 | offset of the animated characters, or 0 for none |
| 42 | 1 | this level's number in the game, 1-99 |
| 43 | 1 | the number of levels in the game, 1-99 |
| 44 | 1 | flags: 1 = start playing at once, without the title screen (the editor's Play); 2 = the title picture's bitmap is a file of its own (below); bits 2-5 (the value x 4) = the number of continues, 0-9, the same in every level (0: a game over goes back to the title); 128 is the engine's own (0 in a file) |
| 45 | 21 | the game's name for the title screen, as status-bar glyph codes (below) |
| 66 | 2 | offset of the sound effects, or 0 for none |
| 68 | 2 | offset of the music, or 0 for none (keep the tune already in memory) |
| 70 | 1 | the song played in this level, 0 = none |
| 71 | 1 | the song played on the title screen, 0 = none (read from level 1) |
| 72 | 1 | map width in tiles, high byte |
| 73 | 1 | player start: tile column, high byte |
| 74 | 2 | offset of the title picture, or 0 for none |
| 76 | 2 | offset of the shooting settings, or 0 for none (version 7) |
| 78 | 2 | offset of the blocks and pickups, or 0 for none (version 8) |
| 80 | 2 | offset of the hearts and ammunition, or 0 for none (version 9) |
| 82 | 1 | the character row (8 pixels) where the background changes colour, 0 = one background |
| 83 | 1 | the background colour above that row (below it: byte 5) |
| 84 | 2 | offset of the doors and rooms, or 0 for none |
| 86 | 1 | the sprite number of the extra sprite frames, or 0 for none |
| 87 | 1 | far scenery: 1 = characters 1-36 are hills and mountains that move more slowly, 2 = the sky stands still, 3 = both, 0 = none |
| 88-91 | 4 | a band of another background colour: its first character row (0: none), the line (0-7) in it where it starts, the row on whose line 3 it ends, its colour |

The change at byte 82 comes about 3 lines into that row, give or take a line: fill the row with the
other three colours, so that the background doesn't show there.

If the block doesn't start with `"LVL"` and version 11, or its map is a size the engine can't play, the
engine stops with a red border. Version 1 was the same without bytes 42-79 (a game of one level, no
title, no sounds), version 2 without bytes 66-79 (no sounds), version 3 without bytes 68-79 (no music),
and version 4 without bytes 72-79, with every map 80 x 25 tiles stored row by row and objects of 3
bytes, version 5 without bytes 74-79 (no title picture), version 6 without bytes 76-79 (no shooting), version
7 without bytes 78-81 (no blocks), version 8 without bytes 80-81 (no hearts), with a blocks
section of 5 bytes (3 item tiles) and a shooting section of 12 (enemies don't shoot), version 9 the
same as 10 with the characters, their behaviour and the sprites before the map, and version 10 the same as 11
with the title picture's colour RAM not packed (1000 bytes). The editor still reads them all, giving the first two its first
sound presets and the older ones the first presets of the sounds added since (shooting off, no
blocks, no hearts), and writes version 11. The engine plays only version 11.

**Glyph codes** (the status bar's font, `src/font.inc`): 0-9 the digits, 10 a heart, 11 a coin,
12 a space, 13-38 A-Z, 39 `!`, 40 `.`, 41 `-`, 42 an empty heart, 43 a little man (the lives,
with hearts), 44 a bullet (the shots). In assembler the `GTEXT` macro makes them from text.

## Games of several levels

The game file holds level 1 (its header says how many levels there are). Every level, the first
included, is also on the disk as a file of its own named `LEVEL 01`, `LEVEL 02`, ...: a .prg of the
level block that loads where the game file's block starts (`level_data`, the word at `$0810` of the engine).
When a level is finished the engine loads the next one with the KERNAL from the drive the game was
loaded from (it tries 3 times; then the border turns red and fire tries again), and after the last
one it loads level 1 for the title screen. A game of one level never touches the disk.

On an EasyFlash cartridge (`.crt`, made by the editor: `editor/js/crt.js`) the same files are on the
cartridge, without their load addresses: bank 0 holds the start-up code (`src/efboot.s`) and a
directory in its first 505 bytes (five tables of 101 bytes: bank, address low, address high, length
low, length high; entry 0 is the game file, entry n `LEVEL nn`, entry 100 `TITLE`, below); the files
follow from bank 1 on, 16 KB a bank (`$8000-$BFFF`), each running on into the next bank (`TITLE`
first, at the start of bank 1, so it never does). At power-on the start-up code copies
the game to `$0801` and starts it with `$BA` = `$FF`, and the engine then copies each level from the
cartridge instead of loading it (`cart_load` in `src/game.inc`).

What survives from level to level (lives, coins, score, which level, the drive) is kept at `$7E00`.

## Sections

**Characters**: number of characters x 8 bytes, multicolour: each byte is 4 double-wide pixels.
Bit pairs: 00 background, 01 multicolour 1, 10 multicolour 2, 11 the cell's colour RAM value.

**Character behaviour**: 256 bytes, one per character, of these bits:
1 = solid, 2 = platform (solid from above only), 4 = coin, 8 = goal (touching it finishes the level),
16 = block (version 8: bumped from below; see Blocks and pickups), and bits 5-7 ($E0) what a block or
pickup gives (bit 7: version 9). 16 without 1 (0.6.0; no version of its own: older engines ignore it) **hurts**: the player's
middle column in it, 4 pixels below the top of the hitbox or 5 above its end, is like an enemy's touch (`hz_check`, `src/hearts.inc`).
With the goal bit (version 9) those bits say what kind of goal it is (`src/goals.inc`): none, a goal;
$20, a **checkpoint**: touched, its tile becomes where the player starts again after losing a life
(standing on the tile's bottom), if it is further right than the start now, with the pickup sound; its four cells' colour turns yellow (7, or 15 in multicolour) until the
level starts again,
and the enemies beaten by then stay gone;
$40, a **locked goal**: it finishes the level only once every enemy starting within 320 pixels (20
tiles) of the touched cell is beaten (squashed, shot or fallen out), and until then plays the block
sound and shows how many are left in the status bar (`LOCKED - 3 TO BEAT`). Enemies beaten
since the last checkpoint come back with a life lost, so they must be beaten again. Only enemies of the goal's
own room count (Doors and rooms);
$80, a **goal that needs the key**, and $C0, one that needs the key and those enemies beaten: without
the key the status bar shows `LOCKED - FIND THE KEY`. The **key** is a coin with $C0: taken, the player
has it until the end of the level, also after losing a life.

**Doors and rooms** (version 10, `src/doors.inc`): the character and the colour RAM value a taken coin
leaves in the rooms after the first (the first uses header bytes 15-16); the number of those rooms
(0-7), then the first column of each, in characters (tile column x 2; 2 bytes), left to right; then
twice the number of doors (0-16 doors), then for each door its two tiles: column in characters (2
bytes) and tile row, the one the player stands in. A room is at least 20 tiles wide. The camera and the
player stay in the room the player is in. A press of up while the player stands in one tile of a door
puts the player in the other; it isn't a jump then.

**Tiles**: 8 tables, each one byte per tile, one after the other:
characters top-left, top-right, bottom-left, bottom-right, then the colour RAM values in the same
order. A colour RAM value is 8 + a colour 0-7 for a multicolour cell (0-7 alone makes the cell hires).

**Map** (version 5), packed by columns: each different column of tiles (top to bottom) is kept once,
and the map says which one each of its columns is. The editor (`LevelIO.packMap`) and `build.ps1` pack
it; the engine copies it after the map strips at the start of a level and unpacks the columns around the camera
as it scrolls (`src/stream.inc`). Offsets count from the map's start:

| Offset | Size | Meaning |
|---|---|---|
| 0 | 1 | number of different columns, 1-255 (0 = 256) |
| 1 | 2 x that | the offset of each different column |
| then | width | for each map column, left to right, which different column it is |
| then | | the different columns, from the top, adding up to the map height: (count 1-127, tile) is that many of one tile; (128 + count, then the tiles) is that many tiles, each given |

The test level's 80 x 25 map (2000 tiles) packs to 832 bytes. The map comes after the other sections
and before the music. Packed, with what comes after it, it may be at most the room above (5,632-11,216 bytes, more for a lower map): a long map must repeat its
columns: each map column takes 1 byte, each different column 2 bytes, 2 for each run
of the same tile, and 1 for each tile in a list of different ones, with 1 for the list (1000 columns of
a few kinds take a little over 1000 bytes).

**Objects**: entries of 4 bytes, enemy type (bits 0-1; bits 5-7: how often it comes back once beaten, 0-7), tile column (2 bytes), tile row (the tile the enemy
stands in), ending with `$FF`. At most 48 enemies are used, in any order (the engine sorts them
by column; it moves at most 16 at a time, those starting near the screen). (Version 4: 3 bytes, the column 1 byte.)
One that comes back comes in from the left and the right side of the screen in turn (or the
other, if there is no room or no ground there), or else from its place if that is off the screen, within about 16 frames of being beaten. It then counts as beaten only after the last time. A life lost gives it all
its times again.

**Enemy types**: 5 tables, each one byte per type, one after the other:

| Table | Values |
|---|---|
| behaviour | 0 walk, 1 hop, 2 fly, 3 chase, 4 ride (0.7.0: no enemy, carries the player) |
| flags | 1 falls (gravity), 2 turns at ledges, 4 can be stomped, 8 shoots at the player (version 9, with shooting on) |
| speed | 1/32 pixel per frame (ride: not used, always 1 pixel a frame) |
| colour | the sprite's own colour |
| score | for a stomp, BCD (`$50` = 50 points) |

A **chaser** walks towards the player within 128 pixels to the side. While the player is two tiles or more above it, it walks to and fro
instead (turning at walls and ledges), so that it isn't always where the player lands.

An object of a type with behaviour **ride** (`src/rides.inc`) goes to and fro between its tile and one further right, or, if its type falls
(flag 1), further down (a lift, which starts at the top): bits 5-7 of its type byte say how far, x 2 tiles (1-7, never 0). It asks nothing of
the map, so give it a free way, and a lift 2 free tiles above its highest place. The player can stand on
it and is carried along; it doesn't hurt, shots pass through it, and a locked goal doesn't count it. Its two
frames change as it moves, not with time. A level can have a few; each keeps one of the 16 places for enemies near the
screen from when it is first met until a life is lost.

**Player sprite frames**: 4 x 64 bytes, multicolour, facing right: idle, run A, run B, jump.
Left-facing copies are made by the engine.

**Enemy sprite frames**: number of types x 2 x 64 bytes, two animation frames per type, facing right.
The 16x16 hitbox is the bottom middle of the sprite (5 empty rows on top).

**Extra sprite frames** (byte 86, `XS_*` in `src/level_format.inc`): 24 x 64 bytes kept in memory after
the tune, on a 64 byte border, and stored as the end of the music section's data (also in a game without
a tune, with 0 songs and play address 0), so they are in the game file only and count towards the tune's
3584 bytes. First frames 3 and 4 of the 4 enemy types, then the same facing left: the enemies then walk in 4 frames. Then
the player's outline, a hires sprite for each of the 4 frames, and the same facing left. It is shown in black over the
player's own sprite, always as hardware sprite 0, so the others share 7. When one of them would be left
out for it, the outline goes away for up to 2 seconds. So the player's own frames should look right without it.
**Far scenery** (byte 87; the engine: `src/far.inc`). 1: two layers in single pixels that repeat every 6 tiles, their
pixels rotated by the engine as the camera moves. Characters 1-24 are a ridge one tile high that moves at half speed (1-12 its upper
half from left to right, 13-24 the lower), 25-36 mountains one character high that move at a quarter, all with
a colour below 8 in the map. Only lines 2-12 of the ridge's 16 move, so lines 0-1 must be empty and
13-15 full. Where something stands in front, its tile must not show the layers' own pixels, as those couldn't move with the rest.
2: the rows of characters above byte 82 (the row where the background changes colour) stand still from side to side: stars, a
moon. The screen always shows the same 40 columns of them, so in those rows the map must repeat every 32 tiles (from its left
end; the first 20 show), up to 6 tiles past the first room's end, and nothing else can stand there (Sundown Gulch puts a room of plain sky, 20 tiles that nobody enters, before its cabins). The row of byte 82
should be one colour all across. In the other rooms nothing stands still.

**A band of another background colour** (bytes 88-91; the engine: `src/sky.inc`): from a line of one row of characters to line 3
of another, at least 2 rows further down and below byte 82's row, as in the Hideout, where the pines stand against purple mountains.
The engine changes the colour there with a timer, right to about two lines, so the level has other colours in the lines around
both ends. It isn't shown in the level's other rooms.

**Squashed enemy**: 64 bytes, shared by all types.

**Physics** (18 bytes; speeds in 1/256 pixel per frame, signed). All values are for PAL (50 frames a
second); on NTSC the engine scales them to 60 frames a second when it sets up the level:

| Offset | Size | Meaning | Test level |
|---|---|---|---|
| 0 | 2 | acceleration | 28 |
| 2 | 2 | friction | 40 |
| 4 | 2 | top running speed | 400 |
| 6 | 2 | gravity | 38 |
| 8 | 2 | jump speed (negative = up) | -1088 |
| 10 | 2 | jump cut: releasing jump slows the rise to this | -320 |
| 12 | 2 | top falling speed | 1024 |
| 14 | 2 | bounce after a stomp | -800 |
| 16 | 1 | coyote time: frames a jump still works after leaving a ledge | 6 |
| 17 | 1 | jump buffer: frames a jump press is remembered before landing | 6 |

**Animated characters**: a count byte (0-8), then for each animation a 4-byte entry followed
directly by its frames:

| Offset | Size | Meaning |
|---|---|---|
| 0 | 1 | first character of the run |
| 1 | 1 | number of characters in the run, 1-8 |
| 2 | 1 | number of frames, 2-255 (1: a falling drop, below) |
| 3 | 1 | game frames per animation frame, 1-255 (50 = one second) |
| 4 | frames x characters x 8 | the characters of frame 0, then of frame 1, ... |

Every copy of those characters on screen changes at once, so an animation costs the same however
much of the screen uses it. The engine copies a due frame into the character set in the bottom
border, on frames without colour RAM work, so a frame can show up to a frame or so late.
Frame 0 should match the characters in the character set, which are shown until the first change.
The test level spins its coins: characters 11-14, 4 frames, a new one every 6 game frames.

With 1 frame and 2 characters it is **a falling drop** (water from a roof), and the frame's 16 bytes are: 6 rows of the drop, how many
characters it falls through (2-31), the game frames until the next one (1-255), 6 rows of its splash, then those two bytes again. It
goes down the characters *after* the first one, one step each time the delay is up, in their lower 6 rows; in the last it splashes
for 7 frames. The rows are put over what the characters show (exclusive or) and taken away again, so give a column of the map that many
characters of its own, in a row, with the rock behind it drawn in them. Columns with the same characters drip together.

**Sound effects** (version 3): a count byte (0-9), then one effect of 12 bytes for each game event,
in this order: jump, coin, stomp, losing a life, level complete, game over, shooting (version 7), a block bumped and
a pickup (version 8). The engine (`src/sfx.inc`) plays them on SID voice 3, one at a time: a new effect
replaces the one playing unless that one is more important and its note is still held. From the least
important: shooting (so it never holds off the stomp of the enemy it hits), jump, block, coin, stomp,
pickup, losing a life, level complete, game over.

| Offset | Size | Meaning |
|---|---|---|
| 0 | 1 | waveform: `$10` triangle, `$20` sawtooth, `$40` pulse, `$80` noise; 0 = no sound for this event |
| 1 | 1 | SID attack/decay |
| 2 | 1 | SID sustain/release |
| 3 | 2 | the starting pitch, a SID frequency value (PAL: Hz x 17.03) |
| 5 | 2 | signed: added to the pitch every frame (the pitch stops at the top and the bottom) |
| 7 | 1 | pulse width / 16 (128 = a square wave) |
| 8 | 1 | frames the note is held, 1-205; then the release |
| 9 | 1 | the frame at which the pitch steps once, 0 = never |
| 10 | 2 | signed: the step |

Each effect starts with a frame of silence with the envelope at zero (a hard restart), so it always
gets its full attack. The player runs once a frame from the main loop, straight after the music,
about 1.5 raster lines while an effect sounds.

**Music** (version 4): one tune for the whole game, any number of songs, held only by the game
file's level (the level files on a disk have 0 at offset 68). It is the C64 part of a .sid file:

| Offset | Size | Meaning |
|---|---|---|
| 0 | 1 | number of songs, 1-255 |
| 1 | 2 | load address: must be `$5900` |
| 3 | 2 | init routine (called with the song number - 1 in A) |
| 5 | 2 | play routine (called once a frame) |
| 7 | 2 | length of the data, at most 3584 (`$5900-$66FF`) |
| 9 | length | the data |

The engine (`src/music.inc`) copies the data to `$5900` once, when the game starts, and keeps the
init and play addresses at `$7E0A`. The block may put it lower or higher than `$5900` (the engine and
the map before it decide): it is copied in the direction that is safe, and when it goes into place
before the map has moved (with a title picture), the map's bytes in its way are set aside at `$E000`
and put back where the map goes. A tune at another address or too long is not played. The tune may
use zero page `$F0-$FF` and should leave SID voice 3 to the sound effects. Its play routine runs once
a frame from the main loop, after the game logic, or from the flip interrupt in a frame the game misses
(so the music keeps its speed when the game slows down). On an NTSC machine (60 frames a second) the music
and the sound effects skip every sixth frame, so they keep their PAL speed.


**Shooting** (version 7): with it, fire (or space) shoots the way the player faces, a new press
each time, and the player jumps with up (or W) only; 0 at offset 76 means no shooting (fire jumps).
13 bytes, 12 in versions 7 and 8 (`SHT_*` in `src/level_format.inc`; the engine: `src/shots.inc`):

| Offset | Size | Meaning |
|---|---|---|
| 0 | 1 | speed: pixels a frame x 16, 1-128 (at most 8 pixels: shots look for enemies every other frame); on NTSC the engine takes 5/6 of it |
| 1 | 1 | range: frames (of 50 a second, also on NTSC) a shot flies, 1-255 |
| 2 | 1 | shots in the air at once, 1-3 |
| 3 | 1 | the shot's sprite colour (bit pair 10) |
| 4 | 4 | the shot: 4 rows of 4 multicolour pixels (bit pairs as in the sprites), the top-left 8 x 4 pixels of its sprite |
| 8 | 4 | for each enemy type: the hits it takes, 0 = it can't be shot (a shot stops at it) |
| 12 | 1 | (version 9) enemy steps (of 2 frames) between the shots of an enemy whose type shoots, 1-255 |

A shot is gone at a solid cell, off the screen, after its range, or at the first enemy it touches.
That enemy shows white for 6 frames, and its type's last hit squashes it as a stomp does (the stomp
sound and its points). The shooting sound is the seventh sound effect.

An enemy whose type has flag 8 shoots back: when it is on the screen, facing the player, and the
player is at its height (a shot from it would hit the player standing there), it shoots, with the
shooting sound, and then waits the steps at offset 12 before it can again; one that has just come
onto the screen waits 12 steps (about half a second). Its shots look like the player's, fly at half
their speed as far, and take the free places after the player's (4 shots in the air at most: with 3
of the player's, one of the enemies'). One that touches the player (not while it blinks) is spent
and costs a heart, or a life without hearts. Jumping over it dodges it.

**Blocks and pickups** (version 8): 7 bytes, 5 in version 8 with only 3 item tiles (`BK_*` in `src/level_format.inc`; the engine:
`src/blocks.inc`); 0 at offset 78 means none, and block characters are then only solid.

| Offset | Size | Meaning |
|---|---|---|
| 0 | 1 | the tile a bumped block turns into (the used block) |
| 1 | 5 | the tile of the item a block gives: an extra life, the power-up, a bonus, a heart, ammunition |
| 6 | 1 | flags: 1 = shooting only after the power-up (lost with a life); 2 = (version 9) the power-up gives rapid fire: fire held shoots again every 8 frames |

A block is a 2 x 2 tile on even cells (like a coin) whose characters are solid and have the block
bit (16). When the player's head hits one from below (under its middle, else under its left or right
edge), it turns into the used-block tile, the block sound plays, and it gives what bits 5-7 of its
behaviour say: 0 a coin (counted at once, with the coin sound and 10 points); 1 an extra life, 2 the
power-up, 3 a bonus of 1000 points, 4 a heart, 5 ammunition (see Hearts and ammunition). An item appears on top of the block, as the level's tile for it,
and stays there until the player takes it; a block in the top two rows has no room for it, so it is
given at once. Items don't move.

A **pickup** is a coin (behaviour bit 2) whose bits 5-7 say which item it is; the item tiles above
must be made of such characters. Taken (like a coin: the cells become the taken-coin character), it
plays the pickup sound and gives: 1 an extra life (no more than 9), 2 the power-up (the player shows
the colour of the power-up tile's top-left cell while it has it; with flag 1 it can only shoot while
it has it; it is lost with a life and at the end of the level), 3 a bonus of 1000 points, 4 a heart
(up to the level's hearts), 5 ammunition. A level without a blocks section has no pickups: those
characters are only coins.

The engine keeps all this in its list of taken coins: the row's bit 6 marks a used block, bit 7 a
used block with its item still on top (which item comes from the block's character in the map), so
a block is still used, and its item still there or gone, when its column is filled again.

**Hearts and ammunition** (version 9): 4 bytes (`HL_*` in `src/level_format.inc`; the engine:
`src/hearts.inc`); 0 at offset 80 means none: a hit by an enemy costs a life, and shots are unlimited.

| Offset | Size | Meaning |
|---|---|---|
| 0 | 1 | hearts in each life, 1-3 |
| 1 | 1 | shots to start each life with (BCD, 00-99) |
| 2 | 1 | the most shots the player carries (BCD); 0 = unlimited: shots aren't counted |
| 3 | 1 | shots an ammunition pickup gives (BCD) |

A hit by an enemy takes a heart: the hurt sound plays, the player bounces up and blinks for 2
seconds, when nothing can hurt it. The last heart takes a life, and each life starts with every heart
and the shots to start with, or as many as the player had at the last checkpoint if that is more. Hearts
and ammunition taken since then are there again. A heart stays where it is while none is missing, and
ammunition while the player carries the most shots (so always in a level where they give nothing). Falling off the map still costs a life at once. With shots counted, each
shot takes one, and with none left fire does nothing. The status bar shows the hearts (full, then
empty), a little man and the lives, a bullet and the shots (when counted), then the coins and the
score. The numbers are BCD, as the status bar shows them.

**Title picture** (version 6): a full-screen picture shown when the game loads, held only by the game
file's level (the level files on a disk have 0 at offset 74), after the tune and last in the block. It
is a Koala picture (the usual C64 multicolour bitmap format) without its load address, its colour RAM
packed two cells a byte (version 11; the editor keeps the Koala picture and packs it), followed by its viewer:

| Offset | Size | Meaning |
|---|---|---|
| 0 | 8000 | the bitmap: 40 x 25 cells of 8 bytes, each byte 4 pixels two wide (bit pairs as below) |
| 8000 | 1000 | for each cell: the colour of bit pair 01 (high nibble) and of bit pair 10 (low nibble) |
| 9000 | 500 | for each cell: the colour of bit pair 11 (colour RAM): cell 2n in byte n's low nibble, cell 2n + 1 in its high nibble |
| 9500 | 1 | the background colour, bit pair 00 (also the border) |
| 9501 | up to 768 | the viewer (`src/picview.s`, built into `editor/generated/picview.js`); it starts with `"PV"` |

When the game starts on its title screen and the block has a picture, the engine copies the viewer
to `$C400` and calls it before the first level is set up, while that memory is still free: it copies
the picture into VIC bank 2 (bitmap `$A000`, screen `$8C00`, colour RAM: where the map goes later) and
shows it. The engine then moves the tune into place, and the viewer starts the title song and plays it once a
frame until fire (or space) is pressed; the song goes on into the title screen. The picture is not
kept: when the title comes back after a game, it is level 1 running, as without a picture. The
viewer calls no engine code and uses only the game variables at `$7E00` (the tune's init and play
addresses at `$7E0A`, and `$7E0E`, which it sets to 1 when a song is playing), so a block keeps
working with a newer engine. Without `"PV"` after the picture the engine shows nothing. A game file with a picture
must end below `$8A00` once it is in place after the engine (the
editor checks this).

On a disk or a cartridge the bitmap (the first 8000 bytes) is a file of its own, `TITLE`: a .prg that
loads at `$A000`, where it is shown. The game file's block then has flag 2 set and holds the picture
from offset 8000 on (its colours, background and viewer: 1,501 bytes and the viewer, not 9,501). The
engine calls the viewer at `$C406` instead of `$C402`, with the address the whole picture would start
at; the viewer turns the screen off, loads `TITLE` from the game's drive (`$BA`) with the KERNAL, or
on a cartridge (`$BA` = `$FF`) copies directory entry 100, and then shows it as before. Without the
file the game starts on its title screen without the picture. So a level block with a picture is
8,000 bytes shorter, well within `$8A00`. A game file alone (the editor's Export game) still holds
the whole picture, or none if the level is too big for that.
