# Level block format (version 2)

A level is one block of bytes. The game file is the engine with the level block appended:

```
engine.prg  =  engine (from build\engine-only.prg)  +  level block
```

The engine finds the block at its own end (label `level_data`) and reads everything that belongs
to the level from it. So an editor can make a playable game without an assembler: take the
prebuilt engine and append its level block. The engine and the level together must end below
`$4000` (screen memory); `build.ps1` checks this.

All 16-bit values are little-endian. Offsets are counted from the start of the block.
The authoritative definition is `src/level_format.inc`; `levels/test/level.s` is a complete example.

## Header (66 bytes)

| Offset | Size | Meaning |
|---|---|---|
| 0 | 3 | `"LVL"` |
| 3 | 1 | format version, 2 |
| 4 | 1 | border colour |
| 5 | 1 | background colour (`$D021`, character bit pair 00) |
| 6 | 1 | shared multicolour 1 (`$D022`, bit pair 01) |
| 7 | 1 | shared multicolour 2 (`$D023`, bit pair 10) |
| 8 | 1 | shared sprite colour 1 (`$D025`, sprite bit pair 01) |
| 9 | 1 | shared sprite colour 2 (`$D026`, sprite bit pair 11) |
| 10 | 1 | player's own sprite colour (sprite bit pair 10) |
| 11 | 1 | map width in tiles (version 1: must be 80) |
| 12 | 1 | map height in tiles (version 1: must be 25) |
| 13 | 1 | player start: tile column |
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
LVL` and version 1, the engine stops with a red border."LVL"` and version 1, the engine stops with a red border.

## Sections

**Characters**: number of characters x 8 bytes, multicolour: each byte is 4 double-wide pixels.
Bit pairs: 00 background, 01 multicolour 1, 10 multicolour 2, 11 the cell's colour RAM value.

**Character behaviour**: 256 bytes, one per character, of these bits:
1 = solid, 2 = platform (solid from above only), 4 = coin, 8 = goal (touching it finishes the level).

**Tiles**: 8 tables, each one byte per tile, one after the other:
characters top-left, top-right, bottom-left, bottom-right, then the colour RAM values in the same
order. A colour RAM value is 8 + a colour 0-7 for a multicolour cell (0-7 alone makes the cell hires).

**Map**: width x height tile numbers, row by row from the top.

**Objects**: entries of 3 bytes, enemy type, tile column, tile row (the tile the enemy stands in),
ending with `$FF`. At most 16 enemies are used.

**Enemy types**: 5 tables, each one byte per type, one after the other:

| Table | Values |
|---|---|
| behaviour | 0 walk, 1 hop, 2 fly, 3 chase |
| flags | 1 falls (gravity), 2 turns at ledges, 4 can be stomped |
| speed | 1/32 pixel per frame |
| colour | the sprite's own colour |
| score | for a stomp, BCD (`$50` = 50 points) |

**Player sprite frames**: 4 x 64 bytes, multicolour, facing right: idle, run A, run B, jump.
Left-facing copies are made by the engine.

**Enemy sprite frames**: number of types x 2 x 64 bytes, two animation frames per type, facing right.
The 16x16 hitbox is the bottom middle of the sprite (5 empty rows on top).

**Squashed enemy**: 64 bytes, shared by all types.

**Physics** (18 bytes; speeds in 1/256 pixel per frame, signed):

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
| 2 | 1 | number of frames, 2-255 |
| 3 | 1 | game frames per animation frame, 1-255 (50 = one second) |
| 4 | frames x characters x 8 | the characters of frame 0, then of frame 1, ... |

Every copy of those characters on screen changes at once, so an animation costs the same however
much of the screen uses it. The engine copies a due frame into the character set in the bottom
border, on frames without colour RAM work, so a frame can show up to a frame or so late.
Frame 0 should match the characters in the character set, which are shown until the first change.
The test level spins its coins: characters 11-14, 4 frames, a new one every 6 game frames.

## Not in version 1 yet

The status panel, music, several levels per game, and maps of other sizes.
