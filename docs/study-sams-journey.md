# Study: how Sam's Journey uses the VIC-II

Notes from tracing the game in VICE (5 gameplay snapshots, about 400 frames each:
every write to the VIC registers with its raster line, plus colour RAM and screenshots).
Nothing from the game is used in this engine; these are notes on technique only.
All scenes studied were from the first world, with at most 5 sprites on screen, so
sprite multiplexing and other worlds were not covered.

## Findings

* **No flicker colour mixing.** Every register held the same value at the same line in every
  frame (checked over about 400 frames per scene).
* **One colour split, not many.** The play area uses one set of shared colours for the whole
  height (in these scenes: background light green, multicolour 1 light red, multicolour 2 purple).
  There are no colour changes in the middle of the play area.
* **The play area's "background" is mostly not the background register.** Big areas
  (blue walls, sky) are tiles filled with their own per-tile colour (bit pair 11, colours 0-7).
  The light shared colours are used for details. So each area can look different while the
  shared colours stay the same.
* **Status panel made of characters, not sprites.** At line 206 sprites are switched off and the
  screen goes into an invalid VIC mode (ECM + multicolour = black), the same trick this engine
  uses for its strip. At line 208 it switches to its own character set and colours (grey, black,
  orange); at line 214/215 it sets YSCROLL to 7, so the panel's character rows start at a fixed
  line no matter how the play area is scrolled. The black gap hides the switch.
* **Player = two sprites on top of each other.** A hires sprite in black (outlines) over a
  multicolour sprite at the same position. Sharper detail, at the cost of a second hardware sprite.
* **Animated tiles by rewriting characters.** In every gameplay scene the same 20 characters
  (17 in a row, plus 3 more) are rewritten continuously by unrolled code (one store per byte),
  so every copy of those tiles on screen animates at once. It costs about 160 byte writes per
  update, independent of how many such tiles are on screen. (Which tiles they are, e.g. water or
  flowers, was not checked.)
* **Double-buffered screens** ($C000/$C400, swapped in $D018), 38 columns, 24-row mode:
  the same approach as this engine.
* **Colours on screen:** 7-10 in the play area and about 12 in the status panel; 12-13 of the 16
  on the whole screen at once.
* The play area is about 19 character rows tall (the black gap starts at line 206); this engine's
  play area is 177 lines, about 22 rows.

## Ideas for this engine

1. **Character status panel** with its own charset and colours, after the black strip. That frees
   sprites 0-6 so game sprites can use the strip area as well, and the panel can be drawn in the
   editor like tiles. Cost: the panel rows must exist in both screen buffers and the colour RAM
   shifting must leave those rows alone.
2. **Editor guidance:** encourage per-tile colour fills for big areas, and keep the shared colours
   for details that appear everywhere (grass tips, highlights, outlines).
3. **Animated tiles:** in the editor, a tile can have animation frames and a speed; the engine
   copies the current frame into the character set (generated unrolled code). Fit it into frames
   without colour RAM work, since the worst frames are already near the limit.
4. **Overlay sprites:** let a sprite in the editor have an optional hires outline layer
   (uses two hardware sprites; the multiplexer has to keep the pair together).

## Second look: how the levels are stored (14 December 2026)

From one snapshot of memory in the first world, read with a disassembler. Checked by rebuilding the
view from the map: all 780 cells in view came out the same as the game's own screen. One level only,
so other worlds may differ. Again notes on technique only: no code, graphics or maps were taken.

* **Big blocks.** The map is made of 32 x 32 pixel blocks (4 x 4 characters), one byte each. A block is
  16 bytes: its characters, nothing else. The section looked at is 90 blocks wide, with about 105
  different blocks in some 900 bytes of map.
* **The map isn't packed or unpacked while playing.** A table gives the address of each map row, another
  the address of each block, and the new row or column at the screen's edge is read straight from them.
* **The colour belongs to the character, not to the cell.** One 256-byte table says each character's
  colour. Colour RAM is written by looking up the characters on the screen, so there is no colour map.
* **Nearly the whole character set is used:** about 230 characters in that section's blocks.
* **Sharp and wide pixels are mixed.** About 66 of those characters are hires, for fine detail,
  next to multicolour ones.
* **Scrolling** copies one screen to the other, shifted by a character, with unrolled code, as ours does.

### The same measurements on Sundown Gulch

| | That section | Sundown Gulch's levels |
|---|---|---|
| Characters | about 230 | 84-105 |
| The commonest tile or block covers | 19% of the map | 51-74% (empty sky or wall) |
| Hires characters | about 66 | none |
| Characters, blocks, map and colours | about 4.7 KB | 1.8-2.3 KB |

So the plain look comes first from the art (one empty tile over most of the map, no hires cells), then
from the room for it.

### What it suggests for Breadbin

1. **A colour for each character** instead of a colour map: the colour strip (`$9500`, 5,200 bytes) could
   go, for a 256-byte table. In Sundown Gulch only 1-16 characters a level are used in more than one
   colour; each would need a copy. Cost: a table lookup for each cell of colour written, to be measured.
2. **Level data in the memory that frees**, above the engine, rather than only the 2.9 KB before `$4000`.
3. **Optional 32 x 32 blocks** in the editor, for richer scenery. For today's plain levels they would take
   more memory than the packed map, not less (roadmap, F11).
4. **Art, possible today:** hires cells for edges and detail, and far fewer empty tiles.
